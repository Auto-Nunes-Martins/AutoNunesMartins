// node test/standPresentation.browser.mjs http://localhost:5173/ [--built]
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';

const { origin, hostname } = new URL(process.argv[2]);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(hostname));
const built = process.argv.includes('--built');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const hero = '.hd-landscape';
const contacts = '.vista .landscape';
const oldOptions = '?stands=6&fundo=montalvao&visita=montalvao';

async function fixedCorner(page, selector) {
  const section = page.locator(selector);
  await expect(section).toHaveAttribute('data-backdrop', 'esquina');
  await expect(section.locator('picture')).toHaveCount(1);
  const image = section.locator('img');
  await expect(image).toHaveAttribute('src', /facade-2-/);
  const sets = await section.locator('[srcset]').evaluateAll(nodes => nodes.map(node => node.srcset));
  assert.ok(sets.length >= 2 && sets.every(set => set.includes('facade-2-') && !set.includes('facade-1-')));
}

async function home(page) {
  await page.goto(origin + '/' + oldOptions);
  await fixedCorner(page, hero);
  await fixedCorner(page, contacts);
  await expect(page.locator('#sobre #proximo-passo')).toHaveCount(1);
  await expect(page.locator('.stand-preview, [aria-controls="stands-layout"], #stands-layout, #sobre picture')).toHaveCount(0);
  await expect(page.locator('#why-us .about-links a').last()).toHaveAttribute('href', '/quem-somos#a-nossa-equipa');
  await expect(page.locator('#sobre a[href="#contactos-details"], #sobre a[href="/contactos#moradas"]')).toHaveCount(0);
  await expect(page.locator('#sobre details a[href="#contactos"]')).toHaveCount(1);
  const links = page.locator('#contactos-details .address-link');
  await expect(links).toHaveCount(2);
  await expect(links.first()).toHaveAttribute('href', /google\.com\/maps\/place\/Auto\+Nunes\+Martins/);
  assert.equal(new URL(await links.last().getAttribute('href')).searchParams.get('query'),
    'Estrada de Montalvão, 6000-050 Castelo Branco');
}

// The old cycle lasted 12 s + 1.2 s. Observe the visible crop through a full cycle,
// including any short-lived extra layer, independently of the two real location photos.
async function watchBackground(page, selector) {
  await page.locator(selector + ' img').evaluate(image => image.decode());
  await expect(page.locator(selector)).toBeInViewport();
  const stable = await page.locator(selector).evaluate(async region => {
    const picture = region.querySelector('picture');
    const src = picture.querySelector('img').currentSrc;
    const mutations = [];
    const observer = new MutationObserver(list => mutations.push(...list));
    observer.observe(region, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'srcset', 'data-backdrop'],
    });
    await new Promise(resolve => setTimeout(resolve, 13600));
    observer.disconnect();
    return !document.hidden && !mutations.length && picture.isConnected &&
      src === picture.querySelector('img').currentSrc && src.includes('facade-2-');
  });
  assert.ok(stable, selector + ' changed during the old rotation interval');
  await fixedCorner(page, selector);
}

