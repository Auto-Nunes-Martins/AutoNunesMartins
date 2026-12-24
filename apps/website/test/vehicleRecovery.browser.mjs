// From apps/website after a build: node --conditions=anm-runtime test/vehicleRecovery.browser.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const listen = async (server) => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return 'http://127.0.0.1:' + server.address().port;
};
const cars = ['Alfa', 'Beta'].map((model, i) => {
  const slug = 'teste-' + i + '-123456abcdef';
  return {
    slug,
    brand: 'Marca',
    model,
    year: 2022,
    fuel: 'PLUGIN_HYBRID',
    mileage: 89000,
    price: i ? null : '23450.00',
    currency: 'EUR',
    transmission: 'MANUAL',
    availability: 'AVAILABLE',
    description: 'Exemplo local de ' + model,
    specifications: { seats: 5 },
    photos: [0, 1].map((n) => '/api/public/vehicles/' + slug + '/photos/' + n),
  };
});
const photo = readFileSync(
  new URL('../src/lib/assets/optimized/cabin/interior-crop-960.webp', import.meta.url),
);
const api = createServer((req, res) => {
  const path = new URL(req.url, 'http://fixture').pathname;
  const car = cars.find((item) => path.includes('/' + item.slug));
  if (car && path.includes('/photos/')) {
    res.writeHead(200, { 'content-type': 'image/webp', 'content-length': photo.length });
    return res.end(photo);
  }
  res.setHeader('content-type', 'application/json');
  if (path.endsWith('/related'))
    return res.end(JSON.stringify(cars.filter((item) => car && item !== car)));
  if (car) return res.end(JSON.stringify(car));
  if (path.includes('/sold-')) {
    res.statusCode = 404;
    return res.end(
      JSON.stringify({
        unavailableVehicle: {
          slug: 'sold-123456abcdef',
          brand: 'Marca',
          model: 'Gama',
          year: 2021,
          photo: null,
        },
      }),
    );
  }
  res.statusCode = path.includes('offline-') ? 503 : 404;
  res.end('{}');
});
const app = createServer();
let browser;
try {
  const origin = await listen(app);
  process.env.ORIGIN = origin;
  process.env.INTERNAL_BACKEND_URL = await listen(api);
  process.env.SITE_NOINDEX = 'false';
  const { handler } = await import('../build/handler.js');
  app.on('request', handler);
  const url = (slug) => origin + '/viaturas/' + slug;
  // Resolve the generated route number from this build, not a hard-coded asset hash.
  const manifest = readFileSync(
    new URL('../.svelte-kit/generated/client/app.js', import.meta.url),
    'utf8',
  );
  const route = manifest.match(/"\/viaturas\/\[slug\]":\s*\[~(\d+)\]/)?.[1];
  assert.ok(route);
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const mobile of [true, false]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 };
    for (const mode of [
      'normal',
      'js-network',
      'css-network',
      'js-404',
      'css-404',
      'js-first',
      'css-first',
      'css-retry',
      'no-js',
      'all-css',
      '404',
      'sold',
      '503',
    ]) {
      const expected = mode === 'sold' ? 404 : Number(mode) || 200;
      const car = cars[mode.endsWith('404') || mode === 'no-js' ? 1 : 0];
      const slug =
        expected === 200
          ? car.slug
          : (expected === 503 ? 'offline' : mode === 'sold' ? 'sold' : 'missing') + '-123456abcdef';
      const page = await browser.newPage({
        viewport,
        isMobile: mobile,
        hasTouch: mobile,
        javaScriptEnabled: mode !== 'no-js',
      });
      page.setDefaultTimeout(5000);
      const label = viewport.width + ' ' + mode;
      let failures = 0,
        documents = 0;
      const diagnostics = [];
      page.on('pageerror', (err) => {
        // With the entire app CSS offline, even Kit's error layout may reject its imports.
        if (
          mode === 'all-css' &&
          err.message.startsWith('Unable to preload CSS for ' + origin + '/_app/')
        )
          return;
        diagnostics.push(err.message);
      });
      page.on('console', (m) => {
        if (/hydration_mismatch/.test(m.text())) diagnostics.push(m.text());
      });
      await page.addInitScript(() => {
        window.seenRobots = [];
        new MutationObserver(() => {
          const meta = document.head?.querySelector('meta[name=robots]');
          if (meta) window.seenRobots.push(meta.content);
        }).observe(document, { childList: true, subtree: true });
      });
      await page.route('**/*', (r) => {
        const { origin: host, pathname, search } = new URL(r.request().url());
        if (host !== origin) return r.abort();
        if (r.request().isNavigationRequest()) documents++;
        const resource = mode.startsWith('js-') ? '/nodes/' : '/assets/';
        const block =
          mode === 'all-css'
            ? pathname.endsWith('.css')
            : mode.includes('-') &&
              mode !== 'no-js' &&
              pathname.includes(resource + route + '.') &&
              (!mode.endsWith('-first') || !failures) &&
              !(mode === 'css-retry' && search);
        if (!block) return r.continue();
        failures++;
        return mode.endsWith('404')
          ? r.fulfill({ status: 404, body: 'Not found' })
          : r.abort('failed');
      });
      try {
        const response = await page.goto(url(slug));
        const html = await response.text();
        const head = html.split('</head>')[0];
        assert.equal(response.status(), expected, label);
        if (expected !== 200) {
          assert.match(response.headers()['x-robots-tag'], /noindex/);
          assert.match(head, /name="robots" content="noindex/);
          await page.waitForSelector('.not-found');
          assert.equal(
            await page
              .locator('[data-vehicle-document], #vehicle-title, link[rel=canonical]')
              .count(),
            0,
          );
          assert.match(
            await page.title(),
            mode === 'sold'
              ? /Gama.*Já não disponível/
              : expected === 404
                ? /não encontrada/
                : /indisponível/,
          );
          assert.equal(await page.locator('.known-unavailable').count(), mode === 'sold' ? 1 : 0);
          console.log('Passed', label);
          continue;
        }
        assert.equal(response.headers()['x-robots-tag'], undefined);
        assert.doesNotMatch(head, /name="robots"/);
        assert.ok(head.includes('rel="canonical" href="' + url(slug) + '"'));
        assert.ok(html.includes('id="vehicle-title"') && html.includes('href="tel:'));
        const interactive = mode === 'normal' || mode.endsWith('-first');
        if (mode === 'all-css')
          await page.waitForSelector('html[data-site-styles=unavailable]', { state: 'attached' });
        else if (mode !== 'no-js')
          await page.waitForSelector(
            interactive
              ? '.public-detail:not([data-vehicle-document])'
              : '[data-preserved-listing] .public-detail',
            { state: 'attached' },
          );
        const decline = page.getByRole('button', { name: 'Recusar', exact: true }).first();
        if (mode !== 'all-css' && (await decline.isVisible())) await decline.click();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        if (mode !== 'normal' && mode !== 'no-js')
          assert.ok(failures > 0 && (mode === 'all-css' || failures <= 4), label);
        assert.equal(documents, 1);
        assert.equal(page.url(), url(slug));
        assert.equal(await page.locator('head meta[name=robots], .not-found').count(), 0);
        assert.equal(
          await page.locator('head link[rel=canonical]').getAttribute('href'),
          url(slug),
        );
        assert.equal(await page.locator('head script[type="application/ld+json"]').count(), 2);
        assert.ok((await page.title()).includes(car.model));
        if (mode !== 'no-js') assert.deepEqual(await page.evaluate(() => window.seenRobots), []);
        const title = page.locator('#vehicle-title');
        const cover = page.locator('.vehicle-photo .photo-rail-slide:first-child img');
        const call = page.locator('.purchase-call');
        const other = cars.find((item) => item !== car);
        const link = page.locator('.related .card-detail-link');
        assert.ok((await title.innerText()).includes(car.model));
        assert.match(
          (await page.locator('.purchase-price strong').innerText()).replace(/\s/g, ''),
          car.price ? /23450€/ : /sobconsulta/i,
        );
        assert.match(await page.locator('.quick-specs').innerText(), /2022/);
        assert.ok((await page.locator('.vehicle-description').innerText()).includes(car.model));
        assert.match(await call.getAttribute('href'), /^tel:\+\d+$/);
        assert.equal(await link.getAttribute('href'), '/viaturas/' + other.slug);
        assert.ok(await cover.evaluate((img) => img.complete && img.naturalWidth > 0));
        for (const el of [
          title,
          cover,
          call,
          link,
          page.locator('.purchase-price strong'),
          page.locator('.quick-specs'),
        ]) {
          assert.ok(await el.isVisible(), label + ' hidden ' + el);
          const box = await el.boundingBox();
          assert.ok(
            box.x >= -1 && box.x + box.width <= viewport.width + 1,
            label + ' clipped ' + el + ' ' + JSON.stringify(box),
          );
        }
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          label + ' horizontal overflow',
        );
        if (
          process.env.RECOVERY_SHOTS &&
          ['normal', 'js-network', 'css-network', 'all-css', 'no-js'].includes(mode)
        )
          await page.screenshot({
            path: process.env.RECOVERY_SHOTS + '/' + viewport.width + '-' + mode + '.png',
            animations: 'disabled',
          });
        await call.click({ trial: true });
        assert.equal(
          await page.locator('.vehicle-photo [data-swipe-surface]').first().isEnabled(),
          interactive,
        );
        assert.equal(await page.locator('.purchase > .pill.primary').isVisible(), interactive);
        if (!interactive)
          assert.equal(await page.locator('#site-style-fallback').isVisible(), false);
        assert.equal(
          await page.locator('.original-form-divider form').first().isVisible(),
          interactive,
        );
        if (interactive) {
          await page.locator('.purchase > .pill.primary').click();
          await page.waitForSelector('dialog[open]');
          await page.keyboard.press('Escape');
        }
        if (mode === 'js-network' || mode === 'css-network' || mode === 'normal') {
          await link.click();
          await page.waitForURL(url(other.slug));
          await page.waitForFunction(
            (name) => document.querySelector('#vehicle-title')?.textContent.includes(name),
            other.model,
          );
          assert.equal(
            await page.locator('head link[rel=canonical]').getAttribute('href'),
            url(other.slug),
          );
          assert.equal(await page.locator('head meta[name=robots]').count(), 0);
          assert.equal(documents, interactive ? 1 : 2);
        }
        assert.deepEqual(diagnostics, []);
      } catch (e) {
        console.error(label, failures, diagnostics, await page.title());
        throw e;
      } finally {
        await page.close();
      }
      console.log('Passed', label);
    }
  }
} finally {
  await browser?.close();
  for (const s of [app, api]) {
    s.close();
    s.closeAllConnections();
  }
}
