// Local fixtures only; does not contact or change the live backend.
// Run from apps/website: node test/fullscreenTransitions.browser.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';
import {
  galleryFixture,
  galleryNavigation,
  swipePhoto,
  vehicles,
} from './galleryBrowserFixture.mjs';

// Recheck the approved V2 column geometry before and after the modal. The short
// fixture has a different end-of-page position from the longer stock pages.
async function measurePurchase(page, width) {
  const read = () =>
    page.evaluate(() => {
      const rect = (selector) => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return [r.x, r.y, r.width, r.height].map(Math.round);
      };
      return {
        photo: rect('.vehicle-photo'),
        panel: rect('.vehicle-layout > .purchase'),
        price: rect('.purchase-price'),
        position: getComputedStyle(document.querySelector('.purchase')).position,
        scroll: scrollY,
      };
    });
  const initial = await read();
  assert.equal(initial.scroll, 0);
  assert.deepEqual(initial.photo, width === 1440 ? [55, 297, 912, 651] : [0, 214, 390, 293]);
  assert.equal(initial.position, width === 1440 ? 'sticky' : 'static');
  if (width === 1440) {
    assert.deepEqual(initial.panel.slice(0, 3), [1024, 297, 351]);
  } else {
    assert.ok(initial.panel[1] > initial.photo[1] + initial.photo[3]);
  }
  assert.ok(initial.price[1] > initial.panel[1]);
  assert.ok(initial.price[1] + initial.price[3] <= initial.panel[1] + initial.panel[3]);
  return async () => {
    // Wheel over the page, not over the independently scrollable price block.
    await page.mouse.move(110, 410);
    const targets = width === 1440 ? [420, 950, 1450, 950, 420, 0] : [420, 0];
    for (const y of targets) {
      await page.mouse.wheel(0, y - (await page.evaluate(() => scrollY)));
      await page.waitForFunction((target) => scrollY === target, y);
      await page.waitForTimeout(380);
      const current = await read();
      const shift = width === 1440 && y > 0 ? 104 - initial.panel[1] : -y;
      assert.deepEqual(
        current.panel,
        initial.panel.map((n, i) => (i === 1 ? n + shift : n)),
        'purchase panel placement and size',
      );
      assert.deepEqual(
        current.price,
        initial.price.map((n, i) => (i === 1 ? n + shift : n)),
        'visible price follows the panel',
      );
      assert.deepEqual(
        current.photo,
        initial.photo.map((n, i) => (i === 1 ? n - y : n)),
        'inline gallery returns unchanged',
      );
    }
    console.log('PASS price and gallery on scroll', width, initial.position, targets);
  };
}