async function company(page, mobile, scripting) {
  await page.goto(origin + '/quem-somos?stands=verticais#sobre');
  await fixedCorner(page, contacts);
  if (built) {
    await expect(page.locator('#sobre, #stands-layout, .stand-preview')).toHaveCount(0);
    return;
  }
  await expect(page.locator('#a-nossa-equipa + #sobre')).toHaveCount(1);
  await expect(page.locator('#sobre .visit-team')).toHaveAttribute('href', '#a-nossa-equipa');
  await expect(page.locator('#sobre .visit-hours')).toHaveAttribute('href', '#contactos-details');
  await expect(page.locator('#sobre .vertical')).toHaveCount(1);
  await expect(page.locator('.reviews')).toHaveCount(0);
  for (const id of ['a-nossa-equipa', 'sobre', 'stands-layout', 'proximo-passo', 'contactos', 'contactos-details']) {
    await expect(page.locator('#' + id)).toHaveCount(1);
  }
  const options = page.locator('.stand-preview').getByRole('button');
  await expect(options).toHaveText(['Verticais', 'Postal']);
  const checkChoice = async postal => {
    const param = postal ? 'postal' : 'verticais';
    await expect(page).toHaveURL(origin + '/quem-somos?stands=' + param + '#sobre');
    const view = page.locator('#stands-layout > .frame');
    await expect(view).toHaveCount(1);
    await expect(view).toHaveClass(postal ? /postcard/ : /vertical/);
    const links = view.locator('.places a');
    await expect(links).toHaveCount(2);
    assert.equal(new URL(await links.first().getAttribute('href')).searchParams.get('query'),
      'Estrada de Montalvão, 6000-050 Castelo Branco');
    await expect(links.last()).toHaveAttribute('href', /google\.com\/maps\/place\/Auto\+Nunes\+Martins/);
    await expect(links.first().locator('img')).toHaveAttribute('src', /facade-1-/);
    await expect(links.last().locator('img')).toHaveAttribute('src', /facade-2-/);
    await expect(options.nth(Number(postal))).toHaveAttribute('aria-pressed', 'true');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  };
  await checkChoice(false);
  await page.evaluate(() => document.fonts.ready);
  const choose = async index => {
    // Only the hydrated path can preserve focus in place. Without JS the same controls navigate by GET.
    if (scripting) await page.locator('.design[data-interactive] .stand-preview').waitFor();
    const button = options.nth(index);
    await button.scrollIntoViewIfNeeded();
    const before = await button.boundingBox();
    if (mobile) await button.tap();
    else await button.press('Enter');
    await checkChoice(Boolean(index));
    if (scripting) {
      await expect(button).toBeFocused();
      assert.ok(Math.abs((await button.boundingBox()).y - before.y) < 1);
    }
  };
  await choose(1);
  if (scripting) {
    // Postal remains available on the company page. It still responds to
    // both keyboard focus and the pointer, using each stand's actual photo.
    const postal = page.locator('#stands-layout > .postcard');
    const places = postal.locator('.places a');
    await expect(places.locator('.caption > span')).toHaveText(['Estrada de Montalvão', 'Rua Dr. Hermano 1']);
    for (const index of [0, 1, 0]) {
      const place = places.nth(index);
      if (mobile) await place.focus();
      else await place.hover();
      await expect(place).toHaveClass(/current/);
      const photo = postal.locator('.backdrop picture.visible img');
      await expect(photo).toHaveAttribute('src', await place.locator('img').getAttribute('src'));
      await photo.evaluate(image => image.decode());
      assert.ok(await place.evaluate(link => parseFloat(getComputedStyle(link).borderTopWidth) >= 1));
    }
  }
  await page.goBack();
  await checkChoice(false);
  await page.goForward();
  await checkChoice(true);
  await page.reload();
  await checkChoice(true);
  await choose(0);
  if (scripting) {
    for (const [link, target] of [['.visit-team', '#a-nossa-equipa'], ['.visit-hours', '#contactos-details']]) {
      await page.locator('#sobre ' + link).click();
      await expect(page.locator(target)).toBeFocused();
      await expect(page.locator(target)).toBeInViewport();
      await page.goBack();
      await checkChoice(false);
    }
  }
}

try {
  for (const [width, scripting] of [[390, true], [1440, true], [320, false], [1440, false]]) {
    const mobile = width < 700;
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: mobile,
      isMobile: mobile,
      javaScriptEnabled: scripting,
      reducedMotion: 'no-preference',
    });
    const errors = [];
    const images = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', request => {
      if (request.resourceType() === 'image' && /facade-[12]-/.test(request.url())) images.push(request.url());
    });
    await page.route('**/*', route =>
      new URL(route.request().url()).origin === origin && route.request().method() === 'GET'
        ? route.continue() : route.abort(),
    );
    await page.addInitScript(() => localStorage.setItem('anm-site-consent-v1', JSON.stringify({
      preferences: false, ads: false, analytics: false, maps: false, expires: Date.now() + 600000,
    })));
    await home(page);
    if (scripting) {
      await page.locator('.design[data-interactive] .hd-landscape').waitFor();
      await watchBackground(page, hero);
      assert.ok(images.some(src => src.includes('facade-2-')));
      assert.ok(!images.some(src => src.includes('facade-1-')), images.join(', '));
      // The catalogue has no separate stand photographs, so there is no other
      // reason for a Montalvão image request while reading its contact section.
      images.length = 0;
      await page.goto(origin + '/viaturas?visita=montalvao#contactos');
      await page.locator(contacts).scrollIntoViewIfNeeded();
      await watchBackground(page, contacts);
      assert.ok(images.every(src => src.includes('facade-2-')), images.join(', '));
    }
    await company(page, mobile, scripting);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Esquina and stands OK', { width, scripting, built });
  }
} finally {
  await browser.close();
}
