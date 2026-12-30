// Run with the V2 development catalogue and at least one active campaign.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL(process.argv[2]);
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  for (const width of [320,390,820,1024,1440]) {
    const mobile = width < 701;
    const context = await browser.newContext({
      viewport: { width, height: mobile ? 844 : 960 }, isMobile: mobile, hasTouch: mobile,
      reducedMotion: width === 320 ? 'reduce' : 'no-preference', locale: 'pt-PT',
    });
    await context.addInitScript(width => {
      localStorage.setItem('anm-theme', width === 390 ? 'dark' : 'light');
      localStorage.setItem('anm-site-consent-v1', JSON.stringify({
        preferences:false, ads:false, analytics:false, maps:false, expires:Date.now()+600000,
      }));
    }, width);
    const page = await context.newPage();
    const localOnly = route => {
      const request = route.request();
      return request.method() === 'GET' && new URL(request.url()).origin === url.origin
        ? route.continue() : route.abort();
    };
    await page.route('**/*', localOnly);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(12000);
    const toggle = page.getByRole('switch', { name: 'Novos cartões de campanha' });
    const choose = page.getByLabel('Estilo dos cartões', { exact: true });
    const grid = page.locator('#campanhas .campaign-rail');
    const activate = n => mobile ? n.tap() : n.click();
    const inspect = () => grid.locator('article').evaluateAll(cards => cards.map(card => ({
      href: card.querySelector('a').getAttribute('href'),
      end: card.querySelector('time').dateTime,
      specs: card.querySelector('.photo-caption .specs').textContent,
      title: [...card.querySelectorAll('h3, h3 span')].map(node => {
        const {fontWeight, fontSize} = getComputedStyle(node);
        return [node.textContent, fontSize, fontWeight];
      }),
      price: card.querySelector('.now strong, .offer-amount strong')?.textContent,
      ribbon: card.querySelector('.photo-discount strong')?.textContent,
      clock: card.querySelectorAll('.countdown-unit').length,
      fits: card.scrollWidth <= card.clientWidth + 1 && card.scrollHeight <= card.clientHeight + 1,
    })));
    const firstClock = grid.locator('time .countdown-unit').first();
    const cardGeometry = () => grid.locator('article').evaluateAll(cards => cards.map(card =>
      ['.campaign-photo', '.photo-caption', '.photo-caption .specs'].map(selector => {
        const node = card.querySelector(selector);
        const css = getComputedStyle(node);
        return [node.offsetWidth, node.offsetHeight, node.offsetTop, css.fontSize, css.fontWeight];
      })
    ));
    const checkOriginalSection = async () => {
      assert.equal(await page.locator('.offer-compare [role="switch"]').count(), 1);
      assert.equal(await page.locator('#campanhas .campaign-art').count(), 1);
      assert.equal(await page.locator('.campaign-scene,.campaign-masthead,#campaign-deadline,#campanhas .campaign-intro time').count(), 0);
      assert.equal(await grid.locator('.photo-caption svg').count(), 0);
      const controls = await page.locator('.offer-compare').evaluate(node => {
        const rects = [...node.querySelectorAll('button,select')].filter(el => el.offsetWidth).map(el => el.getBoundingClientRect());
        return rects.every((b,i) => b.height >= 44 && b.left >= 0 && b.right <= innerWidth &&
          rects.slice(i+1).every(other => b.right <= other.left || other.right <= b.left));
      });
      assert.ok(controls, 'all visible controls are reachable');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    };
    const checkLooks = async () => {
      assert.deepEqual(await choose.locator('option').allTextContents(), ['Compacto', 'Bilhete', 'Dois preços', 'Suave', 'Grafite']);
      const geometry = await cardGeometry();
      const reference = await inspect();
      const railY = await grid.evaluate(n => n.getBoundingClientRect().top + scrollY);
      const scroll = await page.evaluate(() => scrollY);
      const link = await grid.locator('a').first().elementHandle();
      for (const id of ['bilhete','dupla','compacto']) {
        await choose.selectOption(id);
        await grid.locator('[data-card="' + id + '"]').first().waitFor();
        await checkOriginalSection();
        assert.equal(await choose.inputValue(), id);
        assert.equal(new URL(page.url()).searchParams.get('cartao'), id);
        assert.ok(await link.evaluate(n => n.isConnected));
        assert.deepEqual(await cardGeometry(), geometry);
        assert.deepEqual(await inspect(), reference);
        assert.equal(await page.evaluate(() => scrollY), scroll);
        assert.equal(await grid.evaluate(n => n.getBoundingClientRect().top + scrollY), railY);
        const limits = await grid.locator('article').evaluateAll(cards => cards.map(card => {
          const box = s => card.querySelector(s).getBoundingClientRect();
          const frame = box('.offer-footer');
          const areas = ['.current strong', '.open-offer', '.countdown > span', 'time', '.previous s', '.ticket']
            .filter(s => card.querySelector(s)).map(box);
          return areas.every((a,i) => a.width > 0 && a.height > 0 &&
            a.left >= frame.left - .5 && a.right <= frame.right + .5 &&
            a.top >= frame.top - .5 && a.bottom <= frame.bottom + .5 &&
            areas.slice(i+1).every(b => a.right <= b.left + .5 || b.right <= a.left + .5 ||
              a.bottom <= b.top + .5 || b.bottom <= a.top + .5));
        }));
        assert.ok(limits.every(Boolean), 'readable price, time and action at ' + width + ' ' + id);
        for (const [i,card] of reference.entries()) {
          const timer = grid.locator('article').nth(i).locator('time');
          assert.equal(await timer.getAttribute('datetime'), card.end);
          assert.equal(card.clock, 4);
          const ticket = grid.locator('article').nth(i).locator('.ticket');
          if (id === 'bilhete' && card.ribbon) assert.equal(await ticket.textContent(), card.ribbon);
          else assert.equal(await ticket.count(), 0);
        }
      }
      // Grafite keeps all of the original geometry. Suave reclaims a row for
      // the photo without shrinking the type, price, ticket or hit width.
      const originalGeometry = () => grid.locator('article').evaluateAll(cards => cards.map(card => {
        const selectors = ['.campaign-link', '.campaign-photo', '.photo-caption h3', '.specs', '.campaign-copy',
          '.price-row', '.before', '.now strong', '.reduction', '.countdown', '.countdown-label', 'time', '.offer-action'];
        return Object.fromEntries(selectors.map(selector => {
          const n = card.querySelector(selector);
          if (!n) return [selector, null];
          const style = getComputedStyle(n);
          return [selector, { x: n.offsetLeft, y: n.offsetTop, width: n.offsetWidth, height: n.offsetHeight,
            size: style.fontSize, weight: style.fontWeight }];
        }));
      }));
      await activate(toggle);
      await grid.locator('.campaign-copy').first().waitFor();
      const classic = await inspect();
      const classicShape = await originalGeometry();
      const checkFinish = async id => {
        const shape = await originalGeometry();
        if (id !== 'suave' || classic.length < 3) return assert.deepEqual(shape, classicShape);
        for (const [i, card] of shape.entries()) {
          const base = classicShape[i];
          assert.ok(card['.campaign-photo'].height > base['.campaign-photo'].height);
          assert.ok(card['.campaign-copy'].height < base['.campaign-copy'].height);
          assert.ok(card['.campaign-link'].height <= base['.campaign-link'].height);
          for (const [selector, box] of Object.entries(base)) {
            if (!box) continue;
            const actual = card[selector];
            assert.equal(actual.size, box.size, selector);
            assert.equal(actual.weight, box.weight, selector);
            if (!['.countdown', '.countdown-label', 'time'].includes(selector)) {
              assert.equal(actual.width, box.width, selector);
            }
            if (['.photo-caption h3', '.specs', '.before', '.now strong', '.reduction', '.offer-action'].includes(selector)) {
              assert.equal(actual.height, box.height, selector);
            }
          }
        }
        assert.ok(await grid.locator('article').evaluateAll(cards => cards.every(card => {
          const rect = s => card.querySelector(s).getBoundingClientRect();
          const label = rect('.countdown-label'), clock = rect('time'), action = rect('.offer-action');
          const price = rect('.price-row'), frame = rect('.campaign-copy');
          const units = [...card.querySelectorAll('.countdown-unit')].map(n => n.getBoundingClientRect());
          const sharedRow = [label, clock].some(r => r.right < action.left &&
            r.top < action.bottom && r.bottom > action.top);
          return sharedRow && label.top >= price.bottom && label.bottom <= clock.top &&
            action.right <= frame.right && action.bottom <= frame.bottom && clock.bottom <= frame.bottom &&
            units.every(r => r.width > 0 && r.left >= frame.left && r.right <= frame.right &&
              (r.right < action.left || r.top >= action.bottom));
        })), 'The per-car countdown and action share space without overlap at ' + width);
      };
      assert.equal(await grid.locator('[data-finish]').count(), 0);
      await activate(toggle);
      for (const id of ['suave', 'grafite']) {
        await choose.selectOption(id);
        await grid.locator('article[data-finish="' + id + '"]').first().waitFor();
        await checkOriginalSection();
        assert.equal(await grid.locator('.offer-footer').count(), 0);
        assert.equal(await grid.locator('.campaign-copy time').count(), classic.length);
        assert.equal(new URL(page.url()).searchParams.get('cartao'), id);
        assert.ok(await link.evaluate(n => n.isConnected));
        assert.deepEqual(await inspect(), classic);
        await checkFinish(id);
        assert.equal(await page.evaluate(() => scrollY), scroll);
        assert.equal(await grid.evaluate(n => n.getBoundingClientRect().top + scrollY), railY);
        await activate(toggle);
        assert.equal(await grid.locator('[data-finish]').count(), 0);
        assert.deepEqual(await inspect(), classic);
        assert.deepEqual(await originalGeometry(), classicShape);
        await activate(toggle);
        assert.equal(await choose.inputValue(), id);
        await checkFinish(id);
      }
      await choose.selectOption('compacto');
      const next = page.getByRole('button', { name: 'Estilo de cartão seguinte' });
      if (await next.isVisible()) {
        await activate(next);
        assert.equal(await choose.inputValue(), 'bilhete');
        await activate(page.getByRole('button', { name: 'Estilo de cartão anterior' }));
        assert.equal(await choose.inputValue(), 'compacto');
      }
    };
    // The local default compares the cards in the original, separate campaign section.
    await page.goto(new URL('/#campanhas', url).href, { waitUntil: 'domcontentloaded' });
    await page.locator('.design[data-interactive] #campanhas .offer-footer').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    assert.equal(await page.locator('.stock-shelves.joined').count(), 0);
    assert.equal(await toggle.getAttribute('aria-checked'), 'true');
    assert.equal(await choose.inputValue(), 'bilhete');
    await firstClock.waitFor();
    await checkOriginalSection();
    const start = await page.evaluate(() => scrollY);
    const embedded = async () => {
      const offsets = await page.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect();
        const controls = box('.offer-compare');
        return [box('#campanhas').top - box('.home-hero').bottom,
          controls.top - box('#campanhas').top, box('#campaign-heading').top - controls.bottom];
      });
      if (!mobile) {
        assert.ok(Math.abs(offsets[0]) < 1, 'no gap between the hero and the campaign background');
        assert.ok(offsets.slice(1).every(offset => offset >= 0), 'controls fit above the campaign heading');
      }
    };
    await embedded();
    // With separate shelves, keep the same wide rail regardless of card style.
    const frame = () => page.locator('#campanhas .campaign-inner').evaluate(n => {
      const { x, width } = n.getBoundingClientRect();
      return [x, width];
    });
    const wide = await frame();
    const cardWidths = () => grid.locator('article').evaluateAll(nodes => nodes.map(n => n.offsetWidth));
    const widths = await cardWidths();
    await checkLooks();
    if (width === 390 || width === 1440) {
      // The card link and absolute expiry are server-rendered, the preview controls require JS.
      const plain = await browser.newPage({ viewport: page.viewportSize(), javaScriptEnabled: false });
      await plain.route('**/*', localOnly);
      await plain.goto(new URL('/?ofertas=novo&cartao=bilhete#campanhas', url).href, { waitUntil: 'domcontentloaded' });
      const entries = await plain.locator('#campanhas article').evaluateAll(cards => cards.map(card => [
        card.querySelector('a').getAttribute('href'), card.querySelector('time').dateTime,
      ]));
      assert.deepEqual(entries, (await inspect()).map(c => [c.href, c.end]));
      assert.equal(await plain.locator('.offer-compare:visible').count(), 0);
      await plain.close();
    }
    const ticks = () => grid.locator('time').allTextContents();
    const before = await ticks();
    await page.waitForTimeout(1250);
    const after = await ticks();
    assert.ok(after.every((value,i) => value !== before[i]), 'all visible campaign clocks advance');
    const deltas = await grid.locator('time').evaluateAll(clocks => clocks.map(clock => {
      const remaining = Math.floor((Date.parse(clock.dateTime) - Date.now()) / 1000);
      const displayed = [...clock.querySelectorAll('.countdown-unit')].reduce(
        (sum, part, index) => sum + parseInt(part.textContent, 10) * [86400, 3600, 60, 1][index], 0);
      return Math.abs(remaining - displayed);
    }));
    assert.ok(deltas.every(delta => delta <= 1), 'each timer must reflect its own end date');
    await activate(toggle);
    await grid.locator('.campaign-copy').first().waitFor();
    await checkOriginalSection();
    assert.equal(await choose.count(), 0);
    assert.deepEqual(await frame(), wide);
    if (width > 1100 && widths.length >= 3) assert.deepEqual(await cardWidths(), widths);
    await embedded();
    await activate(toggle);
    await grid.locator('.offer-footer').first().waitFor();
    assert.equal(await page.evaluate(() => scrollY), start);

    // Check both settings with the stock tabs visible.
    await page.goto(new URL('/?ritmo=depois&ofertas=original#campanhas', url).href, { waitUntil: 'domcontentloaded' });
    await toggle.waitFor();
    await page.waitForTimeout(900);
    assert.equal(await toggle.getAttribute('aria-checked'), 'false');
    const original = await inspect();
    assert.ok(original.length && original.every(c => c.href.startsWith('/viaturas/') && c.end));
    const top = await page.evaluate(() => scrollY);
    const checkPosition = async () => {
      assert.equal(await page.evaluate(() => scrollY), top);
    };
    const compare = () => mobile ? activate(toggle) : toggle.press('Space');
    await compare();
    await grid.locator('article.preview').first().waitFor();
    assert.equal(await toggle.getAttribute('aria-checked'), 'true');
    assert.equal(new URL(page.url()).searchParams.get('ofertas'), 'novo');
    assert.equal(new URL(page.url()).hash, '#campanhas');
    await checkPosition();
    const updated = await inspect();
    assert.equal(await page.locator('#campanhas time:visible').count(), original.length);
    assert.equal(await grid.locator('.open-offer').count(), original.length);
    for (const [i,card] of updated.entries()) {
      const ref = original[i];
      assert.deepEqual([card.href, card.price, card.specs, card.ribbon, card.end, card.clock, card.fits],
        [ref.href, ref.price, ref.specs, ref.ribbon, ref.end, 4, true]);
      if (original.length >= 3 && width !== 1024) assert.deepEqual(card.title, ref.title);
    }
    await checkLooks();
    assert.equal(await grid.locator('a').count(), original.length);
    if (!mobile) {
      await page.keyboard.press('Tab');
      const card = grid.locator('a').first();
      await card.hover();
      await card.focus();
      assert.ok(await card.evaluate(a => document.activeElement === a));
    }
    await compare();
    await grid.locator('article.preview').first().waitFor({ state: 'detached' });
    assert.deepEqual(await inspect(), original);
    await checkPosition();
    await compare();
    await choose.selectOption('bilhete');
    await checkPosition();
    if (mobile && original.length > 1) {
      // An actual swipe should survive both a change of style and a switch to the original.
      const box = await grid.boundingBox();
      const touch = await context.newCDPSession(page);
      for (let i=0; i<=12; i++) {
        await touch.send('Input.dispatchTouchEvent', {
          type: i === 0 ? 'touchStart' : i === 12 ? 'touchEnd' : 'touchMove',
          touchPoints: i === 12 ? [] : [{x:width-40-i*width*.057, y:box.y+94}],
        });
        await page.waitForTimeout(22);
      }
      await page.waitForTimeout(550);
      const left = await grid.evaluate(n => n.scrollLeft);
      assert.ok(left > 50);
      await choose.selectOption('grafite');
      assert.ok(Math.abs((await grid.evaluate(n => n.scrollLeft)) - left) < 1);
      for (const control of [toggle, toggle]) {
        await activate(control);
        await page.waitForTimeout(100);
        assert.ok(Math.abs((await grid.evaluate(n => n.scrollLeft)) - left) < 1);
      }
      await checkPosition();
      assert.equal(await choose.inputValue(), 'grafite');
    }
    assert.deepEqual(await inspect(), updated);
    const chosen = await choose.inputValue();
    assert.equal(new URL(page.url()).searchParams.get('ofertas'), 'novo');
    await activate(page.locator('.stock-switch [aria-controls="selecao"]'));
    await toggle.waitFor({ state:'hidden' });
    await activate(page.locator('.stock-switch [aria-controls="campanhas"]'));
    await toggle.waitFor();
    await page.waitForTimeout(460);
    assert.equal(await toggle.getAttribute('aria-checked'), 'true');
    const first = grid.locator('article.preview .campaign-link').first();
    await activate(first);
    await page.waitForURL(new URL(original[0].href,url).href);
    assert.equal(await page.locator('.offer-compare').count(), 0);
    await page.goBack();
    await toggle.waitFor();
    assert.equal(await toggle.getAttribute('aria-checked'), 'true');
    assert.equal(await choose.inputValue(), chosen);
    // Retired URL settings must never change the section or the selected card.
    await page.goto(new URL('/?ritmo=depois&ofertas=novo&cartao=dupla&secao=destaque&ambiente=edicao#campanhas', url).href, { waitUntil: 'domcontentloaded' });
    await choose.waitFor();
    await firstClock.waitFor();
    await page.waitForTimeout(700);
    await checkOriginalSection();
    assert.equal(await choose.inputValue(), 'dupla');
    const tab = page.locator('.stock-switch [aria-controls="selecao"]');
    const beforeFocus = await page.evaluate(() => scrollY);
    await tab.focus();
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => scrollY), beforeFocus, 'the tab and its anchor share a scroll margin');
    const last = grid.locator('.campaign-link').last();
    await activate(last);
    await page.waitForURL(new URL(original.at(-1).href, url).href);
    await page.goBack();
    await choose.waitFor();
    await page.waitForTimeout(600);
    assert.equal(await choose.inputValue(), 'dupla');
    if (mobile && original.length > 1)
      assert.ok(await grid.evaluate(r => r.scrollLeft + r.clientWidth >= r.scrollWidth - 2));
    if (mobile) {
      await page.goto(new URL('/?ritmo=depois&ofertas=novo&secao=destaque', url).href, { waitUntil: 'domcontentloaded' });
      // Wait until the live clock replaces the server-rendered date before tapping.
      await page.locator('#campanhas time b, #campanhas time .countdown-unit').first().waitFor({ state: 'attached' });
      await page.locator('.filter-toggle').first().tap();
      await page.locator('a.deals[href="#campanhas"]:visible').first().tap();
      await choose.waitFor();
      await page.waitForTimeout(1100);
      const tabs = await page.locator('.stock-switch').boundingBox();
      const bar = await page.locator('.stand-header').boundingBox();
      assert.ok(tabs.y >= bar.y + bar.height, 'campaign tabs must clear the fixed header');
    }
    assert.deepEqual(errors, []);
    console.log('PASS comparison', width, original.length);
    await context.close();
  }
} finally {
  await browser.close();
}
