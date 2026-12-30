// Called by public-brand-logos.browser.mjs against the same local build and read-only API.
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

const phrase = 'Texto de teste suficientemente longo para verificar a expansão da avaliação. ';
const fixtures = [10, 1, 2].map((repeat, index) => ({
  id: 'check-' + index,
  avatarVersion: null,
  authorName: 'Teste ' + index,
  rating: 4.5,
  text: phrase.repeat(repeat).trim(),
}));

async function checkSlide(track, index) {
  await expect.poll(() => track.evaluate((row, i) => {
    const card = row.children[i];
    return Math.abs(card.getBoundingClientRect().left - row.getBoundingClientRect().left) < 1 &&
      row.closest('section').querySelector('[role=status]').textContent.includes((i + 1) + ' de ' + row.children.length);
  }, index)).toBe(true);
}

async function checkExpansion(track) {
  const button = track.locator('article').first().getByRole('button');
  const heights = () => track.locator('article').evaluateAll(cards => cards.map(c => c.getBoundingClientRect().height));
  const settled = async () => {
    await expect.poll(async () => track.locator('article').evaluateAll(cards =>
      cards.every(c => c.getBoundingClientRect().height > 0 && !c.getAnimations().length &&
        c.querySelector('.review-footer').getBoundingClientRect().bottom <= c.getBoundingClientRect().bottom + 1),
    )).toBe(true);
  };
  await settled();
  const collapsed = await heights();
  assert.ok(collapsed[0] < 200 && collapsed.every(h => h === collapsed[0]));
  await button.tap();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await settled();
  const taller = await heights();
  assert.ok(taller[0] > collapsed[0] + 200 && taller.every(h => h === taller[0]));
  await expect(track.locator('article').first().locator('.review-copy blockquote').first()).toHaveText(fixtures[0].text);
  await button.tap();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await settled();
  assert.deepEqual(await heights(), collapsed);
}

async function checkReadingPosition(page, track) {
  // Start far enough down an open story to have scrolled past its preview.
  const cards = track.locator('article');
  const more = cards.first().getByRole('button');
  await more.tap();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await track.evaluate(row => window.scrollBy({
    top: row.getBoundingClientRect().top + 180,
    behavior: 'instant',
  }));
  const rect = await track.boundingBox();
  assert.ok(rect.y < -175 && rect.y + rect.height > 200);
  const cdp = await page.context().newCDPSession(page);
  try {
    const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x == null ? [] : [{ x: rect.x + x * rect.width, y: 170 }],
    });
    await touch('touchStart', .88);
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', .88 - .72 * i / 12);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    }
    const next = cards.nth(1).locator('.review-content');
    await expect(next).toBeInViewport();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    const before = await next.boundingBox();
    await touch('touchEnd');
    await checkSlide(track, 1);
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(next).toBeInViewport({ ratio: .99 });
    const after = await next.boundingBox();
    assert.ok(after.y >= 80 && Math.abs(before.y - after.y) < 2, JSON.stringify({ before, after }));
    await track.press('Home');
    await checkSlide(track, 0);
  } finally {
    await cdp.detach();
  }
}

