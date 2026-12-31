// Run after a local build via heroLayout.browser.mjs --public-controls --thumbnail-states
// (also with --webkit). Only the synthetic local server may receive requests.
import { expect } from '@playwright/test';

async function fixturePage(browser, origin, width, handleRequest) {
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    isMobile: width <= 700,
    hasTouch: width <= 700,
  });
  page.setDefaultTimeout(7500);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
    return handleRequest?.(route, url) ?? route.continue();
  });
  return page;
}

async function open(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('.design[data-interactive]').waitFor();
  const reject = page.getByRole('button', { name: 'Recusar', exact: true });
  if (await reject.count()) await reject.click();
}

async function centre(page, element) {
  await element.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const { x, y, width, height } = await element.boundingBox();
  return { x: x + width / 2, y: y + height / 2 };
}

async function cancelPress(page, element, { feedback = true, icon = false } = {}) {
  const { x, y } = await centre(page, icon ? element.locator('svg').first() : element);
  const original = page.url();
  const events = () => page.evaluate(() => window.controlEvents);
  await page.evaluate(() => { window.controlEvents = []; });
  await page.mouse.move(x, y);
  await page.mouse.down();
  if (feedback) await expect(element).toHaveAttribute('data-held', '');
  // Cross the drag threshold while still over the text or its icon.
  await page.mouse.move(x - 14, y, { steps: 4 });
  await expect(page.locator('[data-press-origin=inside]')).toHaveCount(1);
  if (feedback) await expect(element).toHaveCSS('opacity', '0.84');
  await page.mouse.move(2, 2, { steps: 5 });
  await expect(page.locator('[data-held]')).toHaveCount(0);
  await page.mouse.move(x, y);
  await expect(page.locator('[data-press-origin=inside]')).toHaveCount(1);
  await page.mouse.move(2, 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('[data-press-origin]')).toHaveCount(0);
  expect(await events()).toEqual([]);
  expect(await page.evaluate(() => getSelection().toString())).toBe('');
  expect(page.url()).toBe(original);
}

async function checkPages(page) {
  const next = page.locator('.pagination div a').nth(1);
  const current = page.locator('.pagination [aria-current]');
  const { x, y } = await centre(page, next);
  const circle = () => next.evaluate((a) => {
    const disc = getComputedStyle(a, '::before');
    return [Number(disc.opacity), new DOMMatrix(disc.transform === 'none' ? undefined : disc.transform).a];
  });
  await page.mouse.move(x, y);
  await expect.poll(circle).toEqual([0.09, 1]);
  const box = await next.boundingBox();
  await page.mouse.down();
  await expect.poll(circle).toEqual([0.24, 0.84]);
  expect(await next.boundingBox()).toEqual(box);
  await expect(current).toHaveText('1');
  await page.mouse.move(2, 2, { steps: 5 });
  await page.mouse.up();
  await expect(current).toHaveText('1');
  await expect.poll(circle).toEqual([0, 0.56]);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(current).toHaveText('1');
  await page.mouse.up();
  await expect(current).toHaveText('2');
  await expect(page).toHaveURL(/pagina=2/);
}

export async function publicControls(browser, origin) {
  for (const width of [1440, 390]) {
    const page = await fixturePage(browser, origin, width);
    const mobile = width === 390;
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.controlEvents = [];
      window.addEventListener('pointerdown', (event) => { window.pressId = event.pointerId; }, true);
      window.addEventListener('dragstart', (e) => {
        if (!e.defaultPrevented) window.controlEvents.push('drag');
      });
      window.addEventListener('click', (e) => {
        const action = e.target.closest('a,button');
        if (action) window.controlEvents.push('click');
        if (action?.matches('a:not([href^="/"])')) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      }, true);
    });
    try {
      await open(page, origin);
      const phone = page.locator('.stand-header .nav-phone');
      const header = page.locator('header.stand-header');
      const homeBar = await header.boundingBox();
      await cancelPress(page, phone, { icon: true });
      await phone.click();
      expect(await page.evaluate(() => window.controlEvents)).toEqual(['click']);
      if (!mobile) {
        const search = page.locator('.hd-root form[role=search] button[type=submit]');
        await cancelPress(page, search);
        const point = await centre(page, search);
        for (const reason of ['blur', 'pointercancel']) {
          await page.mouse.move(point.x, point.y);
          await page.mouse.down();
          await expect(search).toHaveAttribute('data-held', '');
          await page.evaluate((type) => window.dispatchEvent(type === 'blur'
            ? new Event(type)
            : new PointerEvent(type, { pointerId: window.pressId })), reason);
          await expect(page.locator('[data-press-origin]')).toHaveCount(0);
          await page.mouse.move(2, 2);
          await page.mouse.up();
        }
        await cancelPress(page, search, { icon: true });
        for (const selector of ['#stand-navigation a[href="/viaturas"]', '.hd-photo', '.campaign-link', '.card-image', '.discover', '.address-link']) {
          await cancelPress(page, page.locator(selector).first(), { feedback: false });
        }
        await cancelPress(page, page.locator('.selection-action').first());
      }
      await open(page, origin + '/viaturas');
      expect(await header.boundingBox()).toEqual(homeBar);
      await expect(page.locator('main')).not.toContainText(/\b18 (viaturas|resultados)/i);
      const menu = page.locator('.mobile-menu');
      const theme = page.locator(mobile ? '.mobile-theme button' : '.desktop-theme button');
      if (mobile) {
        const filters = page.locator('.catalog .filter-toggle');
        await cancelPress(page, filters);
        await expect(filters).toHaveAttribute('aria-expanded', 'false');
        await filters.tap();
        await expect(filters).toHaveAttribute('aria-expanded', 'true');
        await filters.tap();
        await menu.tap();
        await expect(page.locator('#stand-navigation a[aria-current=page]')).toHaveAttribute('href', '/viaturas');
      }
      const root = page.locator('html');
      const initial = await root.getAttribute('data-theme');
      await expect(root).not.toHaveAttribute('data-theme-switch', '');
      await theme.click();
      await expect(root).not.toHaveAttribute('data-theme', initial);
      await expect(root).not.toHaveAttribute('data-theme-switch', '');
      await theme.click();
      await theme.click();
      await expect(root).not.toHaveAttribute('data-theme', initial);
      await expect(root).not.toHaveAttribute('data-theme-switch', '');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await theme.focus();
      await page.keyboard.press('Enter');
      await expect(root).toHaveAttribute('data-theme', initial);
      await expect(root).not.toHaveAttribute('data-theme-switch', '');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      if (mobile) {
        await page.keyboard.press('Escape');
        await expect(menu).toBeFocused();
      } else {
        await checkPages(page);
      }
      for (const route of ['/contactos', '/quem-somos']) {
        await open(page, origin + route);
        expect(await header.boundingBox()).toEqual(homeBar);
        await page.evaluate(() => scrollTo({ top: 350, behavior: 'instant' }));
        await expect.poll(async () => (await header.boundingBox()).y).toBe(0);
        await expect(header).toHaveCSS('position', 'fixed');
      }
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }
  console.log('Public controls: mouse cancellation, navigation, filters, theme and pagination passed');
}

