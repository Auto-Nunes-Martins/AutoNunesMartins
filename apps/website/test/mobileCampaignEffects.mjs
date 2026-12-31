import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

async function checkLightGeometry(heading) {
  await expect
    .poll(() => heading.locator('em').evaluate((n) => n.style.getPropertyValue('--tip-x')))
    .not.toBe('');
  const measure = () => heading.evaluate((h) => {
    const line = h.querySelector('.line-window').getBoundingClientRect();
    const smooth = (x) => {
      const p = Math.min(1, Math.max(0, x));
      return p * p * (3 - 2 * p);
    };
    let journey = (innerHeight * 0.92 - h.getBoundingClientRect().top) / (innerHeight * 0.84);
    if (h.closest('#campanhas'))
      journey = Math.min(journey, Math.max(0, scrollY) / (innerHeight * 0.84));
    // The light stops at the edge of "tempo limitado" while the line
    // continues. Check the travel of both, including the reverse pass.
    const progress = parseFloat(h.style.getPropertyValue('--line-progress'));
    const light = smooth(journey - 25 / (innerHeight * 0.84));
    const x = line.left + line.width * light * 2;
    const y = line.bottom + line.height * 0.08;
    return [...h.querySelectorAll('.read-a, .read-b, em')].map((n) => {
      const r = n.getBoundingClientRect();
      const error = Math.max(
        2 * line.width * Math.abs(progress - smooth(journey)),
        Math.abs(
          parseFloat(n.style.getPropertyValue('--tip-x')) -
            ((n.tagName === 'EM' ? Math.min(x, line.right) : x) - r.left),
        ),
        Math.abs(parseFloat(n.style.getPropertyValue('--tip-y')) - (y - r.top)),
      );
      return {
        error,
        class: n.className,
        tip: n.style.getPropertyValue('--tip-x'),
        left: r.left,
        top: r.top,
        width: r.width,
        headingWidth: h.getBoundingClientRect().width,
        lineLeft: line.left,
        progress,
        journey,
      };
    });
  });
  // Scroll writes are batched in requestAnimationFrame. Read the actual
  // painted position, even when a loaded browser misses the first frame.
  await expect(async () => {
    const error = await measure();
    assert.ok(error.length && error.every(n => n.error < 0.75), JSON.stringify(error));
  }).toPass({ timeout: 2000, intervals: [24, 50, 100] });
}

