import { z } from 'zod';
import { descriptionText, RICH_DESCRIPTION_PREFIX, type OpportunityEmailDraft } from '@anm/types';
import { buyerAddress } from '../opportunityIntake.js';

const uuid = z.string().uuid();
const timestamp = z.string().datetime({ offset: true });
const header = z.string().max(4096);
const envelope = z.object({
  id: uuid,
  from: header,
  subject: header.nullish(),
  to: z
    .array(header)
    .nullish()
    .transform((items) => items ?? []),
  received_at: timestamp,
});
const messageSchema = envelope.extend({
  direction: z.enum(['inbound', 'outbound']),
  message_id: header.nullish(),
  text: z.string().nullish(),
  html: z.string().nullish(),
  reply_to: z
    .array(header)
    .nullish()
    .transform((items) => items ?? []),
  attachments: z
    .array(
      z.object({
        id: uuid,
        filename: header.nullish(),
        size: z.number().int().nonnegative(),
      }),
    )
    .nullish()
    .transform((items) => items ?? []),
});
const page = <S extends z.ZodTypeAny>(entry: S) =>
  z.object({ data: z.array(entry), has_more: z.boolean() });
const threads = page(
  envelope.extend({
    folder: z.enum(['inbox', 'sent']),
    email_count: z.number().int().positive(),
    has_attachment: z.boolean(),
  }),
);
const messages = page(messageSchema);
const identifier = z.object({ id: uuid });
export type ResendMessage = z.infer<typeof messageSchema>;
export type ThreadHead = z.infer<typeof threads>['data'][number];

export interface InboxConfig {
  id: string;
  address: string;
  key: string;
}

export type MailUpload = { filename: string; content: string; content_type: string };

export class MailboxError extends Error {
  constructor(public readonly status = 503) {
    super('Não foi possível consultar a caixa de email.');
  }
}

export function headerText(value: string | null | undefined, max = 254) {
  return (value ?? '')
    .replace(/[\r\n\0]+/g, ' ')
    .trim()
    .slice(0, max);
}

export function addressOf(value: string | undefined) {
  if (!value || /[\r\n\0]/.test(value)) return null;
  const pair = /^([^<>]*)<([^<>]+)>$/.exec(value.trim());
  const address = z
    .string()
    .email()
    .max(254)
    .safeParse((pair?.[2] ?? value).trim());
  if (!address.success) return null;
  const email = buyerAddress(address.data);
  const name = headerText(pair?.[1]?.trim().replace(/^"|"$/g, '') || email, 120);
  return { email, name };
}

export function onlyRecipient(addresses: string[], email: string) {
  return addresses.length === 1 && addressOf(addresses[0])?.email === email;
}

// Resend's reply endpoint chooses the recipient. Never let a Reply-To header
// silently override the address shown to the seller.
export function safeReply(message: ResendMessage, email: string) {
  if (message.direction === 'outbound') return onlyRecipient(message.to, email);
  return (
    addressOf(message.from)?.email === email &&
    (!message.reply_to.length || onlyRecipient(message.reply_to, email))
  );
}

export function letter(message: ResendMessage) {
  const text =
    message.text?.trim() || descriptionText(message.html && RICH_DESCRIPTION_PREFIX + message.html);
  return {
    body: text.replaceAll('\0', '').trim() || null,
    attachments: message.attachments.map(({ id, filename, size }) => ({
      id,
      filename: headerText(filename, 120) || 'Anexo',
      size,
    })),
  };
}

// A client lives for one CRM request. Neither credentials nor email bodies are
// shared across users. Every operation first verifies the configured mailbox.
export class ResendInbox {
  private verified?: Promise<void>;
  private readonly base: string;
  constructor(
    readonly config: InboxConfig,
    private readonly request: typeof fetch = fetch,
    private readonly deadline?: AbortSignal,
  ) {
    this.base = '/inboxes/' + uuid.parse(config.id);
  }

  // Keep the time budget for a whole batch, including all pages and throttled
  // GETs. A slow mailbox must not block opening a customer or confirming a send.
  within(ms: number) {
    const timer = AbortSignal.timeout(ms);
    const child = new ResendInbox(
      this.config,
      this.request,
      this.deadline ? AbortSignal.any([this.deadline, timer]) : timer,
    );
    child.verified = this.verified;
    return child;
  }

