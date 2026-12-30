// Run from apps/website: node test/thumbnailFollow.browser.mjs
// WEBSITE_BUILD_ROOT can point to an existing isolated adapter-node website build.
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';
import {
  galleryFixture,
  galleryNavigation,
  galleryPhotos,
  swipePhoto,
  vehicles,
} from './galleryBrowserFixture.mjs';

// The strip follows the rail with its own rAF loop. Check both have stopped,
// including after a jump, reversal or viewport rotation.
async function settle(strip) {
  await strip.page().waitForTimeout(240);
  await strip.evaluate(async (node) => {
    const rail = (node.closest('dialog') ?? document).querySelector('.photo-rail-track');
    let frames = 0,
      previous;
    const start = performance.now();
    while (frames < 4) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const state = [node.scrollTop, node.scrollLeft, node.clientHeight, node.clientWidth].join(
        '/',
      );
      frames = state === previous && rail.dataset.moving === 'false' ? frames + 1 : 0;
      previous = state;
      if (performance.now() - start > 3000) throw new Error('Photo and thumbnails did not settle');
    }
  });
}

const metrics = (strip) =>
  strip.evaluate((node) => {
    const style = getComputedStyle(node),
      horizontal = style.flexDirection.startsWith('row'),
      box = node.getBoundingClientRect();
    const start =
      (horizontal ? box.left + node.clientLeft : box.top + node.clientTop) +
      parseFloat(horizontal ? style.paddingLeft : style.paddingTop);
    const end =
      (horizontal
        ? box.left + node.clientLeft + node.clientWidth
        : box.top + node.clientTop + node.clientHeight) -
      parseFloat(horizontal ? style.paddingRight : style.paddingBottom);
    const items = [...node.querySelectorAll('button')].map((button) => {
      const r = button.getBoundingClientRect();
      return {
        start: horizontal ? r.left : r.top,
        end: horizontal ? r.right : r.bottom,
        active: button.getAttribute('aria-pressed') === 'true',
      };
    });
    const index = items.findIndex((item) => item.active),
      active = items[index];
    const outerStart = horizontal ? box.left : box.top,
      outerEnd = horizontal ? box.right : box.bottom;
    const dialog = document.querySelector('.gallery-dialog[open]');
    const stage = (dialog ?? document).querySelector(dialog ? '.viewer-stage' : '.vehicle-photo');
    const rail = stage.querySelector('.photo-rail-track');
    const rect = stage.getBoundingClientRect();
    const position =
      // Percent translation uses the fractional layout width. clientWidth rounds
      // before multiplication and would accumulate an error over 17 slides.
      -new DOMMatrixReadOnly(getComputedStyle(rail).transform).m41 /
      rail.getBoundingClientRect().width;
    const visibleSlides = rail.querySelectorAll(
      '.photo-rail-slide:not([inert])[aria-hidden=false]',
    );
    const currentPhoto = visibleSlides[0]?.querySelector('img');
    const photoRect = currentPhoto?.getBoundingClientRect();
    return {
      selectedSlide: visibleSlides.length === 1 && visibleSlides[0] === rail.children[index],
      outerStart,
      outerEnd,
      deviceScale: window.devicePixelRatio,
      position,
      moving: rail.dataset.moving,
      photo: photoRect ? [photoRect.left, photoRect.top, photoRect.width, photoRect.height] : null,
      decoded: !!currentPhoto?.naturalWidth,
      stage: [rect.left, rect.top, rect.width, rect.height],
      bounded: node.classList.contains('viewer-thumbnails'),
      pitch: items[1] ? items[1].start - items[0].start : 0,
      horizontal,
      start,
      end,
      index,
      active,
      items,
      current: horizontal ? node.scrollLeft : node.scrollTop,
      maximum: Math.max(
        0,
        horizontal ? node.scrollWidth - node.clientWidth : node.scrollHeight - node.clientHeight,
      ),
      ratio: ((active.start + active.end) / 2 - start) / (end - start),
      page: window.scrollY,
      overlay: document.querySelector('.gallery-dialog')?.scrollTop ?? 0,
    };
  });

