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
  const draftVehicles = drafts.filter(id => id !== active).length;
  return {
    alerts: { dueItems:[{id:'task-b',label:'Recolher declaração de venda',dueDate:'2026-11-27',overdue:true,status:'IN_PROGRESS',vehicle:'BMW 320d',assignee:'Ana'},{id:'task-c',label:'Preparar segunda chave',dueDate:new Date().toISOString(),overdue:false,status:'TODO',vehicle:'Renault Clio'}], reminderItems:[{id:'task-a',label:'Ligar ao cliente',reminderDate:new Date().toISOString(),assignee:'Ana',vehicle:'BMW 320d'}],stockItems:[{id:'v1',label:'BMW 320d',plate:'19-MZ-17',daysInStock:62},{id:'v2',label:'Fiat 500',daysInStock:51}],draftItems:[{id:'vehicle-a',label:'Renault Clio',updatedAt:'2026-11-26'}], stockAged: 2, stockAgingDays: 45, singleReminderId: sample ? "task-a" : null, singleDraftId: draftVehicles === 1 ? "vehicle-a" : null, tasksDueOrOverdue: sample ? 2 : 0, remindersToday: sample ? 1 : 0, draftVehicles },
    contacts: { unread: items.length, items },
    total: 2 + items.length + draftVehicles + (sample ? 3 : 0),
    recent: [...(removedActivity ? [removedActivity] : []), ...(sample ? ['Venda registada · BMW 320d', 'Entrega confirmada · Renault Clio', 'Viatura adicionada · Fiat 500', 'Outro evento'].map((message,i)=>({id:'ev'+i, type:'VEHICLE_ADDED', entityType:'vehicle',entityId:'v'+i,message,createdAt:new Date(Date.now()-(i+1)*60000).toISOString()})) : [])],
  };
};
before(async () => {
  await mkdir(path.join(crm, '.svelte-kit'), { recursive: true });
  const directory = await mkdtemp(path.join(crm, '.svelte-kit/notification-read-'));
  const write = (name, text) => writeFile(path.join(directory, name), text);
  await write('package.json', '{"type":"module"}');
  await write('paths.js', "export const base='/crm';");
  await write('app-stores.js', "import{writable}from'svelte/store';export const page=writable({url:new URL(location.href),data:JSON.parse(sessionStorage.getItem('fixture-notification-data')??'{}')});window.setNotificationPath=(path,data={})=>{sessionStorage.setItem('fixture-notification-data',JSON.stringify(data));history.replaceState({},'',path);page.set({url:new URL(path,location.origin),data});};");
  await write('session.js', 'export const sessionFetch=(...args)=>fetch(...args);');
  await write(
    'App.svelte',
    `<script>import Bell from '$lib/components/shell/NotificationBell.svelte';</script><main style="position:absolute;top:24px;right:24px"><Bell/></main>`,
  );
  await write('review.css', "@import '../../src/app.css';\n@source '../../src';");
  await write(
    'client.js',
    `import './review.css';import{mount}from'svelte';import App from './App.svelte';const original=setInterval;window.setInterval=(callback,delay,...args)=>{if(delay===60000)window.pollNotifications=callback;return original(callback,delay,...args);};document.documentElement.dataset.theme='dark';mount(App,{target:document.querySelector('#app')});`,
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
      events = events.filter(e => e.id !== id);
      deletions++;
      removedActivity = { id: 'deletion', type: 'CONTACT_NOTICE_REMOVED', entityType: 'contact', entityId: id, createdAt: new Date().toISOString(), actor: { id: 'demo', name: 'Colaborador de exemplo' }, message: 'Aviso de contacto eliminado para todos' };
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
  await page.getByRole('button', { name: 'Eliminar aviso de Ana para toda a equipa' }).waitFor();
}
const mark = (page) => page.getByRole('button', { name: 'Eliminar aviso de Ana para toda a equipa' });
const badge = (page) => page.getByRole('button', { name: 'Alertas', exact: true }).locator('span');

test('alerts show matching actions and the latest three activities on desktop and mobile', async () => {
  reset();
  sample = true;
  drafts = ['draft'];
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
      await open(page);
      const panel = page.getByRole('dialog', { name: 'Alertas' });
      await expect(panel.getByRole('link',{name:'Criar tarefa'})).toHaveAttribute('href','/crm/tarefas/nova?contacto='+'a'.repeat(64));
      for (const [name, link, href, section] of [
        ['Tarefas para hoje', 'Ver tarefas', '/crm/tarefas?attention=due', 'tarefas'],
        ['Lembretes de hoje', 'Ligar ao cliente', '/crm/tarefas/task-a/editar', 'lembretes'],
        ['Em stock há mais', 'Ver viaturas', '/crm/viaturas?agedStock=true', 'stock'],
        ['Viaturas em rascunho', 'Renault Clio', '/crm/viaturas/vehicle-a/editar', 'rascunhos'],
      ]) {
        await panel.getByRole('button', {name: new RegExp(name)}).click();
        await expect(panel.locator('.alert-row[aria-expanded=true]')).toHaveCount(1);
        await expect(panel.getByRole('link',{name:new RegExp('^' + link)})).toHaveAttribute('href',href);
        if (name === 'Tarefas para hoje') {
          const task = panel.getByRole('link', {name:/Recolher declaração de venda/});
          await expect(task).toHaveAttribute('href','/crm/tarefas/task-b/editar');
          await expect(task).toContainText('Em atraso');
          await expect(task).toContainText('BMW 320d');
          await expect(task).toContainText('Em curso');
        }
        await panel.screenshot({path:path.join(crm,`.svelte-kit/alertas-${section}-${width}.png`),animations:'disabled'});
        if (name === 'Em stock há mais') await expect(panel.getByRole('link',{name:/^BMW 320d/})).toContainText('62 dias');
        if (name === 'Lembretes de hoje') await expect(panel.getByRole('link',{name:/Ligar ao cliente/})).toContainText('Lembrar hoje');
        if (name === 'Viaturas em rascunho') await expect(panel.getByRole('link',{name:/^Renault Clio/})).toContainText('Editado a');
      }
      await panel.getByRole('button',{name:/Viaturas em rascunho/}).click();
      await expect(panel.locator('.alert-row[aria-expanded=true]')).toHaveCount(0);
      const closeButton = panel.getByRole('button', { name:'Fechar alertas' });
      await expect(closeButton).toHaveText('×');
      await expect(closeButton).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
      await expect(closeButton).toHaveCSS('border-top-width','0px');
      await expect(panel.locator('.pending-count')).toHaveCSS('text-transform','uppercase');
      await expect(panel.getByRole('region',{name:'Atividade recente'}).getByRole('listitem')).toHaveCount(3);
      await expect(panel.getByText('Ver dashboard completo')).toHaveCount(0);
      assert.equal(await panel.evaluate(el=>el.scrollWidth>el.clientWidth),false);
      await panel.screenshot({path:path.join(crm,'.svelte-kit/alertas-'+width+'.png'),animations:'disabled'});
      if (width === 1440) {
        const close = panel.getByRole('button', { name: 'Fechar alertas' });
        await close.hover();
        await expect(close).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
        await page.waitForTimeout(200);
        await panel.screenshot({path:path.join(crm,'.svelte-kit/alertas-fechar-hover.png'),animations:'disabled'});
      }
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button',{name:'Alertas',exact:true})).toBeFocused();
    } finally { await page.close(); }
  }
});
test('expanded contacts stay reachable inside a bounded panel at narrow and short sizes', async () => {
  reset();
  sample = true;
  events.push(...Array.from({ length: 9 }, (_, i) => ({
    ...event('b', 'Contacto ' + (i + 2)),
    id: 'contact:' + String(i + 1).padStart(64, '0'),
    draftKey: null,
  })));
  for (const [width, height] of [[1440, 900], [390, 700], [320, 568], [844, 390]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    try {
      await open(page);
      const panel = page.getByRole('dialog', { name: 'Alertas' });
      const header = panel.locator('header');
      const body = panel.locator('.alerts-body');
      const more = panel.getByRole('button', { name: 'Mostrar mais 7' });
      const fallback = panel.getByRole('listitem').filter({ has: page.getByText('Contacto 2', { exact: true }) }).getByRole('link', { name: 'Criar tarefa' });
      await expect(fallback).toHaveAttribute('href', '/crm/tarefas/nova?aviso=contact%3A' + '1'.padStart(64, '0'));
      await expect(more).toHaveCount(0);
      await expect(panel.getByRole('region', {name:'Contactos do site'}).getByRole('listitem')).toHaveCount(10);
      if (width === 390) await panel.screenshot({path:path.join(crm,'.svelte-kit/alertas-contactos-expandidos.png'),animations:'disabled'});
      await panel.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
      const headerTop = (await header.boundingBox()).y;
      const panelBox = await panel.boundingBox();
      assert.ok(panelBox.y >= 0 && panelBox.y + panelBox.height < height);
      assert.equal(await body.evaluate(el => el.scrollWidth > el.clientWidth), false);
      assert.equal(await body.evaluate(el => el.scrollHeight > el.clientHeight), true);
      await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
      await expect(panel.getByText('Viatura adicionada · Fiat 500')).toBeInViewport();
      if (width === 390) await panel.screenshot({path:path.join(crm,'.svelte-kit/alertas-seccoes-inferiores.png'),animations:'disabled'});
      assert.ok(Math.abs((await header.boundingBox()).y - headerTop) < 1);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: 'Alertas', exact: true })).toBeFocused();
    } finally { await page.close(); }
  }
});

