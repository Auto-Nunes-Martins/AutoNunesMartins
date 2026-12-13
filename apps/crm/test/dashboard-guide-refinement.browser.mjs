// Real CRM surfaces, isolated data and local demonstration images only.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as httpServer } from 'node:http';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium, expect } from '@playwright/test';
const root = fileURLToPath(new URL('../', import.meta.url));
let directory, vite, server, browser, origin;
before(async () => {
  directory = await mkdtemp(path.join(root, '.svelte-kit/dashboard-guide-'));
  console.log('REVIEW CAPTURES ' + directory);
  const write = (name, value) => writeFile(path.join(directory, name), value);
  await write('package.json', '{"type":"module"}');
  for (const [file, name] of [
    ['src/lib/components/dashboard/FeaturedVehicleHero.svelte', 'HeroBefore.svelte'],
    ['src/routes/(app)/guia/+page.svelte', 'GuideBefore.svelte'],
  ])
    await write(
      name,
      execFileSync('git', ['show', 'HEAD:apps/crm/' + file], { cwd: root, encoding: 'utf8' }),
    );
  await write('styles.css', '@import "../../src/app.css";\n@source "../../src";');
  await write('paths.js', "export const base='';");
  await write('environment.js', 'export const browser=true; export const dev=true;');
  await write('enhance.js', 'export function enhance(){return {destroy(){}};}');
  await write(
    'public.js',
    "export const PUBLIC_BACKEND_URL=location.origin;export const PUBLIC_WEBSITE_URL='https://website.example.test';",
  );
  await write(
    'stores.js',
    "import{writable}from'svelte/store';export const page=writable({url:new URL(location.href)});",
  );
  await write(
    'navigation.js',
    'export const afterNavigate=()=>{};export const invalidateAll=async()=>{};export const invalidate=async()=>{};export const goto=async href=>{window.fixtureNavigation=href;};',
  );
  await write(
    'App.svelte',
    `<script>
    import {onMount,tick} from 'svelte';import {writable} from 'svelte/store';
    import Hero from '$lib/components/dashboard/FeaturedVehicleHero.svelte';import Before from './HeroBefore.svelte';
    import Guide from '$guide';import GuideBefore from './GuideBefore.svelte';import Clients from '$clients';
    let mode=new URL(location.href).searchParams.get('mode')||'hero';let scenario=$state('normal');
    const item=(index=0)=>({id:'c00000000000000000000000'+index,licensePlate:'AA-00-AA',photoIndex:0,vehicle:{brand:'Dacia',model:index?'Jogger Extreme 1.0 TCe ECO-G 7 lugares edição de demonstração com equipamento adicional':'Jogger',year:2022,fuel:index?'HYBRID':'GASOLINE',mileage:42000,price:index?null:'23900',availability:index?'RESERVED':'AVAILABLE',slug:index?null:'dacia-jogger-aaaaaaaaaaaa',description:'Revisão e manutenção confirmadas. Viatura de demonstração com histórico e equipamento registados.',photos:[index?'/portrait.svg':'/demo.jpg'],galleryFraming:[{desktop:{x:50,y:65},mobile:{x:50,y:60}}]}});
    const highlights=$derived(scenario==='empty'?[]:scenario==='single'?[item()]:scenario==='missing'?[{...item(),vehicle:{...item().vehicle,photos:['/missing.jpg']}}]:[item(),item(1)]);
    const list={items:[],total:0,page:1,pageSize:25,totalPages:0};const clientData={filters:{q:''},list:Promise.resolve(list),listView:writable({value:list,updating:false})};
    onMount(()=>{window.fixtureSet=async value=>{scenario=value;await tick();};window.fixtureReady=true;});
  </script><main class="fixture-content">
    {#if mode==='guide'}<Guide/>{:else if mode==='guide-before'}<GuideBefore/>{:else if mode==='clients'}<Clients data={clientData}/>{:else if mode==='hero-before'}<Before {highlights} canManage salesThisMonth={4} revenueYtd="123900"/>{:else}<Hero {highlights} canManage salesThisMonth={4} revenueYtd="123900"/>{/if}
  </main><style>.fixture-content{margin-left:240px;padding:24px;min-width:0;max-width:1768px}@media(max-width:767px){.fixture-content{margin-left:0;padding:16px}}</style>`,
  );
  await write(
    'client.js',
    "import './styles.css';import{mount}from'svelte';import App from'./App.svelte';mount(App,{target:document.querySelector('main')});",
  );
  const demo = await readFile(
    path.resolve(root, '../../.cache/demo-cover-sources/dacia.jpg'),
  ).catch(() => null);
  server = httpServer(async (req, res) => {
    const url = new URL(req.url, 'http://fixture');
    if (url.pathname === '/demo.jpg' && demo) {
      res.writeHead(200, { 'content-type': 'image/jpeg' });
      res.end(demo);
      return;
    }
    if (url.pathname === '/portrait.svg' || url.pathname === '/demo.jpg') {
      res.writeHead(200, { 'content-type': 'image/svg+xml' });
      res.end(
        '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1080"><rect width="720" height="1080" fill="#71838e"/><rect x="80" y="410" width="560" height="240" rx="60" fill="#ddd"/></svg>',
      );
      return;
    }
    if (url.pathname === '/missing.jpg') {
      res.writeHead(404);
      res.end();
      return;
    }
    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(
        await vite.transformIndexHtml(
          '/',
          '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main></main><script type="module" src="/client.js"></script></body></html>',
        ),
      );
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
        { find: '$guide', replacement: path.join(root, 'src/routes/(app)/guia/+page.svelte') },
        {
          find: '$clients',
          replacement: path.join(root, 'src/routes/(app)/clientes/+page.svelte'),
        },
        { find: '$lib/auth/enhance', replacement: path.join(directory, 'enhance.js') },
        { find: '$app/paths', replacement: path.join(directory, 'paths.js') },
        { find: '$app/environment', replacement: path.join(directory, 'environment.js') },
        { find: '$app/navigation', replacement: path.join(directory, 'navigation.js') },
        { find: '$app/stores', replacement: path.join(directory, 'stores.js') },
        { find: '$env/static/public', replacement: path.join(directory, 'public.js') },
        { find: '$lib', replacement: path.join(root, 'src/lib') },
      ],
    },
    server: { middlewareMode: true, hmr: { server }, fs: { allow: [path.resolve(root, '../..')] } },
    logLevel: 'error',
  });
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => {
  await browser?.close();
  await vite?.close();
  if (server) await new Promise((resolve) => server.close(resolve)); /* Retain fixtures/captures. */
});
async function open(width, theme, mode) {
  const context = await browser.newContext({ viewport: { width, height: 1000 } });
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await page.goto(origin + '/?mode=' + mode);
  await page.waitForFunction(() => window.fixtureReady);
  await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  return { context, page, errors };
}
async function geometry(page) {
  return page.evaluate(() => {
    const box = (s) => document.querySelector(s)?.getBoundingClientRect().toJSON();
    const photo = document.querySelector('.hero-photo'),
      actions = document.querySelector('.links');
    return {
      hero: box('.hero-block'),
      copy: box('.hero-copy'),
      photo: box('.hero-photo'),
      actions: box('.links'),
      photoStyle:
        photo &&
        ['aspectRatio', 'maxHeight', 'backgroundColor'].map((k) => getComputedStyle(photo)[k]),
      buttons:
        actions &&
        [...actions.children].map((node) => {
          const r = node.getBoundingClientRect(),
            a = actions.getBoundingClientRect(),
            c = getComputedStyle(node);
          return {
            text: node.textContent.trim(),
            href: node.getAttribute('href'),
            target: node.getAttribute('target'),
            x: r.x - a.x,
            y: r.y - a.y,
            width: r.width,
            height: r.height,
            style: [
              'backgroundColor',
              'borderColor',
              'borderRadius',
              'fontSize',
              'fontWeight',
              'padding',
            ].map((k) => c[k]),
          };
        }),
      fit: photo?.dataset.dashboardFit,
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
}
test(
  'showcase photo and action contracts survive the left-side refinement',
  { timeout: 120000 },
  async () => {
    for (const width of [1366, 390])
      for (const theme of ['dark', 'light']) {
        const { context, page, errors } = await open(width, theme, 'hero-before');
        try {
          await page.locator('.hero-photo img.is-active').evaluate((img) => img.decode());
          await page.waitForTimeout(500);
          const hash = (b) => createHash('sha256').update(b).digest('hex');
          // Check the raster independently of live statistics and the shared plate.
          // Keep the complete hero visible in the before/after captures below.
          const imageOnly = '.photo-top, .photo-bottom {visibility:hidden!important}';
          const photoBeforeBuffer = await page
            .locator('.hero-photo')
            .screenshot({ style: imageOnly, path: path.join(directory, theme + '-' + width + '-photo-before.png') });
          const photoBefore = hash(photoBeforeBuffer);
          const actionBackdrop = '.hero-copy {background-image:none!important}';
          const actionsBeforeBuffer = await page.locator('.links').screenshot({
            style: actionBackdrop,
            path: path.join(directory, theme + '-' + width + '-actions-before.png'),
          });
          const actionsBefore = hash(actionsBeforeBuffer);
          const before = await geometry(page);
          await page
            .locator('.hero-block')
            .screenshot({ path: path.join(directory, theme + '-' + width + '-hero-before.png') });
          await page.getByRole('button', { name: 'Destaque seguinte' }).click();
          await page.locator('.hero-photo img.is-active').evaluate((img) => img.decode());
          await page.waitForTimeout(500);
          const longBefore = await geometry(page);
          await page.goto(origin + '/?mode=hero');
          await page.mouse.move(0, 0);
          await page.waitForFunction(() => window.fixtureReady);
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
          await page.evaluate(() => document.fonts.ready);
          await page.locator('.hero-photo img.is-active').evaluate((img) => img.decode());
          await page.waitForTimeout(500);
          const after = await geometry(page);
          await page
            .locator('.hero-block')
            .screenshot({ path: path.join(directory, theme + '-' + width + '-hero-after.png') });
          console.log(
            JSON.stringify({
              width,
              theme,
              photoBefore: before.photo,
              photoAfter: after.photo,
              actionsBefore: before.actions,
              actionsAfter: after.actions,
            }),
          );
          assert.deepEqual(after.buttons, before.buttons);
          assert.equal(await page.locator('.specs svg').count(), 0);
          assert.equal(
            await page.locator('.hero-copy').getByText('Disponível', { exact: true }).count(),
            0,
          );
          const colors = await page.evaluate(() => {
            const p = document.createElement('span');
            p.style.color = 'var(--color-red)';
            document.body.append(p);
            const expected = getComputedStyle(p).color;
            p.style.color = 'var(--color-red-soft)';
            const model = getComputedStyle(p).color;
            p.remove();
            return {
              expected,
              model,
              actual: getComputedStyle(document.querySelector('.hero-copy h2 > span')).color,
              separator: getComputedStyle(document.querySelector('.eyebrow-separator')).color,
            };
          });
          assert.equal(colors.actual, colors.model);
          await expect(page.locator('.photo-bottom .vehicle-plate')).toContainText('AA-00-AA');
          await expect(page.locator('.stats')).toContainText('Vendas');
          await expect(page.locator('.stats')).toContainText('Faturação');
          assert.equal(colors.separator, colors.expected);
          console.log(JSON.stringify({ kind: 'brand-red', width, theme, ...colors }));
          const photoAfterBuffer = await page
            .locator('.hero-photo')
            .screenshot({ style: imageOnly, path: path.join(directory, theme + '-' + width + '-photo-after.png') });
          if (hash(photoAfterBuffer) !== photoBefore) {
            const { default: sharp } = await import('sharp');
            const a = await sharp(photoBeforeBuffer).ensureAlpha().raw().toBuffer(),
              b = await sharp(photoAfterBuffer).ensureAlpha().raw().toBuffer();
            let max = 0,
              total = 0,
              changed = 0;
            for (let i = 0; i < b.length; i++) {
              const delta = Math.abs(a[i] - b[i]);
              max = Math.max(max, delta);
              total += delta;
              if (delta) changed++;
            }
            const mean = total / b.length;
            console.log(
              JSON.stringify({ kind: 'photo-raster-comparison', width, theme, max, mean, changed }),
            );
            // The blurred backdrop can be rasterized differently after scrolling;
            // retain a small per-channel/mean tolerance alongside exact geometry checks.
            assert.ok(max <= 16 && mean < 0.2, 'Photo rendering stays visually equivalent');
          }
          const actionsAfterBuffer = await page
            .locator('.links')
            .screenshot({ style: actionBackdrop, path: path.join(directory, theme + '-' + width + '-actions-after.png') });
          if (hash(actionsAfterBuffer) !== actionsBefore) {
            const { default: sharp } = await import('sharp');
            const a = await sharp(actionsBeforeBuffer).ensureAlpha().raw().toBuffer(),
              b = await sharp(actionsAfterBuffer).ensureAlpha().raw().toBuffer();
            const bitmapWidth = (await sharp(actionsBeforeBuffer).metadata()).width;
            let max = 0,
              total = 0;
            for (let i = 0; i < b.length; i++) {
              const delta = Math.abs(a[i] - b[i]);
              max = Math.max(max, delta);
              total += delta;
              if (delta > 2) {
                const n = Math.floor(i / 4),
                  x = n % bitmapWidth,
                  y = Math.floor(n / bitmapWidth);
                assert.ok(
                  before.buttons.some(
                    (r) =>
                      r.style[2] !== '0px' &&
                      (Math.abs(x - r.x) <= 4 || Math.abs(x - (r.x + r.width - 1)) <= 4) &&
                      (Math.abs(y - r.y) <= 4 || Math.abs(y - (r.y + r.height - 1)) <= 4),
                  ),
                  'Changed pixels stay within rounded corners',
                );
              }
            }
            const mean = total / b.length;
            console.log(
              JSON.stringify({ kind: 'action-raster-comparison', width, theme, max, mean }),
            );
            assert.ok(max <= 20 && mean < 0.002, 'Only rounded-corner anti-aliasing is allowed');
          }
          assert.deepEqual(after.photoStyle, before.photoStyle);
          assert.equal(after.photo.width, before.photo.width);
          assert.equal(after.photo.height, before.photo.height);
          assert.equal(after.copy.height, before.copy.height);
          assert.equal(after.photo.y, before.photo.y);
          assert.equal(after.overflow, false);
          await page
            .locator('.hero-block')
            .screenshot({ path: path.join(directory, theme + '-' + width + '-hero-after.png') });
          await page.getByRole('button', { name: 'Destaque seguinte' }).click();
          await expect(page.locator('.hero-copy h2')).toContainText('edição de demonstração');
          await page.locator('.hero-photo img.is-active').evaluate((img) => img.decode());
          await page.waitForTimeout(500);
          const longAfter = await geometry(page);
          if (width < 768) {
            // Mixed-case model names wrap into fewer lines above the mobile photo.
            // Keep the frame size and require no extra displacement on slide change.
            for (const key of ['x', 'width', 'height'])
              assert.equal(longAfter.photo[key], longBefore.photo[key]);
            assert.ok(longAfter.photo.top >= longAfter.copy.bottom);
            assert.ok(
              Math.abs(longAfter.photo.top - after.photo.top) <=
                Math.abs(longBefore.photo.top - before.photo.top),
            );
          } else {
            assert.deepEqual(longAfter.photo, longBefore.photo);
          }
          assert.deepEqual(longAfter.buttons, longBefore.buttons);
          await expect(page.getByRole('link', { name: 'Ver ficha pública' })).toHaveCount(0);
          assert.equal((await geometry(page)).overflow, false);
          await page
            .locator('.hero-block')
            .screenshot({ path: path.join(directory, theme + '-' + width + '-hero-long.png') });
          await page.getByRole('button', { name: 'Destaque anterior' }).focus();
          await page.keyboard.press('Enter');
          await expect(page.locator('.hero-copy h2')).toHaveText('DaciaJogger');
          for (const scenario of ['single', 'missing', 'empty']) {
            await page.evaluate((v) => window.fixtureSet(v), scenario);
            if (scenario === 'single')
              await expect(page.getByRole('button', { name: 'Destaque seguinte' })).toBeDisabled();
            if (scenario === 'missing')
              await expect(page.getByText('Fotografia indisponível')).toBeVisible();
            if (scenario === 'empty')
              await expect(page.getByRole('link', { name: 'Escolher destaques' })).toBeVisible();
            assert.equal((await geometry(page)).overflow, false);
          }
          assert.deepEqual(errors, []);
        } finally {
          await context.close();
        }
      }
  },
);
test(
  'guide shares the Clients frame and remains readable in both themes and widths',
  { timeout: 90000 },
  async () => {
    for (const width of [1920, 1366, 768, 390])
      for (const theme of ['dark', 'light']) {
        const { context, page, errors } = await open(width, theme, 'clients');
        try {
          const clients = await page.locator('.list-frame').boundingBox();
          await page.goto(origin + '/?mode=guide-before');
          await page.waitForFunction(() => window.fixtureReady);
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
          await page
            .locator('.flow-guide')
            .screenshot({ path: path.join(directory, theme + '-' + width + '-guide-before.png') });
          await page.goto(origin + '/?mode=guide');
          await page.waitForFunction(() => window.fixtureReady);
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
          const guide = await page.locator('.flow-guide').boundingBox();
          assert.equal(guide.x, clients.x);
          assert.equal(guide.width, clients.width);
          assert.equal(await page.locator('.guide-stage').count(), 4);
          await expect(page.getByRole('link', { name: 'Abrir vendas' })).toHaveAttribute(
            'href',
            '/vendas',
          );
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          await page
            .locator('.flow-guide')
            .screenshot({ path: path.join(directory, theme + '-' + width + '-guide-after.png') });
          assert.deepEqual(errors, []);
          console.log(JSON.stringify({ width, theme, clients, guide }));
        } finally {
          await context.close();
        }
      }
  },
);
