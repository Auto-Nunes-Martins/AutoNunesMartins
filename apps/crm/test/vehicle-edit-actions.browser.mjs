// Actual edit page and components; requests and saved vehicles are isolated fixtures.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, realpath } from 'node:fs/promises';
import { createServer as httpServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium, expect } from '@playwright/test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
const id = 'c000000000000000000000001';
const photo = `${id}/00000000-0000-4000-8000-000000000002.webp`;
const image =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><rect width="400" height="240" fill="gray"/></svg>',
  );
function fixture(query = '') {
  const empty = query.includes('empty'),
    blocked = query.includes('blocked');
  return {
    vehicle: {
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
      status: blocked ? 'DOCS_PENDING' : 'AVAILABLE',
      acquisitionDate: '2026-01-01',
      description: 'Notas internas',
      pendingDocFlags: { financing: false, imt: false, registration: false, docs: false },
      sale: null,
      soldDate: null,
      updatedAt: '2026-10-28T00:00:00.000Z',
      photos: empty ? [] : [photo],
      webPublished: query.includes('detail'),
      publicSlug: query.includes('detail') ? 'vehicle-aaaaaaaaaaaa' : null,
      publicDescription: 'Descrição pública confirmada.',
      publicTransmission: null,
      publicSpecifications: null,
      expenses: [
        {
          id: 'expense-1',
          category: 'REPAIR',
          description: 'Reparação confirmada',
          amount: '120.00',
          date: '2026-10-20',
        },
      ],
      expensesTotal: '120.00',
      figures: {
        margin: '9000.00',
        vatAmount: '1682.93',
        commission: '0.00',
        realProfit: '7197.07',
      },
    },
    homepageHighlight: 'none',
    signedPhotos: empty ? [] : [{ path: photo, url: image }],
  };
}
const fixtureStates = new Map();
const photoSources = [
  'dacia',
  'dacia_rear',
  'dacia_side',
  'dacia_gallery_04',
  'dacia_gallery_05',
  'dacia_gallery_06',
];
async function reviewPhotos() {
  // Local screenshots use existing licensed demonstration photos. CI can use the six colour fixtures.
  const { default: sharp } = await import('sharp');
  return Promise.all(
    photoSources.map(async (key, i) => {
      const file = path.resolve(appRoot, '../../.cache/demo-cover-sources', key + '.jpg');
      try {
        return {
          contentType: 'image/jpeg',
          body: await sharp(await readFile(file))
            .rotate()
            .resize({ width: 780, withoutEnlargement: true })
            .jpeg()
            .toBuffer(),
        };
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return {
          contentType: 'image/svg+xml',
          body: decodeURIComponent(image.split(',')[1]).replace(
            'gray',
            ['gray', 'silver', 'navy', 'tan', 'teal', 'maroon'][i],
          ),
        };
      }
    }),
  );
}
// Sample actual viewport positions while the panel is still growing or shrinking.
async function checkConcurrentScroll(button, selector) {
  const frames = await button.evaluate(async (el, selector) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const start = window.scrollY;
    const samples = [];
    el.click();
    const until = performance.now() + 520;
    while (performance.now() < until) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      samples.push({
        height: document.querySelector(selector)?.getBoundingClientRect().height ?? 0,
        moved: Math.abs(window.scrollY - start),
      });
    }
    return samples;
  }, selector);
  const heights = frames.map((frame) => frame.height);
  const min = Math.min(...heights),
    max = Math.max(...heights);
  assert.ok(
    frames.some((frame) => frame.height > min + 3 && frame.height < max - 3 && frame.moved > 3),
    'viewport moves during the disclosure',
  );
}

test('homepage framing follows the opening and closing panel', async () => {
  const key = 'highlight-follow';
  fixtureStates.set(key, {
    editor: {
      revision: null,
      items: [{ vehicleId: id, photoPath: photo }],
      candidates: [{ id, brand: 'Dacia', model: 'Jogger', year: 2022, photoPaths: [photo] }],
    },
  });
  const context = await browser.newContext({
    viewport: { width: 1100, height: 800 },
    extraHTTPHeaders: { 'x-review-case': key },
  });
  try {
    const page = await context.newPage();
    await page.route('**/site/destaques/fotografias?*', (route) =>
      route.fulfill({ json: { photos: [{ path: photo, url: image, width: 400, height: 240 }] } }),
    );
    await page.goto(origin + '/site/destaques');
    await page.addStyleTag({ content: 'main {padding-block: 900px !important}' });
    const button = page.getByRole('button', { name: /^Enquadrar / });
    await button.waitFor();
    await checkConcurrentScroll(button, '.framing-panel');
    await checkConcurrentScroll(button, '.framing-panel');
  } finally {
    fixtureStates.delete(key);
    await context.close();
  }
});

for (const width of [390, 1366])
  test(
    `Facebook publication from a live Website listing at ${width}px`,
    { timeout: 90000 },
    async () => {
      const key = 'facebook-' + width;
      const saved = fixture('detail');
      const images = await reviewPhotos();
      saved.vehicle.brand = 'Dacia';
      saved.vehicle.model = 'Jogger';
      saved.vehicle.photos = Array.from({ length: 20 }, (_, i) =>
        photo.replace('000000000002.webp', String(i + 1).padStart(12, '0') + '.webp'),
      );
      saved.signedPhotos = saved.vehicle.photos.map((path, i) => ({
        path,
        url: origin + '/qa/facebook-photos/' + i + '.jpg',
        width: i >= 18 ? 240 : 780,
        height: i >= 18 ? 400 : 520,
      }));
      saved.vehicle.publicSpecifications = { equipment: ['GPS'] };
      fixtureStates.set(key, saved);
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: width === 390 ? 'reduce' : 'no-preference',
        extraHTTPHeaders: { 'x-review-case': key },
      });
      const page = await context.newPage(),
        calls = [],
        errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      let posts = [],
        saves = 0,
        failLookup = false;
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname.startsWith('/qa/facebook-photos/')) {
          const index = Number.parseInt(path.basename(url.pathname), 10);
          if (index >= 18) {
            const fill = index === 18 ? 'gray' : 'navy';
            return route.fulfill({
              contentType: 'image/svg+xml',
              body: `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="400"><rect width="240" height="400" fill="${fill}"/></svg>`,
            });
          }
          return route.fulfill(images[index % 6]);
        }
        if (url.pathname.endsWith('/editar/save')) {
          if (req.method() === 'POST') {
            saves++;
            const { facebook, publication } = req.postDataJSON();
            assert.equal(
              publication,
              undefined,
              'Website stays published without a second publication',
            );
            assert.equal(facebook.gallery, 'Texto escolhido');
            assert.deepEqual(
              facebook.galleryPaths,
              [3, 2, 4, 5, 6, 7].map((n) => saved.vehicle.photos[n - 1]),
            );
            assert.equal(facebook.arrival, null);
            assert.equal(facebook.pageId, '123');
            posts = [
              {
                kind: 'arrival',
                state: 'published',
                publishedAt: new Date().toISOString(),
                remoteId: '123_1',
              },
              {
                kind: 'gallery',
                state: 'queued',
                dueAt: new Date(Date.now() + 86400000).toISOString(),
              },
            ];
            return route.fulfill({
              json: {
                ok: true,
                facebookOutcome: 'accepted',
                facebookNotice: 'Pedido de publicação registado.',
              },
            });
          }
          return route.fulfill({ json: saved });
        }
        if (!url.pathname.endsWith('/facebook')) return route.continue();
        calls.push(req.method());
        if (failLookup && req.method() === 'GET') return route.fulfill({ status: 503 });
        if (req.method() === 'POST') {
          const value = req.postDataJSON();
          assert.equal(value.action, 'cancel');
          posts[1] = { kind: 'gallery', state: 'cancelled', detail: 'Cancelada no CRM.' };
        }
        return route.fulfill({ json: { page: { id: '123', name: 'Página de teste' }, posts } });
      });
      try {
        const response = await page.goto(origin, {
          waitUntil: 'domcontentloaded',
          timeout: 60_000,
        });
        if (!response?.ok()) assert.fail(await response?.text());
        await page.waitForFunction(() => window.reviewReady, undefined, { timeout: 60_000 });
        if (width === 390)
          await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
        const panel = page.locator('#publicacao-facebook');
        const fb = page.getByRole('checkbox', { name: 'Facebook', exact: true });
        const send = page.locator('#vehicle-edit-actions .edit-actions .primary');
        await expect(panel.getByRole('button', { name: /^Publicar no Facebook$/i })).toHaveCount(0);
        assert.equal(await fb.isChecked(), false);
        assert.deepEqual(calls, []);
        const header = page.locator('.edit-heading');
        await expect(
          header.getByRole('heading', { name: /Editar viatura Dacia Jogger/ }),
        ).toBeVisible();
        await expect(header.locator('.vehicle-plate')).toHaveText(/^Matrícula\s+P\s+AA-00-AA$/);
        if (width === 1366) {
          const title = await header.locator('.edit-identity').boundingBox();
          const channels = await header.locator('.published-channels').boundingBox();
          assert.ok(Math.abs(title.y + title.height / 2 - channels.y - channels.height / 2) < 3);
        }
        const photos = page.locator('.photo-draft');
        await expect(photos).not.toContainText(/sete dias|Licenças do conversor|50 MB/);
        await expect(
          photos.locator('.organize-heading').getByRole('button', { name: 'Escolher fotografias' }),
        ).toBeDisabled();
        await expect(photos.locator('.organize-panel .photo-capacity')).toContainText(
          'Limite de 20 fotografias',
        );
        await expect(photos.locator('.photo-notice')).toHaveCount(0);
        await expect(panel.getByRole('checkbox', { name: 'Publicar no Website' })).toBeChecked();
        const site = panel.getByRole('button', { name: 'Website · detalhes de publicação' });
        const social = panel.getByRole('button', { name: 'Facebook · detalhes de publicação' });
        const destinations = panel.locator('.channel[aria-expanded]');
        await expect(destinations).toHaveCount(6);
        await expect(panel.locator('.channel[aria-expanded="true"]')).toHaveCount(0);
        await site.click();
        await expect(site).toHaveAttribute('aria-expanded', 'true');
        await expect(panel.getByRole('link', { name: 'Ver ficha pública' })).toBeVisible();
        const shot = (name, locator = panel) =>
          locator.screenshot({
            path: path.join(appRoot, '.svelte-kit', `publicacao-${name}-${width}.png`),
            animations: 'disabled',
            style: '.edit-save-top{visibility:hidden!important}',
          });
        await expect(header.getByRole('img', { name: 'Website' })).toBeVisible();
        const summary = panel.getByRole('group', { name: 'Resumo dos destinos' });
        await expect(summary.getByText('Publicado em', { exact: true })).toBeVisible();
        await expect(summary.getByRole('img', { name: 'Website publicado' })).toBeVisible();
        const summaryBounds = await summary.boundingBox();
        const badgeBounds = await summary
          .getByRole('img', { name: 'Website publicado' })
          .boundingBox();
        assert.ok(summaryBounds.height - badgeBounds.height >= (width === 390 ? 8 : 12));
        assert.ok(
          (await panel.locator(':scope > header').boundingBox()).height <=
            (width === 390 ? 48 : 58),
        );
        // The form describes the current channels. The heading offers a public link.
        await expect(summary.getByText('Publicado em', { exact: true })).toHaveCSS(
          'font-size',
          '12px',
        );
        const siteLink = header.getByRole('link', { name: /Ver no site/ });
        await expect(siteLink).toHaveAttribute('target', '_blank');
        await expect(siteLink.locator('.caption')).toHaveCSS('font-size', '13px');
        assert.ok((await siteLink.boundingBox()).height >= 44);
        await expect(
          summary.getByRole('img', { name: 'Website publicado' }).locator('svg'),
        ).toHaveCSS('width', width === 390 ? '18px' : '20px');
        await expect(site.locator('.channel-status')).toHaveClass(/sr-only/);
        await shot('website');
        await site.click();
        await shot('destinos');
        if (width === 1366) {
          for (const name of ['Website', 'Facebook', 'Instagram', 'OLX']) {
            const toggle = panel.getByRole('button', { name: new RegExp('^' + name + ' ·') });
            const directions = [];
            for (const opening of [true, false]) {
              const measure = await toggle.evaluate(async (button) => {
                const fold = document.getElementById(button.getAttribute('aria-controls'));
                await Promise.allSettled(fold.getAnimations().map((a) => a.finished));
                const samples = [];
                button.click();
                let start;
                const finished = new Promise((resolve) => {
                  fold.addEventListener('transitionstart', function run(e) {
                    if (e.target !== fold || e.propertyName !== 'grid-template-rows') return;
                    fold.removeEventListener('transitionstart', run);
                    start = performance.now();
                  });
                  fold.addEventListener('transitionend', function end(e) {
                    if (e.target !== fold || e.propertyName !== 'grid-template-rows') return;
                    fold.removeEventListener('transitionend', end);
                    resolve(e.elapsedTime * 1000);
                  });
                });
                let active = true;
                const sample = () => {
                  if (start != null)
                    samples.push({
                      ms: performance.now() - start,
                      height: fold.getBoundingClientRect().height,
                    });
                  if (active) requestAnimationFrame(sample);
                };
                requestAnimationFrame(sample);
                const ms = await finished;
                active = false;
                return {
                  ms,
                  samples,
                  full: Math.max(
                    fold.getBoundingClientRect().height,
                    ...samples.map((s) => s.height),
                  ),
                };
              });
              assert.equal(measure.ms, 320);
              const half = measure.samples.reduce((best, s) =>
                Math.abs(s.height / measure.full - 0.5) < Math.abs(best.height / measure.full - 0.5)
                  ? s
                  : best,
              );
              assert.ok(
                Math.abs(half.height / measure.full - 0.5) < 0.18,
                name + ' has intermediate frames',
              );
              directions.push(Math.round(half.ms));
            }
            console.log(
              name + ' · metade da altura ao abrir/fechar (ms): ' + directions.join(' / '),
            );
            assert.ok(
              Math.abs(directions[0] - directions[1]) < 80,
              name + ' has comparable opening and closing motion',
            );
          }
        }
        for (const channel of ['Instagram', 'OLX', 'Standvirtual', 'PiscaPisca']) {
          const previewSwitch = panel.getByRole('checkbox', { name: 'Publicar no ' + channel });
          await expect(previewSwitch).toBeDisabled();
          await expect(previewSwitch).not.toBeChecked();
          await panel.getByRole('button', { name: channel + ' · pré-visualização' }).click();
          const format = panel.getByRole('region', { name: 'Pré-visualização de ' + channel });
          await expect(format.getByRole('img', { name: 'Fotografia 1 de 20' })).toBeVisible();
          await format.getByRole('button', { name: 'Fotografia seguinte' }).click();
          await expect(format.getByRole('img', { name: 'Fotografia 2 de 20' })).toBeVisible();
          await expect(format.getByRole('checkbox')).toHaveCount(0);
          if (width === 1366) await shot(channel.toLowerCase(), format);
        }
        assert.deepEqual(calls, []);
        await social.click();
        await expect(fb).not.toBeChecked();
        assert.deepEqual(calls, []);
        failLookup = true;
        const heading = panel.locator(':scope > header');
        const headingHeight = (await heading.boundingBox()).height;
        await expect(panel.getByText('O que quer publicar?')).toBeVisible();
        await expect(panel.locator('.post-image img')).toHaveCount(4);
        assert.deepEqual(calls, []);
        await panel.getByRole('checkbox', { name: 'Anúncio de chegada' }).check();
        await expect(fb).toBeChecked();
        await expect(panel.getByRole('checkbox', { name: 'Galeria da viatura' })).not.toBeChecked();
        await panel.getByRole('checkbox', { name: 'Galeria da viatura' }).check();
        await expect(panel.getByText('Não foi possível confirmar a Página.')).toBeVisible();
        await expect(social).toHaveAccessibleDescription('Ligação por confirmar');
        assert.equal((await heading.boundingBox()).height, headingHeight);
        await expect(panel.getByRole('button', { name: 'Posts e agendamentos' })).toHaveAttribute(
          'aria-expanded',
          'false',
        );
        await expect(
          panel.getByRole('button', { name: 'Tentar novamente', exact: true }),
        ).toHaveCount(1);
        await shot('facebook-pagina-indisponivel');
        const headerHeight = (await social.boundingBox()).height;
        await social.click();
        await expect(social).toHaveAttribute('aria-expanded', 'false');
        assert.equal((await social.boundingBox()).height, headerHeight);
        await social.click();
        failLookup = false;
        await panel.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
        await page.getByText('Página · Página de teste', { exact: true }).waitFor();
        await expect(
          panel.getByRole('button', { name: 'Tentar novamente', exact: true }),
        ).toHaveCount(0);
        const arrival = page.getByRole('checkbox', { name: 'Anúncio de chegada' });
        const gallery = page.getByRole('checkbox', { name: 'Galeria da viatura' });
        assert.equal(await arrival.isChecked(), true);
        assert.equal(await gallery.isChecked(), true);
        await page.getByText('24 horas após a confirmação do anúncio', { exact: true }).waitFor();
        await expect(panel.getByRole('textbox')).toHaveCount(0);
        const reviewArrival = panel.getByRole('button', {
          name: 'Rever texto e fotografias · Anúncio de chegada',
        });
        const reviewGallery = panel.getByRole('button', {
          name: 'Rever texto e fotografias · Galeria da viatura',
        });
        await expect(panel.getByText('Todas as fotografias (20)')).toBeVisible();
        await expect(social).toHaveAccessibleDescription('Publicar ao guardar');
        await expect(summary.getByText('A publicar', { exact: true })).toBeVisible();
        await expect(
          summary.getByRole('img', { name: 'Facebook selecionado para publicação' }),
        ).toBeVisible();
        await expect(
          page.locator('.edit-heading .published-channels').getByRole('img', { name: 'Facebook' }),
        ).toHaveCount(0);
        await shot('facebook');
        await fb.focus();
        await page.keyboard.press('Tab');
        await expect(arrival).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(reviewArrival).toBeFocused();
        if (width === 1366)
          await checkConcurrentScroll(reviewArrival, '[id$="-review-arrival"] .review-body');
        else await reviewArrival.press('Enter');
        const arrivalEditor = panel.locator(
          '[id="' + (await reviewArrival.getAttribute('aria-controls')) + '"]',
        );
        const galleryEditor = panel.locator(
          '[id="' + (await reviewGallery.getAttribute('aria-controls')) + '"]',
        );
        const arrivalText = panel.getByLabel('Descrição do anúncio');
        const automatic = await arrivalText.inputValue();
        const expectFramed = async (button, content) => {
          await expect
            .poll(async () =>
              button.evaluate(
                (el, panelId) => {
                  const row = el.getBoundingClientRect();
                  const bottom = document.getElementById(panelId).getBoundingClientRect().bottom;
                  const top =
                    (parseFloat(getComputedStyle(el).getPropertyValue('--crm-sticky-offset')) ||
                      76) +
                    (getComputedStyle(document.querySelector('.edit-save-top')).position ===
                    'sticky'
                      ? document.querySelector('.edit-save-top').getBoundingClientRect().height
                      : 0) +
                    16;
                  return Math.abs(
                    row.top - top - Math.max(0, (innerHeight - top - 16 - (bottom - row.top)) / 2),
                  );
                },
                await content.getAttribute('id'),
              ),
            )
            .toBeLessThan(5);
        };
        await expect(arrivalEditor.locator('.tile img')).toHaveCount(1);
        await expectFramed(reviewArrival, arrivalEditor);
        await arrivalText.fill('Chegada em teste');
        await expect(arrivalEditor.locator('.post-text')).toHaveText('Chegada em teste');
        await panel.getByRole('button', { name: 'Repor proposta automática' }).click();
        await expect(arrivalText).toHaveValue(automatic);
        await reviewGallery.focus();
        await reviewGallery.press('Space');
        await expect(reviewArrival).toHaveAttribute('aria-expanded', 'false');
        await expect(panel.getByRole('textbox')).toHaveCount(1);
        await expectFramed(reviewGallery, galleryEditor);
        await reviewArrival.click();
        await expectFramed(reviewArrival, arrivalEditor);
        await reviewGallery.click();
        await expectFramed(reviewGallery, galleryEditor);
        const galleryText = panel.getByLabel('Descrição do post de galeria');
        assert.match(await galleryText.inputValue(), /GPS/);
        await expect(galleryEditor.locator('.more-count')).toHaveText('Mais 16');
        const picker = galleryEditor.locator('.picker');
        await expect(picker).toHaveAttribute('open', '');
        await expect(picker.getByRole('button', { pressed: true })).toHaveCount(20);
        assert.equal(
          await picker.locator('.choices').evaluate((el) => el.scrollWidth > el.clientWidth),
          false,
        );
        const clear = picker.getByRole('button', { name: 'Limpar seleção de fotografias' });
        const choose = (n) =>
          picker.getByRole('button', { name: new RegExp('^Fotografia da ficha ' + n + ',') });
        const tiles = galleryEditor.locator('.tile');
        const tileBoxes = () =>
          tiles.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
        const stacked = ([first, second]) => {
          assert.ok(Math.abs(first.x - second.x) <= 1 && Math.abs(first.width - second.width) <= 1);
          assert.ok(first.bottom < second.top);
        };
        await clear.click();
        await choose(19).press('Space');
        await expect(tiles).toHaveCount(1);
        const fittedPortrait = await tiles.locator('img').evaluate(async (img) => {
          await img.decode();
          const mosaic = img.closest('.mosaic').getBoundingClientRect();
          return {
            naturalRatio: img.naturalWidth / img.naturalHeight,
            width: mosaic.width,
            height: mosaic.height,
            viewportHeight: innerHeight,
            fit: getComputedStyle(img).objectFit,
          };
        });
        assert.ok(fittedPortrait.naturalRatio < 1);
        assert.ok(
          fittedPortrait.height <=
            Math.min(fittedPortrait.width, fittedPortrait.viewportHeight * 0.6, 420) + 1,
        );
        assert.equal(fittedPortrait.fit, 'contain');
        await choose(20).press('Space');
        await expect(tiles).toHaveCount(2);
        stacked(await tileBoxes());
        await clear.click();
        assert.equal(saves, 0);
        for (let n = 1; n <= 7; n++) {
          await choose(n).press('Space');
          await expect(tiles).toHaveCount(Math.min(5, n));
          await expect(picker.getByRole('button', { pressed: true })).toHaveCount(n);
          const more = galleryEditor.locator('.more-count');
          if (n > 5) await expect(tiles.last().locator('.more-count')).toHaveText(`Mais ${n - 4}`);
          else await expect(more).toHaveCount(0);
          await galleryEditor
            .locator('.tile img')
            .evaluateAll((els) => Promise.all(els.map((el) => el.decode())));
          const boxes = await tileBoxes();
          const close = (a, b) =>
            assert.ok(Math.abs(a - b) <= 1, `${a} and ${b} differ at ${n} photos`);
          if (n === 2) {
            stacked(boxes);
          } else if (n === 3 || n === 4) {
            const row = boxes.slice(1);
            close(boxes[0].x, row[0].x);
            close(boxes[0].right, row.at(-1).right);
            for (const cell of row) close(cell.top, row[0].top);
            assert.ok(boxes[0].bottom < row[0].top && boxes[0].height > row[0].height);
          } else if (n >= 5) {
            close(boxes[0].top, boxes[2].top);
            close(boxes[1].bottom, boxes[4].bottom);
            close(boxes[0].x, boxes[1].x);
            close(boxes[2].x, boxes[3].x);
            close(boxes[3].x, boxes[4].x);
            assert.ok(boxes[0].right < boxes[2].left && boxes[1].height > boxes[4].height);
          }
          if (width === 1366) await shot('mosaico-' + n, galleryEditor.locator('.preview'));
        }
        await shot('compositor', galleryEditor.locator('.editor'));
        await choose(1).click();
        await picker.getByLabel('Fotografia a mover').selectOption(saved.vehicle.photos[2]);
        await picker.getByRole('button', { name: 'Mover fotografia para antes' }).press('Enter');
        await expect(choose(3)).toHaveAttribute('aria-label', /posição 1/);
        await expect(galleryEditor.locator('.tile img').first()).toHaveAttribute('src', /2[.]jpg$/);
        if (width === 390) {
          await page.setViewportSize({ width: 320, height: 750 });
          assert.equal(await panel.evaluate((el) => el.scrollWidth > el.clientWidth), false);
          assert.equal(
            await picker.locator('.choices').evaluate((el) => el.scrollWidth > el.clientWidth),
            false,
          );
          await page.setViewportSize({ width, height: 900 });
        }
        await galleryText.fill(Array(18).fill('Descrição completa da viatura.').join('\n'));
        await expect
          .poll(() => galleryText.evaluate((el) => el.scrollHeight <= el.clientHeight + 1))
          .toBe(true);
        await galleryText.fill('Texto escolhido');
        await expect(galleryEditor.locator('.post-text')).toHaveText('Texto escolhido');
        await social.click();
        await social.click();
        await expect(reviewGallery).toHaveAttribute('aria-expanded', 'false');
        await reviewGallery.click();
        await expect(galleryText).toHaveValue('Texto escolhido');
        await site.click();
        await expect(social).toHaveAttribute('aria-expanded', 'false');
        await expect(fb).toBeChecked();
        await expect(panel.getByRole('link', { name: 'Ver ficha pública' })).toBeVisible();
        await social.click();
        await expect(site).toHaveAttribute('aria-expanded', 'false');
        await expect(reviewGallery).toHaveAttribute('aria-expanded', 'false');
        await reviewGallery.click();
        await expect(galleryText).toHaveValue('Texto escolhido');
        await expect(choose(3)).toHaveAttribute('aria-label', /posição 1/);
        await reviewGallery.click();
        await expect(panel.getByRole('textbox')).toHaveCount(0);
        await reviewGallery.click();
        assert.equal(await galleryText.inputValue(), 'Texto escolhido');
        await arrival.uncheck();
        await expect(social).toHaveAccessibleDescription('Publicar galeria ao guardar');
        await expect(page.locator('.timing')).toHaveText(['Agora, ao confirmar']);
        await gallery.uncheck();
        await expect(panel.getByRole('textbox')).toHaveCount(0);
        await expect(fb).not.toBeChecked();
        await expect(panel.getByText('O que quer publicar?')).toBeVisible();
        await expect(send).toBeDisabled();
        assert.equal(saves, 0);
        await arrival.check();
        await expect(page.locator('.timing')).toHaveText(['Agora, ao confirmar']);
        await gallery.check();
        await reviewGallery.click();
        assert.equal(await galleryText.inputValue(), 'Texto escolhido');
        assert.equal(
          await page
            .locator('#publicacao-facebook')
            .evaluate((el) => el.scrollWidth > el.clientWidth),
          false,
        );
        await send.click();
        await expect(page.locator('[data-save-progress]')).toContainText('Gravação concluída');
        const publications = panel.getByRole('button', { name: 'Posts e agendamentos' });
        await expect(publications).toHaveAttribute('aria-expanded', 'false');
        await publications.click();
        await page.getByText(/Agendada para/).waitFor();
        await expect(
          page.locator('.edit-heading .published-channels').getByRole('img', { name: 'Facebook' }),
        ).toBeVisible();
        await expect(social).toHaveAccessibleDescription('Galeria agendada');
        assert.equal(
          await panel
            .getByRole('button', { name: 'Posts e agendamentos' })
            .getAttribute('aria-expanded'),
          'true',
        );
        await shot('historico', panel.locator('.facebook-body:visible'));
        const cancelGallery = page.getByRole('button', { name: 'Cancelar galeria' });
        if (width === 1366) {
          await cancelGallery.hover();
          await expect(cancelGallery).toHaveCSS('box-shadow', 'none');
          await expect(cancelGallery).toHaveCSS('text-decoration-line', 'underline');
        }
        await cancelGallery.click();
        await page.getByText('Cancelada no CRM.').waitFor();
        await expect(social).toHaveAccessibleDescription('Galeria cancelada');
        await publications.click();
        await expect(publications).toHaveAttribute('aria-expanded', 'false');
        failLookup = true;
        await publications.click();
        await expect(panel.getByText('Não foi possível carregar os posts.')).toBeVisible();
        await expect(panel.getByText('Cancelada no CRM.')).toBeVisible();
        const retry = panel.getByRole('button', { name: 'Tentar novamente', exact: true });
        await expect(retry).toHaveCount(1);
        failLookup = false;
        await retry.click();
        await expect(retry).toHaveCount(0);
        assert.equal(saves, 1);
        assert.equal(calls.filter((method) => method === 'POST').length, 1);
        assert.deepEqual(errors, []);
      } finally {
        fixtureStates.delete(key);
        await context.close();
      }
    },
  );
