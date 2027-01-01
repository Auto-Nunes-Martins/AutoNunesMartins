import { createHash } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { IntakeMatches, IntakeResult, ManualOpportunity } from '@anm/types';
import { lockTaskBoard } from './taskBoardOrder.js';
import { insertTask } from './taskService.js';
import { supportsAppointments } from '../data/taskAppointment.js';
import { OpportunityError, registerCustomerContact } from './opportunityService.js';
import { phoneCustomers, phoneKey } from './opportunityPhone.js';

function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('base64url');
}

export async function intakeMatches(
  tx: Prisma.TransactionClient,
  phone: string,
): Promise<IntakeMatches> {
  const customers = await phoneCustomers(tx, phone);
  const number = phoneKey(phone);
  const sources = ['tel:' + number];
  if (/^\d{9}$/.test(number)) sources.push('tel:+351' + number);
  const requests = await tx.opportunity.findMany({
    where: {
      state: 'OPEN',
      OR: [
        { customerId: { in: customers.map((c) => c.id) } },
        {
          origin: { in: ['PHONE', 'VISIT'] },
          events: {
            some: {
              kind: 'CONTACT',
              requestKey: { startsWith: 'intake:' },
              source: { in: sources },
            },
          },
        },
      ],
    },
    select: { id: true, buyerName: true, vehicleLabel: true, subject: true },
    orderBy: [{ lastActivity: 'desc' }, { id: 'desc' }],
    take: 10,
  });
  return { customers, requests, reviewed: digest([number, customers, requests]) };
}

// Serialise double taps and same-number enquiries. A repeated submission can
// retrieve its own receipt even if the request has since been assigned or sold.
export async function manualOpportunity(
  db: PrismaClient,
  input: ManualOpportunity,
  actor: { actorId: string; actorName: string },
): Promise<IntakeResult> {
  const id = input.requestId;
  const key =
    'intake:' +
    digest([
      actor.actorId,
      id,
      input.origin,
      input.name,
      input.phone,
      input.subject,
      input.vehicleId,
      input.customerId,
      input.followUp,
    ]);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'intake:' + id},0))`;
    const previous = await tx.opportunity.findUnique({
      where: { id },
      select: { events: { where: { requestKey: key }, take: 1, select: { id: true } } },
    });
    if (previous) {
      if (previous.events.length) return { id };
      throw new OpportunityError(
        409,
        'Este pedido já foi registado com outros dados. Consulte a fila antes de continuar.',
      );
    }
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'tel:' + phoneKey(input.phone)},0))`;
    const vehicle = input.vehicleId
      ? (
          await tx.$queryRaw<{ id: string; brand: string; model: string }[]>`
      SELECT id,brand,model FROM "Vehicle" WHERE id=${input.vehicleId}
      AND status IN ('AVAILABLE','RESERVED','DOCS_PENDING') AND "soldDate" IS NULL FOR UPDATE`
        )[0]
      : null;
    if (input.vehicleId && !vehicle)
      throw new OpportunityError(
        409,
        'A viatura deixou de estar disponível. Escolha outra ou retire a seleção.',
        'vehicleId',
      );

    if (input.customerId)
      await tx.$queryRaw`SELECT id FROM "Customer" WHERE id=${input.customerId} FOR UPDATE`;
    const matches = await intakeMatches(tx, input.phone);
    if (
      (matches.customers.length || matches.requests.length || input.customerId) &&
      matches.reviewed !== input.reviewed
    )
      return { matches };
    const confirmed = input.customerId
      ? matches.customers.find((c) => c.id === input.customerId)
      : null;
    if (input.customerId && !confirmed)
      throw new OpportunityError(
        409,
        'O telefone desta ficha mudou. Confirme novamente o contacto.',
        'phone',
      );
    const stage = await tx.opportunityStage.findFirst({
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    if (!stage) throw new OpportunityError(409, 'Não há uma etapa inicial configurada.');
    const name = confirmed?.name || input.name;
    const when = new Date();
    const follow = input.followUp;
    let task;
    if (follow) {
      if (follow.time && !(await supportsAppointments(tx)))
        throw new OpportunityError(
          409,
          'A marcação com hora ainda não está disponível. O pedido não foi guardado.',
          'time',
        );
      await lockTaskBoard(tx);
      const title =
        follow.action === 'visit'
          ? name
            ? 'Receber ' + name
            : 'Receber visita no stand'
          : name
            ? 'Ligar a ' + name
            : 'Devolver chamada';
      task = await insertTask(
        tx,
        {
          assigneeId: actor.actorId,
          title,
          dueDate: new Date(follow.date + 'T00:00:00Z'),
          dueTime: follow.time,
          status: 'TODO',
          priority: 'MEDIUM',
          recurrence: 'NONE',
        },
        actor,
        vehicle?.id,
      );
    }
    await tx.opportunity.create({
      data: {
        id,
        origin: input.origin,
        buyerName: name || input.phone,
        customerId: confirmed?.id,
        subject: input.subject,
        ownerId: actor.actorId,
        stageId: stage.id,
        vehicleId: vehicle?.id,
        vehicleLabel: vehicle ? [vehicle.brand, vehicle.model].join(' ') : null,
        taskId: task?.id,
        needsReply: false,
        lastActivity: when,
        events: {
          create: [
            {
              kind: 'CONTACT',
              actorId: actor.actorId,
              subject: input.origin === 'PHONE' ? 'Telefone' : 'Presencial',
              source: 'tel:' + input.phone,
              requestKey: key,
              createdAt: when,
            },
            ...(task
              ? [
                  {
                    kind: 'TASK' as const,
                    actorId: actor.actorId,
                    subject: task.title,
                    source: follow?.date,
                  },
                ]
              : []),
          ],
        },
      },
    });
    if (confirmed) await registerCustomerContact(tx, confirmed.id, when);
    return { id };
  });
}
