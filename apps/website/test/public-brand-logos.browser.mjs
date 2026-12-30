// Built public website + public API fixtures only. No CRM authentication, DB writes or real emails.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { checkHomeReading } from './homeReading.browser.mjs';
const app = path.resolve(process.env.WEBSITE_BUILD_ROOT || '.');
const slug = 'nissan-legacy-aaaaaaaaaaaa';
let label = 'Nissan';
const vehicle = () => ({
  slug,
  brand: label,
  model: 'Qashqai',
  specifications: { version: '1.5 dCi' },
  year: 2020,
  fuel: 'DIESEL',
  mileage: 42000,
  price: '20000.00',
  currency: 'EUR',
  description: 'Viatura de teste legado.',
  transmission: 'MANUAL',
  availability: 'AVAILABLE',
  photos: [],
});
const brands = () => [
  { value: label, count: 1 },
  { value: 'BYD', count: 1 },
  { value: 'XEV', count: 1 },
  { value: 'Ford', count: 1 },
  { value: 'MINI', count: 1 },
  { value: 'Citroën', count: 1 },
  { value: 'Kia', count: 1 },
  { value: 'Toyota', count: 2 },
  { value: 'Fiat', count: 0 },
];
let apiReads = 0;
let reviews = [];
const api = createServer((req, res) => {
  assert.equal(req.method, 'GET');
  apiReads++;
  const u = new URL(req.url, 'http://fixture');
  let data;
  if (u.pathname.endsWith('/brands')) data = brands();
  else if (u.pathname.endsWith('/homepage-highlights')) data = { configured: true, items: [] };
  else if (u.pathname.endsWith('/reviews')) {
    if (reviews === null) return res.writeHead(503).end();
    data = { items: reviews };
  }
  else if (u.pathname.endsWith('/related')) data = [];
  else if (u.pathname.endsWith('/' + slug)) data = vehicle();
  else
    data = {
      items: [vehicle()],
      total: 1,
      page: 1,
      pageSize: 9,
      totalPages: 1,
      facets: {
        brands: brands(),
        models: [{ value: 'Qashqai', brand: label, count: 1 }],
        fuels: [{ value: 'DIESEL', count: 1 }],
        transmissions: [{ value: 'MANUAL', count: 1 }],
        year: { min: 2020, max: 2020 },
        mileage: { min: 42000, max: 42000 },
        price: { min: '20000.00', max: '20000.00' },
      },
    };
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(data));
});
await new Promise((r) => api.listen(0, '127.0.0.1', r));
const reserve = createServer();
await new Promise((r) => reserve.listen(0, '127.0.0.1', r));
const port = reserve.address().port;
await new Promise((r) => reserve.close(r));
const origin = 'http://127.0.0.1:' + port;
const child = spawn(
  process.env.RUNTIME_NODE || process.execPath,
  [path.join(app, 'build/index.js')],
  {
    cwd: app,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      ORIGIN: origin,
      INTERNAL_BACKEND_URL: 'http://127.0.0.1:' + api.address().port,
      CONTACT_ENABLED: 'false',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);
let logs = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));
let browser;
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw Error(logs);
    try {
      if ((await fetch(origin)).status === 200) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  assert.ok(ready, 'built website started');
  const output = path.resolve(
    process.env.SCREENSHOT_DIR || '.svelte-kit/public-brand-logos-review',
  );
  await mkdir(output, { recursive: true });
  browser = await chromium.launch({
    headless: true,
    channel: process.env.BROWSER_CHANNEL || 'chrome',
  });
  for (const width of [390, 1366])
    for (const legacy of [false, true]) {
      label = legacy ? '  nIsSaN  ' : 'Nissan';
      for (const route of ['/', '/viaturas/' + slug]) {
        const response = await fetch(origin + route);
        assert.equal(response.status, 200);
        const html = await response.text();
        const match = html.match(/<img[^>]*src="([^"]*nissan[^\"]*\.svg)"[^>]*>/i);
        assert.ok(match, 'SSR Nissan logo on ' + route);
        const image = await fetch(new URL(match[1], origin));
        assert.equal(image.status, 200);
        assert.match(image.headers.get('content-type'), /image\/svg\+xml/);
        const actual = (await image.text()).replace(/\r\n/g, '\n');
        const expected = (
          await readFile(path.join(app, '../crm/src/lib/assets/brands/nissan.svg'), 'utf8')
        ).replace(/\r\n/g, '\n');
        assert.equal(actual, expected, 'built asset is verified real Nissan SVG');
      }
      const context = await browser.newContext({
        viewport: { width, height: 950 },
        reducedMotion: 'reduce',
      });
      await context.addInitScript(
        (theme) => {
          localStorage.setItem('anm-theme', theme);
          localStorage.setItem('anm-site-consent-v1', JSON.stringify({
            preferences: false, ads: false, analytics: false, maps: false, expires: Date.now() + 600000,
          }));
        },
        width === 390 ? 'dark' : 'light',
      );
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      await page.goto(origin);
      const section = page.locator('#news-options details');
      const menu = section.locator('summary');
      assert.equal(await section.locator('a').count(), 8);
      await menu.click();
      assert.equal(await page.locator('.stock-shelves + #newsletter + #why-us + .home-choice-group').count(), 1);
      assert.equal(await page.locator('.home-choice-group > #sobre:only-child').count(), 1);
      assert.equal(await page.locator('#sobre #proximo-passo details').count(), 3);
      assert.equal(await page.locator('main + #contactos').count(), 1);
      const nissan = section.getByRole('link', { name: /nissan/i }).first();
      await section.scrollIntoViewIfNeeded();
      assert.equal(await section.getByRole('link', { name: 'Fiat' }).count(), 0);
      const logo = nissan.locator('img');
      await logo.evaluate((img) => {
        img.loading = 'eager';
        return img.decode();
      });
      assert.ok(await logo.evaluate((img) => img.naturalWidth > 0));
      assert.ok(await nissan.isVisible());
      const fallback = section.locator('a').filter({ hasText: 'XEV' }).first();
      assert.equal(await fallback.locator('img').count(), 0);
      assert.ok(await fallback.isVisible());
      const byd = section.getByRole('link', { name: 'BYD' }).first().locator('img');
      await byd.evaluate((img) => {
        img.loading = 'eager';
        return img.decode();
      });
      if (!legacy)
        await section.screenshot({ path: path.join(output, 'home-brands-' + width + '.png') });
      assert.equal(await section.getByRole('link').count(), 8);
      const last = section.getByRole('link', { name: /Toyota/ });
      assert.equal(await last.getAttribute('aria-label'), 'Toyota');
      assert.equal(await section.getByRole('heading').count(), 0);
      assert.equal(await last.locator('small').textContent(), '2 viaturas');
      assert.equal(await last.getAttribute('href'), '/viaturas?marca=Toyota');
      const rail = section.locator('#available-brands');
      const first = section.getByRole('link').first();
      await first.focus();
      await page.keyboard.press('End');
      assert.ok(await last.evaluate(el => el === document.activeElement));
      await page.keyboard.press('Home');
      assert.ok(await first.evaluate(el => el === document.activeElement));
      await page.keyboard.press('ArrowDown');
      assert.ok(await section.getByRole('link').nth(1).evaluate(el => el === document.activeElement));
      await page.keyboard.press('Escape');
      assert.ok(await menu.evaluate(el => el === document.activeElement));
      if (!legacy) {
        assert.equal(await page.locator('.news-picker, .composition-picker, .brand-picker, .site-faq').count(), 0);
        assert.equal(await page.locator('#news-cards article').first().getAttribute('data-card'), 'Capa 3');
        assert.equal(await page.locator('.reviews article').count(), 0, 'No demo reviews in a build');
        await page.goto(origin + '/?marcas=1');
        assert.equal(await page.locator('.brand-picker, .composition-picker, .news-picker').count(), 0);
        const car = page.locator('#news-cards article.vehicle-card').first();
        const original = await car.locator('.card-detail-link').getAttribute('href');
        assert.equal(original, '/viaturas/' + slug);
        assert.equal(await page.locator('.brand-preview,.stock-brands').count(), 0);
        assert.equal(await rail.locator('a').count(), 8);
        await menu.click();
        assert.equal(await last.getAttribute('href'), '/viaturas?marca=Toyota');
        assert.ok(await fallback.isVisible());
        await page.keyboard.press('Escape');
        const clear = page.locator('#news-options').getByRole('button', { name: 'Limpar filtros' });
        const resetArea = page.locator('#news-options .reset');
        const resetHeight = () => resetArea.evaluate(el => el.getBoundingClientRect().height);
        assert.equal(await resetHeight(), 0, 'collapsed filters reserve no space for reset');
        if (width <= 700) await page.locator('.news-filters').click();
        assert.equal(await resetHeight(), 0, 'no reset space before choosing a filter');
        assert.equal(await clear.count(), 0);
        const firstBrand = page.locator('.brand-shortcuts button').first();
        await firstBrand.click();
        assert.equal(await firstBrand.getAttribute('aria-pressed'), 'true');
        assert.equal(await rail.locator('a').count(), 8);
        await resetArea.evaluate(el => Promise.allSettled(el.getAnimations().map(anim => anim.finished)));
        assert.ok((await resetArea.boundingBox()).height >= 44);
        await clear.click();
        assert.equal(await clear.count(), 0);
        await resetArea.evaluate(el => Promise.allSettled(el.getAnimations().map(anim => anim.finished)));
        assert.equal(await resetHeight(), 0);
        for (const choice of ['home-year', 'home-sort']) {
          const field = page.locator('#' + choice);
          await field.click();
          const popup = page.locator('#' + choice + '-list');
          await popup.evaluate(async menu => {
            await Promise.allSettled(menu.getAnimations().map(anim => anim.finished));
          });
          assert.ok(await popup.evaluate(menu => {
            const bounds = menu.getBoundingClientRect();
            const topOption = menu.firstElementChild.getBoundingClientRect();
            const y = topOption.top + topOption.height / 2;
            return bounds.left >= 0 && bounds.right <= innerWidth + 1 &&
              menu.scrollWidth <= menu.clientWidth + 1 &&
              menu.contains(document.elementFromPoint(bounds.right - 20, y));
          }), choice + ' options must be reachable over the vehicle cards');
          await page.keyboard.press('ArrowDown');
          await page.keyboard.press('Enter');
          await clear.waitFor();
          await field.click();
          await page.keyboard.press('Home');
          await page.keyboard.press('Enter');
          assert.equal(await clear.count(), 0);
        }
        await menu.click();
        assert.equal(await last.getAttribute('href'), '/viaturas?marca=Toyota');
        await page.keyboard.press('Escape');
        assert.equal(await car.locator('.card-detail-link').getAttribute('href'), original);
        assert.equal(await car.locator('.card-favorite button, .card-compare button').count(), 2);
        const discovery = page.locator('#news-cards .discover');
        assert.equal(await discovery.getAttribute('href'), '/viaturas');
        assert.equal(await discovery.evaluate(el => getComputedStyle(el).borderRadius),
          await car.evaluate(el => getComputedStyle(el).borderRadius));
        assert.equal(await car.getAttribute('data-card'), 'Capa 3');
        const model = await car.locator('h3').boundingBox();
        const version = await car.locator('.card-version').boundingBox();
        assert.ok(version.x >= model.x + model.width && version.y < model.y + model.height);
        const price = await car.locator('.card-price').boundingBox();
        const value = await car.locator('.card-price strong').boundingBox();
        const facts = car.locator('.card-specs');
        assert.ok(Math.abs(value.x + value.width - price.x - price.width) < 1);
        assert.ok((await facts.boundingBox()).y > price.y + price.height);
        assert.equal(await facts.evaluate(el => getComputedStyle(el).borderTopWidth), '0px');
        assert.equal(await car.locator('.card-price').evaluate(el =>
          getComputedStyle(el, '::before').borderTopWidth), '1px');
        assert.equal(await section.locator('#available-brands').count(), 1);
        // Decoration inside the photo link has no vehiclePhoto action. It cannot
        // change a loaded cover back to a placeholder or hold the entire grid.
        await car.scrollIntoViewIfNeeded();
        await page.waitForSelector('#news-cards article[data-photo-batch="shown"]');
        assert.equal(await car.evaluate(async article => {
          const decoration = document.createElement('img');
          decoration.className = 'ribbon-fabric';
          decoration.alt = '';
          decoration.src = article.querySelector('picture img').currentSrc;
          article.querySelector('.card-image').append(decoration);
          await new Promise(resolve => requestAnimationFrame(resolve));
          const state = article.dataset.photoBatch;
          decoration.remove();
          return state;
        }), 'shown');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        // A short drag stays on this service. Crossing halfway should snap
        // to the next card, even when reversing direction immediately.
        const photos = page.locator('#service-photos');
        await photos.evaluate(el => el.scrollIntoView({ block: 'center' }));
        const box = await photos.boundingBox();
        const step = await photos.evaluate(el =>
          el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left);
        async function dragService(fraction, position) {
          const start = box.x + box.width * (fraction > 0 ? .85 : .15);
          const y = box.y + box.height * .5;
          await page.mouse.move(start, y);
          await page.mouse.down();
          await page.mouse.move(start - step * fraction, y, { steps: 6 });
          await page.mouse.up();
          await page.waitForFunction(left => {
            const rail = document.getElementById('service-photos');
            return rail && Math.abs(rail.scrollLeft - left) < 1;
          }, position * step);
        }
        await dragService(.35, 0);
        await dragService(.65, 1);
        await dragService(-.35, 1);
        await dragService(-.65, 0);
        const services = photos.locator('a');
        await services.first().focus();
        for (const key of ['Tab', 'Shift+Tab']) {
          for (let i = 1; i < await services.count(); i++) {
            await page.keyboard.press(key);
            assert.ok(await photos.evaluate(row => {
              const link = document.activeElement;
              const bounds = row.getBoundingClientRect();
              const box = link.getBoundingClientRect();
              return link.parentElement === row && box.left >= bounds.left - 1 && box.right <= bounds.right + 1;
            }), 'The focused service must fit inside the rail');
          }
        }
      }
      await page.goto(origin + '/viaturas/' + slug);
      const facts = page.locator('.detail-facts');
      await facts.scrollIntoViewIfNeeded();
      const spec = facts.locator('img.spec-brand-logo');
      await spec.evaluate((img) => {
        img.loading = 'eager';
        return img.decode();
      });
      assert.ok(await spec.evaluate((img) => img.naturalWidth > 0));
      assert.match(await facts.innerText(), /nissan/i);
      if (!legacy)
        await facts.screenshot({ path: path.join(output, 'public-detail-' + width + '.png') });
      if (width === 1366 && legacy) {
        await page.route('**/*nissan*.svg', (route) => route.abort());
        await page.reload();
        await facts.scrollIntoViewIfNeeded();
        await page.waitForFunction(
          () => !document.querySelector('.detail-facts img.spec-brand-logo'),
        );
        assert.ok(
          (await facts.locator('dt').filter({ hasText: 'Marca' }).locator('svg').count()) > 0,
        );
        await page.goto(origin);
        await menu.click();
        await nissan.locator('img').waitFor({ state: 'hidden' });
        assert.ok(await nissan.locator('.make span').isVisible());
        assert.equal(await nissan.locator('.make span').textContent(), 'N');
        assert.ok(await nissan.isVisible());
      }
      assert.deepEqual(errors, []);
      await context.close();
      console.log(
        'PASS built public Nissan SSR/static200 + brands/detail ' + width + 'px legacy=' + legacy,
      );
    }
  await checkHomeReading(browser, origin, items => { reviews = items; });
  assert.ok(apiReads > 0);
  console.log('All fixture API requests were GET; no business data changed.');
} finally {
  await browser?.close();
  child.kill('SIGTERM');
  await new Promise((r) => {
    if (child.exitCode !== null) r();
    else child.once('exit', r);
  });
  await new Promise((r) => api.close(r));
}