const { origin, routePhotos, close } = await galleryFixture();
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    channel: process.env.BROWSER_CHANNEL || 'chrome',
  });
  for (const width of [1440, 390])
    for (const motion of ['no-preference', 'reduce']) {
      const context = await browser.newContext({
        viewport: { width, height: 850 },
        isMobile: width === 390,
        hasTouch: width === 390,
        reducedMotion: motion,
      });
      const page = await context.newPage(),
        errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      try {
        await routePhotos(page);
        await page.goto(origin + '/viaturas/' + vehicles[0].slug);
        await page.waitForFunction(
          () =>
            document.querySelector('.vehicle-photo .photo-rail-track')?.dataset.moving === 'false',
        );
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(650);
        const verifyPurchase = await measurePurchase(page, width);
        await page.evaluate(() => {
          window.railMoves = [];
          const animate = Element.prototype.animate;
          Element.prototype.animate = function (frames, options) {
            const result = animate.call(this, frames, options);
            if (this.classList.contains('photo-rail-track')) {
              const row = {
                fullscreen: !!this.closest('.fullscreen'),
                frames,
                options,
                positions: [],
              };
              window.railMoves.push(row);
              const record = () => {
                if (!this.isConnected) return;
                row.positions.push(
                  -new DOMMatrixReadOnly(getComputedStyle(this).transform).m41 / this.clientWidth,
                );
                if (result.playState === 'running') requestAnimationFrame(record);
              };
              requestAnimationFrame(record);
            }
            return result;
          };
        });
        assert.equal(
          await page.locator('.detail-thumbnails button:not(.contact-thumbnail) span').count(),
          0,
          'inline thumbnails have no visual numbers',
        );
        assert.equal(
          await page.locator('.detail-thumbnails button').first().getAttribute('aria-label'),
          'Ver fotografia 1',
        );
        assert.match(await page.locator('.photo-counter').textContent(), /1\s*\/\s*18/);
        // Inline keeps its existing longer contiguous travel.
        await page.locator('.detail-thumbnails button').nth(4).click();
        await page.waitForTimeout(800);
        if (motion === 'no-preference') {
          const m = await page.evaluate(() => window.railMoves.at(-1));
          assert.equal(m.fullscreen, false);
          assert.ok(m.positions.some((p) => p > 0.2 && p < 3.8));
        }
        await page.locator('.detail-thumbnails button').first().click();
        await page.waitForTimeout(800);
        await page.locator('.photo-expand').click();
        await page.waitForTimeout(550);
        const rail = page.locator('.gallery-dialog .photo-rail-track'),
          thumbs = page.locator('.viewer-thumbnails button');
        const { next, step, press, stage } = await galleryNavigation(page, true, width === 390);
        const selected = () =>
          page
            .locator('.viewer-thumbnails')
            .evaluate((n) =>
              [...n.querySelectorAll('button')].findIndex(
                (b) => b.getAttribute('aria-pressed') === 'true',
              ),
            );
        const reset = () => page.evaluate(() => (window.railMoves = []));
        const check = async (target, distant) => {
          await page.waitForTimeout(distant ? 190 : 550);
          assert.equal(await selected(), target);
          assert.ok(
            (await page.locator('.viewer-photo-position').textContent()).includes(
              target === 18 ? 'Fale connosco' : target + 1 + ' / 18',
            ),
          );
          assert.equal(
            (await page.evaluate(() => window.railMoves.filter((m) => !m.fullscreen))).length,
            0,
            'inline stays still behind the modal',
          );
          const moves = await page.evaluate(() => window.railMoves.filter((m) => m.fullscreen));
          if (motion === 'reduce') {
            assert.equal(moves.length, 0);
          } else {
            const m = moves.at(-1);
            assert.ok(m);
            if (distant) {
              assert.ok(m.options.duration <= 150);
              assert.ok(m.positions.length > 0);
              assert.ok(
                m.positions.every((p) => Math.abs(p - target) < 0.005),
                'distant selection never traverses an intermediate photo',
              );
              assert.ok(m.frames.every((f) => !('transform' in f)));
            } else {
              assert.ok(
                m.positions.some((p) => Math.abs(p - target) > 0.03 && Math.abs(p - target) < 0.97),
                'one/two-photo selection slides through intermediate positions',
              );
            }
          }
          assert.equal(await rail.getAttribute('data-moving'), 'false');
        };
        await reset();
        await step(1);
        await check(1, false);
        for (const [target, distant] of [
          [4, true],
          [2, false],
          [0, false],
          [2, false],
          [6, true],
          [0, true],
        ]) {
          await reset();
          await thumbs.nth(target).click();
          await check(target, distant);
        }
        await reset();
        for (const target of [5, 2, 6]) await thumbs.nth(target).click();
        await check(6, true);
        await reset();
        await step(1);
        await page.waitForTimeout(40);
        await reset();
        await thumbs.nth(2).click();
        await check(2, true);
        await reset();
        await press(1);
        await check(3, false);
        if (width === 390) {
          await reset();
          await swipePhoto(page, stage, 1);
          await check(4, false);
        }
        await reset();
        await thumbs.last().click();
        await check(18, true);
        await reset();
        await step(-1);
        await check(17, false);
        await step(1);
        await page.waitForTimeout(450);
        await reset();
        assert.equal(await next.getAttribute('aria-disabled'), 'true');
        if (width === 390) await press(1);
        else {
          // Playwright's locator.click waits for an enabled button. Hit its actual centre
          // to check that a pointer cannot advance past the last slide.
          const box = await next.boundingBox();
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        }
        await page.waitForTimeout(160);
        assert.equal(await selected(), 18);
        assert.equal(
          (await page.evaluate(() => window.railMoves)).length,
          0,
          'end is clamped without a wrap',
        );
        await thumbs.first().click();
        await page.waitForTimeout(190);
        // Missing decoded pixels use the direct fallback and cannot cause lateral travel.
        await rail.evaluate((n) => n.children[9].querySelector('img').removeAttribute('src'));
        await reset();
        await thumbs.nth(9).click();
        await page.waitForTimeout(190);
        assert.equal(await selected(), 9);
        assert.equal((await page.evaluate(() => window.railMoves)).length, 0);
        await thumbs.first().click();
        await page.waitForTimeout(190);
        await rail.evaluate((n) => n.children[2].querySelector('img').removeAttribute('src'));
        await reset();
        await thumbs.nth(2).click();
        await page.waitForTimeout(190);
        assert.equal(await selected(), 2);
        assert.equal(
          (await page.evaluate(() => window.railMoves)).length,
          0,
          'unloaded two-position target retains direct fallback',
        );
        await thumbs.first().click();
        await page.waitForTimeout(550);
        await thumbs.nth(4).click();
        await page.setViewportSize({ width: width + 20, height: 820 });
        await page.waitForTimeout(200);
        assert.equal(await rail.getAttribute('data-moving'), 'false');
        assert.equal(await selected(), 4);
        await thumbs.first().click();
        await page.keyboard.press('Escape');
        await page.locator('.gallery-dialog').waitFor({ state: 'hidden' });
        await page.waitForFunction(
          () => !document.querySelector('.gallery-dialog .photo-rail-track'),
        );
        assert.deepEqual(errors, []);
        console.log(
          'PASS fullscreen one/two-photo slides, distant quick fades, interruption, fallback ' +
            width +
            'px ' +
            motion,
        );
        // Opening/closing uses actual viewport geometry, including an image clipped above the viewport.
        await page.setViewportSize({ width, height: 850 });
        await page.evaluate(() => {
          window.galleryMoves = [];
          window.galleryFades = [];
          const animate = Element.prototype.animate;
          Element.prototype.animate = function (frames, options) {
            if (this.hasAttribute('data-opening-photo'))
              window.galleryMoves.push({ frames, options });
            if (this.tagName === 'CANVAS' && frames.some((f) => 'opacity' in f))
              window.galleryFades.push({ frames, options });
            return animate.call(this, frames, options);
          };
        });
        const inline = page.locator('.vehicle-photo .photo-rail-slide:not([inert]) img');
        for (const partial of [false, true]) {
          await page.evaluate((partial) => {
            const rect = document.querySelector('.vehicle-photo').getBoundingClientRect();
            window.scrollTo({
              top: partial ? window.scrollY + rect.top + rect.height * 0.25 : 0,
              behavior: 'instant',
            });
            window.galleryMoves = [];
            window.galleryFades = [];
          }, partial);
          const source = await inline.boundingBox(),
            scroll = await page.evaluate(() => scrollY);
          if (partial) assert.ok(source.y < 0 && source.y + source.height > 0);
          // Click within the visible part. locator.click would first scroll the whole
          // 651px photo into view, changing the very origin we want to measure.
          const x = source.x + source.width / 2;
          const y =
            (Math.max(110, source.y) +
              Math.min(page.viewportSize().height, source.y + source.height)) /
            2;
          assert.ok(
            await page.evaluate(
              ({ x, y }) =>
                !!document
                  .elementFromPoint(x, y)
                  ?.closest('.vehicle-photo .photo-rail-slide button'),
              { x, y },
            ),
            'visible photo receives the pointer',
          );
          if (width === 390) await page.touchscreen.tap(x, y);
          else await page.mouse.click(x, y);
          await page.waitForTimeout(400);
          assert.equal(await page.locator('.gallery-dialog').evaluate((n) => n.open), true);
          assert.ok(
            Math.abs((await page.evaluate(() => scrollY)) - scroll) < 1,
            'opening preserves page scroll',
          );
          await page.mouse.wheel(0, 250);
          await page.waitForTimeout(60);
          assert.ok(
            Math.abs((await page.evaluate(() => scrollY)) - scroll) < 1,
            'background stays scroll locked',
          );
          const box = await page.locator('.gallery-dialog').boundingBox();
          let moves = await page.evaluate(() => window.galleryMoves);
          if (motion === 'reduce') assert.equal(moves.length, 0);
          else {
            assert.equal(moves.length, 1);
            const fades = await page.evaluate(() => window.galleryFades);
            assert.equal(fades.length, 1);
            assert.ok(fades[0].frames[0].opacity < 0.1);
            assert.equal(fades[0].frames.at(-1).opacity, 1);
            assert.equal(fades[0].options.easing, 'linear');
            assert.ok(Math.abs(parseFloat(moves[0].frames[0].top) + box.y - source.y) < 1);
            assert.ok(Math.abs(parseFloat(moves[0].frames[0].left) + box.x - source.x) < 1);
            if (partial)
              assert.ok(
                parseFloat(moves[0].frames.at(-1).top) > parseFloat(moves[0].frames[0].top),
                'clipped photo travels down towards centre',
              );
          }
          // A new viewer selection returns to its matching inline photo, not a stale opener.
          await page.locator('.viewer-thumbnails button').nth(1).click();
          await page.waitForTimeout(550);
          const destination = await inline.boundingBox();
          await page.getByRole('button', { name: 'Fechar fotografia', exact: true }).click();
          await page.locator('.gallery-dialog').waitFor({ state: 'hidden' });
          moves = await page.evaluate(() => window.galleryMoves);
          if (motion === 'reduce') assert.equal(moves.length, 0);
          else {
            assert.equal(moves.length, 2);
            assert.equal(moves[1].frames[0].opacity, 1);
            const end = moves[1].frames.at(-1);
            assert.equal(end.opacity, 0);
            assert.ok(Math.abs(parseFloat(end.top) + box.y - destination.y) < 1);
            assert.ok(Math.abs(parseFloat(end.left) + box.x - destination.x) < 1);
            assert.ok(Math.abs(parseFloat(end.width) - destination.width) < 1);
          }
          assert.ok(
            Math.abs((await page.evaluate(() => scrollY)) - scroll) < 1,
            'closing restores exactly the same scroll',
          );
          assert.equal(await page.locator('[data-opening-photo]').count(), 0);
          assert.equal(await inline.evaluate((n) => n.style.opacity), '');
          assert.ok(
            await page.evaluate(() => !!document.activeElement?.closest('.vehicle-photo-stage')),
            'focus returned to the inline gallery',
          );
        }
        // Interrupt opening with Escape; closing must still complete without leaked layers.
        await page
          .locator('.vehicle-photo .photo-rail-slide:not([inert]) button')
          .evaluate((n) => n.click());
        await page.waitForTimeout(40);
        await page.keyboard.press('Escape');
        await page.locator('.gallery-dialog').waitFor({ state: 'hidden' });
        assert.equal(await page.locator('[data-opening-photo]').count(), 0);
        // Contact has no photo origin: fade out instead of inventing a geometric route.
        await page
          .locator('.vehicle-photo .photo-rail-slide:not([inert]) button')
          .evaluate((n) => n.click());
        await page.waitForTimeout(400);
        await page.locator('.viewer-thumbnails button').last().click();
        await page.waitForTimeout(200);
        await page.evaluate(() => (window.galleryMoves = []));
        await page.getByRole('button', { name: 'Fechar fotografia', exact: true }).click();
        await page.locator('.gallery-dialog').waitFor({ state: 'hidden' });
        assert.equal((await page.evaluate(() => window.galleryMoves)).length, 0);
        assert.deepEqual(errors, []);
        console.log(
          'PASS gallery origin/return geometry, changed photo, scroll lock, interruption and fallback ' +
            width +
            'px ' +
            motion,
        );
        await page.locator('.detail-thumbnails button').first().click();
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.waitForTimeout(800);
        await verifyPurchase();
        assert.deepEqual(errors, []);
      } catch (e) {
        await page.screenshot({
          path: path.join(
            process.env.SCREENSHOT_DIR || '.svelte-kit',
            'fullscreen-transitions-failure-' + width + '-' + motion + '-' + Date.now() + '.png',
          ),
        });
        throw e;
      } finally {
        await context.close();
      }
    }
} finally {
  await browser?.close();
  await close();
}
