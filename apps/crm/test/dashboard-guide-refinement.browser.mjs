// Real CRM surfaces, isolated data and local demonstration images only.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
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
  await write('styles.css', '@import "../../src/app.css";\n@source "../../src";');
  await write('paths.js', "export const base='';");
  await write('environment.js', 'export const browser=true; export const dev=true;');
  await write('enhance.js', 'export function enhance(){return {destroy(){}};}');
  await write(
    'public.js',
    "export const PUBLIC_BACKEND_URL=location.origin;export const PUBLIC_WEBSITE_URL='https://website.example.test';",
  );
  await write(
    'state.js',
    "export const page={url:new URL(typeof window==='undefined'?'http://fixture/dashboard':location.href),data:{access:{editCatalog:true}}};export const navigating={to:null,from:null};",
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
    import Hero from '$lib/components/dashboard/FeaturedVehicleHero.svelte';
    import Guide from '$guide';import Clients from '$clients';
    let mode=new URL(location.href).searchParams.get('mode')||'hero';let scenario=$state('normal');
    const item=(index=0)=>({id:'c00000000000000000000000'+index,licensePlate:'AA-00-AA',photoIndex:0,vehicle:{brand:'Dacia',model:index?'Jogger Extreme 1.0 TCe ECO-G 7 lugares edição de demonstração com equipamento adicional':'Jogger',year:2022,fuel:index?'HYBRID':'GASOLINE',mileage:42000,price:index?null:'23900',availability:index?'RESERVED':'AVAILABLE',slug:index?null:'dacia-jogger-aaaaaaaaaaaa',description:'Revisão e manutenção confirmadas. Viatura de demonstração com histórico e equipamento registados.',photos:[index?'/portrait.svg':'/demo.jpg'],galleryFraming:[{desktop:{x:50,y:65},mobile:{x:50,y:60}}]}});
    const highlights=$derived(scenario==='empty'?[]:scenario==='single'?[item()]:scenario==='missing'?[{...item(),vehicle:{...item().vehicle,photos:['/missing.jpg']}}]:[item(),item(1)]);
    const list={items:[],total:0,page:1,pageSize:25,totalPages:0};const clientData={filters:{q:''},list:Promise.resolve(list),listView:writable({value:list,updating:false})};
    onMount(()=>{window.fixtureSet=async value=>{scenario=value;await tick();};window.fixtureReady=true;});
  </script><main class="fixture-content">
    {#if mode==='guide'}<Guide/>{:else if mode==='clients'}<Clients data={clientData}/>{:else}<Hero {highlights} canManage/>{/if}
  </main><style>.fixture-content{box-sizing:border-box;padding:24px;min-width:0;margin-inline:auto;max-width:1768px}@media(max-width:767px){.fixture-content{margin-left:0;padding:16px}}</style>`,
  );
  await write(
    'client.js',
    "import './styles.css';import '../../test/fixtures/brand.ts';import{mount}from'svelte';import App from'./App.svelte';mount(App,{target:document.querySelector('main')});",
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
        { find: '$app/state', replacement: path.join(directory, 'state.js') },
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
test(
  'showroom keeps the vehicle, links, gallery frame and controls aligned across changes',
  { timeout: 150000 },
  async () => {
    for (const width of [1440, 1024, 390, 320])
      for (const theme of ['dark', 'light']) {
        const { context, page, errors } = await open(width, theme, 'hero');
        try {
          const carousel = page.getByRole('region', { name: 'Destaques da homepage' });
          const photo = carousel.locator('.hero-photo');
          const active = photo.locator('img.is-active');
          const next = carousel.getByRole('button', { name: 'Destaque seguinte' });
          const title = carousel.getByRole('heading');
          const checkFit = async () => {
            await active.evaluate((img) => img.decode());
            await expect.poll(() => photo.getAttribute('data-dashboard-fit')).toMatch(/safe|fill/);
            assert.ok(
              await photo.evaluate((el) => {
                const img = el.querySelector('img.is-active');
                const a = img.getBoundingClientRect();
                const b = el.getBoundingClientRect();
                // The chosen crop has to remain intact in wide and tall frames alike.
                const clip = getComputedStyle(img)
                  .clipPath.match(/-?[\d.]+(?=px)/g)
                  ?.map(Number) ?? [0];
                const [top, right = top, bottom = top, left = right] = clip;
                const crop = {
                  x: a.x + left,
                  y: a.y + top,
                  right: a.right - right,
                  bottom: a.bottom - bottom,
                };
                const fullWidth = Math.abs(crop.x - b.x) < 1 && Math.abs(crop.right - b.right) < 1;
                const fullHeight =
                  Math.abs(crop.y - b.y) < 1 && Math.abs(crop.bottom - b.bottom) < 1;
                const contained =
                  crop.x >= b.x - 1 &&
                  crop.right <= b.right + 1 &&
                  crop.y >= b.y - 1 &&
                  crop.bottom <= b.bottom + 1;
                return (
                  Math.abs(a.width / a.height - img.naturalWidth / img.naturalHeight) < 0.01 &&
                  contained &&
                  (fullWidth || fullHeight) &&
                  (el.dataset.dashboardFit === 'safe'
                    ? getComputedStyle(el, '::before').backgroundImage !== 'none'
                    : fullWidth && fullHeight)
                );
              }),
            );
          };
          await checkFit();
          await expect(title).toContainText('Jogger');
          if (
            width === 1440 &&
            theme === 'dark' &&
            (await page.evaluate(() => document.fullscreenEnabled))
          ) {
            await carousel.getByRole('button', { name: 'Ver montra em ecrã inteiro' }).click();
            await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
            await page.keyboard.press('ArrowRight');
            await expect(title).toContainText('Extreme');
            await page.keyboard.press('ArrowLeft');
            await expect(title).toHaveText('Dacia Jogger');
            await carousel.getByRole('button', { name: 'Sair do ecrã inteiro' }).click();
            await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
          }
          await expect(carousel.locator('.vehicle-plate')).toContainText('AA-00-AA');
          await expect(carousel.getByRole('link', { name: 'Ver no site' })).toHaveAttribute(
            'target',
            '_blank',
          );
          await expect(carousel.getByRole('link', { name: 'Gerir destaques' })).toHaveAttribute(
            'href',
            '/site/destaques',
          );
          await expect(
            carousel.getByRole('link', { name: 'Ver ficha', exact: true }),
          ).toHaveAttribute('href', '/viaturas/c000000000000000000000000');
          await carousel.screenshot({
            path: path.join(directory, theme + '-' + width + '-hero.png'),
          });
          const frame = await photo.boundingBox();
          const control = await next.boundingBox();
          await carousel.getByRole('button', { name: 'Reproduzir destaques' }).click();
          await expect(carousel.getByRole('button', { name: 'Pausar apresentação' })).toBeVisible();
          await next.click();
          await expect(
            carousel.getByRole('button', { name: 'Reproduzir destaques' }),
          ).toBeVisible();
          await page.waitForTimeout(100);
          assert.deepEqual(await next.boundingBox(), control);
          await checkFit();
          await expect(title).toContainText('edição de demonstração');
          await expect(carousel.getByRole('link', { name: 'Ver no site' })).toHaveCount(0);
          await expect(
            carousel.getByRole('link', { name: 'Ver ficha', exact: true }),
          ).toHaveAttribute('href', '/viaturas/c000000000000000000000001');
          await page.waitForTimeout(420);
          assert.deepEqual(await photo.boundingBox(), frame);
          assert.deepEqual(await next.boundingBox(), control);
          await carousel.screenshot({
            path: path.join(directory, theme + '-' + width + '-long.png'),
          });
          await carousel.getByRole('button', { name: 'Destaque anterior' }).press('Enter');
          await expect(title).toHaveText('Dacia Jogger');
          await next.click();
          const strip = page.getByRole('group', { name: 'Escolher viatura' });
          const first = strip.getByRole('button', { name: 'Mostrar Dacia Jogger', exact: true });
          await first.click();
          await expect(title).toHaveText('Dacia Jogger');
          await first.press('End');
          const last = strip.getByRole('button').last();
          await expect(last).toBeFocused();
          await expect(last).toHaveAttribute('aria-pressed', 'true');
          await last.press('ArrowRight');
          await expect(first).toBeFocused();
          await expect(title).toHaveText('Dacia Jogger');
          for (const scenario of ['single', 'missing', 'empty']) {
            await page.evaluate((v) => window.fixtureSet(v), scenario);
            if (scenario === 'single') await expect(next).toHaveCount(0);
            if (scenario === 'missing')
              await expect(page.getByText('Fotografia indisponível')).toBeVisible();
            if (scenario === 'empty')
              await expect(page.getByRole('link', { name: 'Escolher destaques' })).toBeVisible();
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            );
          }
          assert.deepEqual(errors, []);
        } finally {
          await context.close();
        }
      }
  },
);
test(
  'guide shares the Clients centreline and remains readable in both themes and widths',
  { timeout: 90000 },
  async () => {
    for (const width of [1920, 1366, 768, 390])
      for (const theme of ['dark', 'light']) {
        const { context, page, errors } = await open(width, theme, 'clients');
        try {
          const clients = await page.locator('.directory').boundingBox();
          await page.goto(origin + '/?mode=guide');
          await page.waitForFunction(() => window.fixtureReady);
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
          const guide = await page.locator('.guide').boundingBox();
          assert.ok(Math.abs(guide.x + guide.width / 2 - (clients.x + clients.width / 2)) < 1);
          assert.ok(guide.width <= clients.width + 1);
          await expect(
            page.getByRole('list', { name: 'Passos no CRM' }).getByRole('listitem'),
          ).toHaveCount(4);
          const due = page.getByRole('link', { name: 'Vendas por receber' });
          await expect(due).toHaveAttribute('href', '/vendas?balance=DUE');
          await expect(
            page.getByRole('link', { name: 'Rever saldos por confirmar' }),
          ).toHaveAttribute('href', '/vendas?balance=UNVERIFIED');
          await expect(page.getByRole('link', { name: 'Vendas', exact: true })).toHaveAttribute(
            'href',
            '/vendas',
          );
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          await page
            .locator('.guide')
            .screenshot({ path: path.join(directory, theme + '-' + width + '-guide-after.png') });
          assert.deepEqual(errors, []);
          console.log(JSON.stringify({ width, theme, clients, guide }));
        } finally {
          await context.close();
        }
      }
  },
);
