import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { chromium, expect, webkit } from '@playwright/test';
import { createServer as createVite } from 'vite';

const crm = fileURLToPath(new URL('../', import.meta.url));
process.chdir(crm);
const useWebKit = process.argv.includes('--webkit') || process.env.CRM_TEST_BROWSER === 'webkit';

const fixtureToken = 'isolated-opportunity-flow';
let demo,
  mailAvailable = true,
  emptyQueue = false,
  manager = false,
  failList = false,
  linkedNotice = false,
  calls = [];
let vite,
  backend,
  browser,
  origin,
  attachments = [],
  longQueue = false,
  longLabels = false;
const longContact = (row) =>
  longLabels && row?.id === 'joana'
    ? {
        ...row,
        buyerName: 'Maria do Carmo Pereira dos Santos '.repeat(3).trim(),
        buyerEmail:
          'contacto.de.compras.' + 'a'.repeat(38) + '@empresa-com-endereco-extenso.example.test',
        subject: 'Dúvida sobre a viatura com a referência ' + 'A'.repeat(75),
      }
    : row;
const inboxId = 'c052ce39-c6ab-4503-bab0-169c5a8550ad';
const visitId = 'aea3ce39-c6ab-4503-bab0-169c5a8550ad';
const shots = process.env.ANM_QUEUE_SHOTS;
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const close = async (server) => {
  if (!server?.listening) return;
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
};
before(async () => {
  backend = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const reply = (value, status = 200) =>
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
    if (req.headers.authorization !== 'Bearer ' + fixtureToken)
      return reply({ error: 'Fixture auth required' }, 401);
    // The full SvelteKit app uses only this disposable API. No mail is sent.
    const { pathname, searchParams } = url;
    calls.push(req.method + ' ' + pathname);
    if (req.method === 'POST' && pathname === '/api/opportunities/bmw/email') {
      const chunks = [];
      for await (const part of req) chunks.push(part);
      const payload = Buffer.concat(chunks);
      const draft = JSON.parse(payload.toString('utf8'));
      attachments.push({
        sizes: (draft.attachments ?? []).map((f) => Buffer.byteLength(f.content, 'base64')),
        bytes: payload.length,
        reply: draft.replyToEventId,
      });
      return reply({ error: 'Rejeição de teste. A edição foi conservada.' }, 409);
    }
    if (req.method === 'POST' && pathname === '/api/opportunities/inbox/' + inboxId) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const change = JSON.parse(body);
      if (change.action !== 'archive') return reply({ error: 'Ação inesperada.' }, 400);
      if (calls.filter((s) => s === 'POST ' + pathname).length === 1)
        return reply({ error: 'Conversa alterada entretanto.' }, 409);
      const submission = new FormData();
      submission.set('action', 'triage');
      submission.set('decision', change.action);
      demo.act(submission, new URL('http://test.invalid/oportunidades?caixa=entrada&email=fotos'));
      return reply({ opportunityId: null });
    }
    if (req.method === 'PATCH' && pathname === '/api/opportunities/joana' && !mailAvailable) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const change = JSON.parse(body);
      if (!['task', 'contact', 'create-customer', 'stage'].includes(change.action))
        return reply({ error: 'Operação fora do teste.' }, 400);
      const submission = new FormData();
      for (const [name, value] of Object.entries({ ...change, ...change.customer })) {
        if (typeof value === 'string') submission.set(name, value);
      }
      demo.act(submission, new URL('http://test.invalid/oportunidades?id=joana'));
      return reply({ saved: true });
    }
    if (req.method !== 'GET')
      return reply({ error: 'Rejeição de teste. A edição foi conservada.' }, 409);
    if (pathname === '/api/me')
      return reply({
        access: {
          createVehicle: true,
          editCatalog: true,
          socialPublishing: false,
          dashboard: 'full',
        },
        user: {
          id: 'alice',
          clerkId: 'fixture',
          email: 'teste@example.test',
          name: 'Alice Almeida',
          role: manager ? 'MANAGER' : 'ADMIN',
        },
      });
    if (pathname === '/api/tasks/stats') return reply({ mineActive: 0 });
    if (pathname === '/api/vehicles/stats') return reply({ active: 0, total: 0 });
    if (pathname === '/api/notifications')
      return reply({
        total: mailAvailable ? 1 : 0,
        alerts: { stockAged: 0, tasksDueOrOverdue: 0, remindersToday: 0, draftVehicles: 0 },
        contacts: !mailAvailable
          ? { unread: 0, items: [] }
          : {
              unread: 1,
              items: [
                {
                  id: 'one',
                  inboxThreadId: linkedNotice ? visitId : inboxId,
                  ...(linkedNotice && { opportunityId: 'bmw' }),
                  name: 'Inês Carvalho',
                  subject: linkedNotice
                    ? 'Re: Marcar uma visita'
                    : 'Fotografias para a visita de sábado',
                  createdAt: new Date().toISOString(),
                },
              ],
            },
        recent: [],
      });
    const dataUrl = new URL('/oportunidades', 'http://test.invalid');
    const p = dataUrl.searchParams;
    if (!mailAvailable) p.set('sem-caixa', '');
    if (emptyQueue) p.set('vazio', '');
    if (manager) p.set('gestor', '');
    const q = searchParams.get('q');
    if (q) p.set('q', q);
    if (pathname === '/api/opportunities/options') return reply(demo.read(dataUrl).options);
    if (pathname === '/api/opportunities') {
      if (failList) return reply({ error: 'Falha de teste.' }, 503);
      p.set('filtro', searchParams.get('filter') || 'abertas');
      const list = demo.read(dataUrl).list;
      const items = list.items.map(longContact);
      if (longQueue) {
        while (items.length < 25) items.push({ ...items[0], id: 'extra-' + items.length });
        return reply({ ...list, items, total: items.length });
      }
      return reply({ ...list, items });
    }
    if (pathname === '/api/opportunities/inbox') {
      p.set('caixa', searchParams.get('folder') === 'archived' ? 'arquivo' : 'entrada');
      const thread = searchParams.get('thread');
      if (thread) p.set('email', thread === inboxId ? 'fotos' : thread);
      const inbox = structuredClone(demo.read(dataUrl).inbox);
      for (const row of inbox.items) if (row.id === 'fotos') row.id = inboxId;
      if (inbox.selected) inbox.selected.id = inboxId;
      return reply(inbox);
    }
    if (pathname.startsWith('/api/opportunities/')) {
      p.set('id', pathname.split('/').at(-1));
      const thread = searchParams.get('conversa');
      if (thread) p.set('conversa', thread === visitId ? 'visita' : thread);
      if (searchParams.get('vista') === 'atividade') p.set('registos', 'recentes');
      const data = demo.read(dataUrl);
      const row = data.activity
        ? { ...data.selected, events: data.activity.events }
        : data.selected;
      if (row && thread === visitId) {
        const selected = structuredClone(row);
        selected.threads = selected.threads.map((entry) =>
          entry.id === 'visita' ? { ...entry, id: visitId } : entry,
        );
        for (const entry of selected.events)
          if (entry.threadRef === 'visita') entry.threadRef = visitId;
        return reply(selected);
      }
      return row ? reply(longContact(row)) : reply({ error: 'Pedido indisponível' }, 404);
    }
    return reply({}, 404);
  });
  await listen(backend);
  const reserve = createServer();
  await listen(reserve);
  const port = reserve.address().port;
  await close(reserve);
  origin = 'http://127.0.0.1:' + port;
  process.env.PUBLIC_BACKEND_URL = process.env.INTERNAL_BACKEND_URL =
    'http://127.0.0.1:' + backend.address().port;
  process.env.PUBLIC_WEBSITE_URL = origin;
  process.env.CRM_BASE_PATH = '';

  const root = path.join(crm, '.svelte-kit');
  await mkdir(root, { recursive: true });
  const mock = await mkdtemp(path.join(root, 'route-auth-fixture-'));
  const write = (name, content) => writeFile(path.join(mock, name), content);
  await Promise.all([
    write(
      'server.js',
      `
      export const withClerkHandler = () => ({ event, resolve }) => {
        event.locals.auth = () => ({
          userId: event.cookies.get('crm-fixture') === 'signed-in' ? 'fixture' : null,
          getToken: async () => '${fixtureToken}',
        });
        return resolve(event);
      };
      export const buildClerkProps = () => ({});
    `,
    ),
    write(
      'client.js',
      `
      export { default as ClerkProvider, default as ClerkLoading, default as SignOutButton, default as SignIn } from './Pass.svelte';
      export const useClerkContext = () => ({
        isLoaded: true,
        user: { id: 'fixture', firstName: 'Operador', emailAddresses: [], externalAccounts: [], getSessions: async () => [] },
        session: { id: 'fixture-session', getToken: async () => {
          if (window.crmFixtureDelayedToken) await new Promise((resolve) => setTimeout(resolve, 400));
          return '${fixtureToken}';
        } },
      });
    `,
    ),
    write('Pass.svelte', '<script>let { children } = $props();</script>{@render children?.()}'),
  ]);
  vite = await createVite({
    root: crm,
    cacheDir: path.join(mock, 'vite-cache'),
    optimizeDeps: {
      // Keep the Svelte runtime URL stable when the first client route is loaded.
      noDiscovery: true,
      include: [
        '@clerk/themes',
        'lucide-svelte',
        'svelte-sonner',
        'svelte/internal/client',
        'htmlparser2',
        'zod',
      ],
    },
    resolve: {
      dedupe: ['svelte'],
      alias: [
        { find: /^svelte-clerk\/server$/, replacement: path.join(mock, 'server.js') },
        { find: /^svelte-clerk$/, replacement: path.join(mock, 'client.js') },
      ],
    },
    server: { host: '127.0.0.1', port, strictPort: true, hmr: false },
    logLevel: 'error',
  });
  await vite.listen();
  demo = await vite.ssrLoadModule('/test/fixtures/opportunities/data.ts');
  browser = useWebKit ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
  console.log(`CRM browser fixture: ${browser.browserType().name()}`);
});