async function checkCompanyMotion(page) {
  const opening = page.locator('#why-us .opening');
  const shore = opening.locator('.shore');
  await opening.scrollIntoViewIfNeeded();
  await expect.poll(() => shore.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  if (!await page.evaluate(() => CSS.supports('animation-timeline: view()'))) return;

  // The road behind the figures should move in both directions with the page,
  // stopping at the same place on return, without displacing the headings.
  const pose = async (fraction) => opening.evaluate(async (el, y) => {
    window.scrollBy({ top: el.getBoundingClientRect().top - innerHeight * y, behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const photo = el.querySelector('.shore');
    const view = el.getBoundingClientRect();
    const transform = new DOMMatrixReadOnly(getComputedStyle(photo).transform);
    return { top: el.querySelector('h2').getBoundingClientRect().top - view.top, shift: transform.m42 };
  }, fraction);
  const a = await pose(.65);
  const b = await pose(.45);
  const c = await pose(.25);
  const d = await pose(.65);
  assert.ok(a.shift < b.shift && b.shift < c.shift, JSON.stringify({ a, b, c }));
  assert.ok(Math.abs(d.shift - a.shift) < 1);
  assert.ok([b, c, d].every(p => Math.abs(p.top - a.top) < 1));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(shore).toHaveCSS('transform', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}

// Synthetic local fixture and local captures only. No personal browser or CRM writes.
export async function mobileCampaignEffects(browser, origin) {
  const output = path.resolve(`../../.cache/underline-review-${Date.now()}`);
  await mkdir(output, { recursive: true });
  let approvedGlow;
  for (const width of [1440, 701, 700, 390]) {
    const mobile = width <= 700;
    const page = await browser.newPage({
      viewport: { width, height: 950 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    page.setDefaultTimeout(15000);
    let release;
    const slow = new Promise(resolve => { release = resolve; });
    try {
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (mobile && url.pathname.includes('hero-check-aaaaaaaaaaa1/photos/0')) await slow;
        return route.continue();
      });
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      await page.locator('.design.motion-on').waitFor();
      const photo = page.locator('.hd-photo');
      await expect(photo).toBeVisible();
      // SSR/motion marker precedes hydration; wait for the swipe action itself.
      await page.waitForFunction(
        () => !!document.querySelector('.hd-photo-stage')?.style.touchAction,
      );
      const hiddenDecor = async () => {
        await expect(page.locator('.hd-feature-light')).toBeHidden();
        assert.equal(
          await page
            .locator('.hd-caption-stack')
            .evaluate((n) => {
              const before = getComputedStyle(n, '::before');
              return before.display === 'none' || before.content === 'none';
            }),
          true,
        );
      };
      if (mobile) {
        await hiddenDecor();
        const before = await photo.getAttribute('href');
        const original = await photo.locator('img:not([aria-hidden])').elementHandle();
        const marks = page.locator('.hd-progress button');
        const selected = await marks.first().locator('span').evaluate(el => getComputedStyle(el).backgroundColor);
        // The action uses Touch Events on mobile (including WebKit), not pointer events.
        const rect = await photo.boundingBox();
        const touch = async (type, x) =>
          photo.evaluate(
            (node, { type, x, y }) => {
              const data = { identifier: 1, target: node, clientX: x, clientY: y };
              try {
                const point = new Touch(data);
                node.dispatchEvent(
                  new TouchEvent(type, {
                    bubbles: true,
                    cancelable: true,
                    touches: type === 'touchend' ? [] : [point],
                    changedTouches: [point],
                  }),
                );
              } catch {
                // Windows WebKit has Touch Events but no constructible Touch object.
                const event = new Event(type, { bubbles: true, cancelable: true });
                Object.defineProperties(event, {
                  touches: { value: type === 'touchend' ? [] : [data] },
                  changedTouches: { value: [data] },
                });
                node.dispatchEvent(event);
              }
            },
            { type, x, y: rect.y + rect.height / 2 },
          );
        await touch('touchstart', rect.x + rect.width * 0.8);
        await page.waitForTimeout(650);
        await hiddenDecor();
        await touch('touchmove', rect.x + rect.width * 0.2);
        // The finger gets a visible response before release, even while
        // the next image is gated. Its caption is still the current car's.
        await expect.poll(() => photo.locator('img:not([aria-hidden])').evaluate(img =>
          parseFloat(getComputedStyle(img).translate),
        )).toBeLessThan(0);
        await expect(photo).toHaveAttribute('href', before);
        await touch('touchend', rect.x + rect.width * 0.2);
        // A slow next image must not swallow a swipe back. Once released, the
        // warmed image must stay hidden until it is explicitly selected again.
        await expect(photo.locator('.featured-photo-pending')).toHaveCount(1);
        await expect(marks.first()).toHaveAttribute('aria-pressed', 'true');
        await expect(marks.nth(1)).toHaveAttribute('aria-pressed', 'false');
        await expect(marks.nth(1).locator('span')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');
        await expect(photo).toHaveAttribute('href', before);
        const swipe = async (from, to) => {
          await touch('touchstart', rect.x + rect.width * from);
          await touch('touchmove', rect.x + rect.width * to);
          await touch('touchend', rect.x + rect.width * to);
        };
        await swipe(.2, .8);
        await expect(photo.locator('.featured-photo-pending')).toHaveCount(0);
        release();
        const buffer = photo.locator('.featured-photo-buffer');
        await expect.poll(() => buffer.evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
        const warmed = await buffer.elementHandle();
        await expect(photo).toHaveAttribute('href', before);
        await swipe(.8, .2);
        await expect(photo).not.toHaveAttribute('href', before);
        assert.ok(await warmed.evaluate(el => el === document.querySelector('.hd-photo img:not([aria-hidden])')));
        // Return after the blend, then reverse during it. A decoded neighbour
        // must be selected on release, without a new load or a pending frame.
        await expect(photo.locator('.featured-photo-outgoing')).toHaveCount(0);
        const verify = async (frame, i) => {
          assert.ok(await frame.evaluate(el => el === document.querySelector('.hd-photo img:not([aria-hidden])')));
          assert.deepEqual(await marks.nth(i).evaluate(el => [
            el.getAttribute('aria-pressed'), getComputedStyle(el.firstElementChild).backgroundColor,
          ]), ['true', selected]);
          assert.equal(await photo.getAttribute('href'), await page.locator('.hd-caption:not(.hd-caption-sizing) a.hd-details').getAttribute('href'));
          await expect(photo.locator('img[data-photo-arrival]')).toHaveCount(0);
        };
        await swipe(.2, .8);
        await verify(original, 0);
        await swipe(.8, .2);
        await verify(warmed, 1);
        await hiddenDecor();
        await photo.focus();
        await hiddenDecor();
      } else {
        // The approved desktop idle float intentionally never becomes stationary.
        await photo.hover({ force: true });
        await expect.poll(() => photo.evaluate(el =>
          Number(getComputedStyle(el.querySelector('img:not([aria-hidden])')).scale),
        )).toBeGreaterThan(1);
        for (const button of ['.hd-photo-prev', '.hd-photo-next']) {
          await expect(page.locator(button)).toBeVisible();
          await expect(page.locator(button)).toHaveCSS('opacity', '1');
        }
      }
      const campaign = page.locator('#campanhas');
      await campaign.scrollIntoViewIfNeeded();
      assert.equal(await campaign.locator('.campaign-ticker').count(), 0);
      if (mobile) {
        // Only the explicit development comparison uses tabs. Both public
        // sections remain available by scrolling, also with reduced motion.
        await expect(page.locator('.stock-switch')).toBeHidden();
        await expect(campaign).toBeVisible();
        await expect(campaign.locator('h2')).toBeVisible();
        await expect(page.locator('#selecao')).toBeVisible();
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await expect(campaign).toBeVisible();
        await expect(page.locator('#selecao')).toBeVisible();
        await expect(page.locator('#selecao')).toHaveCSS('transition-duration', '0s');
      } else {
        const top = await campaign
          .locator('h2')
          .evaluate((n) => n.getBoundingClientRect().top + scrollY);
        const poses = [];
        for (const fraction of [0.85, 0.65, 0.45, 0.25, 0.05, -0.1, 0.25, 0.45, 0.65]) {
          await page.evaluate(
            ({ top, fraction }) =>
              scrollTo({ top: Math.max(0, top - innerHeight * fraction), behavior: 'instant' }),
            { top, fraction },
          );
          await checkLightGeometry(campaign.locator('h2'));
          poses.push(
            await campaign
              .locator('h2')
              .evaluate((n) => Number(n.style.getPropertyValue('--line-progress'))),
          );
          if (fraction === 0.45) {
            const glow = await campaign
              .locator('.line-window')
              .evaluate((n) => getComputedStyle(n).filter);
            assert.notEqual(glow, 'none');
            approvedGlow ??= glow;
            assert.equal(glow, approvedGlow, 'Campaign headings must share the same glow');
            if (poses.length > 6) continue;
            const r = await campaign.locator('h2').boundingBox();
            await page.screenshot({
              path: path.join(output, `campaign-${width}.png`),
              clip: {
                x: Math.max(0, r.x - 25),
                y: r.y - 25,
                width: Math.min(width - Math.max(0, r.x - 25), r.width + 50),
                height: r.height + 50,
              },
            });
          }
        }
        assert.ok(poses[0] < poses[2] && poses[2] < poses[4]);
        assert.ok(poses[4] > poses[6] && poses[6] > poses[8]);
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        await page.waitForTimeout(180);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await expect(campaign.locator('.line-window')).toBeHidden();
      }
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const discover = page.locator('a.discover');
      await discover.scrollIntoViewIfNeeded();
      if (mobile) {
        await discover.locator('strong').evaluate((h) =>
          scrollTo({
            top: h.getBoundingClientRect().top + scrollY - innerHeight * 0.5,
            behavior: 'instant',
          }),
        );
      } else await discover.hover({ force: true });
      await page.waitForTimeout(400);
      assert.equal(
        await discover.locator('.title-line').evaluate((n) => getComputedStyle(n).filter),
        approvedGlow,
      );
      const transform = await discover
        .locator('.title-line i')
        .evaluate((n) => getComputedStyle(n).transform);
      assert.notEqual(transform, 'none');
      await expect(discover).toHaveAttribute('href', '/viaturas');

      await checkCompanyMotion(page);
      const intro = page.locator('#sobre');
      await intro.scrollIntoViewIfNeeded();
      await expect(intro.getByRole('heading', { name: /Antes da visita/ })).toBeVisible();
      await expect(intro.locator('details summary')).toHaveCount(3);
      await expect(page.locator('#contactos .address-link')).toHaveCount(2);
      const team = page.locator('#why-us').getByRole('link', { name: 'Conhecer a equipa' });
      await expect(team).toHaveAttribute('href', '/quem-somos#a-nossa-equipa');
      await team.click();
      await page.waitForURL(origin + '/quem-somos#a-nossa-equipa');
      await expect(page.locator('#a-nossa-equipa')).toBeInViewport();
      await expect(page.locator('#a-nossa-historia h2')).toBeVisible();
      console.log(
        `Effects: ${width}px swipe/hover, no ticker, scroll endpoints and reduced motion passed.`,
      );
    } finally {
      release();
      await page.close();
    }
  }
  console.log(`Underline screenshots: ${output}`);
}
