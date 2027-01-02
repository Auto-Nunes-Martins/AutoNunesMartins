// Real wizard/form/guard/delete components, isolated HTTP and IndexedDB fixtures only.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as httpServer } from 'node:http';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium, expect } from '@playwright/test';

const crm = fileURLToPath(new URL('../', import.meta.url));
const id = 'c000000000000000000000001';
const vehicle = {
  id,
  brand: 'BMW',
  model: 'One',
  year: 2020,
  fuel: 'DIESEL',
  mileage: 10000,
  vin: 'WBA12345678912345',
  licensePlate: 'AA-00-AA',
  purchasePrice: '10000',
  salePrice: '19000',
  status: 'DRAFT',
  acquisitionDate: '2026-01-01',
  description: 'Notas internas',
  pendingDocFlags: { financing: false, imt: false, registration: false, docs: false },
  sale: null,
  soldDate: null,
  updatedAt: '2026-10-28T00:00:00.000Z',
  photos: [],
  webPublished: false,
  publicSlug: null,
  publicPrice: null,
  publicDescription: 'Descrição pública.',
  publicTransmission: null,
  publicSpecifications: null,
};
let directory, vite, server, browser, origin, deletes, failDelete, holdSave, releaseSave;
before(async () => {
  await mkdir(path.join(crm, '.svelte-kit'), { recursive: true });
  directory = await mkdtemp(path.join(crm, '.svelte-kit/draft-lifecycle-'));
  console.log('LOCAL RECOVERY CAPTURES ' + directory);
  const write = (name, value) => writeFile(path.join(directory, name), value);
  await write('package.json', '{"type":"module"}');
  await write('styles.css', '@import "../../src/app.css";\n@source "../../src";');
  await write('paths.js', "export const base='';");
  await write('public.js', "export const PUBLIC_WEBSITE_URL='http://website.fixture';");
  await write(
    'session.js',
    'export const sessionFetch=(...args)=>fetch(...args);export const isSessionNavigationDeferred=()=>false;',
  );
  await write(
    'stores.js',
    "import{writable}from'svelte/store';export const page=writable({url:new URL(location.href),data:{vehicle:window.fixtureVehicle}});",
  );
  await write(
    'navigation.js',
    `import{onDestroy}from'svelte';import{page}from'./stores.js';const guards=new Set();export function beforeNavigate(fn){guards.add(fn);onDestroy(()=>guards.delete(fn));}export const afterNavigate=()=>{};export async function goto(href){let cancelled=false;const to=new URL(href,location.origin);for(const guard of guards)guard({to:{url:to},from:{url:new URL(location.href)},willUnload:false,cancel(){cancelled=true;}});if(cancelled)return;history.pushState({},'',to);window.reviewDestination=to.pathname;page.set({url:to,data:{vehicle:window.fixtureVehicle}});}export const invalidateAll=async()=>window.dispatchEvent(new Event('fixture-refresh'));`,
  );
  await write(
    'enhance.js',
    `import{goto}from'./navigation.js';export function enhance(form,callback){const submit=async event=>{event.preventDefault();let cancelled=false;const handler=await callback({formElement:form,formData:new FormData(form),cancel(){cancelled=true;}});if(cancelled)return;const res=await fetch('/fixture/create',{method:'POST'});const result=await res.json();await handler?.({result,update:async()=>{if(result.type==='redirect')await goto(result.location);}});};form.addEventListener('submit',submit);return{destroy(){form.removeEventListener('submit',submit);}};}`,
  );
  await write(
    'App.svelte',
    `<script>
    import {page} from '$app/stores';import {goto} from '$app/navigation';
    import Wizard from '$lib/components/vehicle/VehicleCreationWizard.svelte';
    import NewForm from '$lib/components/vehicle/NewVehicleDraftForm.svelte';import NewPage from '$newpage';import Confirm from '$lib/components/common/ConfirmDialog.svelte';
    import Guard from '$lib/components/common/UnsavedChangesGuard.svelte';
    import DraftDelete from '$lib/components/vehicle/DraftDeleteButton.svelte';
    import {draftStorage} from '$lib/forms/automaticDraft';import {rememberCreatedDraft} from '$lib/components/vehicle/creationLifecycle';
    import {Toaster} from 'svelte-sonner';
    const params=new URLSearchParams(location.search);if(params.has('created'))rememberCreatedDraft('fixture', '/viaturas/nova?viatura='+window.fixtureVehicle.id);
    window.fixtureDraftStorage=draftStorage;let neutralOpen=$state(false);const realRemove=draftStorage.remove;draftStorage.remove=(...args)=>window.failDraftRemove?Promise.reject(Error('Fixture remove failure')):realRemove(...args);const realWrite=draftStorage.write;draftStorage.write=(...args)=>window.failDraftWrite?Promise.reject(Error('Fixture storage failure')):realWrite(...args);
  </script>
  <Guard/><main style="max-width:1000px;margin:auto;padding:20px">
    <button onclick={()=>goto('/viaturas')}>Ir para a lista</button>
    {#if $page.url.pathname === '/viaturas'}<h1>Lista de viaturas</h1><DraftDelete id={window.fixtureVehicle.id} label="BMW One"/>
    {:else if !$page.url.searchParams.has('viatura')}<NewPage data={{access:{editCatalog:true,createVehicle:true},draftOwner:'fixture',vehicle:null,signedPhotos:[],intendedStatus:'AVAILABLE'}}/>
    {:else}<Wizard vehicle={window.fixtureVehicle} photos={[]} draftOwner="fixture"/>{/if}
  <button onclick={()=>neutralOpen=true}>Diálogo neutro de teste</button><Confirm bind:open={neutralOpen} title="Continuar operação?" message="Dados fictícios de teste." onconfirm={()=>neutralOpen=false}/></main><Toaster/>`,
  );
  await write(
    'client.js',
    "import '$fixture/styles';import '../../test/fixtures/brand.ts';import{mount}from'svelte';import App from './App.svelte';mount(App,{target:document.querySelector('#app')});window.reviewReady=true;",
  );
  server = httpServer(async (req, res) => {
    const url = new URL(req.url, 'http://fixture');
    const json = (code, value) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    if (url.pathname === '/fixture/create')
      return json(200, { type: 'redirect', status: 303, location: '/viaturas/nova?viatura=' + id });
    if (url.pathname === `/viaturas/${id}/discard` && req.method === 'DELETE') {
      deletes.push(req.headers['x-expected-updated-at']);
      return failDelete
        ? json(failDelete, {
            error:
              failDelete === 409
                ? 'Esta ficha já não é um rascunho.'
                : 'Falha temporária. Os dados foram mantidos.',
          })
        : json(200, { ok: true });
    }
    if (url.pathname === `/viaturas/${id}/editar/save`) {
      if (req.method === 'GET') return json(200, { vehicle, signedPhotos: [] });
      if (holdSave) {
        releaseSave = () => {
          if (!res.writableEnded) json(400, { error: 'Falha isolada de gravação.' });
        };
        return;
      }
      return json(400, { error: 'Falha isolada de gravação.' });
    }
    if (url.pathname === '/viaturas/nova' || url.pathname === '/viaturas') {
      const html = await vite.transformIndexHtml(
        '/',
        `<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>window.fixtureVehicle=${JSON.stringify(vehicle)}</script><div id="app"></div><script type="module" src="/client.js"></script></body></html>`,
      );
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(html);
      return;
    }
    vite.middlewares(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  vite = await createServer({
    configFile: false,
    root: directory,
    plugins: [tailwindcss(), svelte({ configFile: false })],
    resolve: {
      alias: [
        {
          find: '$newpage',
          replacement: path.join(crm, 'src/routes/(app)/viaturas/nova/+page.svelte'),
        },
        { find: '$fixture/styles', replacement: path.join(directory, 'styles.css') },
        { find: '$lib/auth/session', replacement: path.join(directory, 'session.js') },
        { find: '$lib/auth/enhance', replacement: path.join(directory, 'enhance.js') },
        { find: '$app/navigation', replacement: path.join(directory, 'navigation.js') },
        { find: '$app/stores', replacement: path.join(directory, 'stores.js') },
        { find: '$app/paths', replacement: path.join(directory, 'paths.js') },
        { find: '$env/static/public', replacement: path.join(directory, 'public.js') },
        { find: '$lib', replacement: path.join(crm, 'src/lib') },
      ],
    },
    server: {
      middlewareMode: true,
      hmr: { server, host: '127.0.0.1' },
      fs: {
        allow: [
          path.resolve(crm, '../..'),
          await realpath(path.resolve(crm, '../../node_modules')),
        ],
      },
    },
    optimizeDeps: { entries: ['client.js'], include: ['heic-to/next'] },
    logLevel: 'error',
  });
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
});
after(async () => {
  await browser?.close();
  await vite?.close();
  if (server)
    await new Promise((resolve) => server.close(resolve)); /* Keep isolated fixtures; no cleanup. */
});

async function openFixture(width = 1366, theme = 'dark', motion = 'no-preference') {
  deletes = [];
  const context = await browser.newContext({
    viewport: { width, height: 800 },
    reducedMotion: motion,
  });
  await context.addInitScript((t) => {
    const apply = () => {
      if (document.documentElement) document.documentElement.dataset.theme = t;
    };
    apply();
    document.addEventListener('DOMContentLoaded', apply, { once: true });
  }, theme);
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(origin + '/viaturas/nova');
  await page.locator('input[name=model]').waitFor();
  await page.waitForFunction(() => !document.querySelector('[aria-busy=true]'));
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
  return { context, page, errors };
}
async function restore(page) {
  await page.getByRole('button', { name: /Características, documentos e notas/ }).click();
  await page.locator('input[name=purchasePrice]').fill('12345');
  await page.locator('input[name=salePrice]').fill('18000');
  await page.locator('input[name=licensePlate]').fill('AA-11-AA');
  await page.locator('input[name=year]').fill('2020');
  await page.locator('select[name=fuel]').selectOption('DIESEL');
  await page.locator('input[name=mileage]').fill('0');
  await page.locator('textarea[name=description]').fill('Notas locais fictícias');
  await page.locator('select[name=publicTransmission]').selectOption('MANUAL');
  await page.locator('input[name=version]').fill('Versão de teste');
  await page.locator('input[name="pendingDocFlags.docs"]').check();
  await page.locator('input[name=model]').fill('Dados recuperados de demonstração');
  await expect(page.locator('.draft-status')).toContainText('Dados guardados');
  await page.reload();
  await expect(page.getByRole('complementary', { name: 'Dados locais recuperados' })).toBeVisible();
}
async function recordDialog(button) {
  return await button.evaluate(async (button) => {
    const result = [];
    button.focus({ preventScroll: true });
    button.click();
    const end = performance.now() + 500;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      const d = document.querySelector('dialog[open]');
      if (!d) continue;
      const r = d.getBoundingClientRect();
      const sample = (selector) => {
        const el = d.querySelector(selector);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { x: b.x - r.x, y: b.y - r.y, w: b.width, h: b.height };
      };
      result.push({
        at: performance.now(),
        dialog: { x: r.x, y: r.y, w: r.width, h: r.height, opacity: getComputedStyle(d).opacity },
        icon: sample('.dialog-icon'),
        triangle: sample('.dialog-icon svg'),
        close: sample('.dialog-dismiss'),
        x: sample('.dialog-dismiss svg'),
      });
    }
    return result;
  });
}
const spread = (frames, selector, axis) => {
  const values = frames.map((f) => f[selector]?.[axis]).filter((x) => x != null);
  return Math.max(...values) - Math.min(...values);
};
test(
  'dialog glyphs stay stable relative to the dialog while fade and slide continue',
  { timeout: 120000 },
  async () => {
    for (const [width, theme, motion] of [
      [1366, 'dark', 'no-preference'],
      [390, 'dark', 'no-preference'],
      [1366, 'light', 'reduce'],
      [390, 'light', 'reduce'],
    ]) {
      const { context, page, errors } = await openFixture(width, theme, motion);
      try {
        const opener = page.getByRole('button', { name: 'Cancelar criação', exact: true });
        await opener.scrollIntoViewIfNeeded();
        const frames = await recordDialog(opener);
        assert.ok(frames.length > 4);
        for (const selector of ['icon', 'triangle', 'close', 'x'])
          for (const axis of ['x', 'y', 'w', 'h'])
            assert.ok(spread(frames, selector, axis) < 0.05, selector + ' ' + axis + ' drift');
        if (motion !== 'reduce') {
          assert.ok(spread(frames, 'dialog', 'y') > 1);
          assert.ok(frames.some((f) => Number(f.dialog.opacity) < 0.99));
        }
        await page.keyboard.press('Escape');
        await expect(
          page.getByRole('dialog', { name: 'Cancelar criação?', exact: true }),
        ).toBeHidden();
        assert.equal(await opener.evaluate((n) => n === document.activeElement), true);
        const neutral = await recordDialog(
          page.getByRole('button', { name: 'Diálogo neutro de teste', exact: true }),
        );
        for (const axis of ['x', 'y', 'w', 'h']) assert.ok(spread(neutral, 'x', axis) < 0.05);
        await page.keyboard.press('Escape');
        assert.deepEqual(errors, []);
        console.log(
          JSON.stringify({
            width,
            theme,
            motion,
            maxTriangleWidthDrift: spread(frames, 'triangle', 'w'),
            maxXWidthDrift: spread(frames, 'x', 'w'),
            dialogSlide: spread(frames, 'dialog', 'y'),
          }),
        );
      } finally {
        await context.close();
      }
    }
  },
);
test(
  'local recovery banner always confirms discard and protects newer changes',
  { timeout: 120000 },
  async () => {
    for (const [width, theme] of [
      [1366, 'dark'],
      [390, 'light'],
    ]) {
      const { context, page, errors } = await openFixture(width, theme);
      try {
        const banner = page.getByRole('complementary', { name: 'Dados locais recuperados' });
        await expect(banner).toHaveCount(0);
        assert.equal(await page.locator('input[name=model]').inputValue(), '');
        const today = await page.locator('input[name=acquisitionDate]').inputValue();
        assert.ok(today);
        await restore(page);
        const geometry = await page.evaluate(() => ({
          title: document.querySelector('h1').getBoundingClientRect().bottom,
          banner: document.querySelector('.recovered-draft').getBoundingClientRect().toJSON(),
          fields: document.querySelector('input[name=purchasePrice]').getBoundingClientRect().top,
        }));
        assert.ok(
          geometry.banner.top >= geometry.title && geometry.banner.bottom <= geometry.fields,
        );
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.screenshot({
          path: path.join(directory, theme + '-' + width + '-recovered.png'),
        });
        await page.getByRole('button', { name: 'Cancelar criação', exact: true }).click();
        await page.getByRole('button', { name: 'Continuar a editar', exact: true }).click();
        await expect(page.locator('input[name=model]')).toHaveValue(
          'Dados recuperados de demonstração',
        );
        await expect(banner).toBeVisible();
        const key = await page.locator('input[name=creationRequestKey]').inputValue();
        await banner.getByRole('button', { name: 'Descartar', exact: true }).focus();
        await page.keyboard.press('Enter');
        const resetDialog = page.getByRole('dialog', {
          name: 'Descartar os dados recuperados?',
          exact: true,
        });
        await expect(resetDialog).toBeVisible();
        await expect(page.locator('input[name=model]')).toHaveValue(
          'Dados recuperados de demonstração',
        );
        await resetDialog.getByRole('button', { name: 'Continuar a editar', exact: true }).click();
        await expect(banner.getByRole('button', { name: 'Descartar', exact: true })).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(resetDialog).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(banner.getByRole('button', { name: 'Descartar', exact: true })).toBeFocused();
        await expect(page.locator('input[name=model]')).toHaveValue(
          'Dados recuperados de demonstração',
        );
        await page.keyboard.press('Enter');
        await expect(resetDialog).toBeVisible();
        await page.screenshot({
          path: path.join(directory, theme + '-' + width + '-discard-confirmation.png'),
        });
        await resetDialog.getByRole('button', { name: 'Descartar', exact: true }).click();
        await expect(banner).toHaveCount(0);
        await expect(page.locator('input[name=model]')).toHaveValue('');
        await expect(page.locator('dialog[open]')).toHaveCount(0);
        assert.notEqual(await page.locator('input[name=creationRequestKey]').inputValue(), key);
        assert.equal(new URL(page.url()).pathname, '/viaturas/nova');
        assert.equal(await page.locator('input[name=acquisitionDate]').inputValue(), today);
        assert.equal(await page.locator('select[name=status]').inputValue(), 'AVAILABLE');
        for (const name of [
          'purchasePrice',
          'salePrice',
          'licensePlate',
          'year',
          'mileage',
          'version',
        ])
          await expect(page.locator('input[name=' + name + ']')).toHaveValue('');
        await expect(page.locator('textarea[name=description]')).toHaveValue('');
        await expect(page.locator('select[name=fuel]')).toHaveValue('');
        await expect(page.locator('select[name=publicTransmission]')).toHaveValue('');
        await expect(page.locator('input[name="pendingDocFlags.docs"]')).not.toBeChecked();
        assert.equal(
          await page.evaluate(() => document.activeElement?.getAttribute('name')),
          'purchasePrice',
        );
        assert.equal(
          await page.evaluate(() => window.fixtureDraftStorage.read('vehicle:fixture:new')),
          undefined,
        );
        await page.reload();
        await expect(page.locator('input[name=model]')).toHaveValue('');
        await expect(banner).toHaveCount(0);
        await page.locator('input[name=model]').fill('Dados novos');
        await expect(page.locator('.draft-status')).toContainText('Dados guardados');
        await page.reload();
        await expect(banner).toBeVisible();
        await expect(page.locator('input[name=model]')).toHaveValue('Dados novos');
        await page.locator('input[name=model]').fill('Alteração depois de recuperar');
        await banner.getByRole('button', { name: 'Descartar', exact: true }).click();
        const confirm = page.getByRole('dialog', {
          name: 'Descartar os dados recuperados?',
          exact: true,
        });
        await expect(confirm).toBeVisible();
        await expect(confirm).toContainText('novas alterações');
        await page.keyboard.press('Escape');
        await expect(page.locator('input[name=model]')).toHaveValue(
          'Alteração depois de recuperar',
        );
        await expect(banner).toBeVisible();
        await banner.getByRole('button', { name: 'Descartar', exact: true }).click();
        await confirm.getByRole('button', { name: 'Descartar', exact: true }).click();
        await expect(banner).toHaveCount(0);
        await expect(page.locator('input[name=model]')).toHaveValue('');
        await page.waitForTimeout(500); // A cancelled autosave must not resurrect the old record.
        await page.reload();
        await expect(page.locator('input[name=model]')).toHaveValue('');
        await expect(banner).toHaveCount(0);
        assert.equal(deletes.length, 0);
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    }
  },
);
test(
  'uncertain creation and local removal failure retain the recovery record',
  { timeout: 90000 },
  async () => {
    const { context, page, errors } = await openFixture(390, 'dark');
    try {
      await restore(page);
      await page.evaluate(async () => {
        const old = await window.fixtureDraftStorage.read('vehicle:fixture:new');
        old.creationAttempted = 'true';
        await window.fixtureDraftStorage.write('vehicle:fixture:new', old);
      });
      await page.route('**/creation-status?*', (route) =>
        route.fulfill({ status: 503, json: { error: 'Indisponível' } }),
      );
      await page.reload();
      const banner = page.getByRole('complementary', { name: 'Dados locais recuperados' });
      await expect(banner.getByRole('button', { name: 'Descartar', exact: true })).toBeDisabled();
      await expect(banner).toContainText('Verifique o pedido');
      await expect(page.locator('input[name=model]')).toHaveValue(
        'Dados recuperados de demonstração',
      );
      assert.equal(
        (await page.evaluate(() => window.fixtureDraftStorage.read('vehicle:fixture:new')))
          .creationAttempted,
        'true',
      );
      await page.evaluate(async () => {
        const old = await window.fixtureDraftStorage.read('vehicle:fixture:new');
        old.creationAttempted = 'false';
        await window.fixtureDraftStorage.write('vehicle:fixture:new', old);
      });
      await page.reload();
      await expect(banner.getByRole('button', { name: 'Descartar', exact: true })).toBeEnabled();
      await page.evaluate(() => (window.failDraftRemove = true));
      await banner.getByRole('button', { name: 'Descartar', exact: true }).click();
      const resetDialog = page.getByRole('dialog', {
        name: 'Descartar os dados recuperados?',
        exact: true,
      });
      await resetDialog.getByRole('button', { name: 'Descartar', exact: true }).click();
      await expect(
        page.getByText(
          'Não foi possível descartar os dados locais. O preenchimento foi mantido; tente novamente.',
          { exact: true },
        ),
      ).toBeVisible();
      await expect(banner).toBeVisible();
      await expect(page.locator('input[name=model]')).toHaveValue(
        'Dados recuperados de demonstração',
      );
      assert.ok(await page.evaluate(() => window.fixtureDraftStorage.read('vehicle:fixture:new')));
      await page.evaluate(() => {
        window.failDraftRemove = false;
      });
      await resetDialog.getByRole('button', { name: 'Descartar', exact: true }).click();
      await expect(banner).toHaveCount(0);
      await expect(page.locator('input[name=model]')).toHaveValue('');
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  },
);

test(
  'a server draft never exposes the local-recovery discard action',
  { timeout: 60000 },
  async () => {
    const { context, page } = await openFixture(390, 'light');
    try {
      await restore(page);
      await page.goto(origin + '/viaturas/nova?viatura=' + id);
      await expect(page.getByRole('button', { name: 'Concluir', exact: true })).toBeVisible();
      await expect(
        page.getByRole('complementary', { name: 'Dados locais recuperados' }),
      ).toHaveCount(0);
      assert.ok(await page.evaluate(() => window.fixtureDraftStorage.read('vehicle:fixture:new')));
      assert.equal(deletes.length, 0);
    } finally {
      await context.close();
    }
  },
);

test(
  'the other shared motion consumer keeps its close icon stable',
  { timeout: 60000 },
  async () => {
    for (const width of [1366, 390]) {
      const { context, page, errors } = await openFixture(width, 'dark');
      try {
        await page.goto(origin + '/viaturas/nova?viatura=' + id);
        await expect(page.getByRole('button', { name: 'Concluir', exact: true })).toBeVisible();
        // Open the real publication dialog without submitting/publishing anything.
        await page.evaluate(() => {
          const button = document.createElement('button');
          button.textContent = 'Abrir confirmação de publicação simulada';
          button.onclick = () => document.querySelector('.publication-dialog').showModal();
          document.querySelector('main').append(button);
        });
        const frames = await recordDialog(
          page.getByRole('button', { name: 'Abrir confirmação de publicação simulada' }),
        );
        for (const axis of ['x', 'y', 'w', 'h']) assert.ok(spread(frames, 'x', axis) < 0.05);
        await page.keyboard.press('Escape');
        await expect(page.locator('.publication-dialog')).not.toHaveAttribute('open', '');
        assert.deepEqual(errors, []);
        assert.equal(deletes.length, 0);
      } finally {
        await context.close();
      }
    }
  },
);

test(
  'the first step explains the scope of the draft before showing required fields',
  { timeout: 60000 },
  async () => {
    for (const width of [1366, 390]) {
      const { context, page } = await openFixture(width, 'dark');
      try {
        const go = page.locator('.registration header');
        await go.scrollIntoViewIfNeeded();
        const note = page.getByText(
          'O rascunho fica fora do stock. A seguir, podes juntar fotografias e escolher os canais.',
          { exact: true },
        );
        const action = await go.boundingBox(),
          box = await note.boundingBox();
        const firstField = await page.locator('[name=model]').boundingBox();
        await expect(page.getByRole('button', { name: 'Criar rascunho' }).first()).toBeVisible();
        const gap = action.y + action.height - (box.y + box.height);
        assert.ok(box.y >= action.y && box.y + box.height < firstField.y);
        console.log(JSON.stringify({ kind: 'note-gap-measured', width, gap }));
        assert.ok(gap >= 0 && gap <= 4);
        assert.ok(box.x >= 0 && box.x + box.width <= width);
        await page.screenshot({ path: path.join(directory, width + '-creation-footer.png') });
        console.log(JSON.stringify({ kind: 'note-gap', width, gap, action, note: box }));
      } finally {
        await context.close();
      }
    }
  },
);