function assertSamePhoto(before, after) {
  assert.equal(after.index, before.index);
  assert.equal(after.position, before.position);
  assert.deepEqual(after.stage, before.stage);
  assert.deepEqual(after.photo, before.photo);
  assert.equal(after.page, before.page);
  assert.equal(after.overlay, before.overlay);
}

const failures = [];
// Keep the strict end check, but report it after exercising the reverse path,
// the other widths and both motion settings. Never correct a position before
// sampling it. The final button is the contact action, after the last photograph.
async function checkEdge(strip, auto, atEnd, label) {
  const page = strip.page(),
    last = auto.items.at(-1),
    first = auto.items[0];
  const edge = atEnd ? last : first;
  assert.ok(auto.decoded && auto.photo, 'selected photo is loaded');
  // Compare paint edges in device pixels. A fractional 911.734375px grid track
  // at x=55 ends at the same painted pixel as the button at x=967 on DPR 1.
  // Never round scroll positions: further motion is tested separately below.
  const pixel = (n) => Math.round(n * auto.deviceScale);
  assert.ok(
    pixel(edge.start) >= pixel(auto.outerStart) && pixel(edge.end) <= pixel(auto.outerEnd),
    'outermost button is fully visible',
  );
  assert.ok(
    auto.active.start >= auto.outerStart && auto.active.end <= auto.outerEnd,
    'selected button is fully visible',
  );
  await page.waitForTimeout(240);
  const still = await metrics(strip);
  assertSamePhoto(auto, still);
  assert.equal(still.current, auto.current, 'automatic following has stopped');

  // Probe actual travel in addition to the integer scrollHeight/clientHeight.
  // A real wheel event tests the edge first, then the browser clamps a large
  // scrollBy to the physical limit. Neither may alter the image or the page.
  if (!auto.horizontal) {
    await strip.hover();
    await page.mouse.wheel(0, atEnd ? 150 : -150);
    await settle(strip);
  }
  const wheel = await metrics(strip);
  assertSamePhoto(still, wheel);
  await strip.evaluate(
    (node, { horizontal, atEnd }) => {
      const distance = (atEnd ? 1 : -1) * (horizontal ? node.scrollWidth : node.scrollHeight);
      node.scrollBy({
        top: horizontal ? 0 : distance,
        left: horizontal ? distance : 0,
        behavior: 'instant',
      });
    },
    { horizontal: auto.horizontal, atEnd },
  );
  await settle(strip);
  const limit = await metrics(strip);
  assertSamePhoto(auto, limit);
  const expected = atEnd ? auto.maximum : 0;
  const name = label + (atEnd ? ' end' : ' start');
  console.log(
    'EDGE',
    name,
    JSON.stringify({
      auto: auto.current,
      wheel: wheel.current,
      limit: limit.current,
      expected,
      extent: auto.outerEnd - auto.outerStart,
      margin: atEnd ? auto.outerEnd - edge.end : edge.start - auto.outerStart,
      pitch: auto.pitch,
      photo: auto.index + 1,
      page: auto.page,
      modal: auto.overlay,
    }),
  );
  try {
    assert.ok(
      Math.abs(auto.current - expected) < 1 &&
        auto.current === wheel.current &&
        auto.current === limit.current,
      name +
        ': stopped at ' +
        auto.current +
        'px, wheel ' +
        wheel.current +
        'px, measured limit ' +
        limit.current +
        'px, expected ' +
        expected +
        'px',
    );
  } catch (error) {
    failures.push(error);
  }
}