for (const width of [1366, 390])
  test(
    `the first expansion of Facebook posts waits for the initial result at ${width}px`,
    { timeout: 90000 },
    async () => {
      const key = 'first-facebook-history-' + width;
      fixtureStates.set(key, fixture('detail'));
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        extraHTTPHeaders: { 'x-review-case': key },
      });
      const page = await context.newPage();
      let respond;
      await page.route('**/facebook', async (route) => {
        if (!respond)
          await new Promise((resolve) => {
            respond = resolve;
          });
        return route.fulfill({
          json: {
            page: { id: '123', name: 'Página de teste' },
            posts: [
              { kind: 'arrival', state: 'published', remoteId: '123_1' },
              { kind: 'gallery', state: 'queued', dueAt: '2026-12-01T17:00:00.000Z' },
            ],
          },
        });
      });
      try {
        await page.goto(origin);
        await page.waitForFunction(() => window.reviewReady);
        await page.getByRole('button', { name: 'Facebook · detalhes de publicação' }).click();
        const posts = page.getByRole('button', { name: 'Posts e agendamentos', exact: true });
        const area = page.locator('.history-panel');
        await posts.click();
        await expect.poll(() => Boolean(respond)).toBe(true);
        await expect(posts).toHaveAttribute('aria-busy', 'true');
        await expect(area).toHaveCount(0);
        const topWhileWaiting = (await posts.boundingBox()).y;
        respond();
        await expect(area.getByText('Anúncio de chegada', { exact: true })).toBeVisible();
        await expect(posts).toHaveAttribute('aria-busy', 'false');
        await expect
          .poll(async () => Math.abs((await posts.boundingBox()).y - topWhileWaiting))
          .toBeLessThan(2);
        await posts.click();
        await expect(area).toHaveCount(0);
        await posts.click();
        await expect(area.getByText('Galeria da viatura', { exact: true })).toBeVisible();
      } finally {
        respond?.();
        fixtureStates.delete(key);
        await context.close();
      }
    },
  );

for (const width of [390, 1366])
  test(
    `Facebook post-management preview is reversible and submits no changes at ${width}px`,
    { timeout: 90000 },
    async () => {
      const key = 'facebook-management-preview-' + width;
      const data = fixture('detail');
      const images = await reviewPhotos();
      data.vehicle.brand = 'Dacia';
      data.vehicle.model = 'Jogger';
      data.vehicle.photos = images.map((_, index) =>
        photo.replace('000000000002.webp', String(index + 1).padStart(12, '0') + '.webp'),
      );
      data.signedPhotos = data.vehicle.photos.map((path, index) => ({
        path,
        url: origin + '/qa/management/' + index,
        width: 780,
        height: 520,
      }));
      fixtureStates.set(key, data);
      const context = await browser.newContext({
        viewport: { width, height: 940 },
        reducedMotion: 'reduce',
        extraHTTPHeaders: { 'x-review-case': key },
      });
      const page = await context.newPage();
      const writes = [];
      await page.route('**/*', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (req.method() !== 'GET') {
          writes.push(url.pathname);
          return route.abort();
        }
        if (url.pathname.startsWith('/qa/management/'))
          return route.fulfill(images[Number(url.pathname.split('/').at(-1))]);
        if (url.pathname.endsWith('/facebook'))
          return route.fulfill({
            json: {
              page: { id: '123', name: 'Página de demonstração' },
              posts: [
                { kind: 'arrival', state: 'published', remoteId: '123_1', dueAt: null },
                {
                  kind: 'gallery',
                  state: 'queued',
                  remoteId: null,
                  dueAt: new Date(Date.now() + 86400000).toISOString(),
                },
              ],
            },
          });
        return route.continue();
      });
      try {
        await page.goto(origin);
        await page.waitForFunction(() => window.reviewReady);
        await page.getByRole('button', { name: 'Facebook · detalhes de publicação' }).click();
        const normalToggle = page.getByRole('checkbox', { name: 'Facebook', exact: true });
        await expect(normalToggle).toBeVisible();
        const historyToggle = page.getByRole('button', { name: 'Posts e agendamentos' });
        await historyToggle.click();
        const originalHistory = page.locator('.history-panel');
        await expect(originalHistory.getByText(/Agendada para/)).toBeVisible();
        await page
          .locator('#publicacao-facebook')
          .screenshot({
            path: path.join(appRoot, '.svelte-kit', `facebook-gestao-atual-${width}.png`),
            animations: 'disabled',
            style: '.edit-save-top {visibility:hidden!important}',
          });
        await historyToggle.click();
        await expect(
          page.getByRole('button', { name: 'Experimentar gestão por post' }),
        ).toHaveCount(0);
        await page.goto(origin + '/?facebook=cards');
        await page.waitForFunction(() => window.reviewReady);
        const management = page.getByRole('region', {
          name: 'Pré-visualização da gestão de posts',
        });
        const arrival = management.getByRole('region', { name: 'Anúncio de chegada' });
        const gallery = management.getByRole('region', { name: 'Galeria da viatura' });
        await expect(page.getByRole('button', { name: 'Facebook · gerir posts' })).toContainText(
          'Gerir posts',
        );
        await expect(normalToggle).toHaveCount(0);
        await expect(arrival.getByText('Publicado', { exact: true })).toBeVisible();
        await expect(arrival.getByRole('link', { name: 'Abrir post' })).toHaveAttribute(
          'href',
          'https://www.facebook.com/123/posts/1',
        );
        await expect(gallery.getByText(/Agendada para/)).toBeVisible();
        await page
          .locator('#publicacao-facebook')
          .screenshot({
            path: path.join(appRoot, '.svelte-kit', `facebook-gestao-preview-${width}.png`),
            animations: 'disabled',
            style: '.edit-save-top {visibility:hidden!important}',
          });
        await gallery.getByRole('button', { name: 'Editar agendamento' }).click();
        await gallery
          .getByLabel('Descrição do post de galeria')
          .fill('Legenda de teste da galeria');
        await gallery.getByRole('button', { name: /Fotografia da ficha 2/ }).click();
        await expect(
          gallery.getByRole('button', { name: /Fotografia da ficha 2.*excluída/ }),
        ).toBeVisible();
        await expect
          .poll(() =>
            gallery
              .locator('.mosaic img')
              .evaluateAll(
                (nodes) => nodes.filter((node) => node.complete && node.naturalWidth > 0).length,
              ),
          )
          .toBe(5);
        await gallery.screenshot({
          path: path.join(appRoot, '.svelte-kit', `facebook-gestao-editor-${width}.png`),
          animations: 'disabled',
          style: '.edit-save-top {visibility:hidden!important}',
        });
        await gallery.getByRole('button', { name: 'Guardar simulação' }).click();
        await expect(management.getByRole('status')).toHaveText(
          'Alterações ao agendamento simuladas.',
        );
        await arrival.getByRole('button', { name: 'Editar publicação' }).click();
        await arrival.getByLabel('Descrição do anúncio').fill('Legenda editada no exemplo');
        await arrival.getByRole('button', { name: 'Guardar simulação' }).click();
        await expect(arrival.getByText('Publicado', { exact: true })).toBeVisible();
        await gallery.getByRole('button', { name: 'Cancelar envio' }).click();
        await page
          .getByRole('dialog')
          .getByRole('button', { name: 'Simular cancelamento' })
          .click();
        await expect(gallery.getByText('Envio cancelado')).toBeVisible();
        await arrival.getByRole('button', { name: 'Remover do Facebook' }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Simular remoção' }).click();
        await expect(arrival.getByRole('button', { name: 'Criar novo post' })).toBeVisible();
        await arrival.getByRole('button', { name: 'Criar novo post' }).click();
        await arrival.getByRole('button', { name: 'Simular publicação' }).click();
        await expect(arrival.getByText('Publicado', { exact: true })).toBeVisible();
        await management.getByRole('button', { name: 'Versão atual' }).click();
        await expect(normalToggle).toBeVisible();
        await expect(normalToggle).not.toBeChecked();
        await expect(management).toHaveCount(0);
        await page.getByRole('button', { name: 'Posts e agendamentos' }).click();
        await expect(page.locator('.history-panel').getByText(/Agendada para/)).toBeVisible();
        assert.deepEqual(writes, []);
      } finally {
        fixtureStates.delete(key);
        await context.close();
      }
    },
  );