  private async api(path: string, data?: object, key?: string, retryRead = true): Promise<unknown> {
    this.deadline?.throwIfAborted();
    // Both send endpoints accept an idempotency key. A draft with no custom
    // headers must be submitted with no body at all, including no empty object.
    const write = key !== undefined;
    const limit = AbortSignal.timeout(write ? 12000 : 5500);
    const response = await this.request('https://api.resend.com' + path, {
      method: write ? 'POST' : 'GET',
      redirect: 'error',
      cache: 'no-store',
      signal: this.deadline ? AbortSignal.any([this.deadline, limit]) : limit,
      headers: {
        Authorization: 'Bearer ' + this.config.key,
        Accept: 'application/json',
        ...(data && { 'Content-Type': 'application/json' }),
        ...(key && { 'Idempotency-Key': 'opportunity/' + key }),
      },
      ...(data && { body: JSON.stringify(data) }),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      if (retryRead && !write && response.status === 429) {
        const delay = Number(response.headers.get('retry-after') ?? '1');
        if (Number.isFinite(delay) && delay >= 0 && delay <= 2) {
          await new Promise((resolve) => setTimeout(resolve, delay * 1000));
          return this.api(path, undefined, undefined, false);
        }
      }
      throw new MailboxError(response.status);
    }
    return response.json();
  }

  verify() {
    return (this.verified ??= this.api(this.base).then((value) => {
      const row = z.object({ id: uuid, email_address: header }).parse(value);
      if (
        row.id !== this.config.id ||
        addressOf(row.email_address)?.email !== buyerAddress(this.config.address)
      )
        throw new MailboxError(403);
    }));
  }

  async list(after?: string, limit = 30) {
    await this.verify();
    const params = new URLSearchParams({ folders: 'inbox,sent', limit: String(limit) });
    if (after) params.set('after', uuid.parse(after));
    return threads.parse(await this.api(this.base + '/threads?' + params));
  }

  async recentSent(to: string) {
    await this.verify();
    const params = new URLSearchParams({ folders: 'sent,inbox', to, limit: '5' });
    return threads.parse(await this.api(this.base + '/threads/search?' + params));
  }

  async threadFolder(thread: string) {
    await this.verify();
    const row = z
      .object({
        id: uuid,
        folder: z.enum(['inbox', 'sent', 'archive', 'spam', 'trash']),
      })
      .parse(await this.api(this.base + '/threads/' + uuid.parse(thread)));
    if (row.id !== thread) throw new MailboxError(404);
    return row.folder;
  }

  private threadPath(thread: string) {
    return this.base + '/threads/' + uuid.parse(thread) + '/emails';
  }

  async messages(thread: string) {
    await this.verify();
    const all: ResendMessage[] = [];
    const seen = new Set<string>();
    let cursor = '';
    for (;;) {
      const path = this.threadPath(thread) + '?limit=100' + (cursor ? '&after=' + cursor : '');
      const result = messages.parse(await this.api(path));
      for (const item of result.data) {
        if (seen.has(item.id)) throw new MailboxError();
        seen.add(item.id);
        all.push(item);
      }
      if (!result.has_more) break;
      if (!result.data.length || all.length >= 5000) throw new MailboxError();
      cursor = result.data.at(-1)!.id;
    }
    if (!all.length) throw new MailboxError(404);
    // Do not infer the latest message from webhook or page arrival order.
    return all.sort((a, b) => Date.parse(a.received_at) - Date.parse(b.received_at));
  }

  async message(thread: string, id: string) {
    await this.verify();
    const message = messageSchema.parse(
      await this.api(this.threadPath(thread) + '/' + uuid.parse(id)),
    );
    if (message.id !== id) throw new MailboxError(404);
    return message;
  }

  async createDraft(to: string, draft: OpportunityEmailDraft, attachments: MailUpload[]) {
    await this.verify();
    return identifier.parse(
      await this.api(
        this.base + '/drafts',
        {
          to: [to],
          text: draft.body,
          subject: draft.subject,
          ...(attachments.length && { attachments }),
        },
        draft.id + '/draft',
      ),
    ).id;
  }

  async sendDraft(id: string, key: string) {
    await this.verify();
    return identifier.parse(
      await this.api(this.base + '/drafts/' + uuid.parse(id) + '/send', undefined, key),
    ).id;
  }

  async reply(
    thread: string,
    message: string,
    draft: OpportunityEmailDraft,
    attachments: MailUpload[],
  ) {
    await this.verify();
    return identifier.parse(
      await this.api(
        this.threadPath(thread) + '/' + uuid.parse(message) + '/reply',
        {
          text: draft.body,
          subject: draft.subject,
          ...(attachments.length && { attachments }),
        },
        draft.id,
      ),
    ).id;
  }

  async sentReference(id: string, to: string) {
    await this.verify();
    const row = z
      .object({ id: uuid, to: z.array(header), message_id: header.nullish() })
      .parse(await this.api('/emails/' + uuid.parse(id)));
    if (row.id !== id || !onlyRecipient(row.to, to)) return null;
    return headerText(row.message_id, 500) || null;
  }

  async attachment(thread: string, messageId: string, fileId: string, providerId?: string | null) {
    const message = await this.message(thread, messageId);
    const file = message.attachments.find((f) => f.id === fileId);
    if (!file) throw new MailboxError(404);
    const base = message.direction === 'inbound' ? '/emails/receiving/' : '/emails/';
    const emailId =
      message.direction === 'outbound' && providerId ? uuid.parse(providerId) : message.id;
    const link = z
      .object({ id: uuid, download_url: z.string().url(), expires_at: timestamp })
      .parse(await this.api(base + emailId + '/attachments/' + file.id));
    const url = new URL(link.download_url);
    if (
      link.id !== fileId ||
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      !/(^|\.)resend\.(app|com)$/.test(url.hostname) ||
      Date.parse(link.expires_at) <= Date.now()
    )
      throw new MailboxError();
    // Never forward the API key to the CDN or follow a redirect from it.
    const response = await this.request(url.href, {
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
      cache: 'no-store',
    });
    if (!response.ok || !response.body) throw new MailboxError();
    return { body: response.body, filename: headerText(file.filename, 120) || 'anexo' };
  }
}