after(async () => {
  await browser?.close();
  await vite?.close();
  await close(backend);
});

async function openSession(width, reducedMotion = 'no-preference') {
  const context = await browser.newContext({
    viewport: { width, height: width < 768 ? 844 : 900 },
    isMobile: width < 768,
    hasTouch: width < 768,
    reducedMotion,
  });
  await context.addCookies([{ name: 'crm-fixture', value: 'signed-in', url: origin }]);
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  return context;
}

async function bottomAvailable(page, last) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator('.qt-bubble')).toHaveCount(0);
  const mobileBar = page.locator('.bottom-nav');
  await expect(mobileBar).toBeVisible();
  const top = (await mobileBar.boundingBox()).y;
  const centerVisible = (el) => {
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return !!hit && el.contains(hit);
  };
  assert.ok(await mobileBar.getByRole('link', { name: /Vendas/ }).evaluate(centerVisible));
  const rect = await last.boundingBox();
  assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= top + 1, JSON.stringify({ rect, top }));
  assert.ok(await last.evaluate(centerVisible));
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function shot(page, width, where) {
  if (where !== 'erro')
    await expect(page.locator('[data-crm-feedback]').first()).toBeAttached({ timeout: 30000 });
  if (width < 768) await expect(page.locator('.qt-bubble')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(260);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    where,
  );
  if (shots) {
    await mkdir(shots, { recursive: true });
    await page.screenshot({ path: path.join(shots, width + '-' + where + '.png') });
  }
}

