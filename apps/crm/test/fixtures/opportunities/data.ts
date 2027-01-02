import type {
  InboxThread,
  OpportunityDetail,
  OpportunityEvent,
  OpportunityAttachmentInfo,
  OpportunityFilter,
  OpportunityUser,
  OpportunityMessageReference,
  OpportunityCustomer,
  OpportunityOptions,
} from '@anm/types';
import type { VehicleListItem } from '$lib/server/vehicles';
import type { CustomerDetailResponse } from '$lib/server/customers';
import type { PageData } from '../../../src/routes/(app)/oportunidades/$types';

type DemoLead = OpportunityDetail & { activity: OpportunityEvent[] };
type DemoMail = InboxThread;
type DemoUser = OpportunityUser & { imageUrl: null; role: 'ADMIN' | 'MANAGER' };
type DemoState = {
  items: DemoLead[];
  customers: (OpportunityCustomer & { email: string })[];
  inbox: DemoMail[];
  seen: string[];
};
type Notice = Pick<DemoMail, 'id' | 'name' | 'subject'> & {
  createdAt: string;
  inboxThreadId: string;
};

// Synthetic prospects only. This module is never imported by the application.
const now = Date.now();
const time = (minutes: number) => new Date(now - minutes * 60000).toISOString();
export const users: [DemoUser, DemoUser] = [
  { id: 'alice', name: 'Alice Almeida', role: 'ADMIN', imageUrl: null },
  { id: 'bruno', name: 'Bruno Silva', role: 'MANAGER', imageUrl: null },
];
const stages = ['Novo pedido', 'Em contacto', 'Proposta / visita'].map((name, i) => ({
  id: 'step-' + i,
  name,
}));
export const options: OpportunityOptions = {
  users,
  stages,
  viewerId: users[0].id,
  email: {
    inbox: true,
    outgoing: true,
    inboundConfigured: true,
    standMailbox: 'vendas@stand.example.test',
  },
};
const stock: VehicleListItem[] = [
  {
    id: 'bmw',
    brand: 'BMW',
    model: 'Série 1',
    year: 2020,
    licensePlate: 'AA-00-AA',
    status: 'AVAILABLE' as const,
  },
  {
    id: 'audi',
    brand: 'Audi',
    model: 'A3 Sportback',
    year: 2022,
    licensePlate: 'BB-00-BB',
    status: 'AVAILABLE' as const,
  },
  {
    id: 'clio',
    brand: 'Renault',
    model: 'Clio',
    year: 2023,
    licensePlate: 'CC-00-CC',
    status: 'AVAILABLE' as const,
  },
].map((v) => ({
  ...v,
  fuel: 'DIESEL',
  mileage: 23000,
  vin: null,
  purchasePrice: '10000',
  salePrice: '15000',
  acquisitionDate: time(45000),
  soldDate: null,
  photos: [],
  pendingDocFlags: {},
  thumbnailUrl: null,
  createdAt: time(45000),
  updatedAt: time(45000),
}));