const { origin, routePhotos, close } = await galleryFixture();
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    channel: process.env.BROWSER_CHANNEL || 'chrome',
  });
  console.log('Chrome', browser.version());
  for (const [width, motion] of [
    [390, 'no-preference'],
    [390, 'reduce'],
    [1440, 'no-preference'],
    [900, 'reduce'],
  ])
    for (const count of [18, 2]) {
      const mobile = width === 390;
      const label = width + 'px ' + count + ' photos ' + motion;
      const caseStart = failures.length;
      vehicles[0].photos = galleryPhotos(vehicles[0].slug, count);
      const context = await browser.newContext({
        viewport: { width, height: 950 },
        isMobile: mobile,
        hasTouch: mobile,
        reducedMotion: motion,
      });
      const page = await context.newPage(),
        errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const check = async (strip, direction) => {
        await settle(strip);
        const m = await metrics(strip);
        assert.equal(m.moving, 'false');
        assert.ok(m.selectedSlide, 'one accessible slide matches the highlighted thumbnail');
        assert.ok(
          Math.abs(m.position - m.index) < 0.005,
          `expected slide ${m.index}, actual slide ${m.position}`,
        );
        assert.equal(m.items.length, count + 1, 'the contact action follows the last photograph');
        assert.ok(m.current >= 0 && m.current <= m.maximum + 0.5);
        assert.ok(
          m.active.start >= m.start - 1 && m.active.end <= m.end + 1,
          'selected thumbnail stays fully visible',
        );
        if (m.current > 1 && m.current < m.maximum - 1)
          assert.ok(
            Math.abs(m.ratio - (direction > 0 ? 0.35 : 0.65)) <
              0.02 + (m.bounded ? m.pitch / (2 * (m.end - m.start)) : 0),
            `unexpected context: slide ${m.index}, ratio ${m.ratio}, direction ${direction}`,
          );
        if (count === 18 && m.index > 2 && m.index < count - 3) {
          const contextItems =
            direction > 0
              ? m.items.slice(m.index + 1).filter((item) => item.start < m.end - 6)
              : m.items.slice(0, m.index).filter((item) => item.end > m.start + 6);
          assert.ok(contextItems.length >= 2, 'multiple thumbnails are visible ahead of travel');
        }
        return m;
      };
      const choose = (button) => (mobile ? button.tap() : button.click());
      try {
        await routePhotos(page);
        await page.goto(origin + '/viaturas/' + vehicles[0].slug);
        await page.waitForFunction(
          () =>
            document.querySelector('.vehicle-photo .photo-rail-track')?.dataset.moving === 'false',
        );
        await page.evaluate(() => document.fonts.ready);
        for (const fullscreen of [false, true]) {
          if (fullscreen) {
            await choose(page.locator('.vehicle-photo .photo-rail-slide:not([inert]) button'));
            await page.locator('.gallery-dialog').waitFor({ state: 'visible' });
          }
          const strip = page.locator(fullscreen ? '.viewer-thumbnails' : '.detail-thumbnails');
          const buttons = strip.locator('button');
          const { stage, next, press, step } = await galleryNavigation(page, fullscreen, mobile);
          if (!fullscreen && !mobile) {
            await stage.hover();
            await page.waitForTimeout(320);
          }
          if (!mobile) await next.scrollIntoViewIfNeeded();
          await settle(strip);
          const pageStart = await page.evaluate(() => scrollY);
          for (let i = 1; i <= Math.min(8, count - 1); i++) {
            await step(1);
            const m = await check(strip, 1);
            assert.equal(m.index, i);
            assert.equal(m.page, pageStart, 'navigation scrolls only the thumbnail strip');
            assert.equal(m.overlay, 0);
          }
          if (count === 18) {
            for (let i = 7; i >= 3; i--) {
              await step(-1);
              const m = await check(strip, -1);
              assert.equal(m.index, i);
              assert.equal(m.page, pageStart);
            }
            await press(1);
            assert.equal((await check(strip, 1)).index, 4);
            await choose(buttons.nth(5));
            assert.equal((await check(strip, 1)).index, 5);
            await strip.scrollIntoViewIfNeeded();
            const before = await metrics(strip);
            await strip.hover();
            await page.mouse.wheel(125, 0);
            await page.waitForTimeout(150);
            const manual = await metrics(strip);
            await page.waitForTimeout(500);
            const retained = await metrics(strip);
            assert.equal(retained.index, before.index);
            assert.ok(
              Math.abs(retained.current - manual.current) < 1,
              'manual scrolling is not pulled back',
            );
            if (!fullscreen && width > 700) {
              const box = await strip.boundingBox(),
                index = retained.index;
              await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.5);
              await page.mouse.down();
              await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5, {
                steps: 10,
              });
              await page.mouse.up();
              await page.waitForTimeout(650);
              const dragged = await metrics(strip);
              await page.waitForTimeout(250);
              assert.equal(dragged.index, index);
              assert.ok(
                Math.abs((await metrics(strip)).current - dragged.current) < 1,
                'manual drag keeps its position',
              );
            }

            if (!fullscreen && !mobile) {
              await stage.hover();
              await page.waitForTimeout(320);
            }
            await step(1);
            assert.equal((await check(strip, 1)).index, 6);
            if (mobile) {
              await swipePhoto(page, stage, 1);
              assert.equal((await check(strip, 1)).index, 7);
              if (!fullscreen) {
                await swipePhoto(page, stage, -1);
                assert.equal((await check(strip, -1)).index, 6);
              }
            }
            const edges = async () => {
              const { width: w, height: h } = page.viewportSize();
              const which = w + 'x' + h + (fullscreen ? ' fullscreen ' : ' inline ') + motion;
              await choose(buttons.nth(count - 1));
              const last = await check(strip, 1);
              assert.equal(last.index, count - 1);
              if (!last.horizontal && process.env.SCREENSHOT_DIR)
                await page.screenshot({
                  path: path.join(
                    process.env.SCREENSHOT_DIR,
                    'gallery-' + w + 'x' + h + '-' + motion + '-last.png',
                  ),
                });
              await checkEdge(strip, last, true, which);
              await choose(buttons.first());
              const first = await check(strip, -1);
              assert.equal(first.index, 0);
              await checkEdge(strip, first, false, which);
              if (!first.horizontal && process.env.SCREENSHOT_DIR)
                await page.screenshot({
                  path: path.join(
                    process.env.SCREENSHOT_DIR,
                    'gallery-' + w + 'x' + h + '-' + motion + '-first.png',
                  ),
                });
            };
            if (fullscreen && mobile) {
              for (const [w, h] of [
                [844, 390],
                [896, 414],
              ]) {
                if (w === 896) {
                  await page.setViewportSize({ width: 390, height: 844 });
                  await settle(strip);
                  assert.equal((await metrics(strip)).horizontal, true);
                  await choose(buttons.nth(7));
                  assert.equal((await check(strip, 1)).index, 7);
                }
                await page.setViewportSize({ width: w, height: h });
                const rotated = await check(strip, 1);
                assert.equal(rotated.horizontal, false);
                assert.equal(rotated.index, 7);
                const landscape = await galleryNavigation(page, true, true);
                await landscape.step(-1);
                const back = await check(strip, -1);
                assert.equal(back.page, rotated.page);
                assert.equal(back.index, 6);
                await swipePhoto(page, landscape.stage, 1);
                assert.equal((await check(strip, 1)).index, 7);
                await swipePhoto(page, landscape.stage, -1);
                const reverse = await check(strip, -1);
                assert.equal(reverse.index, 6);
                assert.equal(reverse.page, rotated.page);
                await edges();
              }
            } else await edges();
          } else {
            assert.equal((await metrics(strip)).maximum, 0);
            await step(-1);
            const first = await check(strip, -1);
            assert.equal(first.index, 0);
            assert.equal(first.current, 0);
          }
          if (fullscreen) {
            await choose(page.locator('.gallery-dialog .dialog-close'));
            await page.locator('.gallery-dialog').waitFor({ state: 'hidden' });
            assert.equal((await metrics(page.locator('.detail-thumbnails'))).index, 0);
          }
        }
        assert.deepEqual(errors, []);
        console.log(
          caseStart === failures.length ? 'PASS' : 'FAIL',
          'anticipatory thumbnails',
          label,
          'inline + fullscreen',
        );
      } catch (error) {
        await page.screenshot({
          path: path.join(
            process.env.SCREENSHOT_DIR || '.svelte-kit',
            'thumbnail-follow-failure-' +
              width +
              '-' +
              motion +
              '-' +
              count +
              '-' +
              Date.now() +
              '.png',
          ),
        });
        throw error;
      } finally {
        await context.close();
      }
    }
  if (failures.length) throw new AggregateError(failures, 'Gallery edge checks');
} finally {
  await browser?.close();
  await close();
}