test('late inbox redirect does not replace the next opportunity', { timeout: 110000 }, async () => {
  demo.reset();
  const context = await openSession(390, 'reduce');
  const page = await context.newPage();
  const button = (name) => page.getByRole('button', { name, exact: true });
  let release;
  const paused = new Promise((resolve) => (release = resolve));
  await page.route('**/*', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await paused;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        type: 'redirect',
        status: 303,
        location: '/oportunidades?caixa=entrada&feito=archive',
      }),
    });
  });
  try {
    const thread = origin + '/oportunidades?caixa=entrada&email=' + inboxId;
    await page.goto(thread, { waitUntil: 'domcontentloaded', timeout: 80000 });
    await page.waitForSelector('#svelte-announcer', { state: 'attached', timeout: 30000 });
    const post = page.waitForRequest((req) => req.method() === 'POST');
    const response = page.waitForResponse((res) => res.request().method() === 'POST');
    await button('Arquivar').tap();
    expect((await post).url()).toBe(thread);
    await page.evaluate(() => {
      const a = document.createElement('a');
      a.href = '/oportunidades?id=bmw';
      document.body.append(a);
      a.click();
      a.remove();
    });
    await button('Sair sem guardar').tap();
    const next = page.locator('.conversation[data-request=bmw]');
    await expect(next).toBeVisible();
    release();
    await (await response).finished();
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(origin + '/oportunidades?id=bmw');
    await expect(next).toBeVisible();
  } finally {
    release();
    await context.close();
  }
});