function lead(
  id: string,
  buyerName: string,
  buyerEmail: string,
  subject: string,
  vehicle: VehicleListItem | null,
  owner: DemoUser | null,
  step: number,
  events: OpportunityEvent[],
): DemoLead {
  return {
    id,
    buyerName,
    buyerEmail,
    subject,
    owner,
    origin: events[0]!.kind === 'WEB' ? 'WEBSITE' : 'EMAIL',
    vehicle,
    vehicleLabel: vehicle ? vehicle.brand + ' ' + vehicle.model : null,
    stage: stages[step]!,
    overdue: false,
    historyBefore: null,
    latestReceived: null,
    sale: null,
    suggestedCustomerId: null,
    stageProgress: { reachedIds: [], earlierNames: [] },
    revision: 1,
    state: 'OPEN',
    hasEmail: !!buyerEmail,
    needsReply: true,
    lastActivity: events.at(-1)!.createdAt,
    events,
    customer: null,
    activity: [],
    nextTask: null,
  };
}
function message(
  id: string,
  senderName: string | null,
  subject: string,
  body: string,
  age: number,
  threadRef?: string,
  attachments: OpportunityAttachmentInfo[] = [],
): OpportunityEvent {
  return {
    id,
    senderName,
    subject,
    body,
    createdAt: time(age),
    threadRef,
    attachments,
    actor: null,
    replyTo: null,
    kind: threadRef ? 'INBOUND_EMAIL' : 'WEB',
    source: threadRef ? null : '/viaturas',
    emailStatus: null,
  };
}
function incoming(
  id: string,
  name: string,
  sender: string,
  subject: string,
  body: string,
  age: number,
  files: OpportunityAttachmentInfo[] = [],
): DemoMail {
  return {
    id,
    name,
    sender,
    subject,
    opportunityId: null,
    unavailable: false,
    suggestions: [],
    revision: 1,
    archived: false,
    messageCount: 1,
    messages: [message('mail-' + id, name, subject, body, age, id, files)],
    lastActivity: time(age),
    hasFiles: !!files.length,
  };
}
function seed(): DemoState {
  const name = 'Inês Carvalho';
  const address = 'ines@example.test';
  const web = message(
    'consulta',
    name,
    'Marcar uma visita',
    'Boa tarde. Ainda têm o Série 1 disponível para experimentar?',
    2300,
  );
  const sent: OpportunityEvent = {
    ...message(
      'hora',
      null,
      'Re: Marcar uma visita',
      'Olá, Inês. Temos disponibilidade no sábado às 10h30. Quer que reserve essa hora?',
      2000,
      'visita',
    ),
    actor: users[0],
    kind: 'OUTBOUND_EMAIL',
    emailStatus: 'DELIVERED',
    replyTo: reference(web),
  };
  const reply: OpportunityEvent = {
    ...message(
      'obrigada',
      name,
      'Re: Marcar uma visita',
      'Sim, podem contar comigo. Obrigada!',
      44,
      'visita',
    ),
    replyTo: reference(sent),
  };
  const bmw = lead('bmw', name, address, web.subject!, stock[0]!, users[0], 2, [web, sent, reply]);
  const audi = lead('audi', name, address, 'Proposta de financiamento', stock[1]!, users[1], 1, [
    message(
      'montante',
      name,
      'Proposta de financiamento',
      'Seria possível simular o financiamento a 48 meses?',
      1810,
    ),
  ]);
  const rui = lead(
    'clio',
    'Rui Teixeira',
    'rui@example.test',
    'Avaliação de retoma',
    stock[2]!,
    users[1],
    1,
    [
      message(
        'retoma',
        'Rui Teixeira',
        'Avaliação de retoma',
        'Gostava de dar o meu carro à troca. O que precisam para o avaliar?',
        410,
        'pedido',
      ),
    ],
  );
  rui.nextTask = {
    id: 'avaliacao',
    title: 'Confirmar avaliação com o Rui',
    dueDate: time(1540).slice(0, 10),
    assignee: users[0],
    status: 'TODO',
    editable: true,
  };
  rui.overdue = true;
  rui.needsReply = true;
  const joana = lead(
    'joana',
    'Joana Martins',
    'joana@example.test',
    'Pedido de contacto',
    null,
    null,
    0,
    [
      message(
        'pedido',
        'Joana Martins',
        'Pedido de contacto',
        'Estou à procura de um citadino automático. Têm alguma sugestão?',
        125,
      ),
    ],
  );
  const known = { id: 'cliente', name, phone: '900 000 000', email: address };
  const older = lead(
    'historico',
    name,
    address,
    'Informações sobre um citadino',
    null,
    users[1],
    1,
    [
      message(
        'anterior',
        name,
        'Informações sobre um citadino',
        'Obrigada pela visita. Para já vamos adiar a compra.',
        1051200,
      ),
    ],
  );
  older.customer = known;
  older.state = 'LOST';
  older.needsReply = false;
  return {
    items: [bmw, joana, rui, audi, older],
    customers: [known],
    inbox: [
      incoming(
        'fotos',
        name,
        address,
        'Fotografias para a visita de sábado',
        'Olá, Alice.\n\nEnvio a fotografia da viatura que vou levar para avaliação no sábado, quando for ver o BMW. Precisam de mais algum documento?\n\nObrigada,\nInês',
        5,
        [{ id: 'foto', filename: 'Retoma.png', size: 128930 }],
      ),
      incoming(
        'direto',
        'Miguel Santos',
        'miguel@example.test',
        'Uma proposta para o Clio',
        'Boa tarde. Posso visitar o stand ao fim do dia para ver o Clio automático?',
        32,
      ),
      incoming(
        'outro',
        'Oficina Central',
        'oficina@example.test',
        'Horário de atendimento',
        'A oficina vai funcionar com horário reduzido na próxima semana.',
        180,
      ),
    ],
    seen: [],
  };
}
function reference(entry?: OpportunityEvent): OpportunityMessageReference | null {
  if (!entry) return null;
  return {
    id: entry.id,
    name: entry.actor?.name || entry.senderName || 'Equipa',
    subject: entry.subject,
    createdAt: entry.createdAt,
  };
}
// Mirror the separate unanswered subjects from the API, including the first
// contact made on the site, without talking to an actual mailbox.
function awaiting(lead: DemoLead) {
  const questions = new Map<string | undefined, OpportunityEvent>();
  const entries = new Map<string, OpportunityEvent>();
  for (const entry of lead.events) {
    entries.set(entry.id, entry);
    if (entry.kind === 'WEB' || entry.kind === 'INBOUND_EMAIL')
      questions.set(entry.threadRef, entry);
    if (entry.kind === 'OUTBOUND_EMAIL' && entry.replyTo) {
      const parent = entries.get(entry.replyTo.id);
      if (parent && questions.get(parent.threadRef)?.id === parent.id)
        questions.delete(parent.threadRef);
    }
  }
  const contact = lead.activity.findLast((entry) => entry.kind === 'CONTACT');
  if (contact)
    for (const [key, question] of questions)
      if (question.createdAt <= contact.createdAt) questions.delete(key);
  return questions;
}
const key = 'anm-mail-fixture-v1';
export function reset() {
  if (typeof window === 'undefined') {
    state = seed();
    return;
  }
  sessionStorage.removeItem(key);
  location.assign('/oportunidades');
}
let state: DemoState =
  typeof window === 'undefined'
    ? seed()
    : JSON.parse(sessionStorage.getItem(key) || 'null') || seed();