test(
  'Facebook retry shows progress until the post reaches a final state',
  { timeout: 90000 },
  async () => {
    const key = 'facebook-retry-progress';
    fixtureStates.set(key, fixture('detail'));
    const context = await browser.newContext({
      viewport: { width: 390, height: 900 },
      extraHTTPHeaders: { 'x-review-case': key },
    });
    const page = await context.newPage();
    let state = 'failed',
      release,
      attempts = 0;
    const commandPending = new Promise((resolve) => {
      release = resolve;
    });
    await page.route('**/facebook', async (route) => {
      if (route.request().method() === 'POST') {
        assert.equal(route.request().postDataJSON().action, 'retry');
        attempts++;
        await commandPending;
        state = 'queued';
      }
      return route.fulfill({
        json: {
          page: { id: '123', name: 'Página de teste' },
          posts: [
            {
              kind: 'arrival',
              state,
              dueAt: null,
              remoteId: state === 'published' ? '123_1' : null,
            },
            state === 'published'
              ? {
                  kind: 'gallery',
                  state: 'published',
                  remoteId: '123_2',
                  detail: '8 fotos · 2 retiradas da ficha.',
                }
              : {
                  kind: 'gallery',
                  state: 'queued',
                  dueAt: new Date(Date.now() + 86400000).toISOString(),
                },
          ],
        },
      });
    });
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      await page.getByRole('button', { name: 'Facebook · detalhes de publicação' }).click();
      await page.getByRole('button', { name: 'Posts e agendamentos', exact: true }).click();
      const history = page.locator('.history-panel');
      const arrival = history.locator('.record').filter({ hasText: 'Anúncio de chegada' });
      const gallery = history.locator('.record').filter({ hasText: 'Galeria da viatura' });
      const retry = arrival.getByRole('button', { name: 'Tentar enviar novamente' });
      await retry.hover();
      await expect(retry).toHaveCSS('box-shadow', 'none');
      await expect(retry).toHaveCSS('text-decoration-line', 'underline');
      await retry.click();
      await expect(arrival.getByRole('button', { name: 'A reenviar…' })).toBeDisabled();
      await expect(arrival.getByText('A pedir novo envio…')).toBeVisible();
      await expect(arrival).toHaveAttribute('data-progress', 'active');
      release();
      await expect(arrival.getByText('Em fila', { exact: true })).toBeVisible();
      await expect(arrival).toHaveAttribute('data-progress', 'active');
      await expect(gallery.getByText(/Agendada para/)).toBeVisible();
      await expect(gallery.locator('.record-spinner')).toHaveCount(0);
      state = 'preparing';
      await expect(arrival.getByText('A preparar', { exact: true })).toBeVisible({ timeout: 9000 });
      await expect(arrival).toHaveAttribute('data-progress', 'active');
      state = 'published';
      await expect(arrival.getByText('Publicado', { exact: true })).toBeVisible({ timeout: 9000 });
      await expect(gallery.locator('.publication-note')).toHaveText(
        '8 fotos · 2 retiradas da ficha.',
      );
      await expect(arrival.locator('.record-spinner')).toHaveCount(0);
      assert.equal(attempts, 1);
    } finally {
      release();
      fixtureStates.delete(key);
      await context.close();
    }
  },
);

for (const websiteAction of ['publish', 'update', 'unchanged', 'private'])
  test(
    `Facebook and optional Website are staged until one save (Website: ${websiteAction})`,
    { timeout: 90000 },
    async () => {
      const key = 'publish-together-' + websiteAction;
      const saved = fixture();
      const alreadyPublished = websiteAction === 'update' || websiteAction === 'unchanged';
      if (alreadyPublished)
        Object.assign(saved.vehicle, { webPublished: true, publicSlug: 'vehicle-aaaaaaaaaaaa' });
      const context = await browser.newContext({ extraHTTPHeaders: { 'x-review-case': key } });
      const page = await context.newPage();
      const submissions = [];
      const facebookWrites = [];
      let release;
      const pending = new Promise((resolve) => (release = resolve));
      fixtureStates.set(key, saved);
      await page.route('**/facebook', (route) => {
        if (route.request().method() !== 'GET') facebookWrites.push(route.request().method());
        const posts = submissions.length
          ? [
              {
                kind: 'arrival',
                state: 'queued',
                remoteId: null,
                publishedAt: null,
                dueAt: null,
                detail: null,
              },
              {
                kind: 'gallery',
                state: 'waiting',
                remoteId: null,
                publishedAt: null,
                dueAt: null,
                detail: null,
              },
            ]
          : [];
        return route.fulfill({ json: { page: { id: '123', name: 'Página de teste' }, posts } });
      });
      await page.route('**/editar/save', async (route) => {
        if (route.request().method() === 'GET') return route.fulfill({ json: saved });
        const data = route.request().postDataJSON();
        submissions.push(data);
        await pending;
        saved.vehicle.model = data.data.model;
        if (data.publication) {
          saved.vehicle.webPublished = data.publication.published;
          saved.vehicle.publicSlug = data.publication.published ? 'vehicle-aaaaaaaaaaaa' : null;
        }
        return route.fulfill({
          json: {
            ok: true,
            facebookOutcome: 'accepted',
            facebookNotice: 'Pedido de publicação registado.',
          },
        });
      });
      try {
        await page.goto(origin);
        await page.waitForFunction(() => window.reviewReady);
        const website = page.getByRole('checkbox', { name: 'Publicar no Website' });
        const facebook = page.getByRole('checkbox', { name: 'Facebook', exact: true });
        const save = page.locator('#vehicle-edit-actions .edit-actions .primary');
        await expect(website).toBeChecked({ checked: alreadyPublished });
        await expect(facebook).toBeEnabled();
        await expect(save).toBeDisabled();
        await facebook.check();
        if (websiteAction === 'publish') await website.check();
        if (websiteAction === 'update')
          await page.locator('[name=model]').fill('Modelo atualizado');
        const site = page.getByRole('button', { name: 'Website · detalhes de publicação' });
        const social = page.getByRole('button', { name: 'Facebook · detalhes de publicação' });
        await expect(social).toHaveAccessibleDescription('Publicar ao guardar');
        await expect(site).toHaveAccessibleDescription(
          {
            publish: 'Publicar ao guardar',
            update: 'Anúncio por atualizar',
            unchanged: 'Publicado',
            private: 'Por publicar',
          }[websiteAction],
        );
        const summary = page.getByRole('group', { name: 'Resumo dos destinos' });
        await expect(
          summary.getByRole('img', { name: 'Facebook selecionado para publicação' }),
        ).toBeVisible();
        if (websiteAction === 'publish')
          await expect(
            summary.getByRole('img', { name: 'Website selecionado para publicação' }),
          ).toBeVisible();
        assert.deepEqual(submissions, []);
        assert.deepEqual(facebookWrites, []);
        await page.getByRole('button', { name: 'Facebook · detalhes de publicação' }).click();
        await page.getByText('Página · Página de teste', { exact: true }).waitFor();
        await save.click();
        await expect.poll(() => submissions.length).toBe(1);
        if (websiteAction === 'publish') assert.equal(submissions[0].publication.published, true);
        else assert.equal(submissions[0].publication, undefined);
        assert.equal(submissions[0].facebook.pageId, '123');
        assert.equal(submissions[0].facebook.arrival, null);
        assert.equal(submissions[0].facebook.gallery, null);
        assert.deepEqual(submissions[0].facebook.galleryPaths, [photo]);
        assert.deepEqual(facebookWrites, []);
        const report = page.locator('[data-save-progress]');
        const actions = report.getByRole('group', { name: 'Ações de publicação' });
        const details = page.locator('.edit-progress-toggle');
        await expect(details).toHaveAttribute('aria-expanded', 'false');
        await details.click();
        await expect(
          actions.getByText('A pedir publicação no Facebook', { exact: true }),
        ).toBeVisible();
        await expect(actions.locator('svg.lucide-facebook')).toHaveCount(1);
        if (websiteAction === 'publish')
          await expect(actions).toContainText('A publicar no Website');
        else if (websiteAction === 'update')
          await expect(actions).toContainText('A atualizar o Website');
        else await expect(actions).not.toContainText('Website');
        await expect(actions).not.toContainText(/Instagram|OLX/);
        release();
        await expect(report).toContainText('Gravação concluída');
        await expect(actions).toContainText('Pedido registado');
        if (websiteAction === 'publish')
          await expect(actions).toContainText('Publicado no Website');
        else if (websiteAction === 'update')
          await expect(actions).toContainText('Website atualizado');
        else await expect(actions).not.toContainText('Website');
        if (websiteAction === 'update') {
          await expect(actions.locator('svg.lucide-globe')).toHaveCount(1);
          const toolbar = page.locator('#vehicle-edit-actions');
          const disclosure = toolbar.locator('.edit-progress-disclosure');
          await expect(disclosure).toHaveCSS('opacity', '1');
          await toolbar.screenshot({
            path: path.join(appRoot, '.svelte-kit', 'save-destination-actions-desktop.png'),
            animations: 'disabled',
          });
          await page.setViewportSize({ width: 390, height: 900 });
          await expect(details).toHaveAccessibleName('Minimizar');
          await expect(actions).toContainText('Website atualizado');
          assert.equal(
            await report.evaluate((panel) => panel.scrollWidth > panel.clientWidth),
            false,
          );
          await expect(disclosure).toHaveCSS('opacity', '1');
          await toolbar.screenshot({
            path: path.join(appRoot, '.svelte-kit', 'save-destination-actions-mobile.png'),
            animations: 'disabled',
          });
        }
        await expect(page).toHaveURL(origin + '/');
      } finally {
        release();
        fixtureStates.delete(key);
        await context.close();
      }
    },
  );

for (const width of [390, 1366, 1920])
  test(
    `Facebook publication summary on the vehicle detail at ${width}px`,
    { timeout: 90000 },
    async () => {
      const key = 'publication-detail-' + width,
        saved = fixture('detail');
      saved.access = { editCatalog: true, socialPublishing: true };
      const [cover] = await reviewPhotos();
      saved.vehicle.brand = 'Dacia';
      saved.vehicle.model = 'Jogger';
      saved.vehicle.licensePlate = null;
      saved.vehicle.vin = null;
      saved.signedPhotos[0].url = origin + '/qa/detail-cover.jpg';
      saved.currentUser = { role: 'ADMIN' };
      const posts = [
        { kind: 'arrival', state: 'published', remoteId: '123_456' },
        { kind: 'gallery', state: 'queued', dueAt: new Date(Date.now() + 86400000).toISOString() },
      ];
      saved.facebookHistory = { page: { id: '123', name: 'Página de teste' }, posts };
      fixtureStates.set(key, saved);
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        hasTouch: width === 390,
        isMobile: width === 390,
        extraHTTPHeaders: { 'x-review-case': key },
      });
      const page = await context.newPage(),
        panel = page.locator('.published-channels');
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        return url.pathname === '/qa/detail-cover.jpg' ? route.fulfill(cover) : route.continue();
      });
      async function load() {
        await page.goto(origin + '/?detail');
        await page.waitForFunction(() => window.reviewReady);
        if (width === 390)
          await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
        if (width === 1920)
          await page
            .locator('main')
            .first()
            .evaluate((el) => (el.style.maxWidth = 'none'));
      }
      async function capture(state) {
        const heading = await page.locator('.vehicle-heading').boundingBox();
        const y = Math.max(0, Math.floor(heading.y - 6));
        await page.screenshot({
          path: path.join(appRoot, '.svelte-kit', `publicacao-ficha-${state}-${width}.png`),
          animations: 'disabled',
          clip: {
            x: 0,
            y,
            width,
            height: Math.min(
              900 - y,
              Math.ceil(heading.height + Math.max(width === 390 ? 145 : 220, 80)),
            ),
          },
        });
      }
      try {
        await load();
        const link = panel.getByRole('link', { name: /Ver no site · ficha pública/ });
        const action = link.locator('.caption');
        const badge = link.locator('.tag');
        const url = 'http://website.fixture/viaturas/' + saved.vehicle.publicSlug;
        await context.route(url, (route) =>
          route.fulfill({
            contentType: 'text/html; charset=utf-8',
            body: '<h1>Viatura fictícia</h1>',
          }),
        );
        await expect(link).toHaveAttribute('href', url);
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(action).toHaveText('Ver no site');
        await expect(action).toHaveCSS('opacity', '1');
        await expect(panel.getByRole('img', { name: 'Facebook' })).toBeVisible();
        await expect(page.locator('.vehicle-actions a[href="' + url + '"]')).toHaveCount(0);
        const geometry = () =>
          Promise.all(
            [panel, badge, panel.getByRole('img', { name: 'Facebook' })].map((el) =>
              el.boundingBox(),
            ),
          );
        const before = await geometry();
        async function preview(state) {
          if (!process.env.PUBLIC_LINK_PREVIEW_DIR) return;
          const box = await panel.boundingBox();
          await page.screenshot({
            path: path.join(process.env.PUBLIC_LINK_PREVIEW_DIR, `website-${width}-${state}.png`),
            clip: {
              x: Math.max(0, Math.floor(box.x) - 12),
              y: Math.max(0, Math.floor(box.y) - 12),
              width: Math.ceil(box.width) + 24,
              height: Math.ceil(box.height) + 24,
            },
          });
          if (width === 1366 && state === 'rato')
            await page.locator('.vehicle-heading').screenshot({
              path: path.join(process.env.PUBLIC_LINK_PREVIEW_DIR, 'ficha-da-viatura.png'),
            });
        }
        await preview('repouso');
        async function openBy(activate) {
          const [tab] = await Promise.all([page.waitForEvent('popup'), activate()]);
          await expect(tab.getByRole('heading')).toHaveText('Viatura fictícia');
          assert.equal(tab.url(), url);
          assert.equal(await tab.evaluate(() => window.opener), null);
          await tab.close();
          await page.bringToFront();
        }
        if (width === 390) {
          await expect(action.locator('svg')).toBeVisible();
          assert.ok((await link.boundingBox()).height >= 44);
          await openBy(() => badge.tap());
        } else {
          const arrow = action.locator('svg');
          const offset = () =>
            arrow.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
          assert.equal(await offset(), 0);
          await action.hover();
          await expect.poll(offset).toBe(-1);
          await expect(action).toHaveCSS('opacity', '1');
          await page.mouse.move(0, 0);
          await expect.poll(offset).toBe(0);
          await expect(action).toHaveCSS('opacity', '1');
          await badge.hover();
          await expect(action).toHaveCSS('opacity', '1');
          assert.deepEqual(await geometry(), before);
          await preview('rato');
          await openBy(() => badge.click());
          await page.mouse.move(0, 0);
          await link.focus();
          await page.keyboard.press('Tab');
          await page.keyboard.press('Shift+Tab');
          await expect(link).toBeFocused();
          await expect(action).toHaveCSS('opacity', '1');
          await expect(link).toHaveCSS('outline-style', 'solid');
          assert.deepEqual(await geometry(), before);
          await preview('teclado');
          await openBy(() => link.press('Enter'));
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await badge.hover();
          await expect.poll(offset).toBe(-1);
          assert.ok(
            await arrow.evaluate(
              (el) => !el.getAnimations().some((a) => a.effect.getTiming().duration > 1),
            ),
          );
          assert.ok(
            await action.evaluate(
              (el) => !el.getAnimations().some((a) => a.effect.getTiming().duration > 1),
            ),
          );
        }
        await capture('etiquetas');
        for (const state of ['queued', 'failed', 'review', 'cancelled']) {
          saved.facebookHistory.posts = [{ kind: 'gallery', state }];
          await load();
          await expect(panel.getByRole('img', { name: 'Facebook' })).toHaveCount(0);
          await expect(link).toBeVisible();
        }
        // The real loader omits the social history for a viewer.
        saved.currentUser = { role: 'VIEWER' };
        saved.access = { editCatalog: false, socialPublishing: false };
        saved.facebookHistory = null;
        await load();
        await expect(link).toBeVisible();
        saved.vehicle.publicSlug = null;
        await load();
        await expect(panel).toHaveCount(0);
        await expect(page.getByRole('link', { name: /Ver no site/ })).toHaveCount(0);
        saved.currentUser = { role: 'ADMIN' };
        saved.access = { editCatalog: true, socialPublishing: true };
        saved.facebookHistory = {
          page: { id: '123', name: 'Página' },
          posts: [{ kind: 'gallery', state: 'published' }],
        };
        await load();
        await expect(panel.getByRole('img', { name: 'Facebook' })).toBeVisible();
        await expect(panel.getByRole('link')).toHaveCount(0);
        saved.vehicle.webPublished = false;
        saved.facebookHistory = null;
        await load();
        await expect(panel).toHaveCount(0);
      } finally {
        fixtureStates.delete(key);
        await context.close();
      }
    },
  );
