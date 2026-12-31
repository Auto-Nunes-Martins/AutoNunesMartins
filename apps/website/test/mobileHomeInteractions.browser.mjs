// Real local homepage; no source fixtures or production mutations.
// node test/mobileHomeInteractions.browser.mjs http://localhost:5173/
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const url = new URL(process.argv[2]);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
const output = `.svelte-kit/mobile-home-${Date.now()}`;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  channel: process.env.BROWSER_CHANNEL || 'chrome',
});
const results = [];
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      isMobile: width === 390,
      hasTouch: width === 390,
    });
    const page = await context.newPage(),
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('anm-site-consent-v1', JSON.stringify({
      preferences: false, ads: false, analytics: false, maps: false, expires: Date.now() + 600000,
    })));
    const maps = [];
    page.on('request', request => {
      const resource = new URL(request.url());
      if (/\/maps\/.*\.(?:geojson|svg)$|maplibre-gl|google\.com\/maps/.test(request.url())) maps.push(resource);
    });
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    await page.locator('.hd-landscape picture').waitFor();
    const zoom = await page.locator('.hd-landscape picture').evaluate((picture) => {
      const animation = picture
        .getAnimations()
        .find((a) => a.animationName === 'hd-wallpaper-settle');
      return {
        duration: animation.effect.getTiming().duration,
        scales: animation.effect.getKeyframes().map((k) => k.scale),
      };
    });
    assert.equal(zoom.duration, 4800);
    assert.deepEqual(zoom.scales, ['1.055', '1']);
    await page.waitForTimeout(5000);
    const snapshot = () =>
      page.locator('.hd-landscape').evaluate((canvas) => {
        const r = canvas.getBoundingClientRect();
        return {
          left: r.left,
          top: r.top,
          width: r.width,
          height: r.height,
          inline: canvas.style.height,
          position: getComputedStyle(canvas).position,
        };
      });
    assert.equal(await page.locator('.hd-landscape').getAttribute('data-backdrop'), 'esquina');
    assert.equal(await page.locator('.vista .landscape').getAttribute('data-backdrop'), 'esquina');
    assert.equal(await page.locator('.background-choice').count(), 0);
    assert.equal(await page.getByText(/^(Versões da página|Fundos da página)$/).count(), 0);
    assert.equal(maps.length, 0, 'No map previews or interactive data at the top');
    const initial = await snapshot();
    if (width === 390 && initial.position === 'fixed') {
      assert.notEqual(initial.inline, '');
      const crop = () =>
        page
          .locator('.hd-landscape img')
          .evaluate((image) => image.currentSrc.replace(/-\d+\.(avif|webp).*$/, '.$1'));
      const initialCrop = await crop();
      for (const height of [910, 844, 680, 844]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(100);
        assert.deepEqual(await snapshot(), initial);
        assert.equal(
          await crop(),
          initialCrop,
          'toolbar resize must not switch portrait crop at the 700px breakpoint',
        );
      }
      await page.evaluate(() => scrollTo(0, 50));
      await page.waitForTimeout(100);
      assert.deepEqual(await snapshot(), initial);
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForTimeout(150);
      const rotated = await snapshot();
      assert.equal(rotated.width, 844);
      assert.notEqual(rotated.height, initial.height);
      await page.setViewportSize({ width: 844, height: 450 });
      await page.waitForTimeout(100);
      assert.deepEqual(await snapshot(), rotated);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(150);
      assert.equal((await snapshot()).width, 390);
    } else {
      assert.equal(initial.inline, '', 'the responsive frame must retain its CSS height');
      if (width === 390) {
        for (const [w, height] of [[390, 680], [844, 390], [390, 844]]) {
          await page.setViewportSize({ width: w, height });
          // Wait for the responsive frame's resize observer, including a fast reversal.
          await page.waitForFunction(expected => {
            const frame = document.querySelector('.hd-landscape');
            return frame && Math.round(frame.getBoundingClientRect().width) === expected;
          }, w, { timeout: 1500 });
          const frame = await snapshot();
          assert.equal(Math.round(frame.width), w);
          assert.ok(frame.height > 0);
        }
      }
    }
    const mobile = width === 390;
    if (mobile) {
      await page.evaluate(() => document.fonts.ready);
      assert.ok(await page.evaluate(() => {
        const stock = document.querySelector('.stock-shelves').getBoundingClientRect();
        const actions = document.querySelector('.mobile-catalog').getBoundingClientRect();
        return stock.top >= innerHeight - 1 && actions.bottom <= innerHeight;
      }), 'Only the navbar and the complete featured vehicle should occupy the first screen');
    }
    const hash = mobile ? '#propostas-servicos' : '#selecao';
    const target = page.locator(hash);
    const cue = page.locator(
      mobile ? '.home-mobile-shortcut[href="#propostas-servicos"]' : '.hd-scroll',
    );
    const activate = async (keyboard = false) => {
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      if (mobile) await page.locator('.mobile-menu').tap();
      await cue.waitFor({ state: 'visible' });
      if (keyboard) {
        await cue.focus();
        await page.keyboard.press('Enter');
      } else if (mobile) await cue.tap();
      else {
        // The decorative desktop cue is in motion. Click its actual centre.
        const { x, y, width, height } = await cue.boundingBox();
        await page.mouse.click(x + width / 2, y + height / 2);
      }
      await page.waitForFunction(
        (hash) => document.activeElement === document.querySelector(hash),
        hash,
      );
      const y = await target.evaluate((el) => el.getBoundingClientRect().top);
      const headerBottom = await page
        .locator('.design header')
        .first()
        .evaluate((el) => el.getBoundingClientRect().bottom);
      assert.ok(y >= headerBottom - 1 && y < 200, 'target must arrive below the header');
      return y;
    };

    await page.evaluate(() => {
      window.trip = [];
      window.sampleTrip = true;
      const sample = () => {
        if (!window.sampleTrip) return;
        window.trip.push({ t: performance.now(), y: scrollY });
        requestAnimationFrame(sample);
      };
      sample();
    });
    const arrival = await activate();
    const trip = await page.evaluate(() => {
      window.sampleTrip = false;
      return window.trip;
    });
    assert.ok(new Set(trip.map((p) => Math.round(p.y))).size > 10, 'scroll is progressive');
    assert.ok(trip.at(-1).t - trip[0].t >= (mobile ? 750 : 1000));
    if (!mobile)
      assert.equal(await target.evaluate((el) => getComputedStyle(el).outlineStyle), 'none');
    await activate(true);
    assert.equal(await target.getAttribute('data-anchor-pointer-focus'), null);

    const flowTrigger = page.locator('.flow-trigger');
    if (await flowTrigger.count()) {
      await flowTrigger.click();
      const switches = page.locator('#flow-options [role="switch"]');
      const compact = page.locator('#why-us.streamlined');
      assert.equal(await compact.locator('.support a').count(), 1);
      assert.equal(await compact.locator('.support a').getAttribute('href'), '/servicos/financiamento');
      assert.equal(await compact.locator('.opening img.shore[alt=""]').count(), 1);
      assert.equal(await compact.locator('#why-heading').textContent(), 'Auto Nunes Martins.');
      assert.deepEqual(await compact.locator('.about-links a').evaluateAll(anchors => anchors.map(a => a.getAttribute('href'))),
        ['/quem-somos#a-nossa-historia', '/quem-somos#a-nossa-equipa']);
      assert.equal(await compact.locator('.stat').count(), 4);
      assert.equal(await page.locator('.stock-shelves + #newsletter + #why-us.streamlined').count(), 1);
      const photo = page.locator('#descobrir select');
      assert.equal(await photo.count(), 1);
      assert.equal(await page.locator('#descobrir a select').count(), 0);
      assert.equal(await photo.inputValue(), 'serra');
      for (const id of ['rio', 'ponte', 'interior', 'serra']) {
        await photo.selectOption(id);
        await page.waitForURL(u => u.searchParams.get('descobrir') === id);
        assert.equal(await page.locator('#descobrir a').getAttribute('href'), '/viaturas');
      }
      assert.equal(await switches.count(), 1);
      const serviceSize = () => page.locator('#propostas-servicos').evaluate(el => [el.offsetWidth, el.offsetHeight]);
      const reference = await serviceSize();
      assert.equal(await page.locator('.stock-shelves.joined').count(), 0);
      for (const joined of [true, false, true]) {
        await page.getByRole('switch', { name: 'Viaturas em separadores' }).click();
        assert.equal(await switches.getAttribute('aria-checked'), String(joined));
        assert.equal(new URL(page.url()).searchParams.get('ritmo'), joined ? 'depois' : 'antes');
        assert.equal(await compact.count(), 1);
        assert.equal(await page.locator('.stock-shelves + #newsletter + #why-us').count(), 1);
        if (!joined && !mobile) {
          const titles = page.locator('#campaign-heading,.showroom-heading h2');
          const styles = await titles.evaluateAll(els => els.map(el => {
            const css = getComputedStyle(el);
            return [css.fontWeight, css.fontSize, css.letterSpacing, css.lineHeight];
          }));
          assert.ok(styles.length && styles.every(s => s[0] === '530'));
          assert.deepEqual(styles.at(-1), styles[0]);
        }
        assert.deepEqual(await serviceSize(), reference);
        assert.equal(await page.locator('.stock-shelves.joined').count(), Number(joined));
        assert.equal(await page.locator('.site-stats').count(), 1);
        assert.equal(await page.locator('#why-us .opening .site-stats').isVisible(), true);
        assert.equal(await page.locator('#why-us .opening .stat').count(), 4);
      }
      await page.keyboard.press('Escape');
      assert.equal(await flowTrigger.getAttribute('aria-expanded'), 'false');
      if (await page.locator('#campanhas').count()) {
        const tabs = page.locator('.stock-switch button');
        if (mobile) await tabs.last().tap();
        else {
          await tabs.last().focus();
          await page.keyboard.press('Enter');
        }
        assert.equal(await tabs.last().getAttribute('aria-pressed'), 'true');
        if (mobile) assert.equal(await page.locator('#campanhas h2').isVisible(), false);
        assert.equal(await page.locator('#campanhas').isVisible(), true);
        assert.equal(await page.locator('#selecao').isVisible(), false);
        if (mobile) {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await tabs.first().tap();
          assert.equal(await page.locator('#selecao').evaluate(el => getComputedStyle(el).transitionDuration), '0s');
          await page.emulateMedia({ reducedMotion: 'no-preference' });
        } else await tabs.first().click();
        assert.equal(await page.locator('#selecao').isVisible(), true);
        assert.equal(await page.locator('#campanhas').isVisible(), false);
      }
    }

    assert.equal(await page.locator('.brand-preview,.stock-brands').count(), 0);
    if (await page.locator('#available-brands').count()) {
      if (mobile) {
        const toggle = page.locator('.news-filters');
        await toggle.evaluate(el => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
        for (const expanded of [true, false]) {
          const heights = await page.evaluate(async () => {
            const region = document.querySelector('#news-options');
            const readings = [region.clientHeight];
            document.querySelector('.news-filters').click();
            const start = performance.now();
            while (performance.now() - start < 500) {
              await new Promise(resolve => requestAnimationFrame(resolve));
              readings.push(region.clientHeight);
            }
            return readings;
          });
          assert.equal(await toggle.getAttribute('aria-expanded'), String(expanded));
          assert.ok(new Set(heights).size >= 3, 'Secondary filters should animate in both directions');
          assert.equal(heights.at(-1) > heights[0], expanded);
          assert.equal(await page.locator('#home-year').isVisible(), expanded);
          assert.equal(await page.locator('#home-sort').isVisible(), expanded);
        }
      }
      const menu = page.locator('#news-options summary');
      assert.equal(await menu.isVisible(), true);
      assert.equal(await page.locator('.stock-shelves + #newsletter + #why-us').count(), 1);
      assert.equal(await page.locator('#available-brands').isVisible(), false);
      await menu.focus();
      await page.keyboard.press('Enter');
      await page.locator('#available-brands a').first().waitFor();
      await page.keyboard.press('Tab');
      assert.equal(await page.locator('#available-brands a:focus').count(), 1);
      await page.keyboard.press('Escape');
      assert.equal(await menu.evaluate(el => el === document.activeElement), true);
      await page.locator('#available-brands').waitFor({ state: 'hidden' });
      const readBrands = () => page.locator('#available-brands a').evaluateAll(anchors =>
        anchors.map(a => [a.getAttribute('aria-label'), a.getAttribute('href')]));
      const initialBrands = await readBrands();
      assert.ok(initialBrands.length > 0);
      assert.equal(new Set(initialBrands.map(([name]) => name)).size, initialBrands.length);
      for (const [name, href] of initialBrands)
        assert.equal(href, '/viaturas?' + new URLSearchParams({ marca: name }));
      assert.equal(await page.locator('#available-brands').count(), 1);
      const shortcuts = page.locator('.brand-shortcuts button');
      assert.ok(await shortcuts.count() > 0 && await shortcuts.count() <= 6);
      const readable = await shortcuts.evaluateAll(buttons => {
        const logos = buttons.flatMap(button => [...button.querySelectorAll('img:not([hidden])')]);
        logos.forEach(img => img.hidden = true);
        try {
          return buttons.every(button => {
            const label = button.querySelector('span');
            const line = parseFloat(getComputedStyle(label).lineHeight);
            return button.getAttribute('aria-label') === label.textContent &&
              label.scrollWidth <= button.clientWidth && label.clientHeight > 0 &&
              label.clientHeight <= (label.textContent.includes('-') || label.textContent.includes(' ') ? 2 : 1) * line + 1;
          });
        } finally {
          logos.forEach(img => img.hidden = false);
        }
      });
      assert.ok(readable, 'the full brand names fit when the shortcut logos are unavailable');
      await shortcuts.first().click();
      assert.equal(await shortcuts.first().getAttribute('aria-pressed'), 'true');
      assert.deepEqual(await readBrands(), initialBrands);
      await shortcuts.first().click();
      assert.equal(await shortcuts.first().getAttribute('aria-pressed'), 'false');
    }
    assert.equal(await page.locator('.home-choice-group > #sobre:last-child').count(), 1);
    assert.equal(await page.locator('main + #contactos').count(), 1);

    const services = page.locator('#why-us > .opening + #propostas-servicos');
    assert.equal(await services.locator('#service-photos a').count(), 6);
    const buttons = services.getByRole('button');
    assert.equal(await buttons.count(), 2);
    const rail = services.locator('#service-photos');
    await rail.evaluate(row => row.scrollIntoView({ block: 'center', behavior: 'instant' }));
    assert.equal(await buttons.first().getAttribute('aria-disabled'), 'true');
    const activateService = async button => mobile ? button.tap() : button.press('Enter');
    await activateService(services.getByRole('button', { name: 'Serviço seguinte' }));
    await page.waitForFunction(row => Math.abs(row.scrollLeft - row.children[1].offsetLeft) <= 1, await rail.elementHandle());
    await activateService(services.getByRole('button', { name: 'Serviço anterior' }));
    await page.waitForFunction(row => row.scrollLeft < 1, await rail.elementHandle());
    assert.equal(await services.locator('#service-photos a .caption svg').count(), 6);
    const indicator = services.locator('.rule');
    assert.equal((await indicator.boundingBox()).width, (await services.locator('#service-photos').boundingBox()).width);
    const benefits = page.locator('#why-us');
    assert.equal(await benefits.locator('h2').textContent(), 'Auto Nunes Martins.');
    const opening = benefits.locator('.opening');
    const openingBox = await opening.boundingBox();
    assert.equal(openingBox.x, 0);
    // The root reserves a stable scrollbar gutter even in a headless browser.
    assert.equal(openingBox.width, await page.evaluate(() => document.body.getBoundingClientRect().width));
    assert.equal(await opening.locator('img').getAttribute('alt'), '');
    const stages = rail.getByRole('link');
    assert.deepEqual(await stages.evaluateAll(links => links.map(a => a.getAttribute('href'))), [
      '/servicos/consultoria-automovel', '/servicos/retoma', '/servicos/revisao-e-preparacao',
      '/servicos/garantia', '/servicos/financiamento', '/servicos/assistencia-pos-venda',
    ]);
    assert.ok(await benefits.evaluate(node => {
      const grid = node.querySelector('.stats-grid').getBoundingClientRect();
      const items = [...node.querySelectorAll('.stat')].map(item => item.getBoundingClientRect());
      return items.length === 4 && items[0].top === items[1].top && items[2].top === items[3].top &&
        items[2].top > items[0].bottom && items[0].right < items[1].left &&
        items[0].left === items[2].left && items[1].left === items[3].left &&
        items.every(item => item.left >= grid.left - 1 && item.right <= grid.right + 1);
    }), 'The four indicators occupy a single aligned two-by-two grid');
    const whyHeading = benefits.locator('#why-heading');
    assert.equal(await whyHeading.evaluate(node => getComputedStyle(node).textAlign), 'left');
    if (!mobile) {
      const titleStyle = heading => heading.evaluate(node => {
        const { fontFamily, fontWeight, fontSize, letterSpacing } = getComputedStyle(node);
        return { fontFamily, fontWeight, fontSize, letterSpacing };
      });
      // Joined mode visually replaces the showroom heading with the actual tabs.
      const tab = page.locator('.stock-switch button').first();
      const reference = await titleStyle(await tab.isVisible() ? tab : page.locator('.showroom-heading h2'));
      const originalWhy = await titleStyle(whyHeading);
      assert.equal(originalWhy.fontFamily, reference.fontFamily);
      assert.equal(originalWhy.fontWeight, reference.fontWeight);
      const tracking = style => parseFloat(style.letterSpacing) / parseFloat(style.fontSize);
      assert.ok(Math.abs(tracking(originalWhy) - tracking(reference)) < .001);
      assert.ok(parseFloat(originalWhy.fontSize) >= parseFloat(reference.fontSize));
    }
    const subtitle = services.getByRole('heading', { level: 3, name: 'Os nossos serviços' });
    assert.equal((await whyHeading.boundingBox()).x, (await subtitle.boundingBox()).x);
    const fontSize = heading => heading.evaluate(node => parseFloat(getComputedStyle(node).fontSize));
    assert.ok(await fontSize(subtitle) < await fontSize(whyHeading));
    const news = page.locator('#newsletter');
    assert.equal(await news.count(), 1);
    assert.equal(await page.locator('.stock-shelves + #newsletter.streamlined + #why-us.streamlined').count(), 1);
    assert.ok(await news.evaluate(el => {
      const frame = document.querySelector('#propostas-servicos').getBoundingClientRect();
      const banner = el.getBoundingClientRect();
      const stock = document.querySelector('#selecao').getBoundingClientRect();
      const company = document.querySelector('#why-us').getBoundingClientRect();
      const next = document.querySelector('.home-choice-group').getBoundingClientRect();
      const gap = banner.top - stock.bottom;
      return gap >= 24 && gap < 50 && Math.abs(frame.width - banner.width) < 1 &&
        Math.abs(frame.left - banner.left) < 1 && company.top - banner.bottom >= 12 &&
        company.top - banner.bottom < 60 && Math.abs(next.top - frame.bottom) < 1;
    }), 'The banner follows stock with no extra row for previews and the reading area starts at the end of Services');
    assert.equal(await news.locator('img.tail').count(), 1);
    await flowTrigger.click();
    const picker = page.locator('#flow-options #newsletter-picker');
    assert.ok(await picker.isVisible());
    assert.equal(await picker.count(), 1);
    const bannerOptions = picker.locator('button[aria-controls="newsletter-view"]');
    if (await bannerOptions.count()) {
      assert.deepEqual(await bannerOptions.allTextContents(), ['Farolim', 'Espelho', 'Jornal', 'Linha', 'Bruma', 'Assinatura']);
      const banner = news.locator('#newsletter-view');
      await bannerOptions.first().click();
      await page.waitForTimeout(360);
      const maximum = (await banner.boundingBox()).height;
      for (const index of [3, 4, 5, 3]) {
        await bannerOptions.nth(index).click();
        await page.waitForTimeout(360);
        assert.equal(await bannerOptions.nth(index).getAttribute('aria-pressed'), 'true');
        assert.equal(new URL(page.url()).searchParams.get('newsletter'), String(index + 1));
        assert.ok((await banner.boundingBox()).height < maximum);
      }
    }
    await page.keyboard.press('Escape');
    assert.ok(await picker.isHidden());
    const actions = [];
    await page.route('**/api/newsletter', async route => {
      const { action, code } = route.request().postDataJSON();
      actions.push(action);
      const ok = code === undefined || code === '001234';
      await route.fulfill({ status: ok ? (code ? 200 : 202) : 400, json: { ok } });
    });
    const field = news.locator('input:not([hidden])');
    const submit = news.locator('[type="submit"]');
    await submit.click();
    assert.equal(actions.length, 0);
    for (const action of ['subscribe', 'unsubscribe']) {
      if (action === 'unsubscribe') await news.getByText('Cancelar subscrição').click();
      await field.fill('website-test@example.org');
      await submit.click();
      await news.locator('#newsletter-code-hint').waitFor();
      await field.fill('567890');
      await submit.click();
      await news.getByText(/incorreto ou expirado/).waitFor();
      await field.fill('001234');
      await submit.click();
      await news.locator('.receipt').waitFor();
      assert.equal(actions.at(-1), action);
    }
    assert.equal(actions.length, 6);
    const visit = page.locator('#why-us + .home-choice-group > #sobre #proximo-passo');
    assert.equal(await visit.isVisible(), true);
    assert.deepEqual(await visit.locator('h2').allTextContents(), ['Antes da visita.']);
    assert.equal(await page.locator('#stands-layout, [aria-controls="stands-layout"], #sobre picture').count(), 0);
    assert.equal(await visit.locator('a[href="/contactos#moradas"],a[href="#contactos-details"]').count(), 0);
    assert.equal(await visit.locator('summary .chevron').count(), 3);
    const topics = visit.locator('details');
    assert.equal(await topics.count(), 3);
    for (const [index, path] of ['#contactos', '/viaturas', '/servicos/retoma'].entries()) {
      const topic = topics.nth(index);
      const summary = topic.locator('summary');
      await summary.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      if (mobile) await summary.tap();
      else await summary.press('Enter');
      await topic.locator('p a').waitFor();
      assert.equal(await topic.locator('p a').getAttribute('href'), path);
      if (mobile) await summary.tap();
      else await summary.press('Space');
      assert.equal(await topic.getAttribute('open'), null);
    }
    const feedback = page.locator('.reviews');
    const track = feedback.locator('#reviews-track');
    if (await feedback.count()) {
      assert.ok(await feedback.evaluate(section => {
        const guide = document.getElementById('proximo-passo').getBoundingClientRect();
        const frame = section.querySelector('.frame').getBoundingClientRect();
        const heading = section.querySelector('h2').getBoundingClientRect();
        return Math.abs(guide.top - section.getBoundingClientRect().bottom) < 1 &&
          Math.abs(heading.left - guide.left) < 1 && Math.abs(frame.right - guide.right) < 1;
      }), 'The testimonials lead directly to the visit guide and share the same grid');
    }
    if (await track.count()) {
      await track.scrollIntoViewIfNeeded();
      const reviews = track.locator('article');
      const count = await reviews.count();
      assert.ok(await reviews.evaluateAll(items => items.every(item => {
        const [empty, filled] = item.querySelectorAll('.star:first-child svg');
        return Math.abs(item.getBoundingClientRect().width - item.parentElement.clientWidth) <= 1 &&
          item.querySelectorAll('.star').length === 5 && getComputedStyle(empty).color !== getComputedStyle(filled).color;
      })));
      const position = () => track.evaluate(el => el.scrollLeft);
      const left = await position();
      await page.waitForTimeout(700);
      assert.equal(await position(), left, 'Reviews only move at the reader’s request');
      const next = feedback.getByRole('button', { name: 'Avaliação seguinte' });
      const previous = feedback.getByRole('button', { name: 'Avaliação anterior' });
      if (count > 1) {
        await next.click();
        await page.waitForFunction(() => document.getElementById('reviews-track').scrollLeft > 10);
        await next.focus();
        await page.keyboard.press('End');
        await page.waitForFunction(() => {
          const el = document.getElementById('reviews-track');
          return el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
        });
        // A compositor scroll can finish one frame before the scroll event updates ARIA.
        await page.waitForFunction(button => button.getAttribute('aria-disabled') === 'true', await next.elementHandle(), { timeout: 1000 });
        assert.equal(await next.getAttribute('aria-disabled'), 'true');
        await page.keyboard.press('Home');
        await page.waitForFunction(() => document.getElementById('reviews-track').scrollLeft < 1);
        await page.waitForFunction(button => button.getAttribute('aria-disabled') === 'true', await previous.elementHandle(), { timeout: 1000 });
        assert.equal(await previous.getAttribute('aria-disabled'), 'true');
      } else {
        assert.equal(await next.count(), 0);
      }
      const more = reviews.first().locator('.review-more:visible');
      if (await more.count()) {
        await more.click();
        assert.equal(await more.getAttribute('aria-expanded'), 'true');
        assert.equal(await more.innerText(), 'Ver menos');
        await more.click();
        assert.equal(await more.getAttribute('aria-expanded'), 'false');
      }
    }
    const firstTopic = topics.first();
    if (mobile) await firstTopic.locator('summary').tap();
    else await firstTopic.locator('summary').press('Enter');
    if (!mobile) {
      // Closing via keyboard must immediately skip the link even during the exit animation.
      await firstTopic.locator('a').waitFor();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      assert.ok(await topics.nth(1).locator('summary').evaluate(el => document.activeElement === el));
      await firstTopic.locator('summary').press('Enter');
    }
    const talk = firstTopic.locator('a[href="#contactos"]');
    await talk.waitFor();
    await firstTopic.evaluate(async el => {
      await Promise.all(el.getAnimations({ subtree: true }).map(animation => animation.finished));
    });
    if (mobile) await talk.tap();
    else {
      await page.keyboard.press('Tab');
      assert.ok(await talk.evaluate(el => document.activeElement === el));
      await page.keyboard.press('Enter');
    }
    await page.waitForFunction(() => document.activeElement?.id === 'contactos');
    const team = page.locator('#why-us a[href="/quem-somos#a-nossa-equipa"]');
    await team.scrollIntoViewIfNeeded();
    if (mobile) await team.tap();
    else await team.click();
    await page.waitForURL(/\/quem-somos#a-nossa-equipa$/);
    await page.waitForFunction(
      () => document.activeElement === document.querySelector('#a-nossa-equipa'),
    );
    const teamTop = await page
      .locator('#a-nossa-equipa')
      .evaluate((el) => el.getBoundingClientRect().top);
    assert.ok(teamTop >= 0 && teamTop < 200);
    await page.goBack();
    await page.locator('.design[data-interactive] .hd-landscape picture').waitFor();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await activate();
    assert.deepEqual(errors, []);
    await page.screenshot({ path: `${output}/${width}.png` });
    const contact = page.locator('#contactos');
    assert.equal(await contact.locator('iframe').count(), 0);
    assert.equal(await contact.locator('.schedule li').count(), 3);
    const directions = contact.locator('.places a[href^="https://www.google.com/maps"]');
    assert.equal(await directions.count(), 2);
    assert.match(decodeURIComponent(await directions.last().getAttribute('href')), /Estrada de Montalvão/);
    await contact.scrollIntoViewIfNeeded();
    // Refreshing directly at the contacts should have the final geometry before hydration.
    const firstPaint = await browser.newPage({
      javaScriptEnabled: false, viewport: page.viewportSize(), isMobile: mobile, hasTouch: mobile,
    });
    try {
      const previews = [];
      await firstPaint.route('**/*', route => {
        const resource = new URL(route.request().url());
        if (resource.pathname.startsWith('/maps/')) previews.push(resource.pathname);
        return resource.origin === url.origin ? route.continue() : route.abort();
      });
      await firstPaint.goto(new URL('/#contactos', url).href, { waitUntil: 'domcontentloaded' });
      await firstPaint.evaluate(() => document.fonts.ready);
      const initialDetails = firstPaint.locator('#contactos .details');
      const finalDetails = contact.locator('.details');
      const height = async el => (await el.boundingBox()).height;
      assert.ok(Math.abs(await height(initialDetails) - await height(finalDetails)) < 2,
        'Contact details must reserve their final height on the first paint');
      assert.equal(await initialDetails.locator('.preview:visible').count(), 2);
      assert.deepEqual(previews.sort(), ['/maps/hermano.svg', '/maps/montalvao.svg']);
      assert.deepEqual(await initialDetails.locator('.preview .name').allTextContents(),
        ['R. Dr. Hermano', 'R. Dr. Jorge da Costa', 'EN 18']);
      const before = await initialDetails.locator('.preview').first().boundingBox();
      const after = await finalDetails.locator(mobile ? '.preview' : '.map').first().boundingBox();
      assert.ok(Math.abs(before.width - after.width) < 1 && Math.abs(before.height - after.height) < 1);
      // The guide no longer repeats directions. Existing links to the hours must still work.
      await firstPaint.goto(new URL('#contactos-details', firstPaint.url()).href);
      await firstPaint.waitForFunction(() => document.activeElement?.id === 'contactos-details');
      assert.ok(await firstPaint.evaluate(() => {
        const header = document.querySelector('.stand-header').getBoundingClientRect();
        const addresses = document.querySelector('#contactos-details .places').getBoundingClientRect();
        const hours = document.querySelector('#contactos-details .schedule ul').getBoundingClientRect();
        return addresses.top >= header.bottom && hours.bottom <= innerHeight;
      }), 'Both addresses and opening hours should be visible under the header');
    } finally {
      await firstPaint.close();
    }
    assert.equal(await contact.getByRole('switch').count(), 0);
    assert.equal(await contact.locator('.details h3 svg:visible').count(), 2);
    assert.equal(await contact.locator('.details input[type="radio"]').count(), 0);
    assert.equal(await contact.locator('.layouts, [data-map-tone]').count(), 0);
    if (mobile) {
      assert.equal(await contact.locator('.mapped, .map').count(), 0);
      assert.deepEqual([...new Set(maps.map(r => r.pathname))].sort(),
        ['/maps/hermano.svg', '/maps/montalvao.svg'], 'Mobile should only fetch the two static previews');
      for (const pin of await contact.locator('.preview .pin').all()) {
        await pin.scrollIntoViewIfNeeded();
        assert.ok(await pin.evaluate(node => {
          const box = node.getBoundingClientRect();
          const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return hit?.closest('a') === node.closest('.place').querySelector('.address-link');
        }), 'Each map should take a tap to its own directions');
      }
    } else {
      await contact.locator('.map.ready canvas').nth(1).waitFor();
      assert.equal(await contact.locator('.map.ready').count(), 2);
      const surfaces = contact.locator('.map-frame .drawing, .map-frame canvas');
      const original = await contact.locator('.map canvas').first().elementHandle();
      for (const theme of ['light', 'dark']) {
        await page.locator('.desktop-theme button').click();
        await page.locator('html[data-theme="' + theme + '"]').waitFor();
        assert.deepEqual(await surfaces.evaluateAll(els => els.map(el => getComputedStyle(el).filter)),
          Array(4).fill('none'));
        assert.deepEqual(await contact.locator('.map-frame').evaluateAll(els => els.map(el => getComputedStyle(el).backgroundColor)),
          Array(2).fill('rgb(202, 202, 202)'));
        assert.equal(await original.evaluate(el => el.isConnected), true);
      }
      await contact.scrollIntoViewIfNeeded();
      assert.deepEqual(await contact.locator('.street-names span').allTextContents(),
        ['R. Dr. Hermano', 'R. Dr. Jorge da Costa', 'EN 18']);
      assert.ok(maps.every(resource => resource.origin === url.origin));
      assert.equal(await contact.locator('.stand-pin').count(), 2);
      assert.equal(await contact.locator('.map .credit, .map .info').count(), 0);
      assert.equal(await contact.locator('a[href*="openstreetmap.org"]').count(), 0);
      assert.equal(await page.locator('footer a[href*="openstreetmap.org"]').count(), 1);
      assert.equal(await directions.last().locator('small').innerText(), '6000-050 Castelo Branco');
      const details = contact.locator('.details');
      const upper = await details.locator('.map').first().boundingBox();
      const lower = await details.locator('.map').last().boundingBox();
      const hours = await details.locator('.schedule ul').boundingBox();
      const heading = await details.locator('.schedule h3').boundingBox();
      const visits = await details.locator('.places h3').boundingBox();
      assert.ok(Math.abs(heading.y - visits.y) < 1);
      assert.ok(Math.abs(upper.y - heading.y - heading.height - 12) < 1);
      assert.ok(Math.abs(upper.y - hours.y) < 1 && upper.y + upper.height < lower.y);
      assert.ok(Math.abs(upper.x - lower.x) < 1 && upper.x + upper.width < hours.x);
      assert.ok(Math.abs(lower.y + lower.height - hours.y - hours.height) < 1);
      assert.ok(upper.width > 400 && upper.height === 99 && lower.height === upper.height);
      assert.ok(hours.width > 550 && hours.height === 210 && (await details.boundingBox()).height < 300);
      for (const map of await contact.locator('.map.ready').all()) {
        const pin = await map.locator('.stand-pin').boundingBox();
        const bounds = await map.boundingBox();
        assert.ok(Math.abs((pin.x + pin.width / 2 - bounds.x) / bounds.width - .68) < .01);
        assert.ok(Math.abs(pin.y + pin.height - bounds.y - bounds.height / 2) < 1);
        const labels = map.locator('.street-names span');
        await labels.first().waitFor();
        await map.hover();
        const names = await labels.allTextContents();
        const area = await map.boundingBox();
        const controls = await map.locator('.tools').boundingBox();
        for (const label of await labels.all()) {
          const box = await label.boundingBox();
          assert.ok(box.x > area.x && box.x + box.width < controls.x);
          assert.ok(box.y > area.y && box.y + box.height < area.y + area.height);
        }
        await map.getByRole('button', { name: 'Afastar' }).click();
        await labels.first().waitFor({ state: 'detached' });
        await map.getByRole('button', { name: 'Aproximar' }).click();
        await labels.first().waitFor();
        assert.deepEqual(await labels.allTextContents(), names);
        await map.getByRole('button', { name: 'Aproximar' }).click();
        await map.getByRole('button', { name: 'Recentrar' }).click();
        await labels.first().waitFor();
        assert.deepEqual(await labels.allTextContents(), names);
      }
      const marker = contact.locator('.stand-pin').first();
      const first = contact.locator('.map.ready').first();
      const before = await marker.boundingBox();
      const box = await first.boundingBox();
      const x = box.x + box.width / 3, y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 50, y, { steps: 8 });
      await page.mouse.up();
      await page.waitForFunction(left => Math.abs(document.querySelector('#contactos .stand-pin').getBoundingClientRect().x - left) > 25, before.x);
      await first.getByRole('button', { name: 'Recentrar' }).click();
      await page.waitForFunction(left => Math.abs(document.querySelector('#contactos .stand-pin').getBoundingClientRect().x - left) < 2, before.x);
    }
    await contact.getByRole('button', { name: 'Enviar mensagem' }).click();
    const modal = page.getByRole('dialog', { name: 'Enviar mensagem.', exact: true });
    await modal.locator('.reply-time').waitFor();
    assert.ok(await modal.locator('.reply-time').evaluate(note => {
      const mid = el => { const r = el.getBoundingClientRect(); return r.y + r.height / 2; };
      return Math.abs(mid(note.querySelector('svg')) - mid(note.querySelector('span'))) < 1 &&
        Math.abs(mid(note) - mid(note.parentElement)) < 1;
    }));
    assert.equal(await modal.getByRole('textbox', { name: 'Mensagem', exact: true }).count(), 1);
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => !document.documentElement.classList.contains('contact-scroll-locked'));
    if (mobile) {
      // A fast swipe should settle at the next service without eating the next tap.
      const rail = page.locator('#service-photos');
      await rail.evaluate(row => {
        row.scrollLeft = 0;
        row.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      await page.waitForFunction(() => {
        const rail = document.getElementById('service-photos');
        const rect = rail.getBoundingClientRect();
        return rail.contains(document.elementFromPoint(rect.x + rect.width * .85, rect.y + rect.height / 2));
      }, null, { timeout: 2000 });
      const { x, y, width: railWidth, height } = await rail.boundingBox();
      const session = await context.newCDPSession(page);
      const touch = (type, fraction) => session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: fraction == null ? [] : [{ x: x + railWidth * fraction, y: y + height / 2 }],
      });
      assert.deepEqual(await rail.locator('.image').evaluateAll(nodes =>
        nodes.map(el => getComputedStyle(el).scale)), Array(6).fill('none'));
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      // The visible artwork follows the finger without moving link bounds.
      const scales = () => rail.evaluate(async row => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return [...row.querySelectorAll('a .image')].slice(0, 2).map(el => Number(getComputedStyle(el).scale));
      });
      const [full, edge] = await scales();
      assert.equal(full, 1);
      assert.ok(edge > .8 && edge < 1);
      await touch('touchStart', .82);
      await touch('touchMove', .64);
      await touch('touchMove', .38);
      const [left, right] = await scales();
      assert.ok(left < full && left > edge && right > edge && right < full);
      await touch('touchMove', .70);
      const [returning, receding] = await scales();
      assert.ok(returning > left && receding < right);
      await touch('touchMove', .82);
      await touch('touchEnd');
      await page.waitForFunction(() => document.getElementById('service-photos').scrollLeft < 1);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      // A short deliberate drag should be sufficient in either direction.
      for (const [start, direction, index] of [[.64, -1, 1], [.32, 1, 0]]) {
        await touch('touchStart', start);
        for (let i = 1; i <= 5; i++) await touch('touchMove', start + direction * i * .04);
        await touch('touchEnd');
        await page.waitForFunction(index => {
          const row = document.getElementById('service-photos');
          return Math.abs(row.children[index].getBoundingClientRect().left - row.getBoundingClientRect().left) < 1;
        }, index, { timeout: 2500 });
      }
      await touch('touchStart', .85);
      for (let i = 1; i <= 8; i++) await touch('touchMove', .85 - i * .075);
      await touch('touchEnd');
      await page.waitForFunction(() => {
        const row = document.getElementById('service-photos');
        return row && Math.abs(row.children[1].getBoundingClientRect().left - row.getBoundingClientRect().left) < 1;
      });
      const next = rail.locator('a').nth(1);
      const path = await next.getAttribute('href');
      await next.tap();
      await page.waitForURL(target => target.pathname === path);
      assert.deepEqual(errors, []);
    }
    results.push({
      width,
      zoom,
      initial,
      arrival,
      teamTop,
      scrollDuration: trip.at(-1).t - trip[0].t,
    });
    console.log(`PASS homepage ${width}px`);
    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(`${output}/results.json`, JSON.stringify(results, null, 2));
}