for (const width of [1440, 390]) {
  test(
    'real shell preserves selection, drafts and separate threads at ' + width + 'px',
    { timeout: 140000 },
    async () => {
      calls = [];
      demo.reset();
      const context = await openSession(width, width < 768 ? 'reduce' : 'no-preference');
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (message) => {
        if (
          /state_proxy_equality_mismatch|effect_update_depth_exceeded|hydration_mismatch/.test(
            message.text(),
          )
        )
          errors.push(message.text().slice(0, 200));
      });
      page.setDefaultTimeout(9000);
      page.setDefaultNavigationTimeout(60000);
      const open = () => page.goto(origin + '/oportunidades');
      const link = (name) => page.getByRole('link', { name, exact: true });
      const button = (name) => page.getByRole('button', { name, exact: true });
      const queue = page.getByRole('region', { name: 'Caixa de pedidos' });
      const file = page.getByRole('region', { name: 'Ficha do pedido' });
      const body = page.locator('#responder textarea');
      const guard = page.getByRole('dialog', { name: 'Sair desta página?' });
      try {
        await open();
        await expect(queue).toBeVisible({ timeout: 30000 });
        await expect(page.locator('[data-crm-feedback]').first()).toBeAttached({ timeout: 30000 });
        await shot(page, width, 'lista');
        await expect(queue.getByRole('heading', { level: 1 })).toHaveCount(1);
        const choose = async (value) => {
          const toggle = button('Pesquisar e filtrar pedidos');
          if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
          await queue.getByRole('combobox', { name: 'Ver fila' }).selectOption(value);
          await page.waitForURL((url) => url.searchParams.get('filtro') === value);
        };
        await choose('atrasadas');
        const late = queue.locator('[data-record="clio"]');
        await expect(queue.locator('.applied')).toContainText('Em atraso');
        await expect(late).toContainText('Prazo');
        await expect(late).toContainText('Confirmar avaliação com o Rui');
        await expect(late).toContainText('Por responder');
        await shot(page, width, 'atraso');
        await late.click();
        await expect(file.getByRole('link', { name: 'Abrir tarefa' })).toHaveAttribute(
          'href',
          /tarefas\/avaliacao/,
        );
        await expect(file.getByRole('link', { name: 'Responder' })).toBeVisible();
        await expect(file.locator('.task-summary')).toContainText('Em atraso');
        await link('Lista de pedidos').click();
        await link('Limpar filtros').click();
        await expect(queue.locator('.queue-item')).toHaveCount(4);
        await choose('por-responder');
        await expect(page).toHaveURL(/filtro=por-responder/);
        const search = page.getByRole('searchbox', { name: 'Pesquisar pedidos' });
        await search.fill('Inês');
        await search.press('Enter');
        await expect(queue.locator('.queue-item')).toHaveCount(2);
        await expect(queue.locator('.applied')).toContainText('Inês');
        if (width >= 768) {
          const quick = queue.getByRole('link', { name: 'Responder', exact: true }).first();
          await quick.focus();
          await page.keyboard.press('Enter');
          await expect(body).toBeFocused();
          await expect(file.locator('[name=replyToEventId]')).toHaveValue('obrigada');
          await button('Fechar resposta').click();
        } else {
          await queue.getByRole('link', { name: /BMW Série 1/ }).tap();
          await expect(file).toBeVisible();
        }
        await expect(page).toHaveURL(/id=bmw/);
        await shot(page, width, 'ficha');
        await expect(file.locator('.body').last()).toContainText('Sim, podem contar comigo.');
        if (width < 768) {
          const preview = file.locator('.quote');
          await expect(preview).toContainText('Sim, podem contar comigo.');
          const bodyRect = await preview.boundingBox();
          console.log('Mobile message starts at', Math.round(bodyRect.y));
          assert.ok(bodyRect.y < 480, JSON.stringify(bodyRect));
          await bottomAvailable(page, link('Ver acompanhamento'));
        }
        const showMeta = button('Em resposta a Alice Almeida');
        await showMeta.click();
        await expect(file.getByRole('link', { name: /Em resposta a Alice Almeida/ })).toBeVisible();
        await showMeta.click();
        await expect(showMeta).toHaveAttribute('aria-expanded', 'false');
        await file.getByRole('link', { name: 'Responder', exact: true }).click();
        await body.fill('Rascunho do BMW');
        await button('Fechar resposta').click();
        await link('Pedido seguinte').click();
        await expect(guard).toBeVisible();
        await button('Ficar na página').click();
        await expect(guard).toBeHidden();
        await page.getByRole('button', { name: /Retomar rascunho/ }).click();
        await expect(body).toHaveValue('Rascunho do BMW');
        await page.goBack();
        await expect(guard).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(guard).toBeHidden();
        await expect(body).toHaveValue('Rascunho do BMW');
        await button('Fechar resposta').click();
        if (width >= 768) {
          const filter = page.getByRole('combobox', { name: 'Ver fila' });
          await filter.selectOption('minhas');
          await expect(guard).toBeVisible();
          await button('Ficar na página').click();
          await expect(filter).toHaveValue('por-responder');
          await expect(page).toHaveURL(/id=bmw/);
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        await button('Alertas').click();
        await link('Rever email').click();
        await expect(guard).toBeVisible();
        await button('Ficar na página').click();
        await expect(guard).toBeHidden();
        await expect(page).toHaveURL(/id=bmw/);
        await link('Pedido seguinte').click();
        await button('Sair sem guardar').click();
        await expect(page).toHaveURL(/id=audi/);
        await expect(file.locator('.quote')).toContainText(/simular o financiamento/);
        await expect(file.getByText(/Retomar rascunho/)).toHaveCount(0);
        await link('Pedido anterior').click();
        await expect(page).toHaveURL(/id=bmw/);
        await link('Lista de pedidos').click();
        await expect(search).toHaveValue('Inês');
        await expect(page.locator('.applied')).toContainText('Por responder');
        await expect(page.locator('.refinements select[aria-label="Ver fila"]')).toHaveValue(
          'por-responder',
        );
        await expect(queue.locator('[data-record=bmw]')).toBeInViewport();
        await page.evaluate(() => window.scrollTo(0, 0));
        await button('Alertas').click();
        await link('Rever email').click();
        await expect(page).toHaveURL(new RegExp('email=' + inboxId));
        await expect(page.getByRole('radio')).toHaveCount(2);
        await expect(button('Associar ao pedido')).toBeDisabled();
        await shot(page, width, 'associar');
        await button('Criar pedido').click();
        const contact = page.getByRole('textbox', { name: 'Nome do contacto' });
        await contact.fill('Nome confirmado');
        await link('Voltar à lista de emails').click();
        await expect(guard).toBeVisible();
        await button('Ficar na página').click();
        await expect(contact).toHaveValue('Nome confirmado');
        await button('Arquivar').click();
        await expect(
          page.getByRole('dialog', { name: 'Descartar a edição do novo pedido?' }),
        ).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(contact).toHaveValue('Nome confirmado');
        assert.equal(
          calls.some((call) => !call.startsWith('GET ')),
          false,
        );
        await button('Arquivar').click();
        await button('Descartar e arquivar').click();
        await expect(page.getByText('Conversa alterada entretanto.')).toBeVisible();
        await button('Retomar criação').click();
        await expect(contact).toHaveValue('Nome confirmado');
        await button('Arquivar').click();
        await button('Descartar e arquivar').click();
        await expect(page.getByRole('heading', { name: 'Emails por associar' })).toBeVisible();
        await expect(page.getByText('Conversa arquivada.')).toBeVisible();
        assert.equal(calls.filter((s) => s.startsWith('POST ')).length, 2);
        await link('Voltar aos pedidos').click();
        await expect(page.locator('.applied')).toContainText('Inês');
        if ((await button('Pesquisar e filtrar pedidos').getAttribute('aria-expanded')) !== 'true')
          await button('Pesquisar e filtrar pedidos').click();
        await expect(search).toHaveValue('Inês');
        await expect(page.locator('.applied')).toContainText('Por responder');
        await expect(page.locator('.refinements select[aria-label="Ver fila"]')).toHaveValue(
          'por-responder',
        );
        mailAvailable = false;
        emptyQueue = true;
        await open();
        await expect(page.getByRole('heading', { name: 'Sem pedidos abertos' })).toBeVisible();
        await shot(page, width, 'vazio');
        if (width < 768)
          await bottomAvailable(
            page,
            page.getByRole('link', { name: 'Consultar pedidos encerrados' }),
          );
        emptyQueue = false;
        await page.goto(origin + '/oportunidades?id=joana');
        await expect(file.getByRole('link', { name: 'Abrir no email' })).toHaveAttribute(
          'href',
          /^mailto:/,
        );
        await expect(file.getByRole('link', { name: 'Responder' })).toHaveCount(0);
        await expect(button('Novo email')).toHaveCount(0);
        await expect(file.locator('.quote')).toContainText('Estou à procura de um citadino');
        await file.locator('.quote').click();
        await expect(
          file.locator('.history').getByText(/Estou à procura de um citadino/),
        ).toBeVisible();
        await shot(page, width, 'pedido-site');
        await button('Criar cliente').click();
        await expect(button('Criar cliente')).toHaveAttribute('aria-expanded', 'true');
        await expect(button('Preparar pedido de telefone')).toHaveCount(0);
        const panel = file.locator('#buyer-details');
        await panel.getByRole('textbox', { name: 'Telefone' }).fill('900000000');
        await panel.getByRole('textbox', { name: 'NIF' }).fill('111111111');
        await panel.getByRole('button', { name: 'Criar e associar' }).click();
        await expect(file.getByText('Cliente criado e associado.')).toBeVisible();
        await button('Registar contacto').click();
        await file.locator('[name=channel]').selectOption('Presencial');
        await file
          .getByRole('textbox', { name: 'O que ficou combinado?' })
          .fill('Reunião no stand para conhecer os modelos.');
        await button('Guardar contacto').click();
        await expect(file.locator('.manual')).toContainText('Alteração guardada.');
        await expect(file.locator('.waiting')).toHaveCount(0);
        await button('Registar contacto').click();
        await button('Criar tarefa').click();
        const task = page.getByRole('dialog', { name: 'Criar tarefa' });
        await task.getByRole('textbox', { name: /^Título/ }).fill('Preparar visita ao stand');
        await task.getByRole('button', { name: 'Criar tarefa', exact: true }).click();
        await expect(task).toBeHidden();
        await expect(file.locator('.task-summary')).toContainText('Preparar visita ao stand');
        const follow = link('Ver acompanhamento');
        if (width < 768) {
          // Exercise the toast dismissal as well as the deep link.
          const notification = page
            .locator('[data-sonner-toast]')
            .filter({ hasText: 'Tarefa criada.' });
          await expect(notification).toBeVisible();
          await notification.locator('[data-close-button]').tap();
          await expect(notification).toBeHidden();
        }
        await follow.click();
        await expect(file.locator('#registos')).toContainText('Reunião no stand');
        await expect(file.locator('#registos')).toContainText('Preparar visita ao stand');
        await expect(file.locator('#registos')).toContainText('Cliente associado');
        assert.equal(calls.filter((call) => call.startsWith('PATCH ')).length, 3);
        assert.equal(calls.filter((call) => call.startsWith('POST ')).length, 2);
        await expect(page.getByText('Tarefa criada.', { exact: false })).toBeHidden({
          timeout: 8000,
        });
        await shot(page, width, 'reuniao');
        await button('Ver percurso').click();
        await file.getByRole('button', { name: /^Em contacto/ }).click();
        await button('Rever mudança para Em contacto').click();
        const stage = file.getByRole('combobox', { name: 'Etapa', exact: true });
        await expect(stage).toHaveValue('step-1');
        await expect(stage).toBeFocused();
        assert.equal(calls.filter((call) => call.startsWith('PATCH ')).length, 3);
        await button('Mudar etapa').click();
        await expect(file.locator('.phase h3')).toHaveText('Em contacto');
        assert.equal(calls.filter((call) => call.startsWith('PATCH ')).length, 4);
        await open();
        await expect(queue.locator('[data-record=joana]')).toContainText(
          'Preparar visita ao stand',
        );
        await expect(page.locator('[data-crm-feedback]').first()).toBeAttached();
        const refine = button('Pesquisar e filtrar pedidos');
        await refine.click();
        await expect(refine).toHaveAttribute('aria-expanded', 'true');
        await link('Emails por associar').click();
        await expect(page.getByRole('heading', { name: 'Email por ligar' })).toBeVisible();
        mailAvailable = true;
        manager = true;
        await page.goto(origin + '/oportunidades?filtro=atrasadas&id=clio');
        await expect(queue.locator('.settings')).toHaveCount(0);
        await expect(file.getByRole('link', { name: 'Abrir tarefa' })).toHaveCount(0);
        await expect(file.locator('.task-summary')).toContainText('Seguimento com a equipa');
        await expect(page.getByText('Confirmar avaliação com o Rui')).toHaveCount(0);
        manager = false;
        await page.goto(origin + '/oportunidades?filtro=por-responder&q=In%C3%AAs&id=indisponivel');
        await expect(page.getByRole('heading', { name: 'Pedido indisponível' })).toBeVisible();
        await expect(page.locator('[data-crm-feedback]').first()).toBeAttached({ timeout: 30000 });
        await link('Voltar aos pedidos').click();
        await expect(page.locator('.applied')).toContainText('Inês');
        if ((await refine.getAttribute('aria-expanded')) !== 'true') await refine.click();
        await expect(search).toHaveValue('Inês');
        await expect(page.locator('.applied')).toContainText('Por responder');
        await expect(page.locator('.refinements select[aria-label="Ver fila"]')).toHaveValue(
          'por-responder',
        );
        failList = true;
        const response = await open();
        assert.equal(response.status(), 503);
        await expect(
          page.getByRole('heading', { name: 'Não foi possível abrir os pedidos' }),
        ).toBeVisible();
        await shot(page, width, 'erro');
        failList = false;
        await link('Tentar novamente').click();
        await expect(queue).toBeVisible();
        assert.deepEqual(errors, []);
      } catch (error) {
        console.log('Last test API calls:', calls.slice(-10), 'Errors:', errors);
        throw error;
      } finally {
        mailAvailable = true;
        failList = false;
        manager = false;
        emptyQueue = false;
        await context.close();
      }
    },
  );
}