let directory, vite, server, browser, origin;
before(async () => {
  await mkdir(path.join(appRoot, '.svelte-kit'), { recursive: true });
  directory = await mkdtemp(path.join(appRoot, '.svelte-kit/vehicle-edit-actions-'));
  const write = (name, value) => writeFile(path.join(directory, name), value);
  await write('package.json', '{"type":"module"}');
  await write('review.css', "@import '../../src/app.css';\n@source '../../src';");
  await write(
    'App.svelte',
    `<script>import {onMount} from 'svelte';import EditPage from '$edit';import RedWedge from '$lib/components/brand/RedWedge.svelte';import DetailPage from '$detail';import HomepageHighlightsEditor from '$lib/components/vehicle/HomepageHighlightsEditor.svelte';import VehicleTable from '$lib/components/vehicle/VehicleTable.svelte';import {Toaster} from 'svelte-sonner';let {data,detail=false,mode=""}=$props();let returned=$state(false);onMount(()=>{const navigate=()=>returned=true;window.addEventListener("fixture-navigate",navigate);return()=>window.removeEventListener("fixture-navigate",navigate);});onMount(()=>{const refresh=()=>{if(window.reviewNextData)data=structuredClone(window.reviewNextData);};window.addEventListener('fixture-invalidate',refresh);return()=>window.removeEventListener('fixture-invalidate',refresh);});</script><RedWedge/><div class="header-ambient pointer-events-none" aria-hidden="true"></div><main style="max-width:1280px;margin:auto;padding:96px 20px 40px">{#if returned}<h1>Destino confirmado</h1><p>{window.reviewSavedModel}</p>{:else if mode === "highlights"}<HomepageHighlightsEditor editor={data.editor} selectedVehicleId={data.selectedVehicleId}/>{:else if mode === "list"}<VehicleTable items={data.items} selection={[]} mode="photos" selecting={false} pick={()=>{}}/>{:else if detail}<DetailPage {data}/>{:else}<EditPage {data}/>{/if}</main><Toaster/>`,
  );
  await write(
    'client.js',
    `import './review.css';import '../../test/fixtures/brand.ts';import {hydrate} from 'svelte';import App from './App.svelte';import {hasUnsavedForms} from '$lib/forms/formFeedback';window.reviewHasUnsavedForms=hasUnsavedForms;hydrate(App,{target:document.querySelector('#app'),props:{data:window.reviewData,detail:window.reviewDetail,mode:window.reviewMode}});window.reviewReady=true;`,
  );
  await write(
    'ssr.js',
    `import {render} from 'svelte/server';import App from './App.svelte';export const html=(data,detail,mode)=>render(App,{props:{data,detail,mode}}).body;`,
  );
  await write('paths.js', "export const base='';");
  await write(
    'navigation.js',
    "import {hasUnsavedForms} from '$lib/forms/formFeedback';export const afterNavigate=(callback)=>{if(typeof window!=='undefined')queueMicrotask(()=>callback({from:window.reviewFrom?{url:new URL(window.reviewFrom,location.origin)}:null,to:{url:new URL(location.href)}}));};export const goto=async(href,options)=>{window.reviewNavigation={href,options,dirty:hasUnsavedForms()};if(window.reviewSimulateNavigation){history.pushState({},'',href);window.dispatchEvent(new Event('fixture-navigate'));}};export const invalidateAll=async()=>{if(typeof window!=='undefined')window.dispatchEvent(new Event('fixture-invalidate'));};",
  );
  await write('public.js', "export const PUBLIC_WEBSITE_URL='http://website.fixture';");
  await write('environment.js', "export const browser = typeof window !== 'undefined';");
  await write(
    'stores.js',
    "import {readable} from 'svelte/store';export const page=readable({data:{},url:new URL('http://localhost/')});",
  );
  await write('session.js', 'export const sessionFetch=(...args)=>fetch(...args);');
  await write(
    'enhance.js',
    `export function enhance(form,callback){const submit=async event=>{event.preventDefault();let cancelled=false;const handler=await callback({formElement:form,formData:new FormData(form),cancel(){cancelled=true;}});if(cancelled)return;const response=await fetch(form.action,{method:'POST',body:new FormData(form)});const result=await response.json();await handler?.({result,update:async()=>{window.dispatchEvent(new Event('fixture-invalidate'));}});};form.addEventListener('submit',submit);return {destroy(){form.removeEventListener('submit',submit);}};}`,
  );
  server = httpServer(async (req, res) => {
    if (req.url.startsWith('/viaturas/')) {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<h1>Ficha de teste</h1>');
      return;
    }
    if (req.url === '/' || req.url.startsWith('/?') || req.url.startsWith('/site/destaques')) {
      try {
        const mode = req.url.includes('/site/destaques')
            ? 'highlights'
            : req.url.includes('list=1')
              ? 'list'
              : '',
          data = fixtureStates.get(req.headers['x-review-case']) ?? fixture(req.url),
          detail = req.url.includes('detail'),
          module = await vite.ssrLoadModule('/ssr.js');
        const html = await vite.transformIndexHtml(
          '/',
          `<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>window.reviewData=${JSON.stringify(data)};window.reviewDetail=${detail};window.reviewMode=${JSON.stringify(mode)}</script><div id="app">${module.html(data, detail, mode)}</div><script type="module" src="/client.js"></script></body></html>`,
        );
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(html);
      } catch (e) {
        res.writeHead(500);
        res.end(String(e));
      }
      return;
    }
    vite.middlewares(req, res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = 'http://127.0.0.1:' + server.address().port;
  vite = await createServer({
    configFile: false,
    root: directory,
    plugins: [tailwindcss(), svelte({ configFile: false })],
    ssr: { noExternal: ['lucide-svelte', 'svelte-sonner'] },
    resolve: {
      alias: [
        {
          find: '$detail',
          replacement: path.join(appRoot, 'src/routes/(app)/viaturas/[id]/+page.svelte'),
        },
        {
          find: '$edit',
          replacement: path.join(appRoot, 'src/routes/(app)/viaturas/[id]/editar/+page.svelte'),
        },
        { find: '$lib/auth/session', replacement: path.join(directory, 'session.js') },
        { find: '$lib/auth/enhance', replacement: path.join(directory, 'enhance.js') },
        { find: '$app/navigation', replacement: path.join(directory, 'navigation.js') },
        { find: '$app/environment', replacement: path.join(directory, 'environment.js') },
        { find: '$app/stores', replacement: path.join(directory, 'stores.js') },
        { find: '$app/paths', replacement: path.join(directory, 'paths.js') },
        { find: '$env/static/public', replacement: path.join(directory, 'public.js') },
        { find: '$lib', replacement: path.join(appRoot, 'src/lib') },
      ],
    },
    server: {
      middlewareMode: true,
      hmr: { server, host: '127.0.0.1', clientPort: Number(new URL(origin).port) },
      fs: {
        allow: [
          path.resolve(appRoot, '../..'),
          await realpath(path.resolve(appRoot, '../../node_modules')),
        ],
      },
    },
    optimizeDeps: { entries: ['client.js'], include: ['heic-to/next'] },
    logLevel: 'error',
  });
  browser = await chromium.launch({
    headless: true,
    channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || 'chrome',
  });
});
after(async () => {
  await browser?.close();
  await vite?.close();
  if (server) await new Promise((r) => server.close(r));
  // Retain fixtures and screenshots for inspection; do not initiate cleanup.
});

for (const spaced of [true, false])
  test(
    `description initialization and Undo preserve saved whitespace ${spaced}`,
    { timeout: 90000 },
    async () => {
      // Synthetic equivalents of the regression: four paragraph-edge spaces versus none.
      const key = `description-spacing-${spaced}`,
        data = fixture(),
        edge = spaced ? ' ' : '';
      const original = `<!--anm:rich-description:v1--><p>${edge}Viatura de teste.${edge}</p><p>Segundo parágrafo.</p><p>Terceiro parágrafo.</p><p>${edge}Informação final.${edge}</p>`;
      data.vehicle.publicDescription = original;
      data.vehicle.galleryFraming = {
        [photo]: { desktop: { x: 50, y: 72 }, mobile: { x: 50, y: 65 } },
      };
      fixtureStates.set(key, data);
      const context = await browser.newContext({
        viewport: { width: 1366, height: 950 },
        extraHTTPHeaders: { 'x-review-case': key },
      });
      const page = await context.newPage(),
        errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      const assertDirty = async (expected) => {
        await page.waitForFunction(
          (value) => !document.querySelector('.edit-save-top button.primary').disabled === value,
          expected,
        );
        const guards = await page.evaluate(() => {
          const event = new Event('beforeunload', { cancelable: true });
          window.dispatchEvent(event);
          return { unsaved: window.reviewHasUnsavedForms(), beforeUnload: event.defaultPrevented };
        });
        assert.deepEqual(guards, { unsaved: expected, beforeUnload: expected });
      };
      try {
        await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 60_000 });
        await page.waitForFunction(() => window.reviewReady, undefined, { timeout: 45_000 });
        await page.getByRole('button', { name: 'Website · detalhes de publicação' }).click();
        const editor = page.locator('.editor-host [role="textbox"][contenteditable="true"]');
        await editor.waitFor();
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        assert.equal(await page.locator('[name=publicDescription]').inputValue(), original);
        await assertDirty(false);
        await page.locator('[name=model]').fill('Edição real');
        await assertDirty(true);
        await page.locator('[name=model]').fill(data.vehicle.model);
        await assertDirty(false);
        await editor.press('Control+End');
        await editor.pressSequentially(' Edição real');
        await assertDirty(true);
        await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
        await assertDirty(false);
        assert.equal(await page.locator('[name=publicDescription]').inputValue(), original);
        // Exercise formatting and Undo on the same paragraph, including its saved edge spaces.
        // Native word-navigation shortcuts can select an empty range after Undo restores the caret.
        await editor.evaluate((el) => {
          el.focus();
          const range = document.createRange();
          range.selectNodeContents(el.querySelector('p'));
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        });
        await expect
          .poll(() => page.evaluate(() => document.getSelection()?.toString().trim()))
          .toBe('Viatura de teste.');
        await page.getByRole('button', { name: 'Negrito', exact: true }).click();
        await assertDirty(true);
        await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
        await assertDirty(false);
        assert.equal(await page.locator('[name=publicDescription]').inputValue(), original);
        const publication = await page.locator('form[data-edit-publication]').evaluate((form) => ({
          photos: new FormData(form).getAll('vehiclePhotoPaths'),
          framing: JSON.parse(new FormData(form).get('galleryFraming')),
        }));
        assert.deepEqual(publication, {
          photos: data.vehicle.photos,
          framing: data.vehicle.galleryFraming,
        });
        assert.deepEqual(errors, []);
      } finally {
        fixtureStates.delete(key);
        await context.close();
      }
    },
  );

for (const width of [1366, 390])
  test(
    `confirmed save stays at the progress panel with brief success feedback ${width}px`,
    { timeout: 120000 },
    async () => {
      const context = await browser.newContext({
        viewport: { width, height: 950 },
        reducedMotion: width === 390 ? 'reduce' : 'no-preference',
      });
      const page = await context.newPage();
      const saved = fixture();
      let posts = 0,
        release;
      const pending = new Promise((resolve) => {
        release = resolve;
      });
      await page.addInitScript(() => {
        window.reviewSimulateNavigation = true;
      });
      await page.route('**/editar/save', async (route) => {
        if (route.request().method() === 'POST') {
          const body = route.request().postDataJSON();
          posts++;
          await pending;
          saved.vehicle = {
            ...saved.vehicle,
            ...body.data,
            year: Number(body.data.year),
            mileage: Number(body.data.mileage),
            updatedAt: '2026-10-28T00:00:01.000Z',
          };
          return route.fulfill({ json: { ok: true } });
        }
        return route.fulfill({ json: saved });
      });
      try {
        await page.goto(origin);
        await page.waitForFunction(() => window.reviewReady);
        const toolbar = page.locator('.edit-save-top');
        const model = page.locator('[name=model]');
        const progress = page.locator('[data-save-progress]');
        const accent = () =>
          page.evaluate(() =>
            getComputedStyle(document.body).getPropertyValue('--edit-accent').trim(),
          );
        const token = (name) =>
          page.evaluate(
            (name) => getComputedStyle(document.body).getPropertyValue(name).trim(),
            name,
          );
        const colorToken = (name) =>
          page.evaluate((name) => {
            const sample = document.createElement('span');
            sample.style.color = getComputedStyle(document.body).getPropertyValue(name).trim();
            return sample.style.color;
          }, name);
        const feedbackColors = () =>
          page.evaluate(() => [
            getComputedStyle(document.querySelector('.app-wedge')).backgroundColor,
            getComputedStyle(document.querySelector('.header-ambient'), '::before').backgroundColor,
            getComputedStyle(document.querySelector('#vehicle-edit-actions .edit-save'))
              .borderInlineStartColor,
            getComputedStyle(document.querySelector('.edit-progress-clip'), '::after')
              .borderInlineStartColor,
            getComputedStyle(document.querySelector('.edit-state .state-icon')).color,
          ]);
        await expect(toolbar).toHaveAttribute('data-tone', 'saved');
        const website = page.getByRole('button', { name: 'Website · detalhes de publicação' });
        await expect(website).toHaveAttribute('aria-expanded', 'false');
        if (width === 1366) await website.click();
        await expect(website).toHaveAttribute('aria-expanded', String(width !== 390));
        await page
          .locator('.description-editor .editor-host [contenteditable]')
          .waitFor({ state: 'attached' });
        await model.fill('Modelo guardado');
        await page.evaluate(() =>
          scrollTo(0, Math.min(800, document.documentElement.scrollHeight - innerHeight)),
        );
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        const saveButton = toolbar.getByRole('button', { name: 'Guardar alterações', exact: true });
        await expect(saveButton).toBeInViewport({ ratio: 1 });
        await expect(toolbar).toHaveCSS('--vehicle-edit-dock', '1');
        const buttonBounds = await saveButton.boundingBox();
        const beforeSaveScroll = await page.evaluate(() => scrollY);
        assert.ok(beforeSaveScroll > 500, 'the save button is used from the scrolled form');
        await toolbar.evaluate((dock) => {
          const bar = dock.querySelector('.edit-save');
          const description = document.querySelector(
            '.description-editor .editor-host [contenteditable]',
          );
          window.saveLayoutFrames = [];
          const sample = () => {
            const { y, height, width } = bar.getBoundingClientRect();
            window.saveLayoutFrames.push({
              y,
              height,
              width,
              scroll: scrollY,
              tone: dock.dataset.tone,
              sameEditor: description.isConnected,
              anchoring: getComputedStyle(document.documentElement).overflowAnchor,
              headingHeight: dock.closest('.vehicle-edit-page').querySelector('header')
                .offsetHeight,
            });
            window.saveLayoutFrame = requestAnimationFrame(sample);
          };
          sample();
        });
        await page.mouse.click(
          buttonBounds.x + buttonBounds.width / 2,
          buttonBounds.y + buttonBounds.height / 2,
        );
        await expect.poll(() => posts).toBe(1);
        await expect(toolbar).toHaveAttribute('data-tone', 'saving');
        const savingScroll = await page.evaluate(() => scrollY);
        assert.ok(
          Math.abs(savingScroll - beforeSaveScroll) <= 5,
          `Starting the save changed scroll from ${beforeSaveScroll} to ${savingScroll}.`,
        );
        const details = toolbar.getByRole('button', { name: 'Detalhes', exact: true });
        await expect(details).toHaveAttribute('aria-expanded', 'false');
        await expect(toolbar.locator('.edit-progress-disclosure')).toHaveCSS('opacity', '0');
        await expect(toolbar.locator('.edit-state [role=status]')).toHaveText(
          'A guardar as alterações…',
        );
        await expect(toolbar.locator('.edit-progress-line')).toBeVisible();
        await expect(toolbar.locator('.edit-actions')).toBeHidden();
        await expect(toolbar.locator('.edit-actions .primary')).toBeDisabled();
        assert.ok(
          buttonBounds.height >= 44 &&
            (await toolbar.boundingBox()).height >= 56 &&
            (await details.boundingBox()).height >= 44,
        );
        // Click at the visible position. Locator.click scrolls the sticky element back to its flow position in Chromium.
        const bounds = await details.boundingBox();
        await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        await expect(progress).toBeInViewport();
        const disclosure = toolbar.locator('.edit-progress-disclosure');
        await expect(disclosure).toHaveCSS('position', 'absolute');
        const progressScroll = await page.evaluate(() => scrollY);
        release();
        await expect(toolbar).toHaveAttribute('data-tone', 'success');
        const confirmedAt = Date.now();
        assert.equal(await accent(), await token('--color-text-faint'));
        const greenColor = await colorToken('--color-success');
        const pageGray = await colorToken('--color-text-faint');
        const toolbarGray = await colorToken('--color-text-muted');
        const edge = await colorToken('--color-border-strong');
        await expect.poll(feedbackColors).toEqual([pageGray, pageGray, edge, edge, greenColor]);
        await expect(progress).toContainText('Gravação concluída');
        await expect(progress).toBeInViewport();
        await expect(website).toHaveAttribute('aria-expanded', String(width !== 390));
        const layoutFrames = await page.evaluate(() => {
          cancelAnimationFrame(window.saveLayoutFrame);
          return window.saveLayoutFrames;
        });
        const initialFrame = layoutFrames[0];
        assert.ok(
          layoutFrames.length > 3 && layoutFrames.every((frame) => frame.sameEditor),
          'saving keeps the Website editor mounted',
        );
        for (const property of ['y', 'height', 'width', 'scroll']) {
          const shifted = layoutFrames.find(
            (frame) => Math.abs(frame[property] - initialFrame[property]) > 5,
          );
          assert.ok(
            !shifted,
            `The ${property} of the docked save layout changed from ${initialFrame[property]} to ${shifted?.[property]} during ${shifted?.tone} (anchor ${shifted?.anchoring}, heading ${initialFrame.headingHeight} → ${shifted?.headingHeight}px).`,
          );
        }
        const finalScroll = await page.evaluate(() => scrollY);
        assert.ok(
          Math.abs(finalScroll - progressScroll) <= 5,
          `Scroll changed from ${progressScroll} to ${finalScroll}.`,
        );
        await expect(model).toHaveValue('Modelo guardado');
        await expect(page).toHaveURL(origin + '/');
        assert.equal(await page.evaluate(() => window.reviewNavigation), undefined);
        await expect(toolbar).toHaveAttribute('data-tone', 'saved');
        assert.equal(await accent(), await token('--color-text-faint'));
        await expect.poll(feedbackColors).toEqual([pageGray, pageGray, edge, edge, toolbarGray]);
        const toggle = toolbar.locator('.edit-progress-toggle');
        const frame = toolbar.locator('.edit-progress-clip');
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false', { timeout: 11_000 });
        assert.ok(
          Date.now() - confirmedAt >= 9_500,
          'the completed stages stay open for ten seconds',
        );
        await expect(toggle).not.toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
        await expect(toggle).not.toHaveCSS('color', greenColor);
        await expect(toggle).toHaveAccessibleName('Detalhes');
        await expect(toggle.locator('.lucide-chevron-down')).toBeVisible();
        await expect(toggle).toHaveAccessibleDescription('Gravação concluída');
        if (width === 1366) {
          await expect(disclosure).toHaveCSS('transition-duration', '0.74s, 0.74s, 0.54s');
          await expect
            .poll(() => frame.evaluate((panel) => panel.getBoundingClientRect().height))
            .toBe(0);
          for (const opening of [true, false]) {
            const samples = await toggle.evaluate(async (button) => {
              const clip = document.querySelector('.edit-progress-clip');
              const frames = [];
              button.click();
              const until = performance.now() + 540;
              while (performance.now() < until) {
                await new Promise((resolve) => requestAnimationFrame(resolve));
                const border = getComputedStyle(clip, '::after');
                frames.push([
                  clip.getBoundingClientRect().height,
                  border.borderBottomWidth,
                  border.bottom,
                ]);
              }
              return frames;
            });
            const ends = samples.map(([height]) => height);
            assert.ok(opening ? ends[0] < ends.at(-1) : ends[0] > ends.at(-1));
            assert.ok(
              samples.some(
                ([height, borderWidth, bottom]) =>
                  height > Math.min(...ends) + 2 &&
                  height < Math.max(...ends) - 2 &&
                  borderWidth === '1px' &&
                  bottom === '0px',
              ),
              'the lower border follows the frame before the animation finishes',
            );
          }
        }
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(progress).toContainText('Gravação concluída');
        await expect
          .poll(() =>
            frame.evaluate((panel) => getComputedStyle(panel, '::after').borderInlineStartColor),
          )
          .toBe(edge);
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(disclosure).toHaveCSS('position', 'static');
        await expect
          .poll(() =>
            progress.evaluate((panel) => {
              const form = document.querySelector('[data-edit-revision]:not([hidden])');
              return form.getBoundingClientRect().top - panel.getBoundingClientRect().bottom;
            }),
          )
          .toBeGreaterThanOrEqual(0);
        await expect(progress.locator('.step-marker').first()).toHaveCSS('width', '34px');
        const heading = progress.locator('.save-heading');
        const fullSize = await progress.boundingBox();
        for (const target of [800, 0]) {
          const frames = await progress.evaluate(async (panel, target) => {
            const icon = panel.querySelector('.save-heading');
            const marker = panel.querySelector('.step-marker');
            window.scrollTo({ top: target, behavior: 'instant' });
            const samples = [];
            const until = performance.now() + 480;
            while (performance.now() < until) {
              await new Promise((resolve) => requestAnimationFrame(resolve));
              samples.push([
                panel.offsetHeight,
                icon.getBoundingClientRect().width,
                marker.getBoundingClientRect().width,
              ]);
            }
            return samples;
          }, target);
          await expect(toggle).toHaveAttribute('aria-expanded', 'true');
          await expect(progress.locator('.step-marker').first()).toHaveCSS(
            'width',
            target ? '28px' : '34px',
          );
          await expect(heading.locator('.save-detail')).toHaveCSS('opacity', '1');
          const resized = await progress.boundingBox();
          if (target)
            assert.ok(
              resized.height < fullSize.height - 20,
              'the sticky confirmation uses less height',
            );
          else
            assert.ok(
              Math.abs(resized.height - fullSize.height) <= 1,
              'the full size returns at the top',
            );
          if (width === 1366)
            assert.ok(
              frames.some(
                ([height, icon, marker]) =>
                  height < fullSize.height && icon > 0 && marker > 28 && marker < 34,
              ),
              'the panel and markers change size together while the description stays readable',
            );
        }
        assert.equal(await page.evaluate(() => window.reviewHasUnsavedForms()), false);
        await expect(page.getByRole('link', { name: 'Ver online', exact: true })).toHaveCount(0);
        await model.fill('Novo rascunho');
        await expect(toolbar).toHaveAttribute('data-tone', 'dirty');
        await expect(toggle).toHaveCount(0);

        const discard = toolbar.getByRole('button', { name: 'Descartar alterações', exact: true });
        if (width === 1366) {
          const opacities = await discard.evaluate(async (button) => {
            const frames = [];
            button.click();
            const until = performance.now() + 330;
            while (performance.now() < until) {
              await new Promise((resolve) => requestAnimationFrame(resolve));
              const dialog = document.querySelector('.confirm-dialog[open]');
              if (dialog) frames.push(Number(getComputedStyle(dialog).opacity));
            }
            return frames;
          });
          assert.ok(
            opacities.some((value) => value > 0 && value < 1),
            'the discard dialog fades in over multiple frames',
          );
        } else await discard.click();
        const discardDialog = page.getByRole('dialog', { name: 'Descartar alterações?' });
        await expect(discardDialog).toBeVisible();
        await expect(
          discardDialog.getByRole('button', { name: 'Continuar a editar' }),
        ).toBeFocused();
        const layout = await discardDialog.evaluate((dialog) => {
          const center = (element) => {
            const { left, width } = element.getBoundingClientRect();
            return left + width / 2;
          };
          const actions = dialog.querySelector('.dialog-actions');
          return {
            alignments: ['.dialog-title', '.dialog-message', '.dialog-actions'].map((selector) =>
              Math.abs(center(dialog) - center(dialog.querySelector(selector))),
            ),
            divider: getComputedStyle(actions).borderTopWidth,
            widths: [...actions.querySelectorAll('button')].map(
              (button) => button.getBoundingClientRect().width,
            ),
          };
        });
        assert.ok(
          layout.alignments.every((offset) => offset <= 1),
          'the title, message and action groups stay within the same centred frame',
        );
        assert.equal(layout.divider, '1px');
        const keep = discardDialog.getByRole('button', { name: 'Continuar a editar' });
        assert.ok((await keep.boundingBox()).height >= 44);
        await expect(discardDialog.getByRole('button', { name: /Descartar/ })).not.toBeFocused();
        assert.ok(
          Math.abs(layout.widths[0] - layout.widths[1]) <= 1,
          'both actions have equal room',
        );
        if (width === 390)
          assert.ok(
            await discardDialog.evaluate(
              (dialog) => Number.parseFloat(getComputedStyle(dialog).transitionDuration) < 0.001,
            ),
            'reduced motion opens the discard dialog immediately',
          );
        await page.keyboard.press('Escape');
        await expect(discardDialog).toBeHidden();
        await expect(model).toHaveValue('Novo rascunho');
      } finally {
        release();
        await context.close();
      }
    },
  );

for (const width of [390, 1366])
  test(`photo removal progress follows the editor at ${width}px`, { timeout: 90000 }, async () => {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const saved = fixture();
    let release, confirmSave;
    let posted = false;
    const pending = new Promise((resolve) => (release = resolve));
    const confirmation = new Promise((resolve) => (confirmSave = resolve));
    await page.route('**/editar/save', async (route) => {
      if (route.request().method() !== 'POST') {
        if (posted) await confirmation;
        return route.fulfill({ json: saved });
      }
      const body = route.request().postDataJSON();
      assert.deepEqual(body.photos, []);
      assert.deepEqual(body.uploadedPhotos, []);
      await pending;
      saved.vehicle.photos = [];
      saved.vehicle.updatedAt = '2026-10-28T00:00:01.000Z';
      saved.signedPhotos = [];
      posted = true;
      return route.fulfill({ json: { ok: true } });
    });

    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      const toolbar = page.locator('#vehicle-edit-actions');
      const report = toolbar.locator('[data-save-progress]');
      const steps = report.getByRole('list', { name: 'Etapas da gravação' });
      const connections = () =>
        steps.locator('li:not(:last-child)').evaluateAll((items) =>
          items.map((item) => {
            const fill = new DOMMatrix(getComputedStyle(item, '::after').transform);
            return Math.min(fill.a, fill.d);
          }),
        );
      await page.getByRole('button', { name: 'Eliminar fotografia 1', exact: true }).click();
      await toolbar.getByRole('button', { name: 'Guardar alterações', exact: true }).click();
      await page
        .getByRole('button', { name: 'Confirmar e guardar alterações', exact: true })
        .click();

      const toggle = toolbar.locator('.edit-progress-toggle');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      // Let the last-photo collapse finish before measuring the fully docked toolbar.
      await page
        .locator('.photo-draft')
        .evaluate((node) =>
          Promise.all(node.getAnimations().map((animation) => animation.finished)),
        );
      await page.evaluate(() => window.scrollTo({ top: 650, behavior: 'instant' }));
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(toolbar).toHaveCSS('--vehicle-edit-dock', '1');
      const bounds = await toggle.boundingBox();
      await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await expect(report.locator('[aria-current=step]')).toHaveText(/Atualizar galeria/);
      await expect(report.locator('[aria-current=step] svg.lucide-images')).toHaveCount(1);
      await expect(report).toContainText('A retirar uma fotografia da ficha.');
      await expect.poll(connections).toEqual([1, 0]);
      await expect(steps.locator('.step-marker').first()).toHaveCSS('width', '28px');
      assert.ok(
        await steps
          .locator('li')
          .nth(1)
          .evaluate((step) => getComputedStyle(step, '::before').content !== 'none'),
      );
      await expect(report.getByRole('progressbar')).toHaveCount(0);
      await expect(toggle).toHaveAccessibleName('Minimizar');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      const compactStatus = toolbar.locator('.edit-state').getByRole('status');
      await expect(compactStatus).toHaveText('A atualizar a galeria…');
      await expect(compactStatus).toBeVisible();
      await expect(toolbar.locator('.state-icon .lucide-loader-circle')).toBeVisible();
      const line = toolbar.locator('.edit-progress-line');
      await expect(line).toBeVisible();
      await expect(line).toHaveCSS('height', '2px');
      const fill = () =>
        line
          .locator('span')
          .evaluate((segment) =>
            Math.round(
              (segment.getBoundingClientRect().width /
                segment.parentElement.getBoundingClientRect().width) *
                100,
            ),
          );
      await expect.poll(fill).toBe(33);
      assert.ok(
        await line.evaluate((track) => {
          const clip = track.parentElement;
          const bar = clip.parentElement;
          const frame = bar.getBoundingClientRect();
          const edge = track.getBoundingClientRect();
          const outer = getComputedStyle(bar);
          const inner = getComputedStyle(clip);
          const startRadius = inner.borderBottomLeftRadius
            .split(' ')
            .map((value) => parseFloat(value));
          const radius = parseFloat(outer.borderBottomLeftRadius);
          return (
            edge.left >= frame.left + parseFloat(outer.borderLeftWidth) - 0.1 &&
            edge.right <= frame.right - parseFloat(outer.borderRightWidth) + 0.1 &&
            edge.bottom <= frame.bottom - parseFloat(outer.borderBottomWidth) + 0.1 &&
            inner.overflow === 'hidden' &&
            Math.abs(startRadius[0] - (radius - parseFloat(outer.borderLeftWidth))) < 0.1 &&
            Math.abs(
              (startRadius[1] ?? startRadius[0]) - (radius - parseFloat(outer.borderBottomWidth)),
            ) < 0.1
          );
        }),
        'the compact progress is clipped to the rounded interior and clears the borders',
      );
      await expect(toggle).toBeInViewport();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(line.locator('span')).toHaveCSS('animation-name', 'none');
      await toolbar.screenshot({
        path: path.join(appRoot, '.svelte-kit', `photo-removal-compact-${width}.png`),
      });
      await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      const accent = await line
        .locator('span')
        .evaluate((segment) => getComputedStyle(segment).backgroundColor);
      if (width === 390) {
        await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
        await expect(line.locator('span')).not.toHaveCSS('background-color', accent);
        await toolbar.screenshot({
          path: path.join(appRoot, '.svelte-kit', 'photo-removal-compact-light.png'),
        });
        await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      }
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.evaluate(() => {
        // Capture the trail frame by frame so a jump from empty to full can't pass.
        const step = document.querySelector('[data-save-progress] ol li:nth-child(2)');
        window.progressTrailFrames = [];
        function record() {
          const transform = new DOMMatrix(getComputedStyle(step, '::after').transform);
          const fill = Math.min(transform.a, transform.d);
          window.progressTrailFrames.push(fill);
          if (fill < 1 && window.progressTrailFrames.length < 180) requestAnimationFrame(record);
        }
        record();
      });
      release();
      await expect.poll(fill).toBe(67);
      await toggle.click();
      await expect(line).toHaveCount(0);
      await expect
        .poll(() =>
          toolbar
            .locator('.edit-progress-clip')
            .evaluate(
              (panel) =>
                getComputedStyle(panel, '::after').borderInlineStartColor ===
                getComputedStyle(panel.closest('#vehicle-edit-actions').querySelector('.edit-save'))
                  .borderInlineStartColor,
            ),
        )
        .toBe(true);
      await expect(report.locator('[aria-current=step]')).toBeInViewport();
      await expect(report.locator('[aria-current=step]')).toHaveText(/Confirmar gravação/);
      await expect(report).toContainText('A conferir os dados guardados na ficha.');
      await expect.poll(connections).toEqual([1, 1]);
      assert.ok(
        await page.evaluate(() =>
          window.progressTrailFrames.some((value) => value > 0 && value < 1),
        ),
      );
      await expect(steps).toHaveCSS('grid-auto-flow', width === 390 ? 'row' : 'column');
      await toolbar.screenshot({
        path: path.join(appRoot, '.svelte-kit', `photo-removal-progress-${width}.png`),
      });

      await toggle.click();
      confirmSave();
      await expect.poll(fill).toBe(100);
      await expect(line).toHaveClass(/\bfinished\b/);
      await toolbar.screenshot({
        path: path.join(appRoot, '.svelte-kit', `photo-removal-confirmed-compact-${width}.png`),
      });
      await toggle.click();
      await expect(report).toContainText('Gravação concluída');
      await expect(report).toContainText('1 fotografia removida da galeria.');
      await expect.poll(connections).toEqual([1, 1]);
      await expect(toolbar).toHaveAttribute('data-tone', 'saved');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    } finally {
      release();
      confirmSave();
      await context.close();
    }
  });

