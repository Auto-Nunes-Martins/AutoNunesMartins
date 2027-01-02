// Real notification components with isolated shared notices and sample activity.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as httpServer } from 'node:http';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium, expect } from '@playwright/test';

const crm = fileURLToPath(new URL('../', import.meta.url));
let server,
  vite,
  browser,
  origin,
  events = [],
  deletions = 0,
  failAfterRead = false,
  failGet = false,
  failPost = false,
  holdNext = false,
  held,
  heldReady;
let drafts = [];
const event = (letter, name) => ({
  id: 'contact:' + letter.repeat(64),
  name,
  subject: 'Pedido de visita',
  createdAt: '2026-11-01T10:00:00Z',
  draftKey: letter.repeat(64),
});
const reset = () => {
  events = [event('a', 'Ana')];
  drafts = [];
  sample = false;
  deletions = 0;
  removedActivity = null;
  failAfterRead = false;
  failGet = false;
  failPost = false;
  holdNext = false;
  held = undefined;
};
let sample = false;
let removedActivity = null;
const payload = (active) => {
  const items = events;
  const draftVehicles = drafts.filter((id) => id !== active).length;
  return {
    alerts: {
      dueItems: [
        {
          id: 'task-b',
          label: 'Recolher declaração de venda',
          dueDate: '2026-11-27',
          overdue: true,
          status: 'IN_PROGRESS',
          vehicle: 'BMW 320d',
          assignee: 'Ana',
        },
        {
          id: 'task-c',
          label: 'Preparar segunda chave',
          dueDate: new Date().toISOString(),
          overdue: false,
          status: 'TODO',
          vehicle: 'Renault Clio',
        },
      ],
      reminderItems: [
        {
          id: 'task-a',
          label: 'Ligar ao cliente',
          reminderDate: new Date().toISOString(),
          assignee: 'Ana',
          vehicle: 'BMW 320d',
        },
      ],
      stockItems: [
        { id: 'v1', label: 'BMW 320d', plate: '19-MZ-17', daysInStock: 62 },
        { id: 'v2', label: 'Fiat 500', daysInStock: 51 },
      ],
      draftItems: [{ id: 'vehicle-a', label: 'Renault Clio', updatedAt: '2026-11-26' }],
      stockAged: 2,
      stockAgingDays: 45,
      singleReminderId: sample ? 'task-a' : null,
      singleDraftId: draftVehicles === 1 ? 'vehicle-a' : null,
      tasksDueOrOverdue: sample ? 2 : 0,
      remindersToday: sample ? 1 : 0,
      draftVehicles,
    },
    contacts: { unread: items.length, items },
    total: 2 + items.length + draftVehicles + (sample ? 3 : 0),
    recent: [
      ...(removedActivity ? [removedActivity] : []),
      ...(sample
        ? [
            'Venda registada · BMW 320d',
            'Entrega confirmada · Renault Clio',
            'Viatura adicionada · Fiat 500',
            'Outro evento',
          ].map((message, i) => ({
            id: 'ev' + i,
            type: 'VEHICLE_ADDED',
            entityType: 'vehicle',
            entityId: 'v' + i,
            message,
            createdAt: new Date(Date.now() - (i + 1) * 60000).toISOString(),
          }))
        : []),
    ],
  };
};
before(async () => {
  await mkdir(path.join(crm, '.svelte-kit'), { recursive: true });
  const directory = await mkdtemp(path.join(crm, '.svelte-kit/notification-read-'));
  const write = (name, text) => writeFile(path.join(directory, name), text);
  await write('package.json', '{"type":"module"}');
  await write('paths.js', "export const base='/crm';");
  await write(
    'app-stores.js',
    "import{writable}from'svelte/store';export const page=writable({url:new URL(location.href),data:JSON.parse(sessionStorage.getItem('fixture-notification-data')??'{}')});window.setNotificationPath=(path,data={})=>{sessionStorage.setItem('fixture-notification-data',JSON.stringify(data));history.replaceState({},'',path);page.set({url:new URL(path,location.origin),data});};",
  );
  await write('session.js', 'export const sessionFetch=(...args)=>fetch(...args);');
  await write(
    'App.svelte',
    `<script>import Bell from '$lib/components/shell/NotificationBell.svelte';</script><main style="position:absolute;top:24px;right:24px"><Bell/></main>`,
  );
  await write('review.css', "@import '../../src/app.css';\n@source '../../src';");
  await write(
    'client.js',
    `import './review.css';import '../../test/fixtures/brand.ts';import{mount}from'svelte';import App from './App.svelte';const original=setInterval;window.setInterval=(callback,delay,...args)=>{if(delay===60000)window.pollNotifications=callback;return original(callback,delay,...args);};document.documentElement.dataset.theme='dark';mount(App,{target:document.querySelector('#app')});`,
  );
  server = httpServer(async (req, res) => {
    const url = new URL(req.url, 'http://fixture');
    const reply = (status, data) => {
      res.writeHead(status, {
        'content-type': 'application/json',
        'cache-control': 'private, no-store',
      });
      res.end(JSON.stringify(data));
    };
    if (url.pathname === '/crm/api/notifications') {
      if (failGet) {
        failGet = false;
        reply(503, { error: 'isolated refresh failure' });
        return;
      }
      const snapshot = payload(url.searchParams.get('activeCreationDraftId'));
      if (holdNext) {
        holdNext = false;
        held = () => reply(200, snapshot);
        heldReady?.();
        return;
      }
      reply(200, snapshot);
      return;
    }
    if (
      url.pathname.startsWith('/crm/api/notifications/contacts/') &&
      url.pathname.endsWith('/seen') &&
      req.method === 'POST'
    ) {
      const id = decodeURIComponent(url.pathname.split('/')[5]);
      events = events.filter((item) => item.id !== id);
      reply(200, { ok: true });
      return;
    }
    if (url.pathname.startsWith('/crm/api/notifications/contacts/') && req.method === 'DELETE') {
      if (failPost) {
        failPost = false;
        reply(503, { error: 'isolated write failure' });
        return;
      }
      const id = decodeURIComponent(url.pathname.split('/')[5]);
      if (!events.some((e) => e.id === id)) {
        reply(404, {});
        return;
      }
      events = events.filter((e) => e.id !== id);
      deletions++;
      removedActivity = {
        id: 'deletion',
        type: 'CONTACT_NOTICE_REMOVED',
        entityType: 'contact',
        entityId: id,
        createdAt: new Date().toISOString(),
        actor: { id: 'demo', name: 'Colaborador de exemplo' },
        message: 'Aviso de contacto eliminado para todos',
      };
      if (failAfterRead) {
        failAfterRead = false;
        failGet = true;
      }
      reply(200, { ok: true });
      return;
    }
    if (['/one', '/two', '/crm/viaturas/nova', '/crm/viaturas'].includes(url.pathname)) {
      const html = await vite.transformIndexHtml(
        '/',
        `<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="app"></div><script type="module" src="/client.js"></script></body></html>`,
      );
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(html);
      return;
    }
    vite.middlewares(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  vite = await createServer({
    configFile: false,
    root: directory,
    plugins: [tailwindcss(), svelte({ configFile: false })],
    resolve: {
      alias: [
        { find: '$lib/auth/session', replacement: path.join(directory, 'session.js') },
        { find: '$app/paths', replacement: path.join(directory, 'paths.js') },
        { find: '$app/stores', replacement: path.join(directory, 'app-stores.js') },
        { find: '$lib', replacement: path.join(crm, 'src/lib') },
      ],
    },
    server: { middlewareMode: true, hmr: { server }, fs: { allow: [path.resolve(crm, '../..')] } },
    logLevel: 'error',
  });
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
});
after(async () => {
  await browser?.close();
  await vite?.close();
  if (server)
    await new Promise((resolve) =>
      server.close(resolve),
    ); /* Keep fixtures; no automatic cleanup. */
});
async function open(page) {
  await page.goto(origin + '/one');
  await page.getByRole('button', { name: 'Alertas', exact: true }).click();
  await mark(page).waitFor();
}
const mark = (page) => page.getByRole('button', { name: 'Mais ações de Ana' });
async function removeNotice(page) {
  if ((await mark(page).getAttribute('aria-expanded')) !== 'true') await mark(page).click();
  await page.getByRole('button', { name: 'Eliminar aviso de Ana para toda a equipa' }).click();
  const dialog = page.getByRole('dialog', { name: 'Eliminar aviso para toda a equipa?' });
  await dialog.getByRole('button', { name: 'Eliminar aviso', exact: true }).click();
  await expect(dialog).toBeHidden();
}
const tab = (panel, title) => panel.getByRole('tab', { name: new RegExp('^' + title) });
const badge = (page) =>
  page.getByRole('button', { name: 'Alertas', exact: true }).locator('.signal-count');

test('alerts show matching actions and the latest three activities on desktop and mobile', async () => {
  reset();
  sample = true;
  drafts = ['draft'];
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
      await open(page);
      const panel = page.getByRole('dialog', { name: 'Alertas' });
      await expect(panel.getByRole('link', { name: 'Criar tarefa' })).toHaveAttribute(
        'href',
        '/crm/tarefas/nova?contacto=' + 'a'.repeat(64),
      );
      for (const [name, link, href, section] of [
        ['Tarefas para hoje', 'Ver tarefas', '/crm/tarefas?attention=due', 'tarefas'],
        ['Lembretes de hoje', 'Ligar ao cliente', '/crm/tarefas/task-a/editar', 'lembretes'],
        ['Em stock há mais', 'Ver viaturas', '/crm/viaturas?agedStock=true', 'stock'],
        ['Viaturas em rascunho', 'Renault Clio', '/crm/viaturas/vehicle-a', 'rascunhos'],
      ]) {
        const category = ['tarefas', 'lembretes'].includes(section) ? 'Tarefas' : 'Stock';
        await tab(panel, category).click();
        await expect(tab(panel, category)).toHaveAttribute('aria-selected', 'true');
        await expect(panel.getByRole('link', { name: new RegExp(link) })).toHaveAttribute(
          'href',
          href,
        );
        if (name === 'Tarefas para hoje') {
          const task = panel.getByRole('link', { name: /Recolher declaração de venda/ });
          await expect(task).toHaveAttribute('href', '/crm/tarefas/task-b/editar');
          await expect(task).toContainText('Em atraso');
          await expect(task).toContainText('BMW 320d');
          await expect(task).toContainText('Em curso');
        }
        await panel.screenshot({
          path: path.join(crm, `.svelte-kit/alertas-${section}-${width}.png`),
          animations: 'disabled',
        });
        if (name === 'Em stock há mais')
          await expect(panel.getByRole('link', { name: /^BMW 320d/ })).toContainText('62 dias');
        if (name === 'Lembretes de hoje')
          await expect(panel.getByRole('link', { name: /Ligar ao cliente/ })).toContainText(
            'Lembrete de hoje',
          );
        if (name === 'Viaturas em rascunho')
          await expect(panel.getByRole('link', { name: /^Renault Clio/ })).toContainText(
            'Editado a',
          );
      }
      await tab(panel, 'Atividade').click();
      const closeButton = panel.getByRole('button', { name: 'Fechar alertas' });
      await expect(closeButton.locator('svg')).toHaveCount(1);
      await expect(closeButton).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(closeButton).toHaveCSS('border-top-width', '0px');
      await expect(panel.locator('.pending-count')).toHaveCSS('text-transform', 'none');
      await expect(
        panel.getByRole('region', { name: 'Atividade recente' }).getByRole('listitem'),
      ).toHaveCount(3);
      await expect(panel.getByText('Ver dashboard completo')).toHaveCount(0);
      assert.equal(await panel.evaluate((el) => el.scrollWidth > el.clientWidth), false);
      await tab(panel, 'Pedidos').click();
      await panel.screenshot({
        path: path.join(crm, '.svelte-kit/alertas-' + width + '.png'),
        animations: 'disabled',
      });
      if (width === 1440) {
        const close = panel.getByRole('button', { name: 'Fechar alertas' });
        await close.hover();
        await expect(close).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await page.waitForTimeout(200);
        await panel.screenshot({
          path: path.join(crm, '.svelte-kit/alertas-fechar-hover.png'),
          animations: 'disabled',
        });
      }
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toBeFocused();
    } finally {
      await page.close();
    }
  }
});
test('inbox keeps contacts first, reveals actions without deleting and supports keyboard navigation', async () => {
  reset();
  sample = true;
  events.push(
    {
      ...event('b', 'Bruno Silva'),
      opportunityId: 'bruno',
      subject: 'Gostava de agendar uma visita ao stand para experimentar o BMW Série 3.',
    },
    event('c', 'Carla'),
  );
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await open(page);
    const panel = page.getByRole('dialog', { name: 'Alertas' });
    const contacts = panel.getByRole('region', { name: 'Contactos do site' });
    const message = contacts.getByRole('listitem').nth(1);
    await expect(tab(panel, 'Pedidos')).toHaveAttribute('aria-selected', 'true');
    await expect(message.getByRole('link')).toHaveAttribute('href', '/crm/oportunidades?id=bruno');
    await panel.screenshot({
      path: path.join(crm, '.svelte-kit/alertas-contacto.png'),
      animations: 'disabled',
    });
    const box = await message.boundingBox();
    const avatar = await message.locator('.initials').boundingBox();
    const letters = await message.locator('.initials .portrait').boundingBox();
    assert.ok(Math.abs(letters.y + letters.height / 2 - (avatar.y + avatar.height / 2)) <= 1);
    const subject = await message.locator('p').boundingBox();
    const x = box.x + box.width * 0.8,
      y = box.y + 24;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 100, y, { steps: 6 });
    const more = message.getByRole('button', { name: 'Mais ações de Bruno Silva' });
    const offset = () =>
      message
        .locator('.swipe-front')
        .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
    assert.ok((await offset()) < -80 && (await offset()) >= -100);
    // Reverse direction before releasing. Neither action should fire.
    await page.mouse.move(x - 9, y, { steps: 6 });
    await page.mouse.up();
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(offset).toBe(0);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 100, y, { steps: 6 });
    await page.mouse.up();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    assert.equal(deletions, 0);
    assert.equal(events.length, 3);
    await expect(message.getByText('Bruno Silva')).toBeInViewport({ ratio: 1 });
    await panel.screenshot({
      path: path.join(crm, '.svelte-kit/alertas-aberto.png'),
      animations: 'disabled',
    });
    await expect(message.locator('p')).toBeInViewport({ ratio: 1 });
    assert.equal((await message.locator('p').boundingBox()).height, subject.height);
    await more.press('Tab');
    await expect(message.getByRole('button', { name: /Eliminar aviso/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(more).toBeFocused();
    await expect(panel).toBeVisible();
    await message.evaluate((row) => {
      const animate = row.animate.bind(row);
      row.animate = function (frames, options) {
        if (row.dataset.done === 'seen') window.seenFeedback = frames.at(-1).opacity;
        return animate(frames, options);
      };
    });
    await message.getByRole('button', { name: /como visto/ }).click();
    await expect(message).toContainText('Carla');
    assert.equal(await page.evaluate(() => window.seenFeedback), 0);
    await expect(message.getByRole('link')).toBeFocused();
    assert.equal(events.length, 2);
    assert.equal(deletions, 0);
    await tab(panel, 'Pedidos').press('ArrowRight');
    await expect(tab(panel, 'Tarefas')).toBeFocused();
    await expect(panel.getByRole('link', { name: /Recolher declaração/ })).toBeVisible();
    events.unshift(event('d', 'Duarte'));
    await page.evaluate(() => window.pollNotifications());
    await expect(tab(panel, 'Pedidos')).toContainText('3');
    await expect(tab(panel, 'Tarefas')).toHaveAttribute('aria-selected', 'true');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.press('Home');
    await expect(tab(panel, 'Pedidos')).toBeFocused();
    await expect(contacts.getByRole('listitem').first()).toContainText('Duarte');
    assert.equal(await panel.locator('.inbox-view').evaluate((el) => el.getAnimations().length), 0);
  } finally {
    await page.close();
  }
});

test('a swipe reveals the shared removal action without submitting it or blocking tab changes', async () => {
  reset();
  events[0].opportunityId = 'ana';
  sample = true;
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    await open(page);
    const panel = page.getByRole('dialog', { name: 'Alertas' });
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
    await expect(panel).toHaveCSS('opacity', '1');
    const row = panel.getByRole('region', { name: 'Contactos do site' }).getByRole('listitem');
    const box = await row.boundingBox();
    const session = await page.context().newCDPSession(page);
    const swipe = async (x1, x2) => {
      const y = box.y + 22;
      for (let step = 0; step <= 8; step++) {
        await session.send('Input.dispatchTouchEvent', {
          type: step ? 'touchMove' : 'touchStart',
          touchPoints: [{ x: x1 + ((x2 - x1) * step) / 8, y }],
        });
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await swipe(250, 90);
    await expect(mark(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(row.getByText('Ana', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(row.getByRole('button', { name: /Eliminar aviso/ })).toBeInViewport();
    await panel.screenshot({
      path: path.join(crm, '.svelte-kit/alertas-gesto.png'),
      animations: 'disabled',
    });
    await expect(row.getByRole('link', { name: 'Abrir pedido' })).toBeInViewport({ ratio: 1 });
    // Starting over the exposed button should still allow closing it safely.
    await swipe(213, 302);
    await expect(mark(page)).toHaveAttribute('aria-expanded', 'false');
    await expect
      .poll(() =>
        row
          .locator('.swipe-front')
          .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41),
      )
      .toBe(0);
    await tab(panel, 'Stock').tap();
    await expect(panel.getByRole('link', { name: /BMW 320d/ })).toBeVisible();
    assert.equal(deletions, 0);
    assert.equal(events.length, 1);
  } finally {
    await page.close();
  }
});

test('all contacts stay reachable inside a bounded panel at narrow and short sizes', async () => {
  reset();
  sample = true;
  events.push(
    ...Array.from({ length: 9 }, (_, i) => ({
      ...event('b', 'Contacto ' + (i + 2)),
      id: 'contact:' + String(i + 1).padStart(64, '0'),
      draftKey: null,
    })),
  );
  for (const [width, height] of [
    [1440, 900],
    [390, 700],
    [320, 568],
    [844, 390],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    try {
      await open(page);
      const panel = page.getByRole('dialog', { name: 'Alertas' });
      const header = panel.locator('header');
      const body = panel.locator('.alerts-body');
      const more = panel.getByRole('button', { name: 'Mostrar mais 7' });
      const fallback = panel
        .getByRole('listitem')
        .filter({ has: page.getByText('Contacto 2', { exact: true }) })
        .getByRole('link', { name: 'Criar tarefa' });
      await expect(fallback).toHaveAttribute(
        'href',
        '/crm/tarefas/nova?aviso=contact%3A' + '1'.padStart(64, '0'),
      );
      await expect(more).toHaveCount(0);
      await expect(
        panel.getByRole('region', { name: 'Contactos do site' }).getByRole('listitem'),
      ).toHaveCount(10);
      if (width === 390)
        await panel.screenshot({
          path: path.join(crm, '.svelte-kit/alertas-contactos-expandidos.png'),
          animations: 'disabled',
        });
      await panel.evaluate((el) =>
        Promise.all(el.getAnimations().map((animation) => animation.finished)),
      );
      const headerTop = (await header.boundingBox()).y;
      const panelBox = await panel.boundingBox();
      assert.ok(panelBox.y >= 0 && panelBox.y + panelBox.height < height);
      assert.equal(await body.evaluate((el) => el.scrollWidth > el.clientWidth), false);
      assert.equal(await body.evaluate((el) => el.scrollHeight > el.clientHeight), true);
      await body.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect(panel.getByText('Contacto 10', { exact: true })).toBeInViewport();
      if (width === 390)
        await panel.screenshot({
          path: path.join(crm, '.svelte-kit/alertas-seccoes-inferiores.png'),
          animations: 'disabled',
        });
      assert.ok(Math.abs((await header.boundingBox()).y - headerTop) < 1);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toBeFocused();
    } finally {
      await page.close();
    }
  }
});

test('active creation is excluded through polling and refresh; other drafts/contacts remain and stale responses cannot reapply old route context', async () => {
  reset();
  const active = 'c' + 'a'.repeat(24),
    other = 'c' + 'b'.repeat(24);
  drafts = [active, other];
  const context = await browser.newContext(),
    page = await context.newPage();
  try {
    await open(page);
    await expect(tab(page, 'Stock')).toContainText('4');
    await expect(badge(page)).toHaveText('1');
    await page.evaluate(
      (id) =>
        window.setNotificationPath('/crm/viaturas/nova?viatura=' + id, {
          vehicle: { id, status: 'DRAFT' },
        }),
      active,
    );
    await expect(tab(page, 'Stock')).toContainText('3');
    await expect(badge(page)).toHaveText('1');
    await expect(mark(page)).toHaveCount(1);
    await page.evaluate(() => window.pollNotifications());
    await expect(tab(page, 'Stock')).toContainText('3');
    await expect(badge(page)).toHaveText('1');
    await page.reload();
    await page.getByRole('button', { name: 'Alertas', exact: true }).click();
    await expect(tab(page, 'Stock')).toContainText('3');
    await expect(badge(page)).toHaveText('1');
    const waiting = new Promise((resolve) => (heldReady = resolve));
    holdNext = true;
    await page.evaluate(() => window.pollNotifications());
    await waiting;
    await page.evaluate(() => window.setNotificationPath('/crm/viaturas'));
    await expect(tab(page, 'Stock')).toContainText('4');
    await expect(badge(page)).toHaveText('1');
    held();
    await expect(tab(page, 'Stock')).toContainText('4');
    await expect(badge(page)).toHaveText('1');
    await expect(mark(page)).toHaveCount(1);
    // An arbitrary query ID without server-loaded vehicle context does not mute it.
    await page.evaluate(
      (id) => window.setNotificationPath('/crm/viaturas/nova?viatura=' + id),
      active,
    );
    await expect(tab(page, 'Stock')).toContainText('4');
    await expect(badge(page)).toHaveText('1');
  } finally {
    await context.close();
  }
});

for (const width of [1440, 390])
  test(`removed notice stays hidden when refresh fails and across reload/navigation/new session at ${width}px`, async () => {
    reset();
    const context = await browser.newContext({
        viewport: { width, height: 900 },
        extraHTTPHeaders: { 'x-fixture-user': 'alice' },
      }),
      page = await context.newPage();
    try {
      await open(page);
      await expect(badge(page)).toHaveText('1');
      failAfterRead = true;
      await removeNotice(page);
      await expect(page.getByRole('status')).toContainText('Não foi possível atualizar');
      await expect(mark(page)).toHaveCount(0);
      await expect(badge(page)).toHaveCount(0);
      await expect(tab(page, 'Stock')).toContainText('2');
      assert.equal(deletions, 1);
      await page.getByRole('button', { name: 'Tentar novamente' }).click();
      await expect(page.getByRole('status')).toHaveText('Sem avisos de pedidos por ver');
      await page.evaluate(() => window.pollNotifications());
      await expect(mark(page)).toHaveCount(0);
      await page.reload();
      await page.getByRole('button', { name: 'Alertas', exact: true }).click();
      await expect(badge(page)).toHaveCount(0);
      await expect(tab(page, 'Stock')).toContainText('2');
      await expect(mark(page)).toHaveCount(0);
      await page.goto(origin + '/two');
      await page.getByRole('button', { name: 'Alertas', exact: true }).click();
      await expect(badge(page)).toHaveCount(0);
      await expect(tab(page, 'Stock')).toContainText('2');
      await expect(mark(page)).toHaveCount(0);
    } finally {
      await context.close();
    }
    const next = await browser.newContext({ extraHTTPHeaders: { 'x-fixture-user': 'alice' } }),
      fresh = await next.newPage();
    try {
      await fresh.goto(origin + '/one');
      await fresh.getByRole('button', { name: 'Alertas', exact: true }).click();
      await expect(badge(fresh)).toHaveCount(0);
      await expect(tab(fresh, 'Stock')).toContainText('2');
      await expect(mark(fresh)).toHaveCount(0);
    } finally {
      await next.close();
    }
  });

test('failed removal preserves the notice; stale polling cannot resurrect a removed notice; new events reach all users', async () => {
  reset();
  const alice = await browser.newContext({ extraHTTPHeaders: { 'x-fixture-user': 'alice' } }),
    bob = await browser.newContext({ extraHTTPHeaders: { 'x-fixture-user': 'bob' } }),
    page = await alice.newPage(),
    other = await bob.newPage();
  try {
    await open(page);
    failPost = true;
    await removeNotice(page);
    await expect(page.getByRole('status')).toContainText('eliminar o aviso');
    await expect(mark(page)).toHaveCount(1);
    assert.equal(deletions, 0);
    const waiting = new Promise((resolve) => (heldReady = resolve));
    holdNext = true;
    await page.evaluate(() => window.pollNotifications());
    await waiting;
    await removeNotice(page);
    await expect(mark(page)).toHaveCount(0);
    held();
    await expect(badge(page)).toHaveCount(0);
    await expect(tab(page, 'Stock')).toContainText('2');
    await tab(page, 'Atividade').click();
    const activity = page.getByRole('region', { name: 'Atividade recente' });
    await expect(activity.getByText('Aviso de contacto eliminado para todos')).toBeVisible();
    await expect(activity.getByText('Colaborador de exemplo')).toBeVisible();
    await other.goto(origin + '/one');
    await other.getByRole('button', { name: 'Alertas', exact: true }).click();
    await expect(badge(other)).toHaveCount(0);
    await expect(tab(other, 'Stock')).toContainText('2');
    await expect(mark(other)).toHaveCount(0);
    events.push(event('b', 'João'));
    await page.evaluate(() => window.pollNotifications());
    await tab(page, 'Pedidos').click();
    await page.getByRole('button', { name: 'Mais ações de João' }).waitFor();
    await expect(mark(page)).toHaveCount(0);
    await expect(badge(page)).toHaveText('1');
    await other.evaluate(() => window.pollNotifications());
    await expect(badge(other)).toHaveText('1');
  } finally {
    await alice.close();
    await bob.close();
  }
});
