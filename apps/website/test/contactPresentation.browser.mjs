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
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.goto(origin + '/contactos');
    await page.getByRole('button', { name: 'Recusar', exact: true }).click();
    const toggle = page.getByRole('switch', { name: 'Estilo Fale connosco' });
    const bridge = page.locator('.directory picture img');
    const directions = page.locator('.location[target="_blank"]');
    await expect(toggle).toBeChecked();
    await expect(directions).toHaveCount(2);
    await expect(page.locator('#visit-title')).toHaveCount(0);
    const photo = await bridge.evaluate((img) => img.currentSrc);
    assert.ok(photo);
    const links = await directions.evaluateAll((items) => items.map((item) => item.href));
    const label = page.locator('.directory .label');
    const marker = () => label.evaluate((node) => getComputedStyle(node, '::before').width);
    assert.equal(await marker(), '28px');
    await toggle.focus();
    await toggle.press('Space');
    await expect(toggle).not.toBeChecked();
    assert.equal(await marker(), '8px');
    await toggle.press('Enter');
    await toggle.click();
    await toggle.click();
    await expect(toggle).toBeChecked();
    await expect(bridge).toHaveJSProperty('currentSrc', photo);
    await page.locator('.cover-actions button').click();
    await expect(page.locator('.contact-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.contact-dialog')).toBeHidden();

    for (const path of ['/servicos/retoma', '/', '/viaturas', '/termos-de-utilizacao']) {
      await page.goto(origin + path);
      const section = page.locator('section[aria-labelledby="visit-title"]');
      await expect(section).toHaveCount(1);
      await expect(toggle).toHaveCount(0);
      await expect(page.locator('#contactos')).toHaveCount(1);
      await expect(section.locator('iframe')).toHaveCount(0);
      await expect(section.locator('h2')).toHaveText('Fale connosco.');
      await section.scrollIntoViewIfNeeded();
      await expect(page.locator('.whatsapp-float')).toBeHidden();
      assert.deepEqual(
        await section.locator('.places a').evaluateAll((items) => items.map((item) => item.href)),
        links,
      );
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (width === 1440 && path === '/') {
        const firstAddress = section.locator('.places a').first();
        await firstAddress.hover();
        await expect(firstAddress).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(firstAddress.locator('svg')).toHaveCSS('color', 'rgb(255, 255, 255)');
      }
      if (path === '/viaturas') {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await expect(page.locator('.whatsapp-float')).toBeVisible();
      }
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Contact comparison, directions and shared section OK at ' + width + 'px');
  }
} finally {
  await browser.close();
}