for (const applied of [true, false])
  test(
    `interrupted photo removal can be checked without resending (applied: ${applied})`,
    { timeout: 90000 },
    async () => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const saved = fixture();
      let submissions = 0;
      await page.route('**/editar/save', (route) => {
        if (route.request().method() === 'GET') return route.fulfill({ json: saved });
        submissions++;
        if (applied || submissions === 2) {
          saved.vehicle.photos = route.request().postDataJSON().photos;
          saved.vehicle.updatedAt = '2026-10-28T00:00:01.000Z';
          saved.signedPhotos = [];
        }
        return submissions === 1 ? route.abort() : route.fulfill({ json: { ok: true } });
      });
      try {
        await page.goto(origin);
        await page.waitForFunction(() => window.reviewReady);
        const report = page.locator('[data-save-progress]');
        const save = page.locator('#vehicle-edit-actions .edit-actions .primary');
        const confirm = page.getByRole('button', {
          name: 'Confirmar e guardar alterações',
          exact: true,
        });
        const gallery = page.locator('.photo-draft');
        await expect(gallery.getByRole('button', { name: 'Escolher fotografias' })).toBeVisible();
        await expect
          .poll(() =>
            gallery.locator('.photo-card.is-cover img').evaluate((img) => img.naturalWidth),
          )
          .toBeGreaterThan(0);
        await page.getByRole('button', { name: 'Eliminar fotografia 1', exact: true }).click();
        await save.click();
        await confirm.click();
        await expect(report).toContainText('Gravação por confirmar');
        await expect(save).toBeDisabled();
        await page.getByRole('button', { name: 'Verificar versão guardada' }).click();
        if (applied) {
          await expect(report).toContainText('A galeria guardada coincide com esta edição.');
          await expect(save).toBeDisabled();
        } else {
          await expect(report).toContainText('A versão guardada continua igual.');
        }
        await page.getByRole('button', { name: 'Rever alterações', exact: true }).click();
        if (applied) await expect(save).toBeDisabled();
        else await expect(save).toBeEnabled();
        await expect(gallery.getByText(/A primeira será a principal/)).toBeVisible();
        await expect(gallery.getByRole('button')).toHaveCount(1);
        await expect(gallery.getByRole('button', { name: 'Adicionar fotografias' })).toBeEnabled();
        assert.equal(submissions, 1);
        assert.equal(saved.vehicle.photos.length, applied ? 0 : 1);
        if (!applied) {
          await save.click();
          await confirm.click();
          await expect(report).toContainText('1 fotografia removida da galeria.');
          assert.equal(submissions, 2);
          assert.equal(saved.vehicle.photos.length, 0);
        }
      } finally {
        await context.close();
      }
    },
  );

test(
  'a failed Website edit does not keep the previous save confirmation',
  { timeout: 90000 },
  async () => {
    const key = 'website-description-interrupted';
    const saved = fixture('detail');
    fixtureStates.set(key, saved);
    const context = await browser.newContext({ extraHTTPHeaders: { 'x-review-case': key } });
    const page = await context.newPage();
    let submissions = 0;
    await page.route('**/editar/save', (route) => {
      if (route.request().method() === 'GET') return route.fulfill({ json: saved });
      submissions++;
      if (submissions === 2) return route.abort();
      saved.vehicle.publicDescription = route.request().postDataJSON().publication.description;
      saved.vehicle.updatedAt = '2026-10-28T00:00:01.000Z';
      return route.fulfill({ json: { ok: true } });
    });
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      const site = page.getByRole('button', { name: 'Website · detalhes de publicação' });
      const header = page.locator('.edit-heading');
      const editor = page.locator('.description-editor .editor-host [contenteditable="true"]');
      const save = page.locator('#vehicle-edit-actions .edit-actions .primary');
      const previousSuccess = page.locator('.vehicle-success');
      await expect(header.getByRole('img', { name: 'Website' })).toBeVisible();
      await site.click();
      await editor.fill('Primeira edição guardada.');
      await expect(site).toHaveAccessibleDescription('Descrição por atualizar');
      await expect(
        page.getByText('Ao guardar, esta descrição substitui a atual no Website.'),
      ).toBeVisible();
      await save.click();
      await expect(previousSuccess).toBeVisible();
      await expect(site).toHaveAccessibleDescription('Publicado');
      await editor.fill('Segunda edição interrompida.');
      await expect(site).toHaveAccessibleDescription('Descrição por atualizar');
      await save.click();
      await expect(page.locator('[data-save-progress]')).toContainText('Gravação por confirmar');
      await expect(page.locator('[data-save-progress]')).not.toContainText('Website atualizado');
      await expect(site).toHaveAccessibleDescription('Alteração por confirmar');
      await expect(
        page
          .getByRole('group', { name: 'Resumo dos destinos' })
          .getByRole('img', { name: 'Website publicado' }),
      ).toHaveCount(0);
      await expect(previousSuccess).toHaveCount(0);
      await expect(page.locator('[name=publicDescription]')).toHaveValue(
        /Segunda edição interrompida\./,
      );
      assert.match(saved.vehicle.publicDescription, /Primeira edição guardada/);
    } finally {
      fixtureStates.delete(key);
      await context.close();
    }
  },
);

