import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ send: vi.fn(), headers: vi.fn() }));
vi.mock('$env/dynamic/private', () => ({
  env: { INTERNAL_BACKEND_URL: 'https://api.example.test' },
}));
vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'https://api.example.test' }));
vi.mock('$lib/server/vehicles', () => ({ vehiclesApi: { list: vi.fn() } }));

import { actions, load } from '../../routes/(app)/oportunidades/+page.server.js';
import { GET } from '../../routes/(app)/oportunidades/anexos/[thread]/[message]/[file]/+server.js';

const root = 'https://api.example.test/api/opportunities';
const thread = randomUUID();
const opportunity = randomUUID();
const parent = randomUUID();
const draft = {
  action: 'email',
  subject: 'Visita',
  body: 'Bom dia!',
  draftId: randomUUID(),
  replyToEventId: parent,
};
const base = '/crm/oportunidades';
const url = (query: string) => new URL(base + '?' + query, 'https://stand.example.test');
const event = (
  query: string,
  fields: Record<string, string> = {},
  files: File[] = [],
  params: Record<string, string> = {},
) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  for (const file of files) fd.append('attachments', file);
  return {
    url: url(query),
    params,
    request: { formData: async () => fd },
    setHeaders: mocks.headers,
    fetch: mocks.send,
    locals: { auth: () => ({ userId: 'local-only', getToken: async () => 'session-fixture' }) },
  } as never;
};
const submit = (query: string, fields: Record<string, string>, files: File[] = []) =>
  actions.default!(event(query, fields, files));
const upload = () => new File(['%PDF-1.6'], 'proposta.pdf', { type: 'application/pdf' });
const posted = () => JSON.parse(mocks.send.mock.calls.at(-1)![1].body);
const triage = (decision: string, more: Record<string, string> = {}) => ({
  action: 'triage',
  decision,
  revision: '2',
  ...more,
});