test(
  'multipart attachments reach only the intended reply, up to 8 MiB',
  { timeout: 80000 },
  async () => {
    demo.reset();
    calls = [];
    attachments = [];
    const context = await openSession(390, 'reduce');
    const page = await context.newPage();
    try {
      await page.goto(origin + '/oportunidades?id=bmw&responder=1');
      const form = page.locator('#responder');
      const text = form.locator('textarea');
      await expect(text).toBeFocused({ timeout: 30000 });
      const note = 'Em anexo seguem as duas propostas de teste.';
      await text.fill(note);
      const input = form.locator('input[type=file]');
      const send = form.getByRole('button', { name: 'Enviar email', exact: true });
      const pdf = (name, size = 4 * 1024 * 1024) => {
        const buffer = Buffer.alloc(size, 32);
        buffer.write('%PDF-1.6');
        return { name, mimeType: 'application/pdf', buffer };
      };
      const accepted = [pdf('primeira.pdf'), pdf('segunda.pdf')];
      await input.setInputFiles([...accepted, pdf('extra.pdf', 1)]);
      await expect(form.getByRole('alert')).toContainText('8 MB');
      await expect(send).toBeDisabled();
      assert.equal(attachments.length, 0);
      await input.setInputFiles(accepted);
      await expect(form.getByRole('button', { name: /Remover/ })).toHaveCount(2);
      await expect(send).toBeEnabled();
      await send.click();
      await expect(form.getByText('Rejeição de teste. A edição foi conservada.')).toBeVisible({
        timeout: 15000,
      });
      assert.equal(attachments.length, 1);
      const roundtrip = attachments[0];
      assert.deepEqual(roundtrip.sizes, [4194304, 4194304]);
      assert.equal(roundtrip.reply, 'obrigada');
      assert.ok(roundtrip.bytes < 12 * 1024 * 1024 && roundtrip.bytes > 8 * 1024 * 1024);
      console.log('SvelteKit JSON bytes at 8 MiB:', roundtrip.bytes);
      await expect(text).toHaveValue(note);
      await expect(form.getByRole('button', { name: /Remover/ })).toHaveCount(2);
      await shot(page, 390, 'anexos');
      assert.deepEqual(
        calls.filter((s) => !s.startsWith('GET ')),
        ['POST /api/opportunities/bmw/email'],
      );
    } finally {
      await context.close();
    }
  },
);