async function checkReturnToService(page) {
  const rail = page.locator('#service-photos');
  await rail.evaluate(row => row.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const next = page.getByRole('button', { name: 'Serviço seguinte' });
  await next.press('Enter');
  await next.press('Enter');
  await expect.poll(() => rail.evaluate(row =>
    Math.abs(row.scrollLeft - Math.min(row.children[2].offsetLeft, row.scrollWidth - row.clientWidth)),
  )).toBeLessThanOrEqual(1);

  const last = rail.getByRole('link').last();
  await last.focus();
  await expect.poll(() => rail.evaluate(row => row.scrollWidth - row.clientWidth - row.scrollLeft)).toBeLessThanOrEqual(1);
  const position = await rail.evaluate(row => [row.scrollLeft, window.scrollY]);
  const path = await last.getAttribute('href');
  await last.press('Enter');
  await page.waitForURL(url => url.pathname === path);
  await page.goBack();
  await page.locator('.design[data-interactive] #service-photos').waitFor();
  await expect(last).toBeFocused();
  await expect.poll(() => rail.evaluate((row, [left, top]) =>
    Math.max(Math.abs(row.scrollLeft - left), Math.abs(window.scrollY - top)), position,
  )).toBeLessThanOrEqual(1);
}

async function checkReturnToQuestions(page, track) {
  await track.press('ArrowRight');
  await checkSlide(track, 1);
  const topics = page.locator('#sobre details');
  await topics.nth(1).locator('summary').press('Enter');
  await expect(topics.nth(1)).toHaveJSProperty('open', true);
  await topics.nth(2).locator('summary').press('Space');
  await expect(page.locator('#sobre details[open]')).toHaveCount(1);
  await expect(topics.last()).toHaveJSProperty('open', true);
  await expect.poll(() => topics.evaluateAll(list =>
    list.every(el => !el.getAnimations({ subtree: true }).length),
  )).toBe(true);
  const link = topics.last().getByRole('link');
  await link.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const top = await link.evaluate(el => el.getBoundingClientRect().top);
  await link.press('Enter');
  await page.waitForURL(/\/servicos\/retoma/);
  await page.goBack();
  await expect(link).toBeFocused();
  await expect(page.locator('#sobre details[open]')).toHaveCount(1);
  await expect(topics.last()).toHaveJSProperty('open', true);
  await checkSlide(track, 1);
  await expect.poll(() => link.evaluate((el, y) => Math.abs(el.getBoundingClientRect().top - y), top))
    .toBeLessThanOrEqual(1);
}

async function checkLargerText(section) {
  await section.locator('h2, .counter').evaluateAll(nodes => {
    for (const el of nodes) el.style.fontSize = parseFloat(getComputedStyle(el).fontSize) * 1.3 + 'px';
  });
  await expect.poll(() => section.locator('.heading').evaluate(heading => {
    const frame = heading.getBoundingClientRect();
    const arrows = heading.querySelector('.controls').getBoundingClientRect();
    return arrows.left >= frame.left - 1 && arrows.right <= frame.right + 1;
  })).toBe(true);
}

export async function checkHomeReading(browser, origin, setReviews) {
  const errors = [];
  const pageFor = async (width, scripting = true) => {
    const mobile = width < 700;
    const page = await browser.newPage({
      viewport: { width, height: 850 }, hasTouch: mobile, isMobile: mobile, javaScriptEnabled: scripting,
      reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    });
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route =>
      new URL(route.request().url()).origin === origin && route.request().method() === 'GET'
        ? route.continue() : route.abort(),
    );
    await page.addInitScript(() => localStorage.setItem('anm-site-consent-v1', JSON.stringify({
      preferences: false, ads: false, analytics: false, maps: false, expires: Date.now() + 600000,
    })));
    await page.goto(origin + '/#avaliacoes');
    await page.evaluate(() => document.fonts.ready);
    if (scripting) await page.locator('.design[data-interactive]').waitFor();
    await expect(page.locator('.stand-preview,#stands-layout,#flow-options,#newsletter-picker')).toHaveCount(0);
    await expect(page.locator('#contactos .address-link')).toHaveCount(2);
    return page;
  };

  setReviews(fixtures);
  for (const width of [320, 390, 820, 1440]) {
    const page = await pageFor(width);
    const section = page.locator('#avaliacoes');
    const track = section.locator('#reviews-track');
    await expect(page.locator('.home-choice-group > #avaliacoes + #sobre:last-child')).toHaveCount(1);
    await expect(track.locator('article')).toHaveCount(3);
    await expect(track.getByText('Exemplo fictício')).toHaveCount(0);
    await expect(track.locator('.source').first()).toHaveText('Google');
    await expect(track.getByRole('img', { name: '4,5 de 5 estrelas' }).first()).toBeVisible();
    await expect(track.locator('.star').nth(4).locator('svg:last-child')).toHaveCSS('clip-path', /50%/);
    if (width < 700) {
      await checkExpansion(track);
      await checkReadingPosition(page, track);
    }
    if (width === 320) {
      assert.equal(await section.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
    }
    await section.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const next = section.getByRole('button', { name: 'Avaliação seguinte' });
    const previous = section.getByRole('button', { name: 'Avaliação anterior' });
    // The second press may occur during the first slide, including an immediate reversal.
    await next.press('Enter');
    await previous.press('Enter');
    await checkSlide(track, 0);
    await next.press('Enter');
    await next.press('Enter');
    await checkSlide(track, 2);
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    await track.press('Home');
    await checkSlide(track, 0);
    await track.press('ArrowRight');
    await checkSlide(track, 1);
    await track.press('ArrowLeft');
    await checkSlide(track, 0);
    if (width < 700) await checkLargerText(section);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await checkReturnToService(page);
    await checkReturnToQuestions(page, track);
    await page.close();
  }

  // With scripting disabled, the full review and the visit answers remain readable.
  const plain = await pageFor(390, false);
  await expect(plain.locator('#reviews-track .full').first()).toBeVisible();
  await expect(plain.locator('#reviews-track .full').first()).toHaveText(fixtures[0].text);
  await expect(plain.locator('#avaliacoes button:visible,#propostas-servicos button:visible')).toHaveCount(0);
  await plain.locator('#sobre summary').first().tap();
  await expect(plain.locator('#sobre details[open] a')).toHaveAttribute('href', '#contactos');
  // With scripting disabled, wait for the real moving target before the
  // second tap. Playwright's in-page actionability retry cannot run here.
  await expect.poll(() => plain.locator('#sobre details').first().evaluate(el =>
    el.getAnimations({ subtree: true }).length,
  )).toBe(0);
  await plain.locator('#sobre summary').nth(1).tap();
  await expect(plain.locator('#sobre details[open] a')).toHaveAttribute('href', '/viaturas');
  await plain.close();

  setReviews([{ ...fixtures[1], authorName: 'A'.repeat(100), text: 'B'.repeat(5000) }]);
  const single = await pageFor(320);
  await expect(single.locator('#reviews-track article')).toHaveCount(1);
  await expect(single.locator('#avaliacoes .controls')).toHaveCount(0);
  const review = single.locator('#reviews-track');
  await review.locator('.review-more').tap();
  await expect(review.locator('.review-more')).toHaveAttribute('aria-expanded', 'true');
  assert.ok(await review.evaluate(row => row.scrollWidth <= row.clientWidth + 1));
  await single.close();

  setReviews(null);
  const unavailable = await pageFor(820);
  await expect(unavailable.locator('.review-link p')).toHaveText('Não foi possível carregar as avaliações.');
  await expect(unavailable.locator('#sobre details')).toHaveCount(3);
  await expect(unavailable.locator('#reviews-track')).toHaveCount(0);
  await unavailable.close();
  setReviews([]);
  assert.deepEqual(errors, []);
  console.log('PASS built homepage: reviews, expanded text, service return, reduced motion and no JS.');
}