beforeEach(() => {
  vi.resetAllMocks();
});
describe('commercial inbox across the authenticated SvelteKit boundary', () => {
  it('distinguishes partial imports from a fully updated history', async () => {
    mocks.send.mockResolvedValueOnce(
      Response.json({ partial: true, unavailable: true, waiting: 3 }),
    );
    expect(await submit('id=' + opportunity, { action: 'refresh' })).toEqual({
      action: 'refresh',
      saved: true,
      partial: true,
      unavailable: true,
    });
  });

  it('only reads the selected inbox tab and keeps a query scoped to its folder', async () => {
    mocks.send.mockImplementation(async (path: string) =>
      Response.json(
        path.endsWith('/options')
          ? { email: { inbox: true } }
          : { selected: null, items: [], total: 0 },
      ),
    );
    const result = await load(event('caixa=arquivo&q=BMW%20%26%20Audi&pagina=2&email=' + thread));
    expect(result).toMatchObject({
      archived: true,
      q: 'BMW & Audi',
      inbox: { total: 0 },
      selected: null,
    });
    expect(mocks.send).toHaveBeenCalledTimes(2);
    const [path, opts] = mocks.send.mock.calls.find(([href]) => href.includes('/inbox?'))!;
    expect(path).toBe(root + '/inbox?page=2&folder=archived&q=BMW+%26+Audi&thread=' + thread);
    expect(opts.headers.get('authorization')).toBe('Bearer session-fixture');
    expect(opts).toMatchObject({ credentials: 'omit', cache: 'no-store', redirect: 'manual' });
    expect(mocks.headers).toHaveBeenCalledWith({ 'cache-control': 'private, no-store' });
  });

  it('redirects an old notification to the opportunity already associated by another person', async () => {
    mocks.send.mockImplementation(async (path: string) =>
      Response.json(
        path.endsWith('/options') ? {} : { selected: { opportunityId: opportunity, id: thread } },
      ),
    );
    await expect(load(event('caixa=entrada&email=' + thread))).rejects.toMatchObject({
      status: 303,
      location: base + '?id=' + opportunity + '&conversa=' + thread + '#history-title',
    });
  });

  it('rejects invalid thread ids and a missing explicit decision without calling the API', async () => {
    await expect(load(event('caixa=entrada&email=invalid'))).rejects.toMatchObject({ status: 404 });
    expect(await submit('email=' + thread, triage('link'))).toMatchObject({ status: 400 });
    expect(await submit('email=invalid', triage('archive'))).toMatchObject({ status: 400 });
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it.each(['link', 'create', 'archive', 'restore'])(
    'posts one %s decision and opens the right page',
    async (decision) => {
      const lead = ['link', 'create'].includes(decision);
      mocks.send.mockResolvedValueOnce(Response.json({ opportunityId: lead ? opportunity : null }));
      const target = lead
        ? 'id=' + opportunity + '&feito=' + decision
        : 'caixa=entrada&feito=' + decision + (decision === 'restore' ? '&email=' + thread : '');
      await expect(
        submit(
          'caixa=entrada&email=' + thread,
          triage(decision, {
            subject: 'Um pedido',
            name: 'Joana',
            opportunityId: opportunity,
            body: 'irrelevante',
          }),
        ),
      ).rejects.toMatchObject({ status: 303, location: base + '?' + target });
      expect(mocks.send).toHaveBeenCalledOnce();
      expect(mocks.send).toHaveBeenCalledWith(
        root + '/inbox/' + thread,
        expect.objectContaining({ method: 'POST' }),
      );
      expect(posted()).toEqual({
        action: decision,
        revision: 2,
        ...(decision === 'link' && { opportunityId: opportunity }),
        ...(decision === 'create' && { subject: 'Um pedido', name: 'Joana' }),
      });
    },
  );

  it('returns to the same filtered page after archiving a message', async () => {
    mocks.send.mockResolvedValueOnce(Response.json({ opportunityId: null }));
    await expect(
      submit('caixa=entrada&pagina=3&q=BMW+%26+Audi&email=' + thread, triage('archive')),
    ).rejects.toMatchObject({
      status: 303,
      location: base + '?caixa=entrada&feito=archive&q=BMW+%26+Audi&pagina=3',
    });
    expect(mocks.send).toHaveBeenCalledOnce();
    expect(posted()).toEqual({ action: 'archive', revision: 2 });
  });

  it('keeps form values on a stale decision without applying it twice', async () => {
    mocks.send.mockResolvedValueOnce(
      Response.json({ error: 'A conversa mudou.' }, { status: 409 }),
    );
    const fields = triage('link', { opportunityId: opportunity });
    expect(await submit('email=' + thread, fields)).toMatchObject({
      status: 409,
      data: { fields, error: 'A conversa mudou.' },
    });
    expect(mocks.send).toHaveBeenCalledOnce();
  });

  it('keeps the recipient under backend control and never echoes attachments in the action data', async () => {
    mocks.send.mockResolvedValueOnce(Response.json({ status: 'ACCEPTED' }));
    const result = await submit('id=' + opportunity, { ...draft, to: 'other@example.test' }, [
      upload(),
    ]);
    expect(result).toEqual({ action: 'email', saved: true, emailStatus: 'ACCEPTED' });
    expect(mocks.send).toHaveBeenCalledWith(
      root + '/' + opportunity + '/email',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(posted()).toEqual({
      id: draft.draftId,
      body: draft.body,
      subject: draft.subject,
      replyToEventId: parent,
      attachments: [
        { filename: 'proposta.pdf', content: Buffer.from('%PDF-1.6').toString('base64') },
      ],
    });
  });

  it('rejects header breaks and a sixth attachment before sending', async () => {
    expect(
      await submit('id=' + opportunity, { ...draft, subject: 'Olá\nOutro cabeçalho' }),
    ).toMatchObject({ status: 400 });
    expect(
      await submit('id=' + opportunity, draft, Array.from({ length: 6 }, upload)),
    ).toMatchObject({ status: 400 });
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('only rotates the id after a definite send failure', async () => {
    mocks.send
      .mockResolvedValueOnce(Response.json({ status: 'FAILED' }))
      .mockRejectedValueOnce(new Error('transport disconnected'));
    const failed = await submit('id=' + opportunity, draft, [upload()]);
    expect(failed).toMatchObject({
      status: 422,
      data: { fields: { draftId: expect.not.stringMatching(draft.draftId), body: draft.body } },
    });
    expect(JSON.stringify(failed)).not.toContain('proposta.pdf');
    expect(await submit('id=' + opportunity, draft)).toMatchObject({
      status: 503,
      data: { fields: { draftId: draft.draftId } },
    });
    expect(mocks.send).toHaveBeenCalledTimes(2);
  });

  it('validates customer creation, supplies only business fields and strips a forged email', async () => {
    const fields = {
      action: 'create-customer',
      revision: '4',
      name: ' Ana Lima ',
      email: 'other@example.test',
      nif: '123456789',
    };
    expect(await submit('id=' + opportunity, fields)).toMatchObject({ status: 400 });
    expect(mocks.send).not.toHaveBeenCalled();
    mocks.send.mockResolvedValueOnce(Response.json({ ok: true }));
    await submit('id=' + opportunity, { ...fields, phone: '912 345 678' });
    expect(posted()).toEqual({
      action: 'create-customer',
      revision: 4,
      customer: { name: 'Ana Lima', phone: '912345678', nif: fields.nif },
    });
  });

  it('streams downloads as private files and does not expose a signed URL, cookies or provider errors', async () => {
    const file = randomUUID();
    const params = { thread, message: parent, file };
    const download = (p: Record<string, string> = params) => GET(event('', {}, [], p));
    expect((await download({ ...params, file: 'bad' })).status).toBe(404);
    expect(mocks.send).not.toHaveBeenCalled();
    mocks.send
      .mockResolvedValueOnce(
        new Response('PDF TEST', {
          headers: {
            'Content-Disposition': 'attachment; filename="a.pdf"',
            'Set-Cookie': 'unused',
            Location: 'https://example.test',
          },
        }),
      )
      .mockResolvedValueOnce(new Response('provider error', { status: 404 }));
    const result = await download();
    expect(mocks.send.mock.calls[0]![0]).toBe(
      root + '/inbox/' + thread + '/messages/' + parent + '/files/' + file,
    );
    expect(result.headers.get('cache-control')).toBe('private, no-store');
    expect(result.headers.get('content-disposition')).toContain('attachment;');
    expect(result.headers.get('x-content-type-options')).toBe('nosniff');
    expect(result.headers.get('location')).toBeNull();
    expect(result.headers.get('set-cookie')).toBeNull();
    expect(await result.text()).toBe('PDF TEST');
    const missing = await download();
    expect(missing.status).toBe(404);
    expect(await missing.text()).not.toContain('provider error');
  });
});