export async function thumbnailStates(browser, origin, vehicle, photo) {
  const versions = vehicle.photos.map((src) => new URL(src, origin).searchParams.get('v'));
  for (const width of [390, 1440]) {
    let release;
    const pending = new Promise((resolve) => (release = resolve));
    const page = await fixturePage(browser, origin, width, async (route, url) => {
      if (url.pathname.endsWith('/photos/access')) return route.fulfill({ json: { versions } });
      if (!url.pathname.includes('/photos/')) return route.continue();
      const index = Number(url.pathname.split('/').at(-1));
      if (index > 0) await pending;
      if (index === 2) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({
        contentType: 'image/png',
        headers: { 'x-photo-version': versions[index] },
        body: photo,
      });
    });
    try {
      await page.addInitScript((theme) => localStorage.setItem('anm-theme', theme), width > 700 ? 'light' : 'dark');
      await open(page, origin + '/viaturas/' + vehicle.slug);
      const inline = page.locator('.detail-thumbnails');
      const fullscreen = page.locator('.viewer-thumbnails');
      const buttons = (rail) => rail.locator('button[aria-pressed]');
      const image = (rail, index) => buttons(rail).nth(index).locator('img:not([aria-hidden])');
      const reflection = (rail, index) => buttons(rail).nth(index).evaluate((b) => getComputedStyle(b, '::before').animationName);
      const waiting = async (rail) => {
        await expect(image(rail, 0)).toHaveAttribute('data-thumbnail-state', 'ready');
        await expect(image(rail, 1)).toHaveAttribute('data-thumbnail-state', 'waiting');
        await expect(image(rail, 1)).toHaveCSS('visibility', 'hidden');
        await expect.poll(() => reflection(rail, 1)).toBe('roof-reflection');
      };
      const loaded = async (rail) => {
        await expect(image(rail, 1)).toHaveAttribute('data-thumbnail-state', 'ready');
        await expect(image(rail, 1)).toBeVisible();
        expect(await image(rail, 1).evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);
        await expect(image(rail, 2)).toHaveAttribute('data-thumbnail-state', 'failed');
        await expect(image(rail, 2)).toHaveCSS('visibility', 'hidden');
        await expect.poll(() => reflection(rail, 2)).toBe('none');
      };
      await waiting(inline);
      await page.getByRole('button', { name: 'Abrir em ecrã inteiro', exact: true }).click();
      await waiting(fullscreen);
      await expect(buttons(fullscreen).first()).toBeInViewport({ ratio: 1 });
      const dimensions = await buttons(fullscreen).nth(1).boundingBox();
      release();
      await loaded(fullscreen);
      expect(await buttons(fullscreen).nth(1).boundingBox()).toEqual(dimensions);
      await buttons(fullscreen).nth(6).click();
      await expect(buttons(fullscreen).nth(6)).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Escape');
      await expect(fullscreen).toBeHidden();
      await loaded(inline);
      await expect(buttons(inline).nth(6)).toHaveAttribute('aria-pressed', 'true');
    } finally {
      release();
      await page.close();
    }
  }
  console.log('Gallery: pending, ready, missing and selection in both thumbnail strips passed');
}
