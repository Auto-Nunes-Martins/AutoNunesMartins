// Run after building the website: node --conditions=anm-runtime test/relatedVehicles.browser.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const listen = async (server) => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return 'http://127.0.0.1:' + server.address().port;
};
const fuels = ['GASOLINE', 'DIESEL', 'HYBRID', 'PLUGIN_HYBRID', 'ELECTRIC', 'LPG'];
const labels = ['Gasolina', 'Diesel', 'Híbrido', 'Híbrido Plug-in', 'Elétrico', 'GPL'];
const vehicle = (n) => ({
  slug: 'vehicle-' + String(n).padStart(12, '0'),
  brand: 'BMW',
  model: n ? 'Test ' + n : '530e',
  year: 2022,
  mileage: 189000,
  price: n === 1 ? null : '23450.00',
  fuel: fuels[n] ?? 'PLUGIN_HYBRID',
  currency: 'EUR',
  availability: 'AVAILABLE',
  photos: [],
  transmission: null,
  description: null,
});
const cars = fuels.map((_, n) => vehicle(n));
const url = (v) => '/viaturas/' + v.slug;
let mode = 'ok',
  requests = 0;
const api = createServer((req, res) => {
  const car = cars.find((item) => req.url.includes(item.slug));
  if (!car) return res.writeHead(404).end();
  res.setHeader('content-type', 'application/json');
  if (!req.url.endsWith('/related')) return res.end(JSON.stringify(car));
  requests++;
  const send = () => res.end(JSON.stringify(cars.filter((v) => v !== car)));
  if (mode === 'error') return res.writeHead(503).end();
  if (mode === 'invalid') return res.end('[{"bad":true}]');
  if (mode === 'slow') return setTimeout(send, 600);
  if (mode === 'timeout') return;
  send();
});
const app = createServer();
let browser;
try {
  const origin = await listen(app);
  process.env.INTERNAL_BACKEND_URL = await listen(api);
  process.env.ORIGIN = origin;
  const { handler } = await import('../build/handler.js');
  app.on('request', handler);
  for (const car of cars.slice(0, 2)) {
    const before = requests;
    const response = await fetch(origin + url(car));
    assert.equal(response.status, 200);
    const html = await response.text();
    const section = html.split('<section class="related')[1].split('</section>')[0];
    assert.ok(section.includes(car.price ? 'PREÇOS PRÓXIMOS DO SEU' : 'VIATURAS SEMELHANTES'));
    assert.doesNotMatch(section, /slide ghost|aria-label="A consultar sugestões/);
    const links = [...section.matchAll(/<a\b[^>]*card-detail-link[^>]*href="([^"]+)"/g)];
    assert.deepEqual(
      links.map((m) => m[1]),
      cars.filter((v) => v !== car).map(url),
    );
    assert.equal(requests - before, 1);
  }
  for (mode of ['error', 'invalid', 'timeout']) {
    const before = requests;
    const response = await fetch(origin + url(cars[0]), { signal: AbortSignal.timeout(4500) });
    assert.equal(response.status, 200);
    const reader = response.body.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    assert.ok(first.includes('530e'));
    let html = first;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      html += new TextDecoder().decode(part.value);
    }
    assert.ok(
      html.includes(mode === 'timeout' ? 'A consultar sugestões' : 'Explorar todas as viaturas'),
    );
    assert.equal(requests - before, 1);
  }
  console.log('Initial HTML links and optional request handling passed.');
  mode = 'ok';
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({
    reducedMotion: 'reduce',
    viewport: { width: 1440, height: 900 },
  });
  await page.route('**/*', (route) =>
    route.request().url().startsWith(origin) ? route.continue() : route.abort(),
  );
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (m) => {
    if (/hydration_mismatch/.test(m.text())) errors.push(m.text());
  });
  for (const [index, car] of cars.entries()) {
    await page.goto(origin + url(car));
    await page.waitForSelector('.related .viewport.enhanced');
    if (!index) {
      const decline = page.getByRole('button', { name: 'Recusar', exact: true });
      if (await decline.isVisible()) await decline.click();
    }
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1440, 1024, 768, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const specs = await page.locator('.quick-specs > span').evaluateAll((cells) =>
        cells.map((cell) => {
          const box = cell.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(cell);
          range.setEndBefore(cell.querySelector('small'));
          const rects = [];
          const text = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
          while (text.nextNode()) {
            if (!range.intersectsNode(text.currentNode) || !text.currentNode.textContent.trim())
              continue;
            const glyphs = document.createRange();
            glyphs.selectNodeContents(text.currentNode);
            rects.push(...glyphs.getClientRects());
          }
          return {
            value: range.toString().trim().replace(/\s+/g, ' '),
            lines: new Set(rects.map((r) => Math.round(r.top))).size,
            top: box.top,
            width: box.width,
            overflow: cell.scrollWidth - cell.clientWidth,
          };
        }),
      );
      const context = JSON.stringify({ width, specs });
      assert.deepEqual(
        specs.map((s) => s.value),
        ['2022', '189 000', labels[index]],
        context,
      );
      assert.deepEqual(
        specs.map((s) => s.lines),
        [1, 1, index === 3 ? 2 : 1],
        context,
      );
      assert.ok(
        specs.every((s) => s.top === specs[0].top && s.overflow <= 1),
        context,
      );
      if (process.env.SUMMARY_SCREENSHOTS && [1440, 390, 320].includes(width)) {
        await page
          .locator('.quick-specs')
          .evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.locator('.quick-specs').screenshot({
          path: process.env.SUMMARY_SCREENSHOTS + '/' + width + '-' + car.fuel + '.png',
          animations: 'disabled',
        });
      }
      if (index === 3)
        assert.equal(await page.locator('.quick-specs .plug-in').innerText(), 'Plug-in');
    }
  }
  const plain = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 800 },
  });
  await plain.route('**/*', (route) =>
    route.request().url().startsWith(origin) ? route.continue() : route.abort(),
  );
  await plain.goto(origin + url(cars[1]));
  const links = plain.locator('.related .card-detail-link');
  assert.equal(await links.count(), 5);
  assert.equal(
    await plain.locator('.related .viewport').evaluate((el) => getComputedStyle(el).overflowX),
    'auto',
  );
  await links.last().focus();
  assert.ok(await plain.locator('.related .viewport').evaluate((el) => el.scrollLeft > 0));
  await plain.close();
  mode = 'slow';
  const before = requests;
  await page.goto(origin + url(cars[1]), { waitUntil: 'commit' });
  await page.waitForSelector('.related .viewport.enhanced');
  assert.equal(requests - before, 1);
  const viewport = page.locator('.related .viewport');
  await viewport.press('ArrowRight');
  await page.waitForSelector('.position-indicators button:nth-child(2)[aria-current="true"]');
  await viewport.press('ArrowLeft');
  await page.waitForSelector('.position-indicators button:first-child[aria-current="true"]');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await viewport.focus();
    await page.waitForFunction(() => !document.querySelector('.carousel[data-moving]'));
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    const position = () =>
      page
        .locator('.related .slide[data-vehicle]')
        .first()
        .evaluate((el) => el.getBoundingClientRect().left);
    const start = await position();
    await viewport.press('ArrowRight');
    await page.waitForFunction(
      (initial) =>
        document.querySelector('.related .slide[data-vehicle]').getBoundingClientRect().left <
        initial - 2,
      start,
    );
    await viewport.press('ArrowLeft');
    await page.waitForSelector('.position-indicators button:first-child[aria-current="true"]');
    await page.waitForFunction(() => !document.querySelector('.carousel[data-moving]'));
    assert.ok(Math.abs((await position()) - start) < 1);
    assert.ok(await viewport.evaluate((el) => document.activeElement === el));
  }
  assert.deepEqual(errors, []);
  console.log(
    'Fuel summary: 6 fuels x 6 widths. Slow stream and carousel keyboard navigation passed.',
  );
} finally {
  await browser?.close();
  for (const server of [app, api]) {
    server.close();
    server.closeAllConnections();
  }
}
