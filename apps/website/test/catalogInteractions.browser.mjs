// Run with node test/catalogInteractions.browser.mjs http://localhost:5173/
// Uses the public test catalogue, isolated browser storage and GET requests only.
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { expect } from '@playwright/test';

const origin = new URL(process.argv[2] ?? 'http://localhost:5173/');
assert.ok(['localhost', '127.0.0.1'].includes(origin.hostname));
const browser = process.argv.includes('--webkit')
  ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [390, 320, 1440]) {
    const mobile = width < 800;
    const reduced = width === 320;
    const page = await browser.newPage({
      viewport: { width, height: reduced ? 568 : mobile ? 844 : 950 },
      hasTouch: mobile, isMobile: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference',
    });
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(9500);
    const find = selector => page.locator(selector);
    const press = el => mobile ? el.tap() : el.click();
    const results = find('.catalog-results[aria-busy=false]');
    const stable = () => results.waitFor();
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin || route.request().method() !== 'GET') return route.abort();
      if (url.pathname.endsWith('__data.json') && url.searchParams.get('pagina') === '2') await gate;
      return route.continue();
    });
    try {
      await page.goto(new URL('/viaturas', origin).href, { waitUntil: 'domcontentloaded' });
      await find('.design[data-interactive]').waitFor();
      const consent = page.getByRole('button', { name: 'Recusar', exact: true });
      if (await consent.count()) await press(consent);
      await stable();
      const clear = find('.filter-heading button.clear');
      await expect(clear).toHaveCount(0);
      const toggle = find('.filter-toggle');
      if (mobile) await press(toggle);
      const q = find('.search-field input');
      await q.fill('Audi');
      await expect(clear).toHaveCount(1);
      await q.fill('');
      await expect(clear).toHaveCount(0);
      await stable();
      const menus = ['brand', 'year', 'fuel', 'sort'];
      for (const key of menus) {
        if (key === 'sort' && mobile) await press(toggle);
        const trigger = find('#catalog-' + key);
        await trigger.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        const list = find('#catalog-' + key + '-list');
        await trigger.press('Enter');
        await expect(list).toBeVisible();
        await page.keyboard.press('Escape');
        await trigger.press('Enter');
        await expect(list).toBeVisible();
        await page.waitForTimeout(reduced ? 20 : 290);
        const box = await list.boundingBox();
        assert.ok(box && box.x >= -1 && box.x + box.width <= width + 1 &&
          box.y >= -1 && box.y + box.height <= page.viewportSize().height + 1, JSON.stringify({ key, box }));
        if (key === 'sort') {
          const field = await trigger.boundingBox();
          assert.ok(Math.abs((field.x + field.width) - (box.x + box.width)) < 1.5);
          await press(list.getByRole('option').last());
          await expect(clear).toHaveCount(1);
          await stable();
        } else {
          await page.keyboard.press('Escape');
          await expect(trigger).toBeFocused();
          await expect(list).toHaveCount(0);
        }
      }
      if (mobile) await press(toggle);
      await press(clear);
      await stable();
      await expect(clear).toHaveCount(0);
      assert.equal(new URL(page.url()).search, '');
      if (mobile) await press(toggle);

      const guide = find('.guide details').first();
      const closed = await guide.evaluate(el => el.offsetHeight);
      const summary = guide.locator('summary');
      await summary.press('Enter');
      await expect(guide).toHaveAttribute('open', '');
      await expect(summary.locator('svg')).toHaveCount(1);
      await page.waitForTimeout(70);
      const middle = await guide.evaluate(el => el.offsetHeight);
      await page.waitForTimeout(220);
      const full = await guide.evaluate(el => el.offsetHeight);
      assert.ok(full > closed);
      if (reduced) assert.equal(middle, full);
      await summary.press('Space');
      await summary.press('Enter');
      await summary.press('Space');
      await expect(guide.locator('.disclosure-body')).toHaveAttribute('inert', '');
      await expect.poll(() => guide.evaluate(el => el.offsetHeight)).toBe(closed);

      const heart = find('.public-card .selection-action').filter({ has: find('svg.lucide-heart') }).first();
      await expect(heart).toHaveAttribute('aria-pressed', 'false');
      await press(heart);
      await expect(heart).toHaveAttribute('aria-pressed', 'true');
      await press(heart);
      await expect(heart).toHaveAttribute('aria-pressed', 'false');
      const second = find('.pagination div a').nth(1);
      const current = find('.pagination a[aria-current]');
      await expect(current).toHaveText('1');
      await second.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const rect = await second.boundingBox();
      await page.mouse.move(rect.x + 20, rect.y + 20);
      await page.mouse.down();
      await expect(second).toHaveAttribute('data-held', '');
      await page.mouse.move(rect.x - 6, rect.y - 20);
      await expect(second).not.toHaveAttribute('data-held', '');
      await page.mouse.up();
      await expect(current).toHaveText('1');
      await press(second);
      await expect(second).toHaveClass(/pending/);
      await expect(current).toHaveText('1');
      release();
      await expect(current).toHaveText('2');
      await expect(clear).toHaveCount(0);
      await stable();
      await expect(find('.pagination .pending')).toHaveCount(0);
      await page.goBack();
      await expect(current).toHaveText('1');
      assert.deepEqual(errors, []);
      console.log('PASS', width, { closed, middle, full });
    } finally {
      release();
      await page.close();
    }
  }
} finally {
  await browser.close();
}