test('failed or unconfirmed saves retain edits and never return', { timeout: 120000 }, async () => {
  for (const failure of [
    'validation',
    'atomic',
    'description',
    'unknown',
    'confirmation',
    'upload',
    'stale',
    'stale-write',
    'permission',
  ]) {
    const context = await browser.newContext(),
      page = await context.newPage();
    const saved = fixture();
    const submitted = [];
    let posts = 0,
      failedConfirmation = false;
    await page.addInitScript(() => (window.reviewFrom = '/viaturas?q=BMW&page=2'));
    await page.route('**/editar/save', async (route) => {
      if (route.request().method() === 'POST') {
        posts++;
        submitted.push(route.request().postDataJSON());
        if (['validation', 'atomic', 'description'].includes(failure)) {
          const field =
            failure === 'description' ? ['publication', 'description'] : ['data', 'model'];
          return route.fulfill({
            status: 422,
            json: { issues: [{ path: field, message: 'Falha de teste. Rascunho mantido.' }] },
          });
        }
        if (failure === 'permission')
          return route.fulfill({ status: 403, json: { error: 'Forbidden' } });
        if (failure === 'unknown') return route.abort();
        if (failure === 'stale-write' && posts === 1) {
          saved.vehicle.updatedAt = '2026-10-28T00:00:01.000Z';
          saved.vehicle.webPublished = true;
          saved.vehicle.publicSlug = 'bmw-guardado';
          saved.vehicle.description = 'Nota guardada noutro separador';
          return route.fulfill({
            status: 409,
            json: {
              error: 'A viatura mudou e o rascunho foi mantido.',
              issues: [{ path: ['expectedUpdatedAt'], message: 'A ficha mudou.' }],
            },
          });
        }
        saved.vehicle.model = route.request().postDataJSON().data.model;
        saved.vehicle.updatedAt = '2026-10-28T00:00:01.000Z';
        return route.fulfill({ json: { ok: true } });
      }
      if (failure === 'stale') {
        saved.vehicle.updatedAt = '2026-10-28T00:00:01.000Z';
        saved.vehicle.model = 'Versão mais recente';
        saved.vehicle.webPublished = true;
        saved.vehicle.publicSlug = 'bmw-guardado';
        saved.vehicle.description = 'Nota guardada noutro separador';
      }
      if (posts && failure === 'confirmation' && !failedConfirmation) {
        failedConfirmation = true;
        return route.fulfill({ status: 503, json: { error: 'Indisponível' } });
      }
      return route.fulfill({ json: saved });
    });
    await page.route('**/photos', (route) =>
      route.fulfill({ status: 422, json: { error: 'Falha de upload de teste' } }),
    );
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      await page.locator('[name=model]').fill('Rascunho protegido');
      const website = page.getByRole('button', { name: 'Website · detalhes de publicação' });
      if (failure === 'description') {
        await expect(website).toHaveAttribute('aria-expanded', 'false');
      }
      if (failure === 'upload' || failure === 'stale') {
        await page
          .locator('input[type=file]')
          .first()
          .setInputFiles({
            name: 'test.png',
            mimeType: 'image/png',
            buffer: Buffer.from(
              'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC',
              'base64',
            ),
          });
      }
      if (['atomic', 'stale', 'stale-write'].includes(failure))
        await page.getByRole('checkbox', { name: 'Publicar no Website' }).check();
      await page.getByRole('button', { name: 'Guardar alterações' }).click();
      await page
        .locator('[data-sonner-toast]')
        .filter({ hasText: /rascunho|confirmar|guardadas|upload|acesso/i })
        .waitFor();
      assert.equal(await page.evaluate(() => window.reviewNavigation), undefined);
      await expect(
        page.locator('[name=model]'),
        `the draft survives the ${failure} failure`,
      ).toHaveValue('Rascunho protegido');
      assert.equal(await page.locator('.vehicle-edit-page').isVisible(), true);
      if (failure === 'validation' || failure === 'atomic')
        await page.locator('.edit-errors').waitFor();
      if (['validation', 'description', 'upload'].includes(failure)) {
        const toggle = page.locator('.edit-progress-toggle');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await toggle.click();
      }
      if (failure === 'validation') {
        const label = page
          .locator('.edit-errors small')
          .filter({ hasText: /^Identificação da viatura$/ });
        const color = (name) =>
          label.evaluate((node, name) => {
            const sample = document.createElement('span');
            sample.style.color = getComputedStyle(node).getPropertyValue(name).trim();
            return sample.style.color;
          }, name);
        const errorRed = await color('--color-danger');
        await expect(label).toHaveCSS('color', errorRed);
        await expect(page.locator('.edit-errors button svg.lucide-arrow-down-to-line')).toHaveCSS(
          'color',
          errorRed,
        );
        const toolbar = page.locator('#vehicle-edit-actions');
        await expect(toolbar.locator('.state-icon .lucide-triangle-alert')).toHaveCSS(
          'color',
          errorRed,
        );
        await expect(toolbar.locator('.edit-progress-disclosure')).toHaveCSS('opacity', '1');
        await page.locator('.edit-errors').screenshot({
          path: path.join(appRoot, '.svelte-kit', 'save-validation-error.png'),
          animations: 'disabled',
        });
      }
      if (failure === 'description') {
        await page
          .locator('.edit-errors button')
          .getByText(/Descrição pública:/)
          .click();
        const editor = page.locator('.description-editor [contenteditable="true"]');
        await expect(website).toHaveAttribute('aria-expanded', 'true');
        await expect(editor).toBeFocused();
        await expect(editor).toHaveAttribute('aria-invalid', 'true');
        await expect
          .poll(async () => {
            const field = await editor.boundingBox();
            const toolbar = await page.locator('.edit-save-top').boundingBox();
            return !!field && !!toolbar && field.y >= toolbar.y + toolbar.height;
          })
          .toBe(true);
      }
      if (failure === 'upload') {
        await page
          .locator('.edit-errors')
          .getByRole('button', { name: /test\.png/ })
          .click();
        await expect(page.locator('.photo-card[data-edit-issue-key="photos"]')).toBeFocused();
      }
      if (failure === 'confirmation') {
        await page.getByRole('button', { name: 'Atualizar ficha', exact: true }).click();
        await expect(page.locator('[data-save-progress]')).toContainText('Gravação concluída');
        await expect(page.locator('[name=model]:visible')).toHaveValue('Rascunho protegido');
        assert.equal(posts, 1, 'confirmation reads the saved record without submitting it again');
      }
      if (failure === 'unknown') {
        await page.getByRole('button', { name: 'Verificar versão guardada' }).click();
        await expect(page.locator('[data-save-progress]')).toContainText(
          'A versão guardada continua igual',
        );
        await expect(page.locator('[name=model]')).toHaveValue('Rascunho protegido');
        assert.equal(posts, 1);
      }
      if (failure === 'stale' || failure === 'stale-write') {
        await expect(page.locator('[data-save-progress]')).toContainText(
          'A ficha mudou entretanto',
        );
        if (failure === 'stale-write')
          await page.getByRole('button', { name: 'Verificar versão guardada' }).click();
        await expect(page.locator('.edit-recovery')).toContainText(
          'Estado guardado · Publicado no Website',
        );
        await page.getByRole('button', { name: 'Rever alterações', exact: true }).click();
        if (failure === 'stale') {
          const confirmation = page.getByRole('dialog', { name: 'Rever alterações?' });
          await expect(confirmation).toContainText('Também mudaram na versão guardada: Modelo');
          await confirmation.getByRole('button', { name: 'Rever edição' }).click();
        }
        await expect(page.locator('[name=model]:visible')).toHaveValue('Rascunho protegido');
        await expect(page.locator('[name=description]:visible')).toHaveValue(
          'Nota guardada noutro separador',
        );
        const gallery = page.locator('.photo-draft');
        await expect(gallery.getByRole('button', { name: 'Escolher fotografias' })).toBeEnabled();
        await expect
          .poll(() =>
            gallery.locator('.photo-card.is-cover img').evaluate((img) => img.naturalWidth),
          )
          .toBeGreaterThan(0);
        if (failure === 'stale') {
          const draftImage = gallery.locator('.photo-card[data-photo-path^="draft:"] img');
          await expect
            .poll(() => draftImage.evaluate((img) => img.naturalWidth))
            .toBeGreaterThan(0);
        }
        await expect(page.getByRole('checkbox', { name: 'Publicar no Website' })).toBeChecked();
        await expect(
          page.getByText(
            failure === 'stale' ? 'Por guardar: Modelo, Fotografias.' : 'Por guardar: Modelo.',
            { exact: false },
          ),
        ).toBeVisible();
        assert.equal(posts, failure === 'stale' ? 0 : 1, 'review never sends a write');
        if (failure === 'stale-write') {
          await page.getByRole('button', { name: 'Guardar alterações', exact: true }).click();
          await expect(page.locator('[data-save-progress]')).toContainText('Gravação concluída');
          assert.equal(posts, 2, 'saving explicitly starts a new request');
          assert.equal(submitted[1].expectedUpdatedAt, '2026-10-28T00:00:01.000Z');
          assert.equal(submitted[1].data.description, 'Nota guardada noutro separador');
          assert.equal(
            'publication' in submitted[1],
            false,
            'the confirmed Website publication is not resent',
          );
        }
      }
      if (failure === 'permission')
        await expect(page.locator('[data-save-progress]')).toContainText(
          'A sua conta não tem acesso a esta ficha.',
        );
    } finally {
      await context.close();
    }
  }
});

for (const width of [1366, 390])
  for (const theme of ['light', 'dark'])
    test(
      `direct publication persisted on reload ${width}px ${theme}`,
      { timeout: 120000 },
      async () => {
        const key = `publish-${width}-${theme}`,
          context = await browser.newContext({
            viewport: { width, height: 950 },
            extraHTTPHeaders: { 'x-review-case': key },
            isMobile: width === 390,
            hasTouch: width === 390,
          });
        const page = await context.newPage(),
          posts = [],
          errors = [];
        let saved = fixture(),
          failOnce = true;
        saved.vehicle.galleryFraming = {
          [photo]: { desktop: { x: 72, y: 25, zoom: 1.2 }, mobile: { x: 28, y: 75, zoom: 1.1 } },
        };
        fixtureStates.set(key, saved);
        page.setDefaultTimeout(20000);
        page.on('pageerror', (e) => errors.push(e.message));
        await page.route('**/*', async (route) => {
          const request = route.request(),
            url = new URL(request.url());
          if (url.origin !== origin) return route.abort();
          if (url.pathname.endsWith('/editar/save')) {
            if (request.method() === 'POST') {
              const value = request.postDataJSON();
              posts.push(value);
              if (failOnce) {
                failOnce = false;
                return route.fulfill({
                  status: 422,
                  json: {
                    issues: [{ path: ['data', 'salePrice'], message: 'Preço de teste inválido.' }],
                  },
                });
              }
              saved.vehicle = {
                ...saved.vehicle,
                ...value.data,
                year: Number(value.data.year),
                mileage: Number(value.data.mileage),
                photos: value.photos,
                updatedAt: new Date(Date.parse(saved.vehicle.updatedAt) + 1000).toISOString(),
              };
              if (value.publication)
                Object.assign(saved.vehicle, {
                  webPublished: value.publication.published,
                  publicSlug: 'vehicle-aaaaaaaaaaaa',
                  publicDescription: value.publication.description,
                  publicTransmission: value.publication.transmission,
                  publicSpecifications: value.publication.specifications,
                });
              fixtureStates.set(key, structuredClone(saved));
              return route.fulfill({ json: { ok: true } });
            }
            return route.fulfill({ json: saved });
          }
          return route.continue();
        });
        const load = async () => {
          await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 45000 });
          await page.waitForFunction(() => window.reviewReady, {}, { timeout: 45000 });
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
          await page.waitForTimeout(450);
        };
        const action = () => page.getByRole('checkbox', { name: 'Publicar no Website' }),
          save = () => page.locator('.edit-save-top button.primary');
        try {
          await load();
          assert.equal(await page.locator('.publication-editor').isVisible(), true);
          const edit = page.locator('.vehicle-edit-page');
          const stripColor = () =>
            page.locator('.app-wedge').evaluate((el) => getComputedStyle(el).backgroundColor);
          const glowColor = () =>
            page
              .locator('.header-ambient')
              .evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
          await expect(edit).toHaveAttribute('data-edit-tone', 'saved');
          const savedColor = await page.evaluate(() => {
            const sample = document.createElement('span');
            sample.style.color = getComputedStyle(document.body)
              .getPropertyValue('--edit-accent')
              .trim();
            return sample.style.color;
          });
          await expect
            .poll(() => Promise.all([stripColor(), glowColor()]))
            .toEqual([savedColor, savedColor]);
          assert.equal(await action().count(), 1);
          assert.ok(
            !(await page.locator('.vehicle-edit-page').innerText()).includes(
              'Todas as fotografias acompanham',
            ),
          );
          const status = page.locator('.edit-heading .published-channels');
          await expect(status).toHaveCount(0);
          await expect(action()).not.toBeChecked();
          await expect(page.getByRole('checkbox', { name: 'Facebook', exact: true })).toBeEnabled();
          const photos = page.locator('.photo-draft');
          await photos
            .locator('input[type=file]')
            .setInputFiles({
              name: 'incompativel.txt',
              mimeType: 'text/plain',
              buffer: Buffer.from('teste'),
            });
          await expect(photos.getByText(/incompativel.txt.*Escolha JPEG/)).toBeVisible();
          await photos.getByRole('button', { name: 'Fechar notificação de fotografias' }).click();
          const toolbar = page.locator('.edit-save-top');
          await expect(
            toolbar.locator('.edit-actions [aria-label="Descartar alterações"]'),
          ).toBeDisabled();
          await expect(toolbar.locator('.edit-actions .primary')).toBeDisabled();
          await expect(
            page.getByRole('button', { name: 'Guardar alterações', exact: true }),
          ).toHaveCount(0);
          await expect(toolbar.locator('.edit-actions')).toBeHidden();
          await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
          await expect(toolbar).toBeInViewport();
          await expect(
            page.getByRole('link', { name: /Escolher destinos|Voltar às ações do topo/ }),
          ).toHaveCount(0);
          await toolbar.screenshot({
            path: path.join(appRoot, `.svelte-kit/guardar-top-${width}-${theme}.png`),
          });
          assert.equal(await toolbar.locator('.edit-actions .primary').isDisabled(), true);
          assert.equal(await action().isDisabled(), false);
          await action().check();
          assert.equal(posts.length, 0);
          await save().click();
          await page.waitForFunction(
            () => !!document.querySelector('[name="salePrice"][aria-invalid=true]'),
          );
          assert.equal(posts.length, 1);
          await expect(status).toHaveCount(0);
          const review = toolbar.getByRole('button', { name: '1 ponto a rever' });
          await expect(review).toHaveAttribute('aria-expanded', 'false');
          await expect(page.locator('[name="salePrice"]')).toBeFocused();
          await review.click();
          await expect(review).toHaveAttribute('aria-expanded', 'true');
          await page.locator('.edit-errors button').first().click();
          await expect(page.locator('[name="salePrice"]')).toBeFocused();
          await page.locator('[name="model"]').fill('Rascunho mantido');
          await page.locator('[name="salePrice"]').fill('18000');
          await expect(action()).toBeChecked();
          await save().click();
          await page.waitForFunction(() =>
            document.querySelector('.edit-heading .published-channels [aria-label="Website"]'),
          );
          assert.equal(posts.length, 2);
          assert.equal(posts.at(-1).publication.published, true);
          assert.equal(posts.at(-1).data.model, 'Rascunho mantido');
          assert.equal(posts.at(-1).data.salePrice, '18000');
          assert.equal('price' in posts.at(-1).publication, false);
          assert.equal(await page.locator('[name=publicPrice]').count(), 0);
          assert.deepEqual(posts.at(-1).photos, [photo]);
          await page.waitForFunction(
            () =>
              !document.querySelector('[data-error-field="published"]')?.disabled &&
              document.querySelector('.edit-save-top button.primary')?.disabled,
          );
          await page.getByRole('link', { name: 'Ver online', exact: true }).first().waitFor();
          assert.equal(
            await page
              .getByRole('link', { name: 'Ver online', exact: true })
              .first()
              .getAttribute('href'),
            'http://website.fixture/viaturas/vehicle-aaaaaaaaaaaa',
          );
          assert.equal(
            await page
              .getByRole('link', { name: 'Ver online', exact: true })
              .first()
              .getAttribute('target'),
            '_blank',
          );
          assert.match(
            await page
              .getByRole('link', { name: 'Ver online', exact: true })
              .first()
              .getAttribute('rel'),
            /noopener/,
          );
          assert.equal(await page.evaluate(() => window.reviewNavigation), undefined);
          await load();
          await expect(status).toHaveAccessibleName('Publicado em');
          await expect(status.getByRole('link', { name: /Ver no site/ })).toBeVisible();
          await expect(action()).toBeChecked();
          assert.equal(await page.locator('[name="model"]').inputValue(), 'Rascunho mantido');
          const priceInput = page.locator('[name="salePrice"]');
          await priceInput.fill('');
          assert.equal(await priceInput.getAttribute('placeholder'), 'Por definir');
          assert.equal(await page.locator('[name=priceOnRequest]').count(), 0);
          const websiteDetails = page.getByRole('button', {
            name: 'Website · detalhes de publicação',
          });
          await expect(websiteDetails).toHaveAttribute('aria-expanded', 'false');
          await websiteDetails.click();
          const preview = page.locator('.publication-preview > summary');
          if (width === 1366) {
            await preview.hover();
            assert.equal(
              await preview.evaluate((element) => getComputedStyle(element).boxShadow),
              'none',
            );
            assert.equal(
              await preview.evaluate((element) => getComputedStyle(element).textDecorationLine),
              'none',
            );
            assert.match(
              await preview.evaluate(
                (element) => getComputedStyle(element, '::after').backgroundSize,
              ),
              /9px/,
            );
            assert.match(
              await preview.evaluate(
                (element) =>
                  getComputedStyle(element.parentElement, '::details-content').transitionDuration,
              ),
              /0\.12s/,
            );
          }
          await preview.click();
          await expect(page.locator('.publication-preview')).toHaveAttribute('open', '');
          await expect
            .poll(() => page.locator('.preview-price strong').innerText())
            .toBe('Preço sob consulta');
          const cover = page.locator('.preview-cover img');
          assert.equal(
            await cover.evaluate((img) => getComputedStyle(img).objectPosition),
            width === 390 ? '28% 75%' : '72% 25%',
          );
          assert.equal(
            await cover.evaluate((img) => img.style.transform),
            width === 390 ? 'scale(1.1)' : 'scale(1.2)',
          );
          await expect
            .poll(() => cover.evaluate((img) => getComputedStyle(img.parentElement).aspectRatio))
            .toBe(width === 390 ? '1.3 / 1' : '1.5 / 1');
          await toolbar.getByRole('button', { name: 'Guardar alterações' }).click();
          await page.waitForFunction(
            () => document.querySelector('.edit-save-top button.primary')?.disabled,
          );
          assert.equal(posts.at(-1).data.salePrice, null);
          await load();
          assert.equal(await priceInput.inputValue(), '');
          const beforeRemoval = posts.length;
          await action().uncheck();
          await expect(websiteDetails).toHaveAccessibleDescription('Retirar ao guardar');
          const destinations = page.getByRole('group', { name: 'Resumo dos destinos' });
          await expect(destinations.getByText('A retirar', { exact: true })).toBeVisible();
          await expect(
            destinations.getByRole('img', { name: 'Website a retirar ao guardar' }),
          ).toBeVisible();
          await expect(status.getByRole('img', { name: 'Website' })).toBeVisible();
          assert.equal(posts.length, beforeRemoval);
          await action().check();
          await expect(websiteDetails).toHaveAccessibleDescription('Publicado');
          await page.locator('[name="model"]').fill('Alteração e retirada');
          await action().uncheck();
          await expect(websiteDetails).toHaveAccessibleDescription('Retirar ao guardar');
          await save().click();
          await expect(status).toHaveCount(0);
          assert.equal(posts.at(-1).publication.published, false);
          assert.equal(posts.at(-1).data.model, 'Alteração e retirada');
          await page.waitForFunction(
            () =>
              !document.querySelector('[data-error-field="published"]')?.disabled &&
              document.querySelector('.edit-save-top button.primary')?.disabled,
          );
          await load();
          await expect(status).toHaveCount(0);
          assert.equal(await page.locator('[name="model"]').inputValue(), 'Alteração e retirada');
          // Publish without a dirty form must also perform one real save request.
          const before = posts.length;
          await action().check();
          assert.equal(posts.length, before);
          await save().click();
          const savedToast = page
            .locator('.vehicle-success')
            .filter({ has: page.getByRole('link', { name: 'Ver online', exact: true }) });
          const online = savedToast.getByRole('link', { name: 'Ver online', exact: true });
          await expect(online).toBeVisible();
          await expect(savedToast).toHaveCSS('background-image', /linear-gradient\(110deg/);
          await expect(online.locator('svg.lucide-arrow-up-right')).toHaveCount(1);
          await expect(online.locator('svg')).toHaveAttribute('width', '16');
          const cardLink = savedToast.getByRole('link', { name: /Abrir ficha da viatura no CRM/ });
          await expect(cardLink).toHaveAttribute('href', `/viaturas/${id}`);
          const linkColors = await savedToast.evaluate((card) =>
            [...card.querySelectorAll('a')].map((link) => getComputedStyle(link).color),
          );
          assert.notEqual(linkColors[0], linkColors[1], 'the public link has its own color');
          await expect(online).toHaveCSS('text-decoration-line', 'none');
          await expect(online).toHaveCSS('min-height', '28px');
          await expect(online).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
          await expect(online).toHaveCSS('border-top-width', '0px');
          const layout = await online.evaluate((link) => {
            const sample = document.createElement('span');
            sample.style.color = getComputedStyle(link)
              .getPropertyValue('--color-text-muted')
              .trim();
            const linkBounds = link.getBoundingClientRect();
            const copy = link.parentElement;
            const copyBounds = copy.getBoundingClientRect();
            const photo = copy.previousElementSibling.getBoundingClientRect();
            const detail = document.createRange();
            detail.selectNodeContents(copy.querySelector('small'));
            return {
              aligned: Math.abs(linkBounds.right - copyBounds.right) < 1,
              topAligned: copy.querySelector('p').getBoundingClientRect().top <= photo.top + 1,
              spaced: linkBounds.top - detail.getBoundingClientRect().bottom >= 8,
              muted: getComputedStyle(link).color === sample.style.color,
              restingWidth: getComputedStyle(link.querySelector('span'), '::after').width,
            };
          });
          assert.deepEqual(layout, {
            aligned: true,
            topAligned: true,
            spaced: true,
            muted: true,
            restingWidth: '0px',
          });
          if (width === 1366) {
            await online.evaluate((link) => {
              const label = link.querySelector('span');
              const icon = link.querySelector('svg');
              window.onlineHoverFrames = [];
              const sample = () => {
                const line = getComputedStyle(label, '::after');
                const arrow = new DOMMatrix(getComputedStyle(icon).transform);
                window.onlineHoverFrames.push({
                  width: parseFloat(line.width),
                  height: parseFloat(line.height),
                  x: arrow.e,
                  y: arrow.f,
                });
                window.onlineHoverFrame = requestAnimationFrame(sample);
              };
              sample();
            });
            await online.hover();
            const labelWidth = await online
              .locator('span')
              .evaluate((el) => el.getBoundingClientRect().width);
            await expect
              .poll(() =>
                online
                  .locator('span')
                  .evaluate((el) =>
                    Math.abs(
                      parseFloat(getComputedStyle(el, '::after').width) -
                        el.getBoundingClientRect().width,
                    ),
                  ),
              )
              .toBeLessThan(1);
            await expect(online.locator('svg')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 4, 0)');
            const frames = await page.evaluate(() => {
              cancelAnimationFrame(window.onlineHoverFrame);
              return window.onlineHoverFrames;
            });
            assert.ok(
              frames.some((frame) => frame.width > 0 && frame.width < labelWidth - 1),
              'the underline grows over multiple frames',
            );
            assert.ok(
              frames.every((frame) => frame.height === 1 && frame.y === 0),
              'the underline stays 1px high and the arrow never rises',
            );
          }
          await expect(action()).toBeChecked();
          assert.equal(posts.length, before + 1);
          assert.equal(posts.at(-1).publication.published, true);
          await page.waitForFunction(
            () =>
              !document.querySelector('[data-error-field="published"]')?.disabled &&
              document.querySelector('.edit-save-top button.primary')?.disabled,
          );
          await savedToast.screenshot({
            path: path.join(
              appRoot,
              '.svelte-kit',
              `vehicle-publication-toast-${width}-${theme}.png`,
            ),
          });
          const publicUrl = 'http://website.fixture/viaturas/vehicle-aaaaaaaaaaaa';
          await context.route(publicUrl, (route) =>
            route.fulfill({ contentType: 'text/html', body: '<h1>Ficha pública</h1>' }),
          );
          const popupPromise = page.waitForEvent('popup');
          await online.click();
          const popup = await popupPromise;
          await expect(popup).toHaveURL(publicUrl);
          await expect(page).toHaveURL(origin + '/');
          await popup.close();
          const photoBounds = await savedToast.locator('.vehicle-image').boundingBox();
          await page.mouse.click(
            photoBounds.x + photoBounds.width / 2,
            photoBounds.y + photoBounds.height / 2,
          );
          await expect(page).toHaveURL(origin + `/viaturas/${id}`);
          await load();
          await page
            .locator('.edit-save-top')
            .screenshot({
              path: path.join(appRoot, `.svelte-kit/direct-publication-${width}-${theme}.png`),
            });
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          assert.equal(await page.locator('form form').count(), 0);
          await page.locator('[name="model"]').fill('Manter edição');
          await expect(edit).toHaveAttribute('data-edit-tone', 'dirty');
          await expect.poll(stripColor).not.toBe(savedColor);
          await expect.poll(async () => (await stripColor()) === (await glowColor())).toBe(true);
          const dialog = page.getByRole('dialog', { name: 'Descartar alterações?' });
          const cancelTop = page.locator('.edit-save-top [aria-label="Descartar alterações"]');
          await cancelTop.click();
          await expect(dialog).toBeVisible();
          await dialog.getByRole('heading').click();
          await expect(dialog).toBeVisible();
          await page.mouse.click(4, 4);
          await expect(dialog).toBeHidden();
          await expect(cancelTop).toBeFocused();
          await cancelTop.click();
          await dialog.getByRole('button', { name: 'Fechar', exact: true }).click();
          await expect(dialog).toBeHidden();
          assert.equal(await page.locator('[name="model"]').inputValue(), 'Manter edição');
          await action().uncheck();
          await page.getByRole('button', { name: 'Eliminar fotografia 1', exact: true }).click();
          const savesBeforeDiscard = posts.length;
          await cancelTop.click();
          await dialog.getByRole('button', { name: 'Descartar alterações', exact: true }).click();
          await expect(page.locator('[name="model"]:visible')).toHaveValue(saved.vehicle.model);
          await expect(toolbar.getByRole('status')).toHaveText('Alterações descartadas');
          await expect(cancelTop).toBeDisabled();
          await expect(page).toHaveURL(origin + '/');
          await expect(action()).toBeChecked();
          await expect(
            page.getByRole('button', { name: 'Eliminar fotografia 1', exact: true }),
          ).toBeVisible();
          assert.equal(posts.length, savesBeforeDiscard);
          assert.equal(await page.evaluate(() => window.reviewHasUnsavedForms()), false);
          saved = fixture('?blocked=1');
          fixtureStates.set(key, saved);
          await load();
          const blockedPosts = posts.length;
          await action().check();
          await save().click();
          await page.waitForFunction(
            () => !!document.querySelector('[data-edit-issue-key=published]'),
          );
          assert.equal(posts.length, blockedPosts);
          await expect(status).toHaveCount(0);
          saved = fixture('?empty=1');
          saved.vehicle.salePrice = null;
          fixtureStates.set(key, saved);
          await load();
          await action().check();
          await save().click();
          await page.getByRole('button', { name: 'Continuar a editar', exact: true }).click();
          assert.equal(posts.length, blockedPosts);
          await expect(action()).toBeChecked();
          await save().click();
          await page
            .getByRole('button', { name: 'Confirmar e guardar alterações', exact: true })
            .click();
          await page.waitForFunction(
            () =>
              !!document.querySelector('.edit-heading .published-channels [aria-label="Website"]'),
          );
          assert.equal(posts.at(-1).publication.published, true);
          assert.equal(posts.at(-1).data.salePrice, null);
          assert.deepEqual(posts.at(-1).photos, []);
          assert.deepEqual(errors, []);
        } finally {
          fixtureStates.delete(key);
          await context.close();
        }
      },
    );

