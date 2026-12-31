// Run against the local V2 with node test/contactPresentation.browser.mjs http://127.0.0.1:5173
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';

const { origin, hostname } = new URL(process.argv[2]);
assert(['127.0.0.1', 'localhost', '[::1]'].includes(hostname));
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  for (const width of [320, 390, 820, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: width < 700,
      isMobile: width < 700,
      reducedMotion: width === 820 ? 'reduce' : 'no-preference',
    });
    async function checkAction(button) {
      const arrow = button.locator('svg');
      await expect(button).toHaveCSS('background-color', 'rgb(223, 7, 20)');
      await button.hover();
      await expect(button).toHaveCSS('background-color', 'rgb(194, 5, 17)');
      await expect(arrow).toHaveCSS('transform', width === 820 ? 'none' : 'matrix(1, 0, 0, 1, 3, -3)');
      await page.mouse.move(0, 0);
      await expect(arrow).toHaveCSS('transform', 'none');
      await expect(button).toHaveCSS('background-color', 'rgb(223, 7, 20)');
    }
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (value) => { window.copiedAddress = value; } },
      });
    });
    await page.goto(origin + '/contactos');
    await page.getByRole('button', { name: 'Recusar', exact: true }).click();
    const bridge = page.locator('.directory picture img');
    const directions = page.locator('.location[target="_blank"]');
    await expect(page.locator('#contactos [role="switch"]')).toHaveCount(0);
    const symbol = page.locator('#direct-heading .symbol svg');
    await expect(symbol).toHaveCSS('stroke-width', '2px');
    await expect(symbol).toHaveCSS('width', '19px');
    await expect(symbol).toHaveCSS('padding', '0px');
    await expect(page.locator('#addresses-heading')).toHaveText('Onde estamos.');
    await expect(directions).toHaveCount(2);
    await expect(page.locator('.directory .reply')).toHaveText('Resposta em 24 horas.');
    for (const card of await directions.all()) {
      const photoBox = await card.locator('picture').boundingBox();
      const caption = await card.locator('.where').boundingBox();
      const button = await card.locator('.map-link').boundingBox();
      assert.ok(caption.y >= photoBox.y + photoBox.height, 'Address follows the photo without covering the facade');
      assert.ok(caption.y - photoBox.y - photoBox.height < 24, 'Caption stays attached to its stand');
      assert.ok(button.height >= 44 && button.x + button.width <= caption.x + caption.width);
    }
    await expect(page.locator('#visit-title')).toHaveCount(0);
    await expect(page.locator('footer .source')).toHaveCount(0);
    const photo = await bridge.evaluate((img) => img.currentSrc);
    assert.ok(photo);
    const [montalvao, hermano] = await directions.evaluateAll((items) => items.map((item) => item.href));
    await expect(directions.first()).toContainText('Estrada de Montalvão');
    await expect(directions.first()).toContainText('6000-050');
    await expect(directions.first().locator('img')).toHaveAttribute('src', /facade-1-/);
    assert.equal(new URL(montalvao).searchParams.get('query'), 'Estrada de Montalvão, 6000-050 Castelo Branco');
    await expect(directions.last()).toContainText('Rua Dr. Hermano 1');
    await expect(directions.last()).toContainText('6000-215');
    await expect(directions.last().locator('img')).toHaveAttribute('src', /facade-2-/);
    assert.match(hermano, /google\.com\/maps\/place\/Auto\+Nunes\+Martins/);
    const label = page.locator('.directory .label');
    const marker = () => label.evaluate((node) => getComputedStyle(node, '::before').width);
    assert.equal(await marker(), '28px');
    if (width >= 820) await checkAction(page.locator('.cover-actions button'));
    await page.locator('.cover-actions button').click();
    await expect(page.locator('.contact-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.contact-dialog')).toBeHidden();

    await page.locator('.directions a').click();
    await expect(page.locator('#addresses-heading')).toBeInViewport();
    for (const street of ['Estrada de Montalvão', 'Rua Dr. Hermano 1']) {
      const button = page.getByRole('button', { name: 'Copiar morada do stand da ' + street });
      await button.click();
      const zip = street.startsWith('Rua') ? '6000-215' : '6000-050';
      assert.equal(await page.evaluate(() => window.copiedAddress), street + ', ' + zip + ' Castelo Branco');
      await expect(page.getByText('Morada copiada', { exact: true })).toBeVisible();
      const request = page.getByRole('button', { name: 'Pedir visita ao stand da ' + street });
      await request.click();
      await expect(page.locator('.contact-dialog textarea')).toHaveValue(new RegExp(street));
      await expect(page.locator('.contact-dialog select')).toHaveValue('Marcar uma visita');
      await expect(page.locator('#contact-heading')).toHaveText('Pedir uma visita.');
      await expect(page.locator('.contact-dialog [type=submit]')).toHaveText('Pedir visita');
      await page.keyboard.press('Escape');
      await expect(request).toBeFocused();
    }
    await page.goto(origin + '/quem-somos');
    const secondStand = page.locator('.detail-photo img');
    await expect(secondStand).toHaveCSS('scale', '1.02');
    if (width >= 820) {
      await secondStand.hover();
      await expect(secondStand).toHaveCSS('scale', width === 820 ? '1.02' : '1.055');
      await page.mouse.move(0, 0);
      await expect(secondStand).toHaveCSS('scale', '1.02');
    }
    const figures = page.locator('#company-essence .stand-figures');
    await expect(figures.locator('dd')).toHaveText(['15', '500+', '2500+', '24h']);
    await expect(page.locator('.site-stats')).toHaveCount(0);
    assert.ok(await figures.evaluate((node) => node.scrollWidth <= node.clientWidth));

    for (const path of ['/servicos/retoma', '/', '/viaturas', '/quem-somos', '/termos-de-utilizacao']) {
      await page.goto(origin + path);
      const section = page.locator('section[aria-labelledby="visit-title"]');
      await expect(section).toHaveCount(1);
      if (width >= 820 && path === '/') await checkAction(section.locator('.action'));
      await expect(page.locator('#contactos')).toHaveCount(1);
      await expect(section.locator('iframe, [role=switch]')).toHaveCount(0);
      await expect(section.locator('.details h3 svg:visible')).toHaveCount(2);
      await expect(section.locator('.details')).toHaveAttribute('id',
        path === '/termos-de-utilizacao' ? 'stand-contactos-details' : 'contactos-details');
      await expect(section.locator('.map-frame:visible')).toHaveCount(2);
      await expect(section.locator('h2')).toHaveText('Fale connosco.');
      await expect(section.locator('.landscape picture')).toHaveCount(1);
      const facade = section.locator('.landscape picture img');
      await expect(facade).toHaveAttribute('src', /facade-2-/);
      await expect(facade).toHaveAttribute('loading', 'lazy');
      await section.scrollIntoViewIfNeeded();
      await facade.evaluate(image => image.decode());
      await expect(facade).toHaveCSS('object-position', width < 360 ? '29% 50%' : width <= 800 ? '24% 50%' : '50% 49%');
      if (width <= 800) {
        await expect(section.locator('.map-frame .preview:visible')).toHaveCount(2);
        await expect(section.locator('.map-frame canvas, .map-frame .map')).toHaveCount(0);
        await expect(section.locator('.map-label:visible')).toHaveText(['Abrir no mapa', 'Abrir no mapa']);
        for (const place of await section.locator('.place').all()) {
          assert.ok(await place.evaluate(el => {
            const box = el.getBoundingClientRect();
            const map = el.querySelector('.map-frame').getBoundingClientRect();
            const pin = el.querySelector('.pin').getBoundingClientRect();
            const action = el.querySelector('.map-label').getBoundingClientRect();
            return map.top > box.top && map.right < box.right && map.bottom < box.bottom &&
              pin.left > map.left && pin.right < map.right && action.right < map.left;
          }), 'Map stays inside the card and the action remains beside the address');
        }
        // Compare both text runs, not the top of the larger tappable link.
        const credit = page.locator('footer .source');
        await expect(credit).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
        assert.ok(await credit.evaluate(link => {
          const owner = [...link.parentElement.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
          const line = node => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return range.getBoundingClientRect().bottom;
          };
          return link.offsetHeight >= 44 && Math.abs(line(owner) - line(link)) < 1;
        }), 'Map attribution and copyright share a baseline');
      } else {
        await expect(section.locator('.map-label:visible')).toHaveCount(0);
      }
      await expect(page.locator('.whatsapp-float')).toBeHidden();
      assert.deepEqual(
        await section.locator('.places a').evaluateAll((items) => items.map((item) => item.href)),
        [hermano, montalvao],
      );
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (width >= 820 && path === '/') {
        const letter = section.locator('.letter');
        const wave = section.locator('.waves path').last();
        const active = width === 820 ? '0' : '1';
        await expect(letter).toHaveCSS('opacity', '0');
        await expect(wave).toHaveCSS('opacity', '0');
        for (const link of await section.locator('.numbers a, .mail a').all()) {
          const icon = (await link.getAttribute('href')).startsWith('tel:') ? wave : letter;
          await link.hover();
          await expect(icon).toHaveCSS('opacity', active);
          const box = await link.boundingBox();
          await page.mouse.move(box.x + box.width + 12, box.y + box.height / 2);
          await expect(icon).toHaveCSS('opacity', '0');
        }
        const addresses = section.locator('.places a');
        for (const index of [0, 1, 0, 1]) {
          await addresses.nth(index).hover();
          await expect(addresses.nth(index).locator('svg')).toHaveCSS('color', 'rgb(227, 6, 19)');
          await expect(addresses.nth(1 - index).locator('svg')).toHaveCSS('color', 'rgb(188, 191, 195)');
          await expect(addresses.nth(index)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        }
      }
      if (path === '/viaturas') {
        // Keep the shortcut in free space, never above the comparison control or card data.
        const floating = page.locator('.whatsapp-float');
        const align = async (target) => floating.evaluate((link, target) => {
          const box = link.getBoundingClientRect();
          const cards = [...document.querySelectorAll('.catalog-grid .vehicle-card')];
          const rightmost = cards.filter((card) => card.getBoundingClientRect().right >= box.left);
          const card = rightmost[2] ?? rightmost[1] ?? rightmost[0];
          const rect = card.querySelector(target).getBoundingClientRect();
          const point = target === '.card-image' ? rect.top + 68 : rect.top + rect.height / 2;
          window.scrollBy({ top: point - box.top - box.height / 2, behavior: 'instant' });
        }, target);
        await align('.card-body');
        await expect(floating).toHaveClass(/over-action/);
        await expect(floating).toBeHidden();
        await align('.card-image');
        await expect(floating).toBeVisible();
        if (width <= 700) {
          await page.locator('.filter-toggle').click();
          await expect(floating).toBeHidden();
          await page.keyboard.press('Escape');
          await expect(page.locator('.filter-toggle')).toHaveAttribute('aria-expanded', 'false');
        }
      }
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Contact actions, directions and shared section OK at ' + width + 'px');
  }
} finally {
  await browser.close();
}