test(
  'long mobile queue keeps the same document, position and focus through a shorter detail',
  { timeout: 90000 },
  async () => {
    demo.reset();
    calls = [];
    const context = await openSession(390);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    longQueue = true;
    try {
      await page.goto(origin + '/oportunidades', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await expect(page.locator('[data-crm-feedback]').first()).toBeAttached({ timeout: 30000 });
      const first = page.locator('.queue-item').first();
      await expect(page.locator('.queue-item')).toHaveCount(25);
      await page.evaluate(async () => {
        await document.fonts.ready;
        window.observedSwaps = 0;
        new MutationObserver((changes) => {
          for (const change of changes) if (change.oldValue === null) window.observedSwaps++;
        }).observe(document.documentElement, {
          attributes: true,
          attributeOldValue: true,
          attributeFilter: ['data-request-transition'],
        });
      });
      const extent = () => page.locator('.workspace').evaluate((el) => el.offsetHeight);
      const settled = async () => {
        await expect(page.locator('[data-request-transition]')).toHaveCount(0);
        await expect(page.locator('.workspace [style*="view-transition-name"]')).toHaveCount(0);
        await expect
          .poll(() => page.locator('.workspace').evaluate((el) => el.style.minHeight))
          .toBe('');
      };
      await shot(page, 390, 'fila-antes');
      const before = await extent();
      const top = (await first.boundingBox()).y;
      await first.tap();
      await expect(page.getByRole('region', { name: 'Ficha do pedido' })).toBeVisible({
        timeout: 15000,
      });
      await settled();
      assert.ok((await extent()) < before);
      await shot(page, 390, 'ficha-curta');
      await page.getByRole('link', { name: 'Lista de pedidos', exact: true }).tap();
      await expect(first).toBeFocused();
      await settled();
      assert.ok(Math.abs((await first.boundingBox()).y - top) < 1);
      assert.equal(await page.evaluate(() => window.observedSwaps), 2);
      assert.deepEqual(errors, []);
      assert.ok(calls.every((s) => s.startsWith('GET ')));
    } finally {
      longQueue = false;
      await context.close();
    }
  },
);

test(
  'short screens and long contacts keep editing and navigation reachable',
  { timeout: 180000 },
  async () => {
    demo.reset();
    calls = [];
    longLabels = true;
    const views = [
      [320, 568],
      [1120, 700],
    ];
    if (process.env.ANM_WIDE_QA)
      views.push([375, 667], [768, 1024], [1024, 768], [1280, 720], [1366, 768], [1920, 1080]);
    try {
      for (const [width, height] of views) {
        const context = await openSession(width, 'reduce');
        await context.addInitScript(() => localStorage.setItem('app-theme', 'light'));
        const page = await context.newPage();
        try {
          await page.setViewportSize({ width, height });
          await page.goto(origin + '/oportunidades');
          const queue = page.getByRole('region', { name: 'Caixa de pedidos' });
          const file = page.getByRole('region', { name: 'Ficha do pedido' });
          await expect(queue).toBeVisible({ timeout: 30000 });
          await shot(page, width, 'lista-extensa');
          const name = queue.locator('[data-record="joana"] .person strong');
          await name.click();
          await expect(page).toHaveURL(/id=joana$/);
          await expect(page.locator('#responder')).toHaveCount(0);
          await expect(file).toBeVisible();
          await shot(page, width, 'pedido-extenso');
          const panel = file.locator('#buyer-details');
          await file.getByRole('button', { name: 'Criar cliente', exact: true }).click();
          if (width < 768) await page.setViewportSize({ width, height: 318 });
          const nif = panel.getByRole('textbox', { name: 'NIF' });
          const confirm = panel.getByRole('button', { name: 'Criar e associar' });
          await nif.fill('111111111');
          for (const target of [nif, confirm]) {
            await target.evaluate((el) =>
              el.scrollIntoView({ block: 'center', behavior: 'instant' }),
            );
            await expect(target).toBeInViewport({ ratio: 0.99 });
            // Hit-test using the real shell, including its fixed navigation.
            await target.click({ trial: true, timeout: 4000 });
          }
          await shot(page, width, 'editar');
          await page.setViewportSize({ width, height });
          await panel.getByRole('button', { name: 'Cancelar', exact: true }).click();
          if (width < 768)
            await bottomAvailable(
              page,
              page.getByRole('link', { name: 'Ver acompanhamento', exact: true }),
            );
        } finally {
          await context.close();
        }
      }
      assert.equal(
        calls.some((s) => !s.startsWith('GET ')),
        false,
      );
    } finally {
      longLabels = false;
    }
  },
);

test(
  'linked bell entry opens the intended thread and preserves the previous queue',
  { timeout: 110000 },
  async () => {
    linkedNotice = true;
    try {
      for (const width of [1440, 390]) {
        demo.reset();
        calls = [];
        const context = await openSession(width, 'reduce');
        const page = await context.newPage();
        const link = (name) => page.getByRole('link', { name, exact: true });
        const button = (name) => page.getByRole('button', { name, exact: true });
        const file = page.getByRole('region', { name: 'Ficha do pedido' });
        const body = page.locator('#responder textarea');
        const guard = page.getByRole('dialog', { name: 'Sair desta página?' });
        const openNotice = async () => {
          await page.evaluate(() => window.scrollTo(0, 0));
          await button('Alertas').click();
          await expect(link('Abrir pedido')).toHaveAttribute(
            'href',
            new RegExp('id=bmw&conversa=' + visitId + '#history-title'),
          );
          await link('Abrir pedido').click();
        };
        try {
          await page.goto(origin + '/oportunidades?filtro=por-responder&q=In%C3%AAs&id=audi');
          await expect(file).toBeVisible({ timeout: 30000 });
          await expect(page.locator('[data-crm-feedback]').first()).toBeAttached({
            timeout: 30000,
          });
          await file.getByRole('link', { name: 'Responder', exact: true }).click();
          await body.fill('Rascunho do Audi');
          await openNotice();
          await expect(guard).toBeVisible();
          await button('Ficar na página').click();
          await expect(body).toHaveValue('Rascunho do Audi');
          await openNotice();
          await button('Sair sem guardar').click();
          await expect(page).toHaveURL(new RegExp('id=bmw&conversa=' + visitId));
          await expect(file.locator('.body').last()).toContainText('Sim, podem contar comigo.');
          await expect(file.getByText('Rascunho do Audi')).toHaveCount(0);
          await file.getByRole('link', { name: 'Responder', exact: true }).click();
          await expect(body).toHaveValue('');
          await expect(file.locator('[name=replyToEventId]')).toHaveValue('obrigada');
          await button('Fechar resposta').click();
          await link('Lista de pedidos').click();
          await expect(page.locator('.applied')).toContainText('Inês');
          const refine = button('Pesquisar e filtrar pedidos');
          if ((await refine.getAttribute('aria-expanded')) !== 'true') await refine.click();
          await expect(page.getByRole('searchbox', { name: 'Pesquisar pedidos' })).toHaveValue(
            'Inês',
          );
          await expect(page.locator('.applied')).toContainText('Por responder');
          await expect(page.locator('.refinements select[aria-label="Ver fila"]')).toHaveValue(
            'por-responder',
          );
          assert.equal(
            calls.some((s) => !s.startsWith('GET ')),
            false,
          );
        } finally {
          await context.close();
        }
      }
    } finally {
      linkedNotice = false;
    }
  },
);