function persist() {
  if (typeof window !== 'undefined') sessionStorage.setItem(key, JSON.stringify(state));
}
export function dismiss(id: string) {
  state.seen.push(id);
  persist();
}
export function customerDetail(id: string): CustomerDetailResponse | null {
  const customer = state.customers.find((c) => c.id === id);
  if (!customer) return null;
  const opportunities = state.items
    .filter((item) => item.customer?.id === id)
    .map(({ id, subject, vehicleLabel, state, lastActivity, stage }) => ({
      id,
      subject,
      vehicleLabel,
      state,
      lastActivity,
      stage: stage.name,
    }));
  return {
    ...customer,
    opportunities,
    sales: [],
    notes: null,
    nif: '111111111',
    address: null,
    createdAt: opportunities.at(-1)?.lastActivity ?? time(0),
    lastContactDate: opportunities[0]?.lastActivity ?? null,
    updatedAt: time(0),
  };
}

export function read(url: URL): PageData & { notices: Notice[] } {
  const p = url.searchParams;
  const disconnected = p.has('sem-caixa');
  const empty = p.has('vazio');
  const viewer = p.has('gestor') ? users[1] : users[0];
  const items = empty
    ? []
    : state.items.map((row) => {
        const task = row.nextTask;
        if (!task?.assignee || task.assignee.id === viewer.id) return row;
        return {
          ...row,
          nextTask: {
            title: 'Seguimento com a equipa',
            status: task.status,
            assignee: task.assignee,
            dueDate: null,
            editable: false,
          },
        };
      });
  const open = items.filter((item) => item.state === 'OPEN');
  const filter = (p.get('filtro') || 'abertas') as OpportunityFilter;
  const q = p.get('q') || '';
  const matches = (values: (string | null)[], search = q) =>
    values.join(' ').toLowerCase().includes(search.toLowerCase());
  const archived = p.get('caixa') === 'arquivo';
  const incoming = disconnected || p.has('sem-emails') ? [] : state.inbox;
  const pending = incoming.filter((row) => !row.archived);
  const mailbox = {
    archived: incoming.length - pending.length,
    partial: false,
    waiting: pending.length,
    checkedAt: time(0),
    unavailable: p.has('offline'),
  };
  const filterFor: Partial<Record<OpportunityFilter, (row: DemoLead) => boolean>> = {
    'sem-responsavel': (row) => !row.owner,
    'por-responder': (row) => row.needsReply,
    minhas: (row) => row.owner?.id === viewer.id,
    atrasadas: (row) => row.overdue,
  };
  const rows = items
    .filter(
      (row) =>
        (filter === 'encerradas' ? row.state !== 'OPEN' : row.state === 'OPEN') &&
        (filterFor[filter]?.(row) ?? true) &&
        matches([row.buyerName, row.buyerEmail, row.vehicleLabel, row.subject]),
    )
    .sort(
      (a, b) =>
        Number(b.needsReply) - Number(a.needsReply) || b.lastActivity.localeCompare(a.lastActivity),
    );
  const mail = incoming.filter(
    (row) => row.archived === archived && matches([row.name, row.subject, row.sender]),
  );
  const page = <T>(items: T[]) => ({ items, total: items.length, mailbox, page: 1, pageSize: 25 });
  const found = incoming.find((row) => row.id === p.get('email'));
  const selectedMail = found
    ? {
        ...found,
        unavailable: p.has('offline'),
        suggestions: state.items.filter(
          (row) => row.state === 'OPEN' && found.sender === row.buyerEmail,
        ),
      }
    : null;
  const item = items.find((row) => row.id === p.get('id'));
  const events = (item?.events ?? []).filter(
    (e) => !p.has('conversa') || p.get('conversa') === e.threadRef,
  );
  const questions = item?.needsReply
    ? awaiting(item)
    : new Map<string | undefined, OpportunityEvent>();
  const unanswered = events.findLast((e) => questions.get(e.threadRef)?.id === e.id);
  const threads = new Map<
    string,
    { id: string; subject: string; lastActivity: string; needsReply: boolean }
  >();
  for (const e of item?.events ?? []) {
    if (e.threadRef)
      threads.set(e.threadRef, {
        id: e.threadRef,
        subject: threads.get(e.threadRef)?.subject ?? e.subject ?? 'Sem assunto',
        lastActivity: e.createdAt,
        needsReply: questions.has(e.threadRef),
      });
  }
  const selected = item
    ? {
        ...item,
        stageProgress: { reachedIds: [stages[0]!.id, item.stage.id], earlierNames: [] },
        latestReceived: reference(
          unanswered ?? events.findLast((e) => p.has('conversa') || e.kind !== 'OUTBOUND_EMAIL'),
        ),
        customers: state.customers.filter((c) => c.email === item.buyerEmail),
        related: state.items.filter(
          (row) =>
            row.id !== item.id &&
            (item.customer
              ? row.customer?.id === item.customer.id
              : row.buyerEmail === item.buyerEmail),
        ),
        threads: [...threads.values()],
        threadCount: threads.size,
        events: events.map((e) =>
          e.threadRef && p.has('offline')
            ? { ...e, unavailable: true, body: null, attachments: [] }
            : e,
        ),
      }
    : null;
  const vehicleQuery = p.get('viatura') || '';
  return {
    owner: undefined,
    order: 'priority',
    accountNotice: undefined,
    clerkUserId: 'fixture',
    currentUser: { ...viewer, clerkId: 'fixture', email: viewer.id + '@example.test' },
    access: { createVehicle: true, editCatalog: true, socialPublishing: false, dashboard: 'full' },
    vehicleStats: null,
    taskStats: null,
    options: {
      ...options,
      viewerId: viewer.id,
      email: disconnected
        ? {
            inbox: false,
            outgoing: false,
            standMailbox: null,
            inboundConfigured: false,
          }
        : options.email,
    },
    filter,
    q,
    archived,
    selected,
    list: {
      ...page(
        rows.map((row) => ({
          ...row,
          followUp:
            !row.nextTask || row.nextTask.status === 'DONE'
              ? null
              : row.nextTask.editable
                ? { title: row.nextTask.title, dueDate: row.nextTask.dueDate }
                : undefined,
        })),
      ),
      mailbox: disconnected ? undefined : mailbox,
      workload: q
        ? undefined
        : {
            open: open.length,
            reply: open.filter((row) => row.needsReply).length,
            late: open.filter((row) => row.overdue).length,
            unassigned: open.filter((row) => !row.owner).length,
          },
    },
    inbox: p.has('caixa') ? { ...page(mail), selected: selectedMail } : null,
    activity:
      p.has('registos') && item ? { events: item.activity, before: null, older: false } : null,
    history: {
      vista: 'conversa',
      antes: undefined,
      mensagem: p.get('mensagem') || undefined,
      conversa: p.get('conversa') || undefined,
    },
    vehicleQuery,
    vehicles: vehicleQuery
      ? stock.filter((v) => matches([v.brand, v.model, v.licensePlate], vehicleQuery))
      : [],
    startReply: p.has('responder'),
    draftId: crypto.randomUUID(),
    outcome: p.get('feito'),
    notices: pending
      .filter((row) => !state.seen.includes(row.id))
      .map((row) => ({ ...row, createdAt: row.lastActivity, inboxThreadId: row.id })),
  };
}

