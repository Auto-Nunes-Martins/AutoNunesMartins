import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

export const featuredFraming = {
  desktop: { x: 27, y: 81, zoom: 1.35, fit: 'cover' },
  mobile: { x: 72, y: 19, zoom: 1.2, fit: 'cover' },
};

function gate() {
  let release;
  const promise = new Promise((resolve) => (release = resolve));
  return { promise, release };
}

// Run with "node test/heroLayout.browser.mjs --featured-entry" against the local build.
export async function checkFeaturedEntry(browser, origin, photo, delayHighlights, setPhotoVersion) {
  for (const width of [1440, 390]) {
    const mobile = width === 390;
    const context = await browser.newContext({
      viewport: { width, height: mobile ? 844 : 900 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      setPhotoVersion('a');
      for (const phase of ['cold', 'reload']) {
        const scripts = gate();
        const picture = gate();
        const routeTraffic = async (route) => {
          const url = new URL(route.request().url());
          if (!['localhost', '127.0.0.1'].includes(url.hostname)) return route.abort();
          if (url.pathname.includes('/photos/') && !url.pathname.endsWith('/access')) {
            await picture.promise;
            return route.fulfill({ contentType: 'image/png', body: photo });
          }
          if (route.request().resourceType() === 'script') await scripts.promise;
          return route.continue();
        };
        await page.route('**/*', routeTraffic);
        try {
          if (phase === 'cold') await page.goto(origin, { waitUntil: 'commit' });
          else {
            // WebKit can reuse a decoded mobile cover without a request, even
            // with interception enabled. A new version forces a real slow reload.
            setPhotoVersion('b');
            await page.reload({ waitUntil: 'commit' });
          }
          const card = page.locator('.hd-feature[role="region"]');
          const photoStage = card.locator('.hd-photo-stage');
          const image = card.locator('.hd-photo img').first();
          await image.waitFor({ state: 'attached' });
          await expect
            .poll(() =>
              page.evaluate(() => performance.getEntriesByName('first-contentful-paint').length),
            )
            .toBeGreaterThan(0);
          const position = featuredFraming[mobile ? 'mobile' : 'desktop'];
          const crop = `${position.x}% ${position.y}%`;
          await expect(image).toHaveCSS('object-position', crop);
          const visible = (node) =>
            node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
          assert.equal(await image.evaluate((node) => node.naturalWidth), 0, `${width}px ${phase}: gated photo`);
          assert.equal(
            await image.evaluate(visible),
            false,
            'The photo must stay hidden until decoded',
          );
          const roof = () => card.locator('.hd-photo').evaluate(el => getComputedStyle(el, '::after').content);
          assert.equal(await photoStage.evaluate(visible), true);
          assert.equal(await roof(), '""');
          const surface = card.locator('.hd-photo');
          const reflection = await surface.evaluate(el => {
            const style = getComputedStyle(el, '::after');
            return [style.animationName, Number(style.opacity), style.animationIterationCount, style.backgroundPosition];
          });
          assert.equal(reflection[0], 'roof-reflection');
          assert.ok(reflection[1] > .5);
          assert.equal(reflection[2], 'infinite');
          await expect.poll(() => surface.evaluate(el =>
            getComputedStyle(el, '::after').backgroundPosition,
          )).not.toBe(reflection[3]);
          await page.emulateMedia({ reducedMotion: 'reduce' });
          assert.equal(await surface.evaluate(el => getComputedStyle(el, '::after').animationName), 'none');
          assert.equal(await roof(), '""');
          await page.emulateMedia({ reducedMotion: 'no-preference' });
          // Keep the request gated until the mark has actually been painted.
          // This also exercises the initial HTML before hydration.
          await surface.evaluate(el => {
            window.arrivals = [];
            el.addEventListener('animationend', event => {
              if (['photo-arrival', 'roof-exit'].includes(event.animationName))
                window.arrivals.push([event.animationName, event.elapsedTime]);
            });
          });
          await expect.poll(() => surface.evaluate(el =>
            el.getAnimations({ subtree: true }).some(a =>
              a.animationName === 'roof-reflection' && a.currentTime > 140),
          )).toBe(true);
          picture.release();
          await expect.poll(() => image.evaluate((node) => node.naturalWidth)).toBeGreaterThan(0);
          await expect.poll(() => photoStage.evaluate(visible)).toBe(true);
          await expect.poll(() => image.evaluate(visible)).toBe(true);
          await expect.poll(roof).toBe('none');
          await expect.poll(() => page.evaluate(() => window.arrivals.slice().sort()))
            .toEqual([['photo-arrival', .18], ['roof-exit', .18]]);
          const pose = () =>
            image.evaluate((node) => {
              const style = getComputedStyle(node);
              return {
                y: node.getBoundingClientRect().top,
                position: style.objectPosition,
                zoom: new DOMMatrixReadOnly(style.transform).a,
              };
            });
          const before = await pose();
          assert.equal(before.position, crop);
          assert.ok(Math.abs(before.zoom - position.zoom) < 0.001);
          scripts.release();
          await page.locator('.hd-root[data-canvas-pinned]').waitFor();
          // Sample the entire former entry animation, including any intermediate recentering.
          for (let i = 0; i < 12; i++) {
            const sample = await pose();
            assert.equal(sample.position, crop);
            assert.ok(Math.abs(sample.zoom - before.zoom) < 0.001);
            assert.ok(
              Math.abs(sample.y - before.y) < 0.5,
              `${width}px ${phase}: featured photo moved`,
            );
            await page.waitForTimeout(180);
          }
        } finally {
          picture.release();
          scripts.release();
          await page.unrouteAll({ behavior: 'wait' });
        }
      }
      if (!mobile) {
        const phone = page.locator('.nav-phone');
        const rings = () =>
          phone
            .locator('svg')
            .evaluate(
              (icon) =>
                icon.getAnimations().filter((animation) => !('animationName' in animation)).length,
            );
        await phone.hover();
        assert.equal(await rings(), 1, 'Pointer entry starts the ring over the idle CSS animation');
        await expect.poll(rings).toBe(0);
        await page.mouse.move(0, 0);
        await phone.focus();
        assert.equal(await rings(), 1, 'Keyboard focus starts the ring');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await expect.poll(rings).toBe(0);
        await phone.hover();
        assert.equal(await rings(), 0, 'Reduced motion suppresses the ring');

        // Enter from another document so the homepage parser has never run.
        await page.goto(origin + '/quem-somos');
        const highlights = gate();
        delayHighlights(highlights.promise);
        try {
          await page.locator('.stand-header a[href="/"]').first().click();
          const pending = page.locator('.hd-skeleton');
          await expect(pending).toBeVisible();
          await expect(pending.locator('.hd-photo-stage')).toHaveCSS('opacity', '1');
          assert.equal(await pending.locator('.hd-photo').evaluate(el => getComputedStyle(el, '::after').content), '""');
        } finally {
          highlights.release();
          delayHighlights(undefined);
        }
        await expect(page.locator('.hd-feature[role="region"] .hd-photo-stage')).toHaveCSS(
          'opacity',
          '1',
        );
      }
      // A failed cover retains a still mark with or without reduced motion.
      setPhotoVersion('c');
      await page.route('**/photos/**', route =>
        new URL(route.request().url()).pathname.endsWith('/access') ? route.continue() : route.abort());
      await page.reload({ waitUntil: 'domcontentloaded' });
      const missing = page.locator('.hd-photo-failed').first();
      await expect(missing).toHaveAccessibleName(/sem fotografia/);
      await expect(page.locator('.hd-photo-note')).toHaveCount(0);
      assert.ok(await missing.evaluate(el => {
        const mark = getComputedStyle(el, '::after');
        return mark.content === '""' && Number(mark.opacity) > .5 && mark.animationName === 'none';
      }));
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect.poll(() => missing.evaluate(el => {
        const mark = getComputedStyle(el, '::after');
        return mark.content === '""' && mark.animationName === 'none' &&
          !el.querySelector('img[data-photo-arrival]');
      })).toBe(true);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      assert.equal(await missing.evaluate(el => getComputedStyle(el, '::after').animationName), 'none');
      // Exercise the real responsive cover. A late successful request must
      // reveal the original photo without navigating or reloading the page.
      await page.unrouteAll({ behavior: 'wait' });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      setPhotoVersion('d');
      await page.route('**/photos/**', route => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith('/access')) return route.continue();
        if (!url.searchParams.has('retry'))
          return route.fulfill({ status: 503, headers: { 'cache-control': 'no-store' } });
        return route.fulfill({ contentType: 'image/png', body: photo });
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      const cover = page.locator('#news-cards .card-image picture img').first();
      await cover.scrollIntoViewIfNeeded();
      await expect.poll(() => cover.evaluate(img =>
        img.complete && img.naturalWidth > 0 && img.currentSrc.includes('retry=1&') &&
        img.hasAttribute('data-photo-ready') && img.closest('article').dataset.photoBatch === 'shown',
      )).toBe(true);
      await expect.poll(() => cover.evaluate(img =>
        getComputedStyle(img.closest('.card-image'), '::before').animationName,
      )).toBe('none');
      await expect(cover).toHaveCSS('opacity', '1');
      assert.deepEqual(errors, []);
      console.log(
        `Featured photo framing and entry passed at ${width}px on first visit and reload.`,
      );
    } finally {
      await context.close();
    }
  }
}

export async function checkHighlightRecovery(browser, origin, vehicles, scenario) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const retry = gate();
  try {
    const reads = scenario('recover', retry.promise);
    await page.goto(origin, { waitUntil: 'commit' });
    const waiting = page.locator('.hd-skeleton .hd-photo-stage');
    await expect(waiting).toBeVisible();
    await expect.poll(reads).toBe(2);
    const before = await waiting.boundingBox();
    retry.release();
    await page.locator('.design[data-interactive]').waitFor();
    const consent = page.getByRole('button', { name: 'Recusar', exact: true });
    if (await consent.count()) await consent.click();
    const hero = page.locator('.hd-feature[role="region"]');
    const stage = hero.locator('.hd-photo-stage');
    const photo = hero.locator('.hd-photo');
    const caption = hero.locator('.hd-caption:not(.hd-caption-sizing) h2 a');
    const controls = hero.locator('.hd-progress button');
    async function selected(index) {
      const href = '/viaturas/' + vehicles[index].slug;
      await expect(controls.nth(index)).toHaveAttribute('aria-pressed', 'true');
      await expect(photo).toHaveAttribute('href', href);
      await expect(caption).toHaveAttribute('href', href);
      await expect.poll(() => photo.locator('img:not([aria-hidden])').first().evaluate(img =>
        img.complete && img.naturalWidth > 0 && getComputedStyle(img).opacity === '1')).toBe(true);
    }
    await selected(0);
    const after = await stage.boundingBox();
    console.log('Recovered highlight geometry', before, after);
    for (const key of ['x', 'y', 'width', 'height'])
      assert.ok(Math.abs(before[key] - after[key]) < 2, key + ' moved during recovery');
    if (browser.browserType().name() === 'chromium') {
      const cdp = await page.context().newCDPSession(page);
      for (const direction of [1, -1]) {
        for (let step = 0; step <= 5; step++) {
          await cdp.send('Input.dispatchTouchEvent', {
            type: step === 0 ? 'touchStart' : step === 5 ? 'touchEnd' : 'touchMove',
            touchPoints: step === 5 ? [] : [{
              x: 195 + (2 - step) * 38 * direction, y: after.y + after.height / 2,
            }],
          });
        }
        await selected(direction === 1 ? 1 : 0);
      }
    } else {
      await controls.nth(1).tap();
      await selected(1);
      await controls.first().tap();
      await selected(0);
    }
    assert.equal(reads(), 2);
    for (const mode of ['empty', 'outage']) {
      const count = scenario(mode);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.hd-empty .hd-explore')).toHaveAttribute('href', '/viaturas');
      await expect(controls).toHaveCount(0);
      assert.equal(count(), mode === 'empty' ? 1 : 2);
    }
    assert.deepEqual(errors, []);
    console.log('Mobile highlight recovery, navigation, empty selection and bounded outage passed.');
  } finally {
    retry.release();
    scenario(undefined);
    await page.close();
  }
}