test('active creation is excluded through polling and refresh; other drafts/contacts remain and stale responses cannot reapply old route context', async () => {
  reset();
  const active = 'c' + 'a'.repeat(24), other = 'c' + 'b'.repeat(24);
  drafts = [active, other];
  const context = await browser.newContext(), page = await context.newPage();
  try {
    await open(page);
    await expect(badge(page)).toHaveText('5');
    await page.evaluate(id => window.setNotificationPath('/crm/viaturas/nova?viatura=' + id, { vehicle: { id, status: 'DRAFT' } }), active);
    await expect(badge(page)).toHaveText('4');
    await expect(mark(page)).toHaveCount(1);
    await page.evaluate(() => window.pollNotifications());
    await expect(badge(page)).toHaveText('4');
    await page.reload();
    await page.getByRole('button', { name: 'Alertas', exact: true }).click();
    await expect(badge(page)).toHaveText('4');
    const waiting = new Promise(resolve => heldReady = resolve);
    holdNext = true;
    await page.evaluate(() => window.pollNotifications());
    await waiting;
    await page.evaluate(() => window.setNotificationPath('/crm/viaturas'));
    await expect(badge(page)).toHaveText('5');
    held();
    await expect(badge(page)).toHaveText('5');
    await expect(mark(page)).toHaveCount(1);
    // An arbitrary query ID without server-loaded vehicle context does not mute it.
    await page.evaluate(id => window.setNotificationPath('/crm/viaturas/nova?viatura=' + id), active);
    await expect(badge(page)).toHaveText('5');
  } finally { await context.close(); }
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
      await expect(badge(page)).toHaveText('3');
      failAfterRead = true;
      await mark(page).click();
      await expect(page.getByRole('status')).toContainText('Não foi possível atualizar');
      await expect(mark(page)).toHaveCount(0);
      await expect(badge(page)).toHaveText('2');
      assert.equal(deletions, 1);
      await page.getByRole('button', { name: 'Tentar novamente' }).click();
      await expect(page.getByRole('status')).toHaveCount(0);
      await page.evaluate(() => window.pollNotifications());
      await expect(mark(page)).toHaveCount(0);
      await page.reload();
      await page.getByRole('button', { name: 'Alertas', exact: true }).click();
      await expect(badge(page)).toHaveText('2');
      await expect(mark(page)).toHaveCount(0);
      await page.goto(origin + '/two');
      await page.getByRole('button', { name: 'Alertas', exact: true }).click();
      await expect(badge(page)).toHaveText('2');
      await expect(mark(page)).toHaveCount(0);
    } finally {
      await context.close();
    }
    const next = await browser.newContext({ extraHTTPHeaders: { 'x-fixture-user': 'alice' } }),
      fresh = await next.newPage();
    try {
      await fresh.goto(origin + '/one');
      await fresh.getByRole('button', { name: 'Alertas', exact: true }).click();
      await expect(badge(fresh)).toHaveText('2');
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
    await mark(page).click();
    await expect(page.getByRole('status')).toContainText('eliminar o aviso');
    await expect(mark(page)).toHaveCount(1);
    assert.equal(deletions, 0);
    const waiting = new Promise((resolve) => (heldReady = resolve));
    holdNext = true;
    await page.evaluate(() => window.pollNotifications());
    await waiting;
    await mark(page).click();
    await expect(mark(page)).toHaveCount(0);
    held();
    await expect(badge(page)).toHaveText('2');
    const activity = page.getByRole('region', { name: 'Atividade recente' });
    await expect(activity.getByText('Aviso de contacto eliminado para todos')).toBeVisible();
    await expect(activity.getByText('Colaborador de exemplo')).toBeVisible();
    await other.goto(origin + '/one');
    await other.getByRole('button',{name:'Alertas',exact:true}).click();
    await expect(badge(other)).toHaveText('2');
    await expect(mark(other)).toHaveCount(0);
    events.push(event('b', 'João'));
    await page.evaluate(() => window.pollNotifications());
    await page.getByRole('button', { name: 'Eliminar aviso de João para toda a equipa' }).waitFor();
    await expect(mark(page)).toHaveCount(0);
    await expect(badge(page)).toHaveText('3');
    await other.evaluate(() => window.pollNotifications());
    await expect(badge(other)).toHaveText('3');
  } finally {
    await alice.close();
    await bob.close();
  }
});
