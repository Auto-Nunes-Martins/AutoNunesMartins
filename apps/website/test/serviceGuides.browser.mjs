// Run from apps/website against a local V2.
// node test/serviceGuides.browser.mjs http://localhost:5173 [webkit]
import { strict as assert } from 'node:assert';
import { chromium, webkit } from 'playwright';
import { expect } from '@playwright/test';

const origin = new URL(process.argv[2]).origin;
assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
const useWebKit = process.argv[3] === 'webkit';
for (const width of [390, 1440]) {
  const browser = useWebKit
    ? await webkit.launch()
    : await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });

  try {
    const mobile = width === 390;
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 844 : 960 },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: mobile ? 'no-preference' : 'reduce',
      locale: 'pt-PT',
    });
    const issues = [];
    page.on('pageerror', (e) => issues.push(e.message));
    await page.route('**/*', (route) => {
      const req = route.request();
      if (req.method() !== 'GET') issues.push(req.method() + ' ' + req.url());
      return req.method() === 'GET' && new URL(req.url()).origin === origin
        ? route.continue()
        : route.abort();
    });
    const slugs = [
      'consultoria-automovel',
      'retoma',
      'financiamento',
      'garantia',
      'revisao-e-preparacao',
      'assistencia-pos-venda',
    ];
    const pathname = (slug) => '/servicos/' + slug;
    await page.goto(origin + pathname(slugs[0]), { waitUntil: 'load' });
    await page
      .getByRole('button', { name: /rejeitar|recusar|apenas necess|só os necess/i })
      .first()
      .click();

    if (mobile) {
      const footer = page.locator('.compact-footer');
      const socials = footer.locator('.socials > *');
      await expect(socials).toHaveCount(3);
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        const nav = await footer.locator('.top nav').boundingBox();
        const logo = await footer.locator('.brand').boundingBox();
        for (const item of await socials.all()) {
          const box = await item.boundingBox();
          assert.ok(box.width >= 44 && box.height >= 44);
          assert.ok(box.x >= 0 && box.x + box.width <= nav.x);
          assert.ok(box.y >= logo.y + logo.height && box.y + box.height <= nav.y + nav.height);
        }
      }
    }
    const cover = page.locator('.cover');
    const directory = page.locator('#outros-servicos');
    const photo = cover.locator('picture img');
    const covers = new Set();
    const images = new Map();
    const thumbnails = [];
    let expectedPage;
    let contactHeight;
    for (const [i, slug] of slugs.entries()) {
      await page.waitForURL(origin + pathname(slug));
      await expect(cover.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.locator('#guia h2')).toHaveCount(2);
      await expect(page.locator('#guia input:not([type=checkbox])')).toHaveCount(0);
      const questions = page.locator('#guia + .site-faq .faq-item button');
      await expect(questions).toHaveCount(3);
      await expect(questions.first()).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('#guia input[type=checkbox]')).toHaveCount(
        slug === 'revisao-e-preparacao' ? 4 : 0,
      );
      await expect(page.locator('#contactos')).toHaveCount(1);
      await expect(page.locator('#visit-title')).toHaveText('Fale connosco.');
      await expect(page.locator('#contactos .places a[href^="https://www.google.com/maps/"]')).toHaveCount(2);
      const height = await page.locator('#contactos').evaluate((node) => node.offsetHeight);
      contactHeight ??= height;
      assert.equal(height, contactHeight, 'Shared contact section has the same height on all services');
      await expect(page.locator('#contactos iframe')).toHaveCount(0);
      await expect(cover.locator('a[href="/#propostas-servicos"]')).toHaveCount(1);
      await expect(cover.locator('.service-symbol')).toHaveCount(0);
      if (expectedPage) await expect(cover.locator('h1')).toContainText(expectedPage);
      await expect(page.locator('#guia .points li')).toHaveCount(3);
      await expect(page.locator('#guia .practical')).toBeVisible();
      const cards = directory.locator('a picture img');
      await expect(cards).toHaveCount(slugs.length - 1);
      const sources = (img) =>
        [img.srcset, img.parentElement.querySelector('source').srcset].map((set) =>
          set.replaceAll(location.origin + '/', '/'),
        );
      images.set(pathname(slug), await photo.evaluate(sources));
      const photoURL = await photo.evaluate(async (img) => {
        await img.decode();
        return img.currentSrc;
      });
      assert.ok(photoURL);
      covers.add(photoURL);
      const [guideHeight, directoryHeight] = await page.evaluate(() =>
        ['#guia', '#outros-servicos'].map(
          (selector) => document.querySelector(selector).getBoundingClientRect().height,
        ),
      );
      assert.ok(directoryHeight < guideHeight);
      const scene = page.locator('#guia .story svg');
      const pose = () => scene.evaluate((svg) => svg.innerHTML);
      const firstFrame = await pose();
      const stepStyles = () =>
        page.locator('#guia .points svg').evaluateAll((icons) =>
          icons.map((icon) => {
            const { color, animationName, transform, translate, opacity } = getComputedStyle(icon);
            return [color, animationName, transform, translate, opacity];
          }),
        );
      const still = await stepStyles();
      await scene.evaluate((svg) => svg.scrollIntoView({ block: 'center', behavior: 'instant' }));
      if (mobile) {
        await expect.poll(pose).not.toEqual(firstFrame);
      } else {
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        assert.equal(await pose(), firstFrame, 'Reduced motion keeps the drawing still');
      }
      assert.deepEqual(await stepStyles(), still, 'Step icons stay still');
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await expect.poll(pose).toEqual(firstFrame);
      await questions.first().click();
      await expect(questions.first()).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#faq-answer-0')).not.toBeEmpty();
      await questions.first().click();
      await expect(questions.first()).toHaveAttribute('aria-expanded', 'false');
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      if (slug === 'consultoria-automovel') {
        const choices = page.locator('#guia .situations button');
        await expect(choices).toHaveCount(3);
        const tips = page.locator('#guia .tips');
        const height = await tips.evaluate((item) => item.clientHeight);
        for (const [index, word] of [
          [1, /cadeira de criança/],
          [2, /volante/],
          [0, /estacionar/],
        ]) {
          await choices.nth(index).click();
          await expect(choices.nth(index)).toHaveAttribute('aria-pressed', 'true');
          await expect(tips.locator('ul:visible')).toContainText(word);
          assert.equal(await tips.evaluate((item) => item.clientHeight), height);
        }
      }
      if (slug === 'financiamento') {
        await expect(page.locator('#guia dt')).toHaveCount(2);
        await expect(page.locator('#guia a.action')).toHaveAttribute(
          'href',
          /^https:\/\/clientebancario\.bportugal\.pt\//,
        );
      } else if (slug === 'revisao-e-preparacao' || slug === 'garantia') {
        if (slug === 'revisao-e-preparacao') {
          const first = page.getByRole('checkbox').first();
          await first.check();
          await expect(page.locator('#guia .practical')).toContainText('1 de 4');
          await first.uncheck();
          await expect(page.locator('#guia .practical')).toContainText('0 de 4');
        }
        const specific = page.locator('#guia button.action');
        await specific.click();
        await expect(page.locator('.contact-dialog textarea')).toHaveValue(
          slug === 'garantia'
            ? /avaria[\s\S]*quilometragem atual[\s\S]*Data de entrega/
            : /revisão/,
        );
        await page.keyboard.press('Escape');
        await expect(specific).toBeFocused();
      }
      if (slug === 'retoma') {
        const bars = page.locator('#guia .breakdown span');
        await expect(bars).toHaveCount(2);
        for (const bar of await bars.all()) await expect(bar).toHaveCSS('transform', 'none');
        const amount = page.locator('.trade .balance dd');
        const more = page.getByRole('button', { name: /Aumentar a retoma/ });
        const less = page.getByRole('button', { name: /Diminuir a retoma/ });
        await expect(amount).toHaveText('12 000 €');
        await more.click();
        await expect(amount).toHaveText('11 500 €');
        await less.click();
        await expect(amount).toHaveText('12 000 €');
        await less.click();
        await expect(amount).toHaveText('12 500 €');
        await more.click();
        await expect(amount).toHaveText('12 000 €');
      }
      if (slug === 'assistencia-pos-venda') {
        // Exercise the gesture without touching the visitor's actual system clipboard.
        await page.evaluate(() => {
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
              writeText: async (value) => {
                window.copiedContact = value;
              },
            },
          });
        });
        const copyActions = page.locator('#guia .phones button');
        await expect(copyActions).toHaveCount(3);
        await copyActions.first().click();
        const tel = await page.locator('#guia .phones a').first().getAttribute('href');
        await expect.poll(() => page.evaluate(() => window.copiedContact)).toBe(tel.slice(4));
        await expect(page.locator('#guia [role="status"]')).toHaveText('Contacto copiado.');
        await expect(page.locator('#guia a[download]')).toHaveAttribute(
          'href',
          /^data:text\/vcard/,
        );
      }

      const request = cover.getByRole('button');
      await request.click();
      const dialog = page.locator('.contact-dialog');
      await expect(dialog.locator('textarea')).not.toHaveValue('');
      await page.keyboard.press('Escape');
      await expect(request).toBeFocused();
      const jump = cover.locator('a[href="#outros-servicos"]');
      await expect(directory).toHaveAttribute('tabindex', '-1');
      if (!mobile) {
        await jump.hover();
        await expect(jump.locator('svg')).toHaveCSS('transform', 'none');
      }
      if (mobile) {
        await jump.tap();
      } else {
        await page.keyboard.press('Tab');
        await expect(jump).toBeFocused();
        await page.keyboard.press('Enter');
      }
      await expect(directory).toBeFocused();
      await expect(directory.getByRole('link')).toHaveCount(5);
      for (const card of await cards.all()) {
        await expect(card).toHaveAttribute('alt', '');
        await expect(card).toHaveAttribute('loading', 'lazy');
        await card.evaluate((img) => img.decode());
        const href = await card.evaluate((img) => img.closest('a').pathname);
        thumbnails.push([href, await card.evaluate(sources)]);
      }
      if (!mobile) {
        await page.keyboard.press('Tab');
        await expect(directory.getByRole('link').first()).toBeFocused();
      }
      await expect(directory.locator('a[href="' + pathname(slug) + '"]')).toHaveCount(0);

      const next = directory.locator('a[href="' + pathname(slugs[(i + 1) % slugs.length]) + '"]');
      expectedPage = await next.getAttribute('aria-label');
      assert.ok(expectedPage);
      if (!mobile) {
        await next.hover();
        for (const target of ['.name', '.purpose', 'img']) {
          await expect(next.locator(target)).toHaveCSS('transform', 'none');
          await expect(next.locator(target)).toHaveCSS('filter', 'none');
        }
      }
      await page.evaluate(() => {
        window.serviceHeader = document.querySelector('.stand-header');
        window.serviceHeight = window.serviceHeader.offsetHeight;
        window.scrollFrames = [];
        const path = location.pathname;
        const sample = () => {
          if (path === location.pathname) return;
          window.scrollFrames.push(scrollY);
          if (scrollY === 0) window.removeEventListener('scroll', sample);
        };
        window.addEventListener('scroll', sample);
      });
      await next.click();
      await page.waitForURL(origin + pathname(slugs[(i + 1) % slugs.length]));
      await expect(cover.locator('h1')).toContainText(expectedPage);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      assert.ok(await page.evaluate(() => window.serviceHeader === document.querySelector('.stand-header')));
      if (mobile) {
        const bar = page.locator('.stand-header');
        await expect(bar).toHaveCSS('position', 'fixed');
        assert.equal((await bar.boundingBox()).height, await page.evaluate(() => window.serviceHeight));
      }
      // Both touch navigation and reduced motion skip the animated ascent.
      assert.ok(await page.evaluate(() => window.scrollFrames.every((y) => y === 0)));
    }
    await page.waitForURL(origin + pathname(slugs[0]));
    await expect(cover.locator('h1')).toContainText(expectedPage);
    assert.equal(covers.size, slugs.length);
    for (const [href, sources] of thumbnails) {
      assert.deepEqual(sources, images.get(href), 'Card and cover photo for ' + href);
    }
    await page.goBack();
    await page.waitForURL(origin + pathname(slugs.at(-1)) + '#outros-servicos');
    await expect(directory).toBeInViewport();

    assert.deepEqual(issues, []);
    console.log('Service guides OK', useWebKit ? 'WebKit' : 'Chrome', width);
  } finally {
    await browser.close();
  }
}
