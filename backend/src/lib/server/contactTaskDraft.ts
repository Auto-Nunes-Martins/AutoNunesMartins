import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';

type Reader = PrismaClient | Prisma.TransactionClient;
const contact = z.object({
  vehicleId: z.string().nullable().optional(),
  name: z.string(),
  email: z.string(),
  message: z.string(),
  page: z.string(),
  subject: z.string(),
});

const actions: Record<string, string> = {
  'Informações gerais': 'Responder ao pedido de informações',
  'Conhecer uma viatura': 'Responder sobre a viatura',
  'Marcar uma visita': 'Combinar visita',
  'Falar sobre uma retoma': 'Avaliar pedido de retoma',
};

export async function getContactTaskDraft(db: Reader, key: string) {
  if (!/^[a-f0-9]{64}$/.test(key)) return null;
  const attempt = await db.contactSendAttempt.findFirst({
    where: { key, status: 'sent', expiresAt: { gt: new Date() } },
    select: { taskDraft: true },
  });
  const parsed = contact.safeParse(attempt?.taskDraft);
  if (!parsed.success) return null;
  const { name, email, message, page, subject } = parsed.data;
  const vehicle = parsed.data.vehicleId
    ? await db.vehicle.findUnique({
        where: { id: parsed.data.vehicleId },
        select: { id: true, brand: true, model: true },
      })
    : null;
  const action = Object.hasOwn(actions, subject) ? actions[subject] : subject;
  return {
    title: (action + ' · ' + name).slice(0, 160),
    description: [
      subject,
      name + ' · ' + email,
      vehicle ? vehicle.brand + ' ' + vehicle.model : page,
      '',
      message,
    ].join('\n'),
    vehicle,
  };
}

// Called inside the task creation transaction under the board lock. Failed saves retain the draft.
export async function consumeContactTaskDraft(tx: Prisma.TransactionClient, key: string) {
  const draft = await getContactTaskDraft(tx, key);
  if (draft)
    await tx.contactSendAttempt.update({ where: { key }, data: { taskDraft: Prisma.DbNull } });
  return draft;
}