for (const width of [1366, 390])
  for (const theme of ['light', 'dark'])
    test(
      `detail expenses beside photos and financial readability ${width}px ${theme}`,
      { timeout: 90000 },
      async () => {
        const key = `detail-expenses-${width}-${theme}`;
        const context = await browser.newContext({
          viewport: { width, height: 950 },
          isMobile: width === 390,
          hasTouch: width === 390,
          extraHTTPHeaders: { 'x-review-case': key },
        });
        const page = await context.newPage(),
          errors = [],
          posts = [];
        let data = fixture('detail'),
          failOnce = true;
        data.access = { editCatalog: true, createVehicle: true, socialPublishing: true };
        const [cover] = await reviewPhotos();
        Object.assign(data.vehicle, { brand: 'Dacia', model: 'Jogger', year: 2023 });
        data.signedPhotos[0].url = origin + '/qa/expense-cover.jpg';
        Object.assign(data.vehicle.expenses[0], { vatDate: '2026-10-19', vatAmount: '22.44' });
        fixtureStates.set(key, data);
        page.setDefaultTimeout(20000);
        page.on('pageerror', (e) => errors.push(e.message));
        await page.route('**/*', async (route) => {
          const request = route.request(),
            url = new URL(request.url());
          if (url.origin !== origin) return route.abort();
          if (url.pathname === '/qa/expense-cover.jpg') return route.fulfill(cover);
          if (request.method() === 'POST') {
            const raw = request.postData(),
              body = Object.fromEntries(
                [...String(raw).matchAll(/name="([^"]+)"\r\n\r\n([^\r]*)/g)].map((m) => [
                  m[1],
                  m[2],
                ]),
              );
            posts.push({ action: url.search, body });
            if (url.search.includes('addExpense')) {
              if (failOnce) {
                failOnce = false;
                return route.fulfill({
                  json: {
                    type: 'failure',
                    status: 422,
                    data: { error: 'Erro de teste. Rascunho mantido.' },
                  },
                });
              }
              data.vehicle.expenses.push({ id: 'expense-2', ...body });
            } else if (url.search.includes('updateExpense'))
              Object.assign(
                data.vehicle.expenses.find((e) => e.id === body.expenseId),
                body,
              );
            else if (url.search.includes('deleteExpense'))
              data.vehicle.expenses = data.vehicle.expenses.filter((e) => e.id !== body.expenseId);
            await page.evaluate((value) => (window.reviewNextData = value), data);
            return route.fulfill({ json: { type: 'success', status: 200, data: {} } });
          }
          return route.continue();
        });
        try {
          await page.goto(origin + '/?detail=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
          await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
          await page.waitForTimeout(500);
          const expense = page.locator('.expense-layout'),
            gallery = page.locator('.photo-preview').locator('..').locator('..').locator('..');
          const links = page.locator('.vehicle-actions a');
          assert.equal((await links.last().textContent()).trim(), 'Vender viatura');
          assert.ok((await links.last().getAttribute('href')).endsWith('/vender'));
          assert.ok(
            (
              await page
                .getByRole('link', { name: 'Destacar no site', exact: true })
                .getAttribute('href')
            ).includes('viatura=' + id),
          );
          assert.equal(
            await expense.evaluate(
              (n) =>
                n.parentElement.matches('.money-group#contas') &&
                n.previousElementSibling.matches('.profit-card') &&
                /Documentos pendentes|Sem pendências documentais/.test(
                  n
                    .closest('.vehicle-overview')
                    .querySelector('.vehicle-sidebar #estado-documentos').textContent,
                ),
            ),
            true,
          );
          assert.equal(
            await expense.locator('h3').evaluate((n) => n.scrollWidth <= n.clientWidth),
            true,
            'expense heading is not truncated',
          );
          assert.equal(
            await expense.locator('table').evaluate((n) => getComputedStyle(n).display),
            'block',
            'narrow side column uses existing readable cards',
          );
          const recordedExpense = expense.locator('tbody tr').first();
          assert.equal(await recordedExpense.locator('time').count(), 1);
          assert.equal(
            await recordedExpense.locator('time').getAttribute('datetime'),
            '2026-10-19',
          );
          assert.match(await recordedExpense.innerText(), /IVA 22,44/);
          await page
            .locator('.photo-preview img')
            .first()
            .evaluate((img) => img.decode());
          await page.screenshot({
            path: path.join(appRoot, `.svelte-kit/ficha-viatura-${width}-${theme}.png`),
            fullPage: true,
          });
          await recordedExpense
            .getByRole('button', { name: 'Editar despesa: Reparação confirmada' })
            .click();
          const existingEdit = recordedExpense.locator('form');
          assert.equal(await existingEdit.locator('input[name=date]').count(), 1);
          assert.equal(
            await existingEdit.evaluate((form) => new FormData(form).get('date')),
            '2026-10-19',
          );
          assert.equal(
            (await existingEdit.locator('[name=date]').inputValue()).replace(/\s/g, ''),
            '19/10/2026',
          );
          assert.equal(
            await existingEdit.locator('[name=recordedDate]').inputValue(),
            '2026-10-20',
          );
          assert.equal(await existingEdit.locator('[name=amount]').inputValue(), '120,00');
          assert.match(await existingEdit.locator('output').innerText(), /22,44/);
          await existingEdit.getByRole('button', { name: 'Cancelar', exact: true }).click();
          assert.equal(await page.locator('.saved-visibility,.thumb-visibility').count(), 0);
          assert.equal(await gallery.getByText('Foto principal', { exact: true }).count(), 1);
          assert.ok(
            !/JPEG|Consulte as fotografias|No site/.test(await gallery.innerText()),
            'overview has no upload help or per-photo publication badges',
          );
          const docs = await page.locator('.vehicle-sidebar').boundingBox();
          const margin = await page.locator('.profit-card').boundingBox();
          const costs = await expense.boundingBox();
          if (width > 869) {
            assert.ok(
              Math.abs(margin.y - docs.y) <= 1 && margin.x >= docs.x + docs.width,
              'documents and finances share the top line',
            );
          } else {
            assert.ok(
              margin.y >= docs.y + docs.height - 1,
              'documents come first in the stacked overview',
            );
          }
          assert.ok(
            costs.y >= margin.y + margin.height - 1 && Math.abs(costs.x - margin.x) <= 1,
            'expenses line up beneath the margin',
          );
          await expense.getByRole('button', { name: 'Adicionar', exact: true }).click();
          const add = expense.locator('form[action="?/addExpense"]');
          await add.locator('[name="description"]').fill('Limpeza e preparação confirmada');
          await add.locator('[name="amount"]').fill('89.90');
          await add.locator('[name="category"]').selectOption('CLEANING');
          await add.getByRole('button', { name: 'Adicionar', exact: true }).click();
          await page.waitForFunction(
            () =>
              document.querySelector('form[action="?/addExpense"] button[type=submit]')
                ?.disabled === false,
          );
          assert.equal(
            await add.locator('[name="description"]').inputValue(),
            'Limpeza e preparação confirmada',
          );
          await add.getByRole('button', { name: 'Adicionar', exact: true }).click();
          await expense
            .getByRole('button', {
              name: 'Editar despesa: Limpeza e preparação confirmada',
              exact: true,
            })
            .waitFor();
          assert.equal(posts.length, 2);
          await expense
            .getByRole('button', {
              name: 'Editar despesa: Limpeza e preparação confirmada',
              exact: true,
            })
            .click();
          const edit = expense.locator('form[action="?/updateExpense"]');
          await edit.locator('[name="description"]').fill('Preparação revista');
          await edit.locator('[name="amount"]').fill('100.25');
          await edit.getByRole('button', { name: 'Guardar', exact: true }).click();
          await expense
            .getByRole('button', { name: 'Editar despesa: Preparação revista', exact: true })
            .waitFor();
          const remove = expense.getByRole('button', {
            name: 'Eliminar despesa: Preparação revista',
            exact: true,
          });
          const dialog = page.getByRole('dialog', { name: 'Eliminar despesa?' });
          await remove.click();
          await expect(dialog).toContainText('Preparação revista');
          await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
          await expect(remove).toBeFocused();
          assert.equal(posts.length, 3);
          await remove.click();
          await dialog.getByRole('button', { name: 'Eliminar despesa', exact: true }).click();
          await page.waitForFunction(
            () => document.querySelectorAll('.expense-table tbody tr').length === 1,
          );
          assert.equal(posts.at(-1).body.expenseId, 'expense-2');
          assert.equal(posts.at(-1).action, '?/deleteExpense');
          // Long currency amounts and negative profit keep the shared numeric font and formatter.
          data.vehicle.purchasePrice = '9876543210.12';
          data.vehicle.figures.realProfit = '-1234567.89';
          await page.evaluate((value) => {
            window.reviewNextData = value;
            window.dispatchEvent(new Event('fixture-invalidate'));
          }, data);
          await page.waitForTimeout(150);
          const profit = page.locator('.profit-card');
          assert.ok(
            (await profit.innerText()).includes(
              new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(
                -1234567.89,
              ),
            ),
          );
          const families = await page.evaluate(() => [
            getComputedStyle(document.querySelector('.profit-card .num-value')).fontFamily,
            getComputedStyle(document.querySelector('.expense-table .num-value')).fontFamily,
          ]);
          assert.equal(families[0], families[1]);
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          assert.equal(await expense.evaluate((n) => n.scrollWidth > n.clientWidth), false);
          await profit.screenshot({
            path: path.join(appRoot, `.svelte-kit/profit-card-${width}-${theme}.png`),
          });
          await expense.screenshot({
            path: path.join(appRoot, `.svelte-kit/detail-expenses-${width}-${theme}.png`),
          });
          assert.deepEqual(errors, []);
        } finally {
          fixtureStates.delete(key);
          await context.close();
        }
      },
    );

