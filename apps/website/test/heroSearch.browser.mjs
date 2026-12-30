// Run against the local V2 with Audi and A3 in the development catalogue.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL(process.argv[2]);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  for (const width of [320, 390, 1440]) {
    const mobile = width < 701;
    const context = await browser.newContext({
      viewport: { width, height: width === 320 ? 568 : mobile ? 844 : 960 },
      isMobile: mobile, hasTouch: mobile, locale: 'pt-PT',
      reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    });
    await context.addInitScript(width => {
      localStorage.setItem('anm-theme', width === 390 ? 'dark' : 'light');
      localStorage.setItem('anm-site-consent-v1', JSON.stringify({
        preferences:false, ads:false, analytics:false, maps:false, expires:Date.now()+600000,
      }));
    }, width);
    const page = await context.newPage();
    page.setDefaultTimeout(9500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const action = locator => mobile ? locator.tap() : locator.click();
    const prefix = mobile ? '#filter-' : '#showcase-';
    const make = page.locator(prefix + 'vehicle');
    const budget = page.locator(prefix + 'price');
    const cars = page.locator(prefix + 'vehicle-list');
    const prices = page.locator(prefix + 'price-list');
    const form = page.locator('form[role=search]:visible');
    const pick = async (field, list, pattern) => {
      await action(field);
      const option = list.getByRole('option', { name:pattern, exact:true });
      await action(option);
      await list.waitFor({ state:'detached' });
      assert.equal(await field.getAttribute('aria-expanded'), 'false');
    };
    const open = async () => {
      await page.goto(url.href, { waitUntil:'domcontentloaded' });
      await page.locator('#showcase-vehicle').waitFor({ state:'attached' });
      if (mobile) await action(page.locator('.mobile-catalog .filter-toggle'));
      await make.waitFor();
    };
    const submit = async query => {
      await action(form.getByRole('button', { name:'Ver viaturas' }));
      await page.waitForURL(new URL('/viaturas?' + query, url).href);
      await page.locator('.catalog-results[aria-busy=false]').waitFor();
      assert.match(await page.locator('h1').innerText(), query.includes('modelo=A3') ? /Audi A3/ : /Audi/);
    };
    await open();
    if (mobile) {
      const dialog = page.locator('dialog[aria-labelledby="mobile-vehicle-filters"]');
      const trigger = page.locator('.mobile-catalog button');
      const waitForOpen = async () => {
        await page.waitForFunction(() => {
          const panel = document.querySelector('dialog[open]');
          return panel && Math.abs(panel.getBoundingClientRect().bottom - innerHeight) < 1;
        });
        assert.equal(await page.evaluate(() => document.activeElement?.id), 'mobile-vehicle-filters');
      };
      const closed = async () => {
        await dialog.waitFor({ state: 'hidden' });
        assert.ok(await trigger.evaluate(btn => document.activeElement === btn));
        assert.equal(await page.evaluate(() => scrollY), 0);
      };
      await waitForOpen();
      assert.ok(await budget.evaluate(el => {
        const { backgroundColor, color } = getComputedStyle(el);
        const luminance = value => value.match(/[0-9]+/g).slice(0, 3).map(Number)
          .map(c => c <= 10 ? c / 3294.6 : ((c / 255 + .055) / 1.055) ** 2.4)
          .reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
        const [low, high] = [color, backgroundColor].map(luminance).sort((a, b) => a - b);
        return (high + .05) / (low + .05) >= 4.5;
      }), 'The sheet fields must remain readable in both themes');
      const session = await context.newCDPSession(page);
      const pull = async (target, dy) => {
        const box = await target.boundingBox();
        const touch = (type, fraction) => session.send('Input.dispatchTouchEvent', {
          type, touchPoints: fraction == null ? [] : [{ x: width / 2, y: box.y + 16 + dy * fraction }],
        });
        await touch('touchStart', 0);
        for (let i = 1; i <= 8; i++) await touch('touchMove', i / 8);
        await touch('touchEnd');
      };
      await pull(dialog, 18);
      await waitForOpen();
      await pull(make, 122);
      await closed();
      await trigger.tap();
      await waitForOpen();
      await make.tap();
      await cars.waitFor();
      await page.touchscreen.tap(22, 14);
      await closed();
      await trigger.tap();
      await waitForOpen();
      await page.keyboard.press('Escape');
      await closed();
      await trigger.tap();
      await waitForOpen();
      await dialog.getByRole('button', { name: 'Fechar filtros' }).tap();
      await closed();
      await trigger.tap();
      await waitForOpen();
    }
    // Capture the rendered list, including its outro before Svelte detaches it.
    await page.waitForTimeout(480);
    const transition = async key => {
      await make.evaluate(el => {
        window.samples = [];
        const actions = [...el.closest('form').querySelectorAll('.actions :is(button,a)')];
        const positions = () => [scrollY, ...actions.flatMap(n => {
          const r = n.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height];
        })];
        const closed = positions();
        window.moved = false;
        const read = () => {
          const list = document.getElementById(el.id + '-list');
          if (positions().some((v, i) => Math.abs(v - closed[i]) > 0.5)) window.moved = true;
          window.samples.push(list ? Number(getComputedStyle(list).opacity) : 0);
          window.frame = requestAnimationFrame(read);
        };
        read();
      });
      await make.press(key);
      await page.waitForTimeout(360);
      const samples = await page.evaluate(() => {
        cancelAnimationFrame(window.frame);
        return window.samples;
      });
      assert.equal(await page.evaluate(() => window.moved), false, 'As ações da pesquisa devem ficar fixas');
      assert.equal(samples.some(v => v > 0 && v < 1), width !== 320);
    };
    await transition('Enter');
    await cars.waitFor();
    assert.ok(await cars.evaluate(el => {
      const area = el.getBoundingClientRect();
      return area.bottom <= innerHeight && area.top > 0 && el.scrollWidth <= el.clientWidth;
    }));
    const checkOverlay = async (field, list) => {
      const trigger = await field.boundingBox();
      const bounds = await list.boundingBox();
      assert.ok(Math.abs(bounds.y - trigger.y - trigger.height - (mobile ? 8 : 7)) < 1);
      assert.ok(Math.abs(bounds.x - trigger.x) < 1);
      assert.ok(await list.evaluate(panel => {
        const area = panel.getBoundingClientRect();
        const actions = panel.closest('form').querySelector('.actions');
        const row = actions.getBoundingClientRect();
        const y = Math.max(row.top, area.top) + 10;
        if (y >= area.bottom) return true;
        return panel.contains(document.elementFromPoint(area.x + 30, y));
      }));
    };
    await checkOverlay(make, cars);
    await make.press('End');
    assert.ok(await cars.evaluate(el => el.scrollTop > 0));
    await transition('Escape');
    await cars.waitFor({ state:'detached' });
    assert.ok(await make.evaluate(el => el === document.activeElement));
    if (!mobile) assert.ok(await form.locator('.deals').evaluate(el => getComputedStyle(el).pointerEvents !== 'none'));
    await pick(make, cars, /^Audi\s+Todos os modelos$/);
    await submit('marca=Audi');

    await open();
    await pick(make, cars, 'Audi A3');
    await pick(budget, prices, /Até\s+12\s*500\s*€/);
    await pick(make, cars, 'Todas as marcas');
    assert.equal(await form.locator('input[name=q]').inputValue(), '');
    assert.equal(await form.locator('input[name=preco_max]').inputValue(), '12500');
    await pick(budget, prices, 'Sem limite');
    assert.equal(await form.locator('input[name=preco_max]').inputValue(), '');
    await pick(make, cars, 'Audi A3');
    await submit('marca=Audi&modelo=A3');

    await open();
    await action(make);
    await action(budget);
    await cars.waitFor({ state:'detached' });
    await prices.waitFor();
    assert.equal(await budget.getAttribute('aria-expanded'), 'true');
    await page.waitForTimeout(300);
    await checkOverlay(budget, prices);
    await action(prices.getByRole('option', { name:/Até\s+12\s*500\s*€/ }));
    await prices.waitFor({ state:'detached' });
    await pick(make, cars, 'Audi A3');
    await submit('marca=Audi&modelo=A3&preco_max=12500');
    assert.deepEqual(errors, []);
    console.log('PASS hero search', width);
    await context.close();
  }
} finally {
  await browser.close();
}