export function act(form: FormData, url: URL) {
  const fields = Object.fromEntries(form) as Record<string, string>;
  const value = (name: string) => fields[name] ?? '';
  const action = value('action'),
    decision = value('decision'),
    name = value('name'),
    subject = value('subject'),
    body = value('body');
  const p = url.searchParams;
  const row = state.items.find((item) => item.id === p.get('id'));
  const id = crypto.randomUUID();
  let redirect;
  if (action === 'triage') {
    const mail = state.inbox.find((item) => item.id === p.get('email'))!;
    if (decision === 'archive' || decision === 'restore') {
      mail.archived = decision === 'archive';
      redirect = '?caixa=entrada&feito=' + decision + (mail.archived ? '' : '&email=' + mail.id);
    } else {
      const current =
        decision === 'link' ? state.items.find((item) => item.id === fields.opportunityId) : null;
      if (current) {
        current.events.push(...mail.messages);
        current.events.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        current.needsReply = awaiting(current).size > 0;
        if (current.lastActivity < mail.lastActivity) current.lastActivity = mail.lastActivity;
      } else {
        state.items.unshift(lead(id, name, mail.sender, subject, null, users[0], 0, mail.messages));
      }
      state.inbox = state.inbox.filter((item) => item !== mail);
      redirect = '?id=' + (current?.id || id) + '&feito=' + decision;
    }
  } else if (row) {
    if (action === 'create-customer')
      state.customers.push({ id, name, phone: value('phone'), email: row.buyerEmail! });
    if (action === 'customer' || action === 'create-customer')
      row.customer =
        state.customers.find((c) => c.id === (action === 'customer' ? fields.customerId : id)) ||
        null;
    if (action === 'task')
      row.nextTask = {
        id,
        title: value('title'),
        status: 'TODO',
        assignee: users[0],
        editable: true,
        dueDate: fields.dueDate ?? null,
      };
    if (action === 'stage') row.stage = stages.find((s) => s.id === fields.stageId)!;
    if (action === 'owner') row.owner = users.find((u) => u.id === fields.ownerId) ?? null;
    if (action === 'claim') row.owner = users[0];
    if (action === 'lost') row.state = 'LOST';
    if (action === 'vehicle') {
      const car = stock.find((v) => v.id === fields.vehicleId)!;
      row.vehicle = car;
      row.vehicleLabel = car.brand + ' ' + car.model;
    }
    if (action === 'email') {
      const parent = row.events.find((e) => e.id === fields.replyToEventId);
      const files = form
        .getAll('attachments')
        .filter((file): file is File => typeof file !== 'string')
        .map((f) => ({ filename: f.name, size: f.size }));
      row.events.push({
        ...message(value('draftId'), null, subject, body, -1, parent?.threadRef || id, files),
        actor: users[0],
        kind: 'OUTBOUND_EMAIL',
        replyTo: reference(parent),
        emailStatus: 'ACCEPTED',
      });
      row.needsReply = awaiting(row).size > 0;
    } else {
      const kind: OpportunityEvent['kind'] =
        action === 'contact'
          ? 'CONTACT'
          : action === 'owner' || action === 'claim'
            ? 'OWNER'
            : action === 'task'
              ? 'TASK'
              : action === 'stage'
                ? 'STAGE'
                : action === 'vehicle'
                  ? 'VEHICLE'
                  : action === 'lost'
                    ? 'LOST'
                    : 'CUSTOMER';
      const title =
        kind === 'CUSTOMER'
          ? row.customer
            ? 'Cliente associado · ' + row.customer.name
            : 'Cliente desassociado'
          : kind === 'OWNER'
            ? row.owner
              ? 'Responsável · ' + row.owner.name
              : 'Sem responsável'
            : kind === 'STAGE'
              ? row.stage.name
              : kind === 'TASK'
                ? value('title')
                : kind === 'VEHICLE'
                  ? row.vehicleLabel
                  : kind === 'CONTACT'
                    ? value('channel')
                    : 'Oportunidade perdida';
      row.activity.push({
        ...message(id, null, title || row.subject, body, 0),
        actor: users[0],
        kind,
      });
      if (action === 'contact' || action === 'lost') row.needsReply = false;
    }
    row.lastActivity = new Date().toISOString();
    row.revision++;
  }
  persist();
  return redirect
    ? { type: 'redirect', location: redirect }
    : {
        type: 'success',
        data: { action, saved: true, ...(action === 'email' && { emailStatus: 'ACCEPTED' }) },
      };
}