for (const width of [1366, 390])
  for (const theme of ['light', 'dark'])
    test(
      `website indicators and contextual highlight persistence ${width}px ${theme}`,
      { timeout: 90000 },
      async () => {
        const key = `highlights-${width}-${theme}`,
          context = await browser.newContext({
            viewport: { width, height: 950 },
            extraHTTPHeaders: { 'x-review-case': key },
          }),
          page = await context.newPage(),
          errors = [],
          posts = [];
        page.setDefaultTimeout(20000);
        page.on('pageerror', (e) => errors.push(e.message));
        let releaseSave, enteredSave;
        const saveGate = new Promise((resolve) => (releaseSave = resolve)),
          saveEntered = new Promise((resolve) => (enteredSave = resolve));
        const base = fixture('?detail=1').vehicle;
        const variants = [
          base,
          { ...base, id: id + 'a', webPublished: false },
          { ...base, id: id + 'b', status: 'SOLD', sale: { id: 'sale' } },
          { ...base, id: id + 'c', photos: [] },
          { ...base, id: id + 'd', status: 'DRAFT' },
          { ...base, id: id + 'e', publicSlug: null },
        ];
        fixtureStates.set(key, { items: variants });
        let data = {
          selectedVehicleId: id,
          editor: {
            revision: 'version-1',
            items: [{ vehicleId: 'other', photoPath: 'other-photo' }],
            candidates: [
              {
                id,
                brand: 'BMW',
                model: 'One',
                year: 2020,
                licensePlate: 'AA-00-AA',
                photoPaths: [photo, photo.replace('000000000002.webp', '000000000003.webp')],
              },
              {
                id: 'other',
                brand: 'Outra',
                model: 'Viatura',
                year: 2021,
                photoPaths: ['other-photo'],
              },
            ],
          },
        };
        await page.route('**/*', async (route) => {
          const request = route.request(),
            url = new URL(request.url());
          if (url.origin !== origin) return route.abort();
          if (url.pathname === '/site/destaques/fotografias') {
            const unit = url.searchParams.get('viatura');
            const paths = unit
              ? data.editor.candidates.find((v) => v.id === unit).photoPaths
              : url.searchParams.getAll('path');
            return route.fulfill({
              json: {
                photos: paths.map((path) => ({
                  path,
                  url: image,
                  originalUrl: image,
                  width: 400,
                  height: 240,
                })),
              },
            });
          }
          if (request.method() === 'POST') {
            const raw = request.postData(),
              match = String(raw).match(/name="selection"\r\n\r\n([^\r]*)/);
            const selection = JSON.parse(match[1]);
            posts.push(selection);
            if (posts.length === 1)
              return route.fulfill({
                json: {
                  type: 'failure',
                  status: 409,
                  data: { error: 'Falha de teste. Seleção mantida.' },
                },
              });
            if (posts.length === 2) {
              enteredSave();
              await saveGate;
            }
            data = {
              ...data,
              editor: {
                ...data.editor,
                revision: 'version-' + posts.length,
                items: selection.items,
              },
            };
            fixtureStates.set(key, data);
            return route.fulfill({
              json: { type: 'success', status: 200, data: { revision: data.editor.revision } },
            });
          }
          return route.continue();
        });
        try {
          await page.goto(origin + '/?list=1');
          await page.waitForFunction(() => window.reviewReady);
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
          await page.waitForTimeout(350);
          const visible = page.locator('.website-status:visible');
          assert.equal(await visible.count(), 2);
          assert.equal(await visible.filter({ hasText: 'No site' }).count(), 2);
          assert.equal(await visible.filter({ hasText: 'Site oculto' }).count(), 0);
          assert.equal(await visible.filter({ hasText: 'Só CRM' }).count(), 0);
          assert.ok(await visible.first().getAttribute('aria-label'));
          assert.equal(await visible.first().locator('svg').count(), 1);
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          await page.screenshot({
            path: path.join(appRoot, `.svelte-kit/website-list-${width}-${theme}.png`),
          });
          const units = page.locator('.selected-list li');
          const current = page.locator(`[data-highlight-vehicle="${id}"]`);
          const edit = current.getByRole('button', { name: /^Enquadrar BMW/ });
          const position = current.getByRole('slider', {
            name: 'Posição da fotografia',
            exact: true,
          });
          const save = page.getByRole('button', { name: /^Guardar(?: destaques)?$/ });
          fixtureStates.set(key, data);
          const url = origin + '/site/destaques?viatura=' + id;
          await page.goto(url);
          await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
          await expect(units).toHaveCount(2);
          await expect(edit).toBeFocused();
          assert.equal(posts.length, 0, 'preselection never saves on render');
          await edit.press('Enter');
          await expect(position).toHaveAttribute('aria-disabled', 'false');
          await position.press('End');
          await expect(position).toHaveAttribute('aria-valuenow', '100');
          await save.click();
          await page.getByRole('alert').filter({ hasText: 'Falha de teste' }).waitFor();
          await expect(position).toHaveAttribute('aria-valuenow', '100');
          await save.click();
          await saveEntered;
          await expect(edit).toBeDisabled();
          await expect(position).toBeVisible();
          await expect(position).toHaveAttribute('aria-disabled', 'true');
          releaseSave();
          await expect(position).toHaveCount(0);
          assert.equal(posts.at(-1).items[0].vehicleId, 'other');
          assert.equal(posts.at(-1).items.filter((i) => i.vehicleId === id).length, 1);
          assert.equal(
            posts.at(-1).items[1].photoPath,
            photo,
            'only the primary photograph is used in highlights',
          );
          assert.deepEqual(
            posts[0],
            posts[1],
            'retry uses the chosen framing and the same revision',
          );
          assert.ok(Object.values(posts[1].items[1].framing).some((f) => f.y === 100));
          await edit.click();
          await expect(position).toHaveAttribute('aria-valuenow', '100');
          await page.reload();
          await expect(units).toHaveCount(2);
          await edit.click();
          await expect(position).toHaveAttribute('aria-disabled', 'false');
          await expect(position).toHaveAttribute('aria-valuenow', '100');
          assert.equal(posts.length, 2, 'reload does not duplicate or save implicitly');
          await current.getByRole('button', { name: /^Retirar BMW.*dos destaques/ }).click();
          await expect(units).toHaveCount(1);
          await save.click();
          await expect(save).toHaveCount(0);
          assert.equal(posts.length, 3);
          assert.equal(posts.at(-1).revision, 'version-2');
          assert.equal(
            posts.at(-1).items.some((item) => item.vehicleId === id),
            false,
          );
          const detail = { ...fixture('?detail=1'), homepageHighlight: 'none' };
          const featureLink = page.getByRole('link', { name: 'Destacar no site', exact: true });
          fixtureStates.set(key, { ...detail, access: { editCatalog: false } });
          await page.goto(origin + '/?detail=1');
          await page.waitForFunction(() => window.reviewReady);
          await expect(featureLink).toHaveCount(0);
          fixtureStates.set(key, { ...detail, access: { editCatalog: true } });
          await page.goto(origin + '/?detail=1');
          await expect(featureLink).toBeVisible();
          await page.reload();
          await page.getByRole('link', { name: 'Destacar no site', exact: true }).waitFor();
          assert.equal(await page.getByText('Em destaque', { exact: true }).count(), 0);
          await page.screenshot({
            path: path.join(appRoot, `.svelte-kit/contextual-highlight-${width}-${theme}.png`),
          });
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          assert.deepEqual(errors, []);
        } finally {
          fixtureStates.delete(key);
          await context.close();
        }
      },
    );

for (const width of [1366, 320])
  test(`cancel photo save before commitment at ${width}px`, { timeout: 90000 }, async () => {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    });
    const page = await context.newPage();
    const saved = fixture(),
      uploads = [],
      writes = [];
    let prepare, resume, commit;
    const preparing = new Promise((resolve) => {
      prepare = resolve;
    });
    const uploading = new Promise((resolve) => {
      resume = resolve;
    });
    const committing = new Promise((resolve) => {
      commit = resolve;
    });
    await page.route('**/*photoPreparation.worker*', async (route) => {
      if (new URL(route.request().url()).searchParams.has('worker_file')) await preparing;
      await route.continue();
    });
    await page.route('**/photos/staging', (route) => route.fulfill({ json: { missingPaths: [] } }));
    await page.route('**/photos', async (route) => {
      const uploadId = route.request().headers()['x-upload-id'];
      uploads.push(uploadId);
      if (uploads.length === 2) await uploading;
      await route.fulfill({ json: { path: id + '/' + uploadId + '.webp' } });
    });
    await page.route('**/editar/save', async (route) => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: saved });
      const body = route.request().postDataJSON();
      writes.push(body);
      await committing;
      Object.assign(saved.vehicle, {
        model: body.data.model,
        photos: body.photos,
        updatedAt: '2026-10-28T00:00:01.000Z',
      });
      await route.fulfill({ json: { ok: true } });
    });
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      const jpeg = await (
        await import('node:fs/promises')
      ).readFile(
        path.resolve(
          appRoot,
          '../website/static/images/about/auto-nunes-martins-fachada-v2-1024.jpg',
        ),
      );
      const bar = page.locator('#vehicle-edit-actions');
      const cancel = bar.getByRole('button', { name: 'Cancelar gravação' });
      const save = bar.locator('.primary');
      const model = page.locator('[name=model]');
      await model.fill('Rascunho mantido');
      await page
        .locator('input[type=file]')
        .first()
        .setInputFiles(
          ['one', 'two', 'three'].map((name) => ({
            name: name + '.jpg',
            mimeType: 'image/jpeg',
            buffer: jpeg,
          })),
        );
      await save.click();
      await expect(bar.getByRole('status')).toHaveText('A preparar fotografias…');
      await expect(cancel).toBeInViewport({ ratio: 1 });
      await cancel.press('Enter');
      await expect(save).toBeEnabled();
      await expect(save).toBeFocused();
      await expect(bar.getByRole('status')).toHaveText('Gravação cancelada');
      assert.equal(uploads.length, 0);
      prepare();
      await save.click();
      await expect.poll(() => uploads.length).toBe(2);
      await bar.locator('.edit-progress-toggle').click();
      await expect(cancel).toBeInViewport({ ratio: 1 });
      assert.equal(await bar.evaluate((n) => n.scrollWidth > n.clientWidth), false);
      await cancel.click();
      await expect(save).toBeEnabled();
      resume();
      await expect(bar).toHaveAttribute('data-tone', 'dirty');
      await expect(model).toHaveValue('Rascunho mantido');
      await expect(bar.locator('[data-save-progress]')).toHaveCount(0);
      await expect(page.locator('.vehicle-success,.edit-errors')).toHaveCount(0);
      assert.equal(writes.length, 0);
      await save.click();
      await expect.poll(() => writes.length).toBe(1);
      await expect(cancel).toHaveCount(0);
      assert.equal(uploads.length, 4);
      assert.equal(uploads[1], uploads[2]);
      assert.equal(new Set(writes[0].uploadedPhotos).size, 3);
      commit();
      await expect(bar).toHaveAttribute('data-tone', 'success');
      assert.equal(writes.length, 1);
    } finally {
      prepare();
      resume();
      commit();
      await context.close();
    }
  });

test(
  'save waits for local preparation, preserves appended queue and reuses staged uploads on retry',
  { timeout: 90000 },
  async () => {
    const context = await browser.newContext(),
      page = await context.newPage();
    let saved = fixture(),
      uploads = 0,
      saves = 0,
      failOnce = true,
      workers = 0,
      release;
    const gate = new Promise((resolve) => (release = resolve));
    let releaseBatchUpload, releaseSingleUpload;
    const batchUpload = new Promise((resolve) => (releaseBatchUpload = resolve));
    const singleUpload = new Promise((resolve) => (releaseSingleUpload = resolve));
    await page.route('**/*photoPreparation.worker*', async (route) => {
      if (new URL(route.request().url()).searchParams.has('worker_file')) {
        workers++;
        await gate;
      }
      return route.continue();
    });
    await page.route('**/photos/staging', (route) => route.fulfill({ json: { missingPaths: [] } }));
    await page.route('**/photos', async (route) => {
      uploads++;
      assert.equal(route.request().headers()['x-edit-stage'], 'true');
      const uploadId = route.request().headers()['x-upload-id'];
      assert.ok(uploadId);
      if (uploads === 2) {
        await batchUpload;
        return route.abort();
      }
      if (uploads === 5) await singleUpload;
      return route.fulfill({ json: { path: id + '/' + uploadId + '.webp' } });
    });
    await page.route('**/editar/save', async (route) => {
      if (route.request().method() === 'POST') {
        saves++;
        const body = route.request().postDataJSON();
        if (failOnce) {
          failOnce = false;
          return route.fulfill({
            status: 422,
            json: { error: 'Falha de teste. Rascunho mantido.' },
          });
        }
        saved.vehicle = {
          ...saved.vehicle,
          ...body.data,
          photos: body.photos,
          updatedAt: '2026-10-28T00:00:01.000Z',
        };
        return route.fulfill({ json: { ok: true } });
      }
      return route.fulfill({ json: saved });
    });
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      const jpeg = await (
        await import('node:fs/promises')
      ).readFile(
        path.resolve(
          appRoot,
          '../website/static/images/about/auto-nunes-martins-fachada-v2-1024.jpg',
        ),
      );
      const input = page.locator('input[type=file]').first();
      await input.setInputFiles([
        { name: 'one.jpg', mimeType: 'image/jpeg', buffer: jpeg },
        { name: 'two.jpg', mimeType: 'image/jpeg', buffer: jpeg },
      ]);
      await input.setInputFiles({ name: 'three.jpg', mimeType: 'image/jpeg', buffer: jpeg });
      await page.locator('[name=model]').fill('Continuo a preencher durante preparação');
      assert.equal(uploads, 0);
      assert.equal(saves, 0);
      await page.locator('.edit-save-top button.primary').click();
      await page.locator('.edit-progress-toggle').click();
      await page
        .locator('[data-save-progress]')
        .getByText('No dispositivo', { exact: true })
        .waitFor();
      const toolbar = page.locator('.edit-save-top');
      const status = toolbar.locator('.edit-state').getByRole('status');
      const toggle = toolbar.locator('.edit-progress-toggle');
      await toggle.click();
      await expect(status).toHaveText('A preparar fotografias…');
      await expect(status).toBeVisible();
      await toggle.click();
      assert.equal(uploads, 0);
      assert.equal(saves, 0);
      const progressBox = await page.locator('[data-save-progress]').boundingBox(),
        toolbarBox = await page.locator('#vehicle-edit-actions .edit-save').boundingBox();
      assert.ok(
        progressBox.y >= toolbarBox.y + toolbarBox.height,
        'sticky toolbar does not cover save progress',
      );
      await page
        .locator('[data-save-progress]')
        .screenshot({ path: path.join(appRoot, '.svelte-kit', 'photo-save-waiting.png') });
      const panel = page.locator('[data-save-progress]');
      const uploadMeter = panel.getByRole('progressbar', { name: 'Fotografias enviadas' });
      release();
      await expect(uploadMeter).toHaveAttribute('aria-valuenow', '1');
      await expect(uploadMeter).toHaveAttribute('aria-valuemax', '3');
      await expect(panel.locator('.meter-label')).toHaveText('Envio para o CRM');
      await expect(panel.locator('.meter-count')).toHaveText('1 de 3');
      await expect(panel).toContainText(
        'O CRM recebe os ficheiros e prepara os tamanhos da galeria.',
      );
      await toggle.click();
      await expect(status).toHaveText('A enviar fotografias…');
      await expect(status).toBeVisible();
      await expect(toolbar.locator('.state-icon .lucide-loader-circle')).toBeVisible();
      await toggle.click();
      releaseBatchUpload();
      await expect(panel).toContainText(
        'A galeria guardada continua igual. Envio confirmado para 1 de 3 fotografias.',
      );
      assert.equal(uploads, 2);
      assert.equal(saves, 0);
      assert.equal(saved.vehicle.photos.length, 1);
      await page.locator('.edit-save-top button.primary').click();
      await page.locator('[data-sonner-toast]').filter({ hasText: 'Falha de teste' }).waitFor();
      await expect(panel).toContainText('Envio confirmado para 3 de 3 fotografias.');
      assert.equal(uploads, 4);
      assert.equal(saves, 1);
      assert.equal(workers, 3);
      await page.locator('.edit-save-top button.primary').click();
      await expect
        .poll(
          async () => ({
            saves,
            feedback: await page.locator('[data-sonner-toast]').allTextContents(),
            errors: await page.locator('.edit-errors').allTextContents(),
          }),
          { timeout: 10000 },
        )
        .toMatchObject({
          saves: 2,
          feedback: expect.arrayContaining([expect.stringMatching(/Alterações guardadas/)]),
          errors: [],
        });
      assert.equal(uploads, 4);
      assert.equal(saves, 2);
      assert.equal(workers, 3);
      assert.equal(saved.vehicle.photos.length, 4);
      await expect(page.locator('[data-save-progress]')).toContainText('Gravação concluída');
      await expect(panel).toContainText('3 fotografias adicionadas à galeria.');
      await expect(page.locator('[data-save-progress] .save-meter')).toHaveCount(0);

      await input.setInputFiles({ name: 'single.jpg', mimeType: 'image/jpeg', buffer: jpeg });
      await page.locator('.edit-save-top button.primary').click();
      await toggle.click();
      await expect(uploadMeter).toHaveCount(1);
      await expect.poll(() => uploadMeter.getAttribute('aria-valuenow')).toBeNull();
      const segment = panel.locator('.save-meter .indeterminate');
      await expect(panel.locator('.meter-count')).toHaveText('Em curso');
      await expect(segment).toHaveCSS('animation-name', /photo-meter-travel/);
      const transforms = await segment.evaluate(async (element) => {
        const positions = new Set();
        for (let frame = 0; frame < 8; frame++) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          positions.add(getComputedStyle(element).transform);
        }
        return positions.size;
      });
      assert.ok(transforms > 1, 'a single pending upload shows movement');
      releaseSingleUpload();
      await expect.poll(() => saves).toBe(3);
      await expect(panel).toContainText('Gravação concluída');
      await expect(panel.locator('.save-meter')).toHaveCount(0);
    } finally {
      release();
      releaseBatchUpload();
      releaseSingleUpload();
      await context.close();
    }
  },
);

test(
  'sold vehicle keeps internal editing without showing publication controls',
  { timeout: 120000 },
  async () => {
    const key = 'sold-public-history';
    const context = await browser.newContext({
      viewport: { width: 390, height: 900 },
      extraHTTPHeaders: { 'x-review-case': key },
    });
    const page = await context.newPage();
    const saved = fixture();
    Object.assign(saved.vehicle, {
      status: 'SOLD',
      soldDate: '2026-10-28T00:00:00.000Z',
      sale: { id: 'sale', salePrice: '17500' },
      webPublished: true,
      publicSlug: 'vehicle-aaaaaaaaaaaa',
    });
    fixtureStates.set(key, saved);
    const posts = [];
    await page.route('**/editar/save', async (route) => {
      if (route.request().method() === 'POST') {
        const value = route.request().postDataJSON();
        posts.push(value);
        saved.vehicle.model = value.data.model;
        return route.fulfill({ json: { ok: true } });
      }
      return route.fulfill({ json: saved });
    });
    try {
      await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => window.reviewReady, {}, { timeout: 45000 });
      await expect(page.getByRole('checkbox', { name: 'Publicar no Website' })).toHaveCount(0);
      assert.equal(await page.locator('.publication-editor').isVisible(), false);
      assert.equal(await page.locator('[name="salePrice"]').inputValue(), '17\u00a0500');
      await page.locator('[name="salePrice"]').fill('17800,45');
      const brand = page.getByRole('combobox', { name: 'Marca', exact: true });
      const originalModel = await page.locator('[name="model"]').inputValue();
      await brand.fill('citroen');
      await page.getByRole('option', { name: 'Citroën', exact: true }).waitFor();
      await brand.press('Enter');
      assert.equal(await page.locator('[name="brand"]').inputValue(), 'Citroën');
      assert.equal(await page.locator('[name="model"]').inputValue(), originalModel);
      if (process.env.SALE_SELECT_PREVIEW_DIR) {
        await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
        await brand.scrollIntoViewIfNeeded();
        await brand.press('ArrowDown');
        await brand.press('ArrowDown');
        await page.waitForFunction(
          () => document.querySelector('.brand-list:popover-open')?.style.opacity === '',
        );
        const field = await page.locator('.brand-control').boundingBox();
        const panel = await page.locator('.brand-list').boundingBox();
        const clip = {
          x: Math.max(0, Math.floor(field.x - 8)),
          y: Math.max(0, Math.floor(field.y - 28)),
          width: Math.ceil(field.width + 16),
          height: Math.ceil(panel.y + panel.height - field.y + 40),
        };
        await page.screenshot({
          clip,
          path: path.join(process.env.SALE_SELECT_PREVIEW_DIR, 'marcas-viatura.png'),
        });
        await brand.press('Escape');
      }
      await page.locator('[name="model"]').fill('Modelo corrigido');
      await page.locator('.edit-save-top button.primary').click();
      await expect(page.locator('[data-save-progress]')).toContainText('Gravação concluída');
      assert.equal(await page.evaluate(() => window.reviewNavigation), undefined);
      assert.equal(posts.length, 1);
      assert.equal(posts[0].data.brand, 'Citroën');
      assert.equal(posts[0].data.model, 'Modelo corrigido');
      assert.equal(posts[0].data.salePrice, '17800.45');
      assert.equal('publication' in posts[0], false);
    } finally {
      fixtureStates.delete(key);
      await context.close();
    }
  },
);
