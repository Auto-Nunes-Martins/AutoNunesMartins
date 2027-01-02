// Actual edit page and components; requests and saved vehicles are isolated fixtures.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, realpath } from 'node:fs/promises';
import { createServer as httpServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium, webkit } from '@playwright/test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
const id = 'c000000000000000000000001';
const photo = `${id}/00000000-0000-4000-8000-000000000002.webp`;
const image =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><rect width="400" height="240" fill="gray"/></svg>',
  );
function fixture(query = '') {
  const empty = query.includes('empty'),
    blocked = query.includes('blocked');
  return {
    hasFullCustomerList: !query.includes('normal'),
    customers: [
      ...(query.includes('normal')
        ? Array.from({ length: 5 }, (_, i) => ({
            id: 'alternative-' + i,
            name: ['André', 'Diogo'][i] ?? 'Outro comprador ' + (i + 1),
            nif: '',
            phone: '',
            _count: { sales: 0 },
          }))
        : []),
      {
        id: 'customer-1',
        name: 'Cliente teste',
        nif: '123456789',
        phone: '910000000',
        _count: { sales: 0 },
      },
    ],
    vehicle: {
      id,
      brand: 'BMW',
      model: 'One',
      year: 2020,
      fuel: 'DIESEL',
      mileage: 10000,
      vin: 'WBA12345678912345',
      licensePlate: 'AA-00-AA',
      purchasePrice: '10000',
      salePrice: '19000',
      status: blocked ? 'DOCS_PENDING' : 'AVAILABLE',
      acquisitionDate: '2026-01-01',
      description: blocked ? '  ' : 'Notas internas',
      pendingDocFlags: {
        financing: false,
        imt: false,
        registration: false,
        docs: query.includes('pending'),
      },
      sale: null,
      soldDate: null,
      updatedAt: '2026-10-28T00:00:00.000Z',
      photos: empty ? [] : [photo],
      webPublished: query.includes('detail'),
      publicSlug: query.includes('detail') ? 'vehicle-aaaaaaaaaaaa' : null,
      publicPrice: null,
      publicDescription: 'Descrição pública confirmada.',
      publicTransmission: null,
      publicSpecifications: null,
      expenses: [
        {
          id: 'expense-1',
          category: 'REPAIR',
          description: 'Reparação confirmada',
          amount: '120.00',
          date: '2026-10-20',
        },
      ],
      expensesTotal: '120.00',
      figures: {
        margin: '9000.00',
        vatAmount: '1682.93',
        commission: '0.00',
        realProfit: '7197.07',
      },
    },
    homepageHighlight: 'none',
    signedPhotos: empty ? [] : [{ path: photo, url: image }],
  };
}
const fixtureStates = new Map();
test('receipt guidance is available on hover, keyboard focus and touch without moving the panel', async () => {
  for (const width of [1366, 360]) {
    const mobile = width === 360;
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      const panel = page.locator('.receipts-panel');
      const button = panel.getByRole('button', { name: 'Como funcionam os recebimentos' });
      const tip = panel.getByRole('tooltip');
      await page.evaluate(() => document.fonts.ready);
      // Wait for the entrance to finish before measuring movement caused by the tooltip.
      await panel.evaluate(async (el) => {
        for (let node = el; node; node = node.parentElement) {
          const finite = node
            .getAnimations()
            .filter((a) => a.effect.getTiming().iterations !== Infinity);
          await Promise.allSettled(finite.map((a) => a.finished));
        }
      });
      await button.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForFunction(
        () => document.querySelector('.documents.draft').style.getPropertyValue('--fold') === '1',
      );
      assert.equal(await tip.isVisible(), false);
      assert.equal(
        await panel
          .locator('.opening')
          .getByText(/Adicione um sinal/)
          .count(),
        0,
      );
      const before = await panel.boundingBox();
      const info = await button.boundingBox();
      assert.equal(await button.evaluate((el) => getComputedStyle(el).borderRadius), '50%');
      assert.ok(before.x + before.width - info.x - info.width < 18);
      if (mobile) await button.tap();
      else await page.mouse.move(info.x + info.width / 2, info.y + info.height / 2);
      await tip.waitFor();
      await tip.evaluate((el) => Promise.allSettled(el.getAnimations().map((a) => a.finished)));
      assert.match(await tip.innerText(), /financiamento previsto/);
      assert.match(
        await tip.locator('.tip-note').innerText(),
        /Pode registar o restante depois da venda/,
      );
      assert.equal(await tip.locator('.tip-note svg').count(), 1);
      const after = await panel.boundingBox();
      assert.equal(after.height, before.height);
      assert.equal(after.width, before.width);
      assert.ok(Math.abs(after.y - before.y) < 1, JSON.stringify({ before, after }));
      const box = await tip.boundingBox();
      assert.ok(
        box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 800,
        JSON.stringify(box),
      );
      if (process.env.SALE_PREVIEW_DIR) {
        await page.screenshot({
          path: path.join(process.env.SALE_PREVIEW_DIR, 'ajuda-recebimentos-' + width + '.png'),
        });
      }
      if (mobile) await button.tap();
      else {
        await page.mouse.move(1, 1);
        await tip.waitFor({ state: 'hidden' });
        await page.keyboard.press('Tab');
        await button.focus();
        await tip.waitFor();
        await page.keyboard.press('Escape');
      }
      await tip.waitFor({ state: 'hidden' });
    } finally {
      await page.close();
    }
  }
});

test('receipt editor keeps accept and cancel together and restores its preview and focus', async () => {
  for (const width of [1280, 360]) {
    const mobile = width === 360;
    const page = await browser.newPage({
      viewport: { width, height: 960 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: mobile ? 'reduce' : 'no-preference',
    });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      const add = page.getByRole('button', { name: 'Adicionar recebimento', exact: true });
      const editor = page.locator('.receipt-editor:not(:disabled)');
      const cancel = editor.getByRole('button', { name: 'Cancelar', exact: true });
      const accept = editor.getByRole('button', { name: 'Adicionar à venda', exact: true });
      const finance = page.locator('.opening .actions button[aria-expanded]');
      for (const theme of ['dark', 'light']) {
        await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
        await alignField(add, 260);
        const stop =
          width === 1280 &&
          theme === 'dark' &&
          process.env.SALE_SELECT_RECORD_DIR &&
          (await recordControl(page, { x: 0, y: 0, width, height: 960 }, 'cancelamento.json'));
        if (stop) await page.waitForTimeout(500);
        if (mobile) await add.tap();
        else {
          await add.focus();
          await add.press('Enter');
        }
        const input = editor.getByRole('textbox', { name: /^Montante/ });
        await input.pressSequentially('350,50', { delay: stop ? 130 : 15 });
        await cancel.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        const [a, b, fields] = await Promise.all([
          accept.boundingBox(),
          cancel.boundingBox(),
          editor.locator('.fields').boundingBox(),
        ]);
        assert.ok(
          Math.abs(a.y - b.y) < 1 && b.x - a.x - a.width >= 4 && b.x - a.x - a.width <= 12,
          JSON.stringify({ a, b }),
        );
        assert.ok(
          Math.abs(b.x + b.width - fields.x - fields.width) < 1,
          'Cancel aligns with the right edge of the inputs',
        );
        if (!mobile) {
          for (const button of [cancel, finance]) {
            await alignField(button, 370);
            await page.waitForTimeout(380);
            const box = await button.boundingBox();
            await page.mouse.move(1, 1);
            await page.waitForTimeout(180);
            const surface = () =>
              button.evaluate((el) => [
                getComputedStyle(el).backgroundColor,
                getComputedStyle(el).borderTopColor,
                getComputedStyle(el.querySelector('svg')).color === getComputedStyle(el).color,
              ]);
            const resting = await surface();
            await page.mouse.move(box.x + 14, box.y + box.height / 2);
            await page.waitForTimeout(180);
            const overIcon = await surface();
            await page.mouse.move(box.x + box.width - 10, box.y + box.height / 2);
            assert.deepEqual(await surface(), overIcon);
            assert.notEqual(overIcon[0], resting[0]);
            assert.equal(overIcon[2], true);
          }
          await accept.focus();
          await accept.press('Tab');
          assert.ok(await cancel.evaluate((el) => el.matches(':focus-visible')));
        }
        if (process.env.SALE_RECEIPTS_PREVIEW_DIR)
          await editor.screenshot({
            path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, `editor-${width}-${theme}.png`),
          });
        if (stop) await page.waitForTimeout(600);
        if (mobile) await cancel.tap();
        else await cancel.click();
        assert.ok(await add.evaluate((el) => document.activeElement === el));
        const ids = await add.evaluate((el) => new FormData(el.form).getAll('paymentId'));
        assert.deepEqual(ids, []);
        if (stop) {
          await page.waitForTimeout(850);
          await stop();
        }
        if (mobile) await finance.tap();
        else await finance.click();
        await page.getByLabel('Total a cargo da financeira').fill('1000');
        await page.getByRole('button', { name: 'Retirar financiamento' }).click();
        assert.equal(
          await finance.evaluate((el) => new FormData(el.form).get('financeExpected')),
          null,
        );
      }
    } finally {
      await page.close();
    }
  }
});
test('opening receipts show the outstanding balance and submit only additional payments', async () => {
  const data = fixture();
  data.suggestedCustomerId = data.customers[0].id;
  data.vehicle.description = '';
  data.vehicle.salePrice = '20000';
  data.vehicle.reservation = {
    id: '93b1aabc-1122-4398-a242-37f78e03d67f',
    deposit: '1000.00',
    customer: data.customers[0],
  };
  fixtureStates.set('receipts', data);
  for (const width of [1280, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: 980 },
      reducedMotion: width === 360 ? 'reduce' : 'no-preference',
      extraHTTPHeaders: { 'x-review-case': 'receipts' },
    });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      const field = (name) => page.locator('[name="' + name + '"]');
      const settlement = page.locator('.settlement');
      const balance = () =>
        settlement
          .locator('.settlement-total')
          .textContent()
          .then((s) => s.replace(/\s/g, ''));
      assert.equal(await balance(), '19000,00€');
      await page.getByRole('checkbox', { name: /Cliente entrega carro/ }).check();
      await page.getByRole('radio', { name: 'Abate / desmanche' }).click();
      await page.getByRole('combobox', { name: 'Marca', exact: true }).fill('Ford');
      await page.getByRole('option', { name: 'Ford', exact: true }).click();
      await field('tradeIn.model').fill('Fiesta');
      await field('tradeIn.year').fill('2015');
      await field('tradeIn.fuel').selectOption('DIESEL');
      await field('tradeIn.mileage').fill('85000');
      await field('tradeIn.allowanceValue').fill('4000');
      assert.equal(await balance(), '15000,00€');
      assert.equal(await settlement.locator('.settlement-split').count(), 0);
      const capture = async (state) => {
        if (!process.env.SALE_RECEIPTS_PREVIEW_DIR) return;
        await page.locator('.sale-sheet').scrollIntoViewIfNeeded();
        await page.waitForTimeout(750);
        await page
          .locator('.sale-sheet')
          .screenshot({
            path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, `saldo-${state}-${width}.png`),
          });
      };
      await capture('recolhido');
      await page.getByRole('button', { name: 'Adicionar financiamento' }).click();
      await field('financeExpected').fill('12000');
      assert.equal(await balance(), '15000,00€');
      assert.deepEqual(
        await settlement
          .locator('.settlement-split dd')
          .allTextContents()
          .then((xs) => xs.map((s) => s.replace(/\s/g, ''))),
        ['3000,00€', '12000,00€'],
      );
      await capture('expandido');
      await page.getByRole('button', { name: 'Adicionar recebimento' }).click();
      const receipt = page.locator('.receipt-editor:not(:disabled)');
      const amount = receipt.getByRole('textbox', { name: /^Montante/ });
      const meter = page.locator('.receipts-panel .meter');
      await amount.pressSequentially('2999999999');
      assert.equal(await balance(), 'Revervalores');
      assert.ok(await meter.evaluate((el) => el.classList.contains('invalid')));
      for (let i = 0; i < 6; i++) await amount.press('Backspace');
      assert.equal(await balance(), '12001,00€');
      assert.equal(
        await page
          .locator('.receipts-panel [role="alert"], .editor-footer .warning, .settlement-error')
          .count(),
        0,
      );
      assert.ok(
        await meter.evaluate(
          (el) =>
            !el.classList.contains('invalid') && parseFloat(el.firstElementChild.style.width) < 100,
        ),
      );
      await receipt.getByRole('textbox', { name: /^Montante/ }).fill('3000,01');
      assert.equal(await balance(), 'Revervalores');
      await receipt.getByRole('textbox', { name: /^Montante/ }).fill('2999,99');
      await receipt.locator('select[name$=".method"]').selectOption('CARD');
      assert.equal(await balance(), '12000,01€');
      await receipt.getByRole('button', { name: 'Adicionar à venda' }).click();
      const addPayment = page.getByRole('button', { name: 'Adicionar recebimento', exact: true });
      await addPayment.click();
      await receipt.getByRole('button', { name: 'Cancelar', exact: true }).click();
      assert.equal(await balance(), '12000,01€');
      await addPayment.click();
      await receipt.getByRole('textbox', { name: /^Montante/ }).fill('0,01');
      assert.equal(await balance(), '12000,00€');
      await receipt.getByRole('textbox', { name: /^Montante/ }).press('Escape');
      assert.equal(await balance(), '12000,01€');
      assert.ok(await addPayment.evaluate((el) => document.activeElement === el));
      await field('salePrice').fill('');
      assert.equal(await balance(), 'Porapurar');
      await field('salePrice').fill('20000');
      let payload;
      await page.route('**/?/submit', async (route) => {
        payload = await new Response(route.request().postDataBuffer(), {
          headers: { 'content-type': route.request().headers()['content-type'] },
        }).formData();
        await route.fulfill({ json: { type: 'success', data: { id: 'sale-test' } } });
      });
      const sent = page.waitForResponse((r) => r.url().endsWith('?/submit'));
      await page.getByRole('button', { name: 'Registar venda', exact: true }).click();
      await sent;
      assert.equal(payload.get('financeExpected'), '12000');
      assert.equal(payload.get('reservationId'), data.vehicle.reservation.id);
      assert.equal(payload.getAll('paymentId').length, 1);
      assert.equal(payload.get('payments.' + payload.get('paymentId') + '.amount'), '2999.99');
      assert.equal(payload.get('reviewReceipts'), 'true');
    } finally {
      await page.close();
    }
  }
});
test('opening payment shortcuts respect each payer, edits, cancellation and full settlement', async () => {
  const data = fixture();
  data.suggestedCustomerId = data.customers[0].id;
  data.vehicle.description = '';
  data.vehicle.salePrice = '20000';
  data.vehicle.reservation = {
    id: '93b1aabc-1122-4398-a242-37f78e03d67f',
    deposit: '999.99',
    customer: data.customers[0],
  };
  fixtureStates.set('split-receipts', data);
  for (const width of [1280, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: width === 360 ? 'reduce' : 'no-preference',
      extraHTTPHeaders: { 'x-review-case': 'split-receipts' },
    });
    page.setDefaultTimeout(12000);
    try {
      await page.goto(origin, { timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      const panel = page.locator('.receipts-panel');
      const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
      const editor = panel.locator('.receipt-editor:not(:disabled)');
      const amount = editor.locator('input[name$=".amount"]');
      const due = () =>
        panel
          .locator('.due strong')
          .innerText()
          .then((s) => s.replace(/\s/g, ''));
      const capture = async (stage) => {
        const layout = await panel.evaluate((el) => {
          const totals = el.querySelector('.totals').getBoundingClientRect();
          const [total, paid, due] = [...el.querySelectorAll('.totals > div')].map((node) =>
            node.getBoundingClientRect(),
          );
          return {
            left: el.getBoundingClientRect().left,
            right: el.getBoundingClientRect().right,
            overflow: el.scrollWidth - el.clientWidth,
            paidGap: paid.left - total.right,
            end: totals.right - due.right,
            dueBelow: due.top >= total.bottom,
          };
        });
        if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
          await page.waitForTimeout(450);
          await panel.screenshot({
            path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, stage + '-' + width + '.png'),
          });
        }
        assert.ok(
          layout.left >= 0 && layout.right <= width && layout.overflow <= 1,
          JSON.stringify(layout),
        );
        assert.ok(Math.abs(layout.end) < 1, JSON.stringify(layout));
        assert.equal(layout.dueBelow, width === 360);
        if (width > 360) assert.ok(Math.abs(layout.paidGap - 20) < 1, JSON.stringify(layout));
      };
      await capture('initial');
      await button('Adicionar financiamento').click();
      await panel.locator('[name="financeExpected"]').fill('12000');
      assert.equal(await button('Registar pagamento').count(), 0);
      await button('Adicionar recebimento').click();
      assert.ok(await amount.evaluate((el) => el === document.activeElement));
      const useBalance = button(/^Aplicar saldo do cliente/);
      await useBalance.hover();
      assert.equal(
        await useBalance.evaluate((el) => getComputedStyle(el).textDecorationLine),
        'none',
      );
      await useBalance.click();
      await button(/^Saldo aplicado do cliente/).waitFor();
      assert.equal((await amount.inputValue()).replace(/\s/g, ''), '7000,01');
      assert.equal(await due(), '12000,00€');
      await editor.locator('select[name$=".method"]').selectOption('CARD');
      assert.equal(await button('Registar venda').count(), 0);
      await capture('customer');
      await button('Adicionar à venda').click();
      const edit = button(/^Editar recebimento de/);
      const firstId = await edit.getAttribute('data-edit');
      await edit.click();
      await amount.fill('50');
      await amount.press('Escape');
      assert.equal(await due(), '12000,00€');
      await edit.click();
      await editor.locator('select[name$=".method"]').selectOption('CASH');
      await button('Guardar alterações').click();
      assert.equal(await edit.getAttribute('data-edit'), firstId);
      assert.match(await panel.locator('.posted').innerText(), /Numerário/);
      await button('Adicionar recebimento').click();
      assert.equal(await editor.locator('select[name$=".payer"]').inputValue(), 'LENDER');
      await button(/^Aplicar saldo da financeira/).click();
      await editor.locator('select[name$=".method"]').selectOption('TRANSFER');
      await button('Adicionar à venda').click();
      await capture('settled');
      assert.equal(await due(), '0,00€');
      assert.equal(await button('Adicionar recebimento').count(), 0);
      assert.equal(await button('Registar venda').count(), 1);
      const fields = await panel.evaluate((el) => {
        const form = new FormData(el.closest('form'));
        return form
          .getAll('paymentId')
          .map((id) =>
            ['amount', 'payer', 'method'].map((key) => form.get('payments.' + id + '.' + key)),
          );
      });
      assert.deepEqual(fields, [
        ['7000.01', 'CUSTOMER', 'CASH'],
        ['12000.00', 'LENDER', 'TRANSFER'],
      ]);
      await button(/^Remover recebimento de/)
        .last()
        .click();
      assert.equal(await due(), '12000,00€');
    } finally {
      await page.close();
    }
  }
});
test('new receipt expands and collapses over multiple frames without jumping the panel', async () => {
  for (const width of [1366, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: 'no-preference',
    });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      const add = page.getByRole('button', { name: 'Adicionar recebimento', exact: true });
      const cancel = page.locator('.receipt-editor:not(:disabled) .cancel');
      const sample = (button) =>
        button.evaluate(async (trigger) => {
          const panel = document.querySelector('.receipts-panel');
          const read = () => ({
            time: performance.now(),
            panel: panel.offsetHeight,
            editor: panel.querySelector('.receipt-editor')?.offsetHeight ?? 0,
            duration: panel.querySelector('.receipt-editor')?.getAnimations()[0]?.effect.getTiming()
              .duration,
          });
          const frames = [read()];
          trigger.click();
          do {
            await new Promise(requestAnimationFrame);
            frames.push(read());
          } while (performance.now() - frames[0].time < 680);
          return frames;
        });
      const opening = await sample(add);
      const closing = await sample(cancel);
      for (const [direction, frames] of [
        ['open', opening],
        ['close', closing],
      ]) {
        const heights = frames.map((f) => f.editor);
        const travel = Math.abs(frames.at(-1).panel - frames[0].panel);
        assert.ok(travel > 100);
        assert.ok(
          frames.some((f) => f.duration === 240),
          'matches the CRM receipt editor duration',
        );
        assert.ok(new Set(heights).size >= 6, JSON.stringify({ width, direction, heights }));
        for (let i = 1; i < frames.length; i++) {
          const elapsed = frames[i].time - frames[i - 1].time;
          const movement = Math.abs(frames[i].panel - frames[i - 1].panel);
          assert.ok(
            movement <= 5 + (travel * (elapsed + 7)) / 155,
            JSON.stringify({ width, direction, movement, elapsed, travel }),
          );
        }
      }
      assert.equal(closing.at(-1).editor, 0);
      assert.equal(closing.at(-1).panel, opening[0].panel);

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await add.press('Enter');
      const reduced = await page.locator('.receipt-editor').evaluate((el) => ({
        height: el.offsetHeight,
        moving: el.getAnimations().some((animation) => animation.effect.getTiming().duration > 0),
      }));
      assert.equal(reduced.moving, false);
      assert.equal(reduced.height, opening.at(-1).editor);
      await cancel.press('Enter');
      await page.locator('.receipt-editor').waitFor({ state: 'detached' });
      assert.ok(await add.evaluate((el) => document.activeElement === el));
    } finally {
      await page.close();
    }
  }
});

test('receipt disclosure keeps controls visible and returns focus on cancellation', async () => {
  for (const [width, height] of [
    [1366, 800],
    [390, 844],
    [360, 800],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: 'no-preference',
    });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      const add = page.getByRole('button', { name: 'Adicionar recebimento', exact: true });
      const editor = page.locator('.receipt-editor:not(:disabled)');
      await alignField(add, height - 108);
      await add.press('Enter');
      await page.waitForTimeout(720);
      const start = await editor.boundingBox();
      const input = await editor.locator('[name$=".amount"]').boundingBox();
      const end = height - (width < 768 ? 78 : 20);
      const finance = await page
        .getByRole('button', { name: 'Adicionar financiamento', exact: true })
        .boundingBox();
      assert.ok(
        finance.y >= 0 && finance.y + finance.height <= end,
        JSON.stringify({ width, start, finance, end }),
      );
      assert.ok(
        input.y >= 0 && input.y + input.height <= end,
        JSON.stringify({ width, start, input }),
      );
      if (start.height < end - 32)
        assert.ok(
          start.y >= 0 && start.y + start.height <= end,
          JSON.stringify({ width, start, end }),
        );
      await editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await page.waitForTimeout(640);
      const back = await add.boundingBox();
      assert.ok(back.y >= 0 && back.y + back.height <= height, JSON.stringify({ width, back }));
      assert.ok(await add.evaluate((el) => document.activeElement === el));
      assert.equal(await page.locator('.receipt-editor').count(), 0);
    } finally {
      await page.close();
    }
  }
});

test('draft summary keeps the estimate readable and only highlights a result with a buyer and known balance', async () => {
  const data = fixture('normal');
  data.vehicle.salePrice = data.vehicle.purchasePrice;
  data.vehicle.description =
    'Verificar a entrega da segunda chave e do livro de revisões. Confirmar a data da última manutenção e os acessórios que acompanham a viatura antes de concluir a venda.';
  fixtureStates.set('draft-summary', data);
  for (const width of [1680, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: 1100 },
      extraHTTPHeaders: { 'x-review-case': 'draft-summary' },
    });
    try {
      await page.route('**/vender/oportunidades?*', (route) =>
        route.fulfill({ json: { items: [] } }),
      );
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      await page.evaluate(() => document.fonts.ready);
      const sheet = page.locator('.sale-sheet');
      const loss = sheet.locator('.sale-result.loss');
      const amount = sheet.locator('.result-total strong');
      const balance = sheet.locator('.settlement-total');
      const fontSize = (el) => parseFloat(getComputedStyle(el).fontSize);
      const negative = await amount.innerText();
      assert.match(negative, /-.*120,00/);
      assert.equal(await loss.count(), 0);
      const amountFont = await balance.evaluate(fontSize);
      const trade = page.getByRole('checkbox', { name: /Cliente entrega carro/ });
      await trade.evaluate((el) => el.click());
      await page.locator('.trade-fields').waitFor();
      assert.equal(await balance.innerText(), 'Por apurar');
      assert.ok((await balance.evaluate(fontSize)) < amountFont);
      const help = page.locator('.trade-in legend button');
      await help.evaluate((el) =>
        Promise.allSettled(
          el
            .closest('.trade-fields')
            .getAnimations()
            .map((a) => a.finished),
        ),
      );
      const distance = await help.evaluate((el) => {
        const title = el.previousElementSibling.getBoundingClientRect();
        return el.querySelector('svg').getBoundingClientRect().left - title.right;
      });
      assert.ok(distance >= 0 && distance <= 14, JSON.stringify({ width, distance }));
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      // In one column the tray stays compact even at the start of the form.
      await page.waitForFunction(
        (fold) =>
          document.querySelector('.documents.draft').style.getPropertyValue('--fold') === fold,
        width < 1024 ? '1' : '0',
      );
      if (process.env.SALE_PREVIEW_DIR) {
        await page.screenshot({
          path: path.join(process.env.SALE_PREVIEW_DIR, 'venda-inicial-' + width + '.png'),
        });
        await sheet.screenshot({
          path: path.join(process.env.SALE_PREVIEW_DIR, 'estimativa-' + width + '.png'),
        });
      }
      await page.getByRole('button', { name: /Cliente teste/ }).click();
      await sheet.locator('.buyer-identification').waitFor();
      assert.equal(await loss.count(), 0);
      const allowance = page.locator('[name="tradeIn.allowanceValue"]');
      await allowance.fill('1500');
      await loss.waitFor();
      assert.equal(await amount.innerText(), negative);
      assert.equal(await balance.evaluate(fontSize), amountFont);
      await allowance.fill('');
      assert.equal(await loss.count(), 0);
      assert.equal(await amount.innerText(), negative);
    } finally {
      await page.close();
    }
  }
});

test('trade-in summary opens, reverses and closes without displacing the buyer', async () => {
  const data = fixture();
  data.suggestedCustomerId = data.customers[0].id;
  data.vehicle.description = '';
  fixtureStates.set('trade-summary', data);
  for (const width of [1366, 360]) {
    const reduced = width === 360;
    const page = await browser.newPage({
      viewport: { width, height: 780 },
      reducedMotion: reduced ? 'reduce' : 'no-preference',
      extraHTTPHeaders: { 'x-review-case': 'trade-summary' },
    });
    try {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      const sheet = page.locator('.sale-sheet');
      await sheet.locator('.buyer-identification').waitFor();
      await page.evaluate(() => document.fonts.ready);
      const trade = page.getByRole('checkbox', { name: /Cliente entrega carro/ });
      await trade.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      const toggle = (reverse = false) =>
        trade.evaluate(async (control, reverse) => {
          const sheet = document.querySelector('.sale-sheet');
          const row = sheet.querySelector('.trade-slot');
          const measure = () => {
            const top = sheet.getBoundingClientRect().top;
            const rect = (selector) => sheet.querySelector(selector).getBoundingClientRect();
            return {
              h: row.getBoundingClientRect().height,
              buyer: rect('.buyer-name').top - top,
              balance: rect('.settlement').top - top,
              prices: rect('.deal-overview').top - top,
              card: control.offsetHeight,
              opacity: Number(getComputedStyle(row.querySelector('dl')).opacity),
              prompt: document.querySelector('.trade-prompt').getBoundingClientRect().height,
              promptOpacity: Number(
                getComputedStyle(document.querySelector('.trade-prompt')).opacity,
              ),
              arrow: new DOMMatrixReadOnly(
                getComputedStyle(document.querySelector('.trade-intro .panel-icon svg')).transform,
              ).b,
              labels: [...document.querySelectorAll('.trade-status > span')].map((el) =>
                Number(getComputedStyle(el).opacity),
              ),
              fieldsOpacity: Number(
                getComputedStyle(document.querySelector('.trade-fields') ?? sheet).opacity,
              ),
            };
          };
          const frames = [measure()];
          control.click();
          let reversed = false;
          const start = performance.now();
          do {
            await new Promise(requestAnimationFrame);
            frames.push(measure());
            if (reverse && !reversed && frames.at(-1).h > 10) {
              control.click();
              reversed = true;
            }
          } while (
            performance.now() - start < 1200 &&
            (frames.length < 4 || document.querySelector('.trade-fields')?.getAnimations().length)
          );
          return frames;
        }, reverse);
      const check = (frames, sign) => {
        const start = frames[0];
        const end = frames.at(-1);
        assert.ok(sign * (end.h - start.h) > 18, JSON.stringify({ width, start, end }));
        assert.ok(sign * (start.card - end.card) > 30);
        if (!reduced) {
          assert.ok(frames.some((f) => f.opacity > 0 && f.opacity < 1));
          assert.ok(new Set(frames.map((f) => f.prompt)).size > 3);
          assert.ok(frames.every((f) => f.fieldsOpacity === 1));
          assert.ok(frames.some((f) => f.arrow > 0.85));
          assert.ok(frames.every((f) => f.labels[0] * f.labels[1] === 0));
          assert.ok(
            frames.every(
              (f) => f.promptOpacity === 0 || f.prompt === Math.max(start.prompt, end.prompt),
            ),
          );
        }
        const heights = new Set(frames.map((f) => f.h));
        assert.ok(reduced ? heights.size === 2 : heights.size > 4, JSON.stringify(frames));
        for (const [i, f] of frames.entries()) {
          assert.ok(Math.abs(f.buyer - start.buyer) < 1);
          assert.ok(Math.abs(f.balance - start.balance) < 1);
          assert.ok(Math.abs(f.prices - start.prices - (f.h - start.h)) < 1);
          if (i) assert.ok(sign * (f.h - frames[i - 1].h) >= -0.1);
        }
      };
      if (!reduced) {
        const interrupted = await toggle(true);
        assert.equal(interrupted.at(-1).h, 0);
        await page.locator('.trade-fields').waitFor({ state: 'detached' });
      }
      check(await toggle(), 1);
      const panels = await page.evaluate(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        return {
          heights: ['customer', 'terms', 'trade', 'receipts'].map(
            (name) => box('.' + name + '-panel .panel-header').height,
          ),
          gap: box('.receipts-panel').top - box('.trade-panel').bottom,
          otherGap: box('.trade-panel').top - box('.terms-panel').bottom,
        };
      });
      assert.equal(new Set(panels.heights).size, 1, JSON.stringify(panels));
      assert.ok(
        panels.gap >= 12 && Math.abs(panels.gap - panels.otherGap) < 1,
        JSON.stringify(panels),
      );
      assert.equal(await sheet.locator('.settlement-total').innerText(), 'Por apurar');
      const changes = await page.locator('.trade-choice').evaluate(async (picker) => {
        const status = document.querySelector('.trade-destinations');
        const [stock, scrap] = picker.querySelectorAll('button');
        const samples = [];
        for (const target of [scrap, stock]) {
          target.click();
          do {
            await new Promise(requestAnimationFrame);
            samples.push({
              width: status.offsetWidth,
              height: status.closest('.panel-header').offsetHeight,
              labels: [...status.children].map((el) => Number(getComputedStyle(el).opacity)),
            });
          } while (status.getAnimations({ subtree: true }).length);
        }
        return samples;
      });
      assert.equal(new Set(changes.map((f) => f.width)).size, 1);
      assert.equal(new Set(changes.map((f) => f.height)).size, 1);
      assert.ok(changes.every((f) => f.labels[0] * f.labels[1] === 0));
      assert.equal(
        changes.some((f) => f.labels[1] > 0 && f.labels[1] < 1),
        !reduced,
      );
      assert.deepEqual(changes.at(-1).labels, [1, 0]);
      const model = page.locator('[name="tradeIn.model"]');
      await model.fill('Modelo de teste com uma designação muito comprida');
      await page.locator('[name="tradeIn.allowanceValue"]').fill('4000');
      const row = sheet.locator('.summary-trade');
      assert.ok(await row.evaluate((el) => el.scrollWidth <= el.clientWidth));
      assert.equal((await row.locator('dd').last().textContent()).replace(/\s/g, ''), '4000,00€');
      await model.fill('Clio');
      if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
        await sheet.evaluate((el) =>
          Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
        );
        await sheet.screenshot({
          path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, 'retoma-resumo-' + width + '.png'),
        });
      }
      const closing = await toggle();
      assert.deepEqual(errors, []);
      assert.equal(await trade.isChecked(), false);
      check(closing, -1);
      assert.equal(
        (await sheet.locator('.settlement-total').textContent()).replace(/\s/g, ''),
        '19000,00€',
      );
      assert.equal(await sheet.locator('.trade-slot').getAttribute('aria-hidden'), 'true');
    } finally {
      await page.close();
    }
  }
});

test('buyer type changes preserve totals and move only the expanded analysis and actions', async () => {
  const sale = fixture();
  sale.vehicle.reservation = {
    id: '93b1aabc-1122-4398-a242-37f78e03d67f',
    deposit: '500',
    customer: sale.customers[0],
  };
  sale.suggestedCustomerId = sale.customers[0].id;
  fixtureStates.set('buyer-costs', sale);
  for (const width of [1366, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      extraHTTPHeaders: { 'x-review-case': 'buyer-costs' },
    });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      await page.evaluate(() => document.fonts.ready);
      const sheet = page.locator('.sale-sheet');
      await sheet.locator('.buyer-identification').waitFor();
      await sheet.evaluate((el) =>
        Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
      );
      const measure = (interrupt = false) =>
        sheet.evaluate(async (el, interrupt) => {
          const buyer = document.querySelectorAll('.buyer-type-field [role="radio"]');
          const old = buyer[0].ariaChecked === 'true' ? 0 : 1;
          const read = () => {
            const top = el.getBoundingClientRect().top;
            const bounds = (selector) => el.querySelector(selector).getBoundingClientRect();
            return {
              time: document.timeline.currentTime,
              header: bounds('.sheet-header').height,
              tint: getComputedStyle(el.querySelector('.sheet-header')).backgroundColor,
              costs: bounds('.charges').height,
              highlight: Number(getComputedStyle(el.querySelector('.buyer-kind')).opacity),
              dealer: el.querySelector('.buyer-kind').classList.contains('merchant'),
              prices: bounds('.sheet-accounts').height,
              result: bounds('.sale-result').top - top,
              actions: bounds('.sale-summary-actions').top - top,
              bottom: el.getBoundingClientRect().height,
            };
          };
          const frames = [read()];
          buyer[1 - old].click();
          await new Promise(requestAnimationFrame);
          const start = performance.now();
          let reversed = false;
          do {
            await new Promise(requestAnimationFrame);
            frames.push(read());
            if (interrupt && !reversed && performance.now() - start > 120) {
              buyer[old].click();
              reversed = true;
            }
          } while (
            performance.now() - start < 1800 &&
            (performance.now() - start < 360 ||
              el.querySelector('.charges').getAnimations({ subtree: true }).length)
          );
          return frames;
        }, interrupt);
      const check = (frames, sign) => {
        assert.equal(
          new Set(frames.map((f) => f.header)).size,
          1,
          'the badge must not reflow the NIF',
        );
        assert.ok(new Set(frames.map((f) => f.tint)).size > 3, 'the header tint changes gradually');
        assert.ok(
          new Set(frames.map((f) => f.highlight)).size > 3,
          'the buyer type highlight fades smoothly',
        );
        assert.equal(frames.at(-1).highlight, 1);
        assert.equal(frames.at(-1).dealer, sign === -1);
        for (const key of ['prices', 'result']) {
          const values = frames.map((f) => f[key]);
          assert.ok(
            Math.max(...values) - Math.min(...values) < 1,
            key + ' should remain stable when changing buyer type at ' + width,
          );
        }
        for (const key of ['costs', 'actions', 'bottom']) {
          const values = frames.map((f) => f[key] * sign);
          const delta = values.at(-1) - values[0];
          const message = JSON.stringify({ key, width, values });
          assert.ok(delta >= 15 && new Set(values).size >= 5, message);
          // Compare movement with elapsed frame time so a busy test machine can skip repaints.
          assert.ok(
            values.slice(1).every((n, i) => {
              const elapsed = frames[i + 1].time - frames[i].time;
              return (
                n >= values[i] - 1 && n - values[i] <= (delta * (elapsed + 16) * 1.6) / 320 + 1
              );
            }),
            message,
          );
        }
      };
      const before = await measure();
      for (const field of ['prices', 'result', 'actions', 'bottom']) {
        assert.ok(
          before.every((f) => Math.abs(f[field] - before[0][field]) < 1),
          field + ' remains stable when analysis is collapsed',
        );
      }
      await measure();
      await sheet.getByRole('button', { name: 'Cálculo do resultado e IVA' }).click();
      await page.waitForTimeout(510);
      const initial = await measure();
      check(initial, -1);
      const preview = async (name) => {
        if (process.env.SALE_PREVIEW_DIR) {
          await sheet.screenshot({
            path: path.join(process.env.SALE_PREVIEW_DIR, name + '-' + width + '.png'),
          });
        }
      };
      await preview('precos-comerciante');
      check(await measure(), 1);
      const cancel = sheet.locator('.cancel-sale');
      await cancel.hover();
      await page.waitForFunction(
        () =>
          parseFloat(getComputedStyle(document.querySelector('.cancel-sale'), '::before').opacity) >
          0.6,
      );
      assert.equal(await cancel.evaluate((el) => getComputedStyle(el).textDecorationLine), 'none');
      await preview('precos-particular');
      const interrupted = await measure(true);
      assert.equal(interrupted.at(-1).prices, interrupted[0].prices);
      assert.ok(interrupted.some((f) => f.costs < interrupted[0].costs - 2));
      const price = page.locator('[name=salePrice]');
      for (const value of ['', '9900', '19000']) {
        await price.fill(value);
        assert.equal(
          await sheet
            .locator('.sheet-accounts')
            .evaluate((el) => el.getBoundingClientRect().height),
          initial[0].prices,
        );
        check(await measure(), -1);
        check(await measure(), 1);
      }
      await page.locator('[name=commissionGross]').fill('123');
      await sheet.locator('.result-details summary').click();
      await page.waitForTimeout(380);
      check(await measure(), -1);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const reduced = await measure();
      assert.equal(reduced.at(-1).costs, reduced[1].costs);
    } finally {
      await page.close();
    }
  }
});

test('buyer type slider follows keyboard selection and respects reduced motion', async () => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, reducedMotion });
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      const group = page.getByRole('radiogroup', { name: 'Tipo de comprador' });
      const fills = await page
        .locator('.terms-panel .sale-choice')
        .evaluateAll((groups) =>
          groups.map((el) => getComputedStyle(el, '::before').backgroundColor),
        );
      const selectedFill = await group.evaluate(
        (el) => getComputedStyle(el, '::before').backgroundColor,
      );
      assert.deepEqual(fills, [selectedFill, selectedFill]);
      assert.notEqual(selectedFill, 'rgba(0, 0, 0, 0)');
      const customer = group.getByRole('radio', { name: 'Particular' });
      await customer.press('ArrowRight');
      const movement = await group.evaluate(async (node) => {
        const marker = () => getComputedStyle(node, '::before');
        const duration = parseFloat(marker().transitionDuration);
        await Promise.allSettled(node.getAnimations({ subtree: true }).map((a) => a.finished));
        return {
          duration,
          position: new DOMMatrixReadOnly(marker().transform).m41,
          width: parseFloat(marker().width),
          focused: document.activeElement?.textContent?.trim(),
        };
      });
      assert.equal(movement.focused, 'Comerciante');
      if (reducedMotion === 'reduce') assert.ok(movement.duration <= 0.001);
      else assert.ok(movement.duration >= 0.25 && movement.duration <= 0.5);
      assert.ok(Math.abs(movement.position - movement.width) < 1);
      assert.equal(await page.locator('.buyer-kind').innerText(), 'Comerciante');
      if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
        await page
          .locator('.sheet-header')
          .screenshot({
            path: path.join(
              process.env.SALE_RECEIPTS_PREVIEW_DIR,
              'comerciante-' + reducedMotion + '.png',
            ),
          });
      }
    } finally {
      await page.close();
    }
  }
});

test('sale attachment button supports keyboard selection and preserves attachments after a rejected upload', async () => {
  for (const width of [1366, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      hasTouch: width === 390,
      reducedMotion: 'reduce',
    });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      await page.evaluate(() => document.fonts.ready);
      const help = page.getByRole('button', { name: 'Formatos e limites dos anexos' });
      const tip = page.getByRole('tooltip');
      const surface = page.locator('.document-surface');
      // Allow the dock's ResizeObserver to account for the final font metrics.
      if (width === 390) {
        const open = page.getByRole('button', { name: 'Anexos', exact: true });
        await open.tap();
        await page.locator('.dock-menu .attach').waitFor();
        assert.equal(await open.getAttribute('aria-expanded'), 'true');
      } else {
        await page.waitForFunction(() => {
          const panel = document.querySelector('.document-surface');
          return panel.clientHeight === panel.querySelector('.expanded').offsetHeight;
        });
      }
      const checkAlignment = async () => {
        const info = await help.boundingBox();
        const attach = await page
          .getByRole('button', { name: 'Anexar ficheiros', exact: true })
          .boundingBox();
        assert.ok(Math.abs(info.x - attach.x - attach.width - 8) < 1);
        assert.ok(Math.abs(info.y + info.height / 2 - attach.y - attach.height / 2) < 1);
      };
      await checkAlignment();
      assert.equal(await tip.isVisible(), false);
      if (process.env.SALE_PREVIEW_DIR) {
        await surface.screenshot({
          path: path.join(process.env.SALE_PREVIEW_DIR, 'anexar-' + width + '.png'),
        });
      }
      const initialHeight = (await surface.boundingBox()).height;
      if (width === 390) await help.tap();
      else await help.hover();
      await tip.waitFor();
      assert.match(
        await tip.innerText(),
        /5 ficheiros.*PDF, JPG ou PNG.*4 MB por ficheiro.*8 MB no total/,
      );
      assert.equal((await surface.boundingBox()).height, initialHeight);
      if (process.env.SALE_PREVIEW_DIR) {
        await page.screenshot({
          path: path.join(process.env.SALE_PREVIEW_DIR, 'formatos-' + width + '.png'),
        });
      }
      if (width === 390) await help.tap();
      else await page.mouse.move(1, 1);
      await tip.waitFor({ state: 'hidden' });
      const browse = page.getByRole('button', { name: 'Anexar ficheiros', exact: true });
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        browse.press('Enter'),
      ]);
      assert.equal(chooser.isMultiple(), true);
      await chooser.setFiles({
        name: 'contrato.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.alloc(1024),
      });
      const files = page.locator(width === 390 ? '.dock-menu .archive' : '.expanded .archive');
      await files.getByRole('button', { name: 'contrato.pdf', exact: true }).waitFor();
      await page.getByLabel('Anexar documentos da venda').setInputFiles({
        name: 'grande.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.alloc(4194305),
      });
      await files.getByRole('alert').waitFor();
      assert.match(await files.innerText(), /4 MB/);
      assert.deepEqual(
        await page.locator('[name=documents]').evaluate((el) => [...el.files].map((f) => f.name)),
        ['contrato.pdf'],
      );
      assert.equal(await files.isVisible(), true);
      await files.getByRole('button', { name: 'Remover contrato.pdf' }).click();
      assert.equal(await page.locator('[name=documents]').evaluate((el) => el.files.length), 0);
      assert.equal(await files.getByRole('alert').count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.matches('.attach')), true);
      if (width === 390) {
        await page.keyboard.press('Escape');
        await page.locator('.dock-menu').waitFor({ state: 'detached' });
        assert.ok(
          await page.locator('.files-trigger').evaluate((el) => el === document.activeElement),
        );
      }
      await page.evaluate(() =>
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
      );
      await page.getByRole('button', { name: 'Anexos', exact: true }).click();
      await browse.focus();
      await checkAlignment();
      if (process.env.SALE_PREVIEW_DIR) {
        await page
          .locator('.dock-menu')
          .screenshot({
            path: path.join(process.env.SALE_PREVIEW_DIR, 'menu-anexar-' + width + '.png'),
          });
      }
      await page.keyboard.press('Tab');
      await tip.waitFor();
      assert.ok(await help.evaluate((el) => el === document.activeElement));
      await page.keyboard.press('Escape');
      await tip.waitFor({ state: 'hidden' });
      assert.ok(await browse.isVisible());
      await page.keyboard.press('Escape');
      await page.locator('.dock-menu').waitFor({ state: 'detached' });
    } finally {
      await page.close();
    }
  }
});

test('compact sale documents switch in place, including reversals and reduced motion', async () => {
  for (const [width, reducedMotion] of [
    [1366, 'no-preference'],
    [390, 'reduce'],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() =>
        scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
      );
      const documents = page.locator('.documents.draft');
      await page.waitForFunction(
        () => document.querySelector('.documents.draft').style.getPropertyValue('--fold') === '1',
      );
      const files = documents.locator('.files-trigger');
      const print = documents.locator('.print-trigger');
      const settle = () =>
        documents.evaluate(async (el) => {
          await new Promise(requestAnimationFrame);
          await Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished));
          await new Promise(requestAnimationFrame);
        });
      await files.click();
      await settle();
      const initial = await documents.locator('.dock-menu').boundingBox();
      assert.ok(initial.height >= 144);
      for (const [button, active] of [
        [print, 'print'],
        [files, 'files'],
      ]) {
        await button.focus();
        const frames = await button.evaluate(async (trigger) => {
          const root = trigger.closest('.documents');
          const tray = root.querySelector('.dock-menu');
          const samples = [];
          const sample = () => {
            const rect = tray.getBoundingClientRect();
            samples.push({
              height: rect.height,
              gap:
                document.querySelector('.sale-summary').getBoundingClientRect().top - rect.bottom,
              x: root.querySelector('.tool-selection').getBoundingClientRect().x,
              files: +getComputedStyle(root.querySelector('.files-page')).opacity,
              print: +getComputedStyle(root.querySelector('.print-page')).opacity,
            });
          };
          // Measure after the dock's ResizeObserver has reserved space for
          // the current frame. An animation frame callback runs before it.
          const resize = new ResizeObserver(sample);
          resize.observe(tray);
          sample();
          trigger.click();
          await new Promise(requestAnimationFrame);
          await Promise.allSettled(root.getAnimations({ subtree: true }).map((a) => a.finished));
          await new Promise(requestAnimationFrame);
          resize.disconnect();
          sample();
          return samples;
        });
        assert.ok(
          frames.every((frame) => frame.height >= initial.height - 1 && frame.gap >= 9),
          JSON.stringify(frames),
        );
        assert.equal(frames.at(-1)[active], 1);
        assert.equal(frames.at(-1)[active === 'files' ? 'print' : 'files'], 0);
        assert.equal(await button.getAttribute('aria-expanded'), 'true');
        if (reducedMotion === 'reduce') {
          assert.equal(frames[1][active], 1);
        } else {
          assert.ok(
            frames.every((frame) => frame.files + frame.print > 0.42),
            JSON.stringify(frames),
          );
          assert.ok(
            frames.some((frame) => frame[active] > 0 && frame[active] < 1),
            JSON.stringify(frames),
          );
          assert.ok(new Set(frames.map((frame) => frame.x)).size > 2);
        }
      }
      await print.click();
      await files.click();
      await print.click();
      await settle();
      await page.keyboard.press('Tab');
      assert.ok(
        await documents.locator('.print-page a').evaluate((el) => document.activeElement === el),
      );
      await page.keyboard.press('Escape');
      await documents.locator('.dock-menu').waitFor({ state: 'detached' });
      assert.ok(await print.evaluate((el) => document.activeElement === el));
      await files.click();
      await page.getByLabel('Anexar documentos da venda').setInputFiles(
        Array.from({ length: 5 }, (_, i) => ({
          name: 'Comprovativo de pagamento da viatura ' + i + '.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4'),
        })),
      );
      const archive = documents.locator('.files-page');
      await archive.getByRole('button', { name: 'Limite de 5 ficheiros' }).waitFor();
      await settle();
      const scroll = await archive.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop;
      });
      assert.ok(scroll > 0);
      await print.click();
      await settle();
      await files.click();
      await settle();
      assert.equal(await archive.evaluate((el) => el.scrollTop), scroll);
      assert.equal(await archive.locator('.file').count(), 5);
    } finally {
      await page.close();
    }
  }
});

test('sold vehicle shows saved attachments and accepts additional files', async () => {
  const data = fixture();
  data.vehicle.status = 'SOLD';
  data.vehicle.sale = {
    id: 'sale-1',
    customer: data.customers[0],
    saleDate: '2026-10-20',
    salePrice: '19000',
    deliveryStatus: 'PENDING',
  };
  fixtureStates.set('sold', data);
  const page = await browser.newPage({ extraHTTPHeaders: { 'x-review-case': 'sold' } });
  const files = [{ id: 'first', name: 'original.pdf', warranty: false }];
  try {
    await page.route('**/documentos/sale/sale-1', async (route) => {
      if (route.request().method() === 'POST') {
        assert.match(route.request().postDataBuffer().toString(), /adicional.pdf/);
        files.push({ id: 'second', name: 'adicional.pdf', warranty: false });
        await route.fulfill({ status: 201 });
      } else await route.fulfill({ json: files });
    });
    await page.route('**/documentos/download/*', (route) =>
      route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.7 fixture' }),
    );
    await page.goto(origin + '/?detail');
    await page.getByRole('button', { name: 'original.pdf' }).waitFor();
    assert.equal(await page.getByRole('group', { name: 'Imprimir documentos' }).count(), 0);
    await page
      .getByLabel('Anexar documentos da venda')
      .setInputFiles({
        name: 'adicional.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.7 fixture'),
      });
    await page.getByRole('button', { name: 'adicional.pdf' }).click();
    await page.getByRole('dialog', { name: 'Pré-visualização do documento' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'original.pdf' }).count(), 1);
  } finally {
    await page.close();
  }
});
let directory, vite, server, browser, origin;
test('buyer summary moves the accounts and bottom edge with the name', async () => {
  const data = fixture();
  const longName =
    'Autoelectromecânica de São João de Albuquerque e Filhos, Sociedade Unipessoal Lda.';
  data.customers.push({ ...data.customers[0], id: 'long', name: longName, nif: '509000000' });
  fixtureStates.set('buyer-motion', data);
  for (const width of [1440, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      extraHTTPHeaders: { 'x-review-case': 'buyer-motion' },
    });
    try {
      await page.route('**/vender/oportunidades?*', (route) =>
        route.fulfill({ json: { items: [] } }),
      );
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      await page.evaluate(() => document.fonts.ready);
      const sample = async (control, interrupt = false) =>
        control.evaluate(async (button, interrupt) => {
          const sheet = document.querySelector('.sale-sheet');
          const buyer = sheet.querySelector('.summary-buyer');
          const measure = () => {
            const top = sheet.getBoundingClientRect().top;
            const printed = [
              ...buyer.querySelectorAll('.buyer-name, .buyer-identification'),
            ].filter((el) => getComputedStyle(el).visibility === 'visible');
            const lines = printed.flatMap((el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              return [...range.getClientRects()]
                .filter((rect) => rect.width > 0)
                .map((rect) => {
                  const boundaries = [sheet.querySelector('.sheet-header').getBoundingClientRect()];
                  for (let parent = el; parent && parent !== sheet; parent = parent.parentElement) {
                    if (/clip|hidden|auto|scroll/.test(getComputedStyle(parent).overflowY))
                      boundaries.push(parent.getBoundingClientRect());
                  }
                  return boundaries.every(
                    (box) => rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1,
                  );
                });
            });
            return {
              time: performance.now(),
              accounts: sheet.querySelector('.sheet-accounts').getBoundingClientRect().top - top,
              bottom: sheet.getBoundingClientRect().bottom - top,
              nameHeight: sheet.querySelector('.buyer-name').offsetHeight,
              nameOpacity: getComputedStyle(buyer.querySelector('.buyer-name')).opacity,
              width: buyer.scrollWidth - buyer.clientWidth,
              legible: lines.length > 0 && lines.every(Boolean),
            };
          };
          const frames = [measure()];
          button.click();
          const start = performance.now();
          let switched = false;
          do {
            await new Promise(requestAnimationFrame);
            frames.push(measure());
            if (interrupt && !switched && performance.now() - start > 100) {
              document.querySelector('.change-customer').click();
              await Promise.resolve();
              document.querySelector('.customer-option').click();
              switched = true;
            }
          } while (performance.now() - start < 620);
          return frames;
        }, interrupt);
      const chooseLong = page.getByRole('button', { name: new RegExp(longName) });
      const change = page.getByRole('button', { name: 'Trocar', exact: true });
      const checkTravel = (frames, sign) => {
        for (const field of ['accounts', 'bottom']) {
          const positions = frames.map((frame) => frame[field] * sign);
          const total = positions.at(-1) - positions[0];
          assert.ok(
            total > 30,
            field + ' moves for a multi-line name at ' + width + 'px: ' + positions.join(','),
          );
          assert.ok(
            new Set(positions).size >= 5,
            field + ' has intermediate positions at ' + width + 'px: ' + positions.join(','),
          );
          for (let i = 1; i < positions.length; i++) {
            const step = positions[i] - positions[i - 1];
            assert.ok(
              step >= -1,
              field + ' moves in the expected direction at ' + width + 'px: ' + positions.join(','),
            );
          }
        }
        assert.ok(frames.every((frame) => frame.nameHeight > 10 && frame.width <= 1));
      };
      const expansion = await sample(chooseLong);
      checkTravel(expansion, 1);
      assert.equal(await page.locator('.buyer-name').innerText(), longName);
      assert.equal(await page.locator('.buyer-monogram').innerText(), 'AL');
      if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
        await page
          .locator('.sheet-header')
          .screenshot({
            path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, 'nome-' + width + '.png'),
          });
      }
      assert.equal(
        await page.locator('[name=salePrice]').evaluate((el) => el === document.activeElement),
        true,
      );
      const contraction = await sample(change);
      checkTravel(contraction, -1);
      assert.equal(await page.locator('.buyer-name').innerText(), 'Cliente por selecionar');
      assert.equal(
        await page.getByRole('searchbox').evaluate((el) => el === document.activeElement),
        true,
      );
      const interrupted = await sample(chooseLong, true);
      assert.ok(interrupted.every((frame) => frame.nameHeight > 10));
      const shortRemoval = await sample(change);
      const shortSelection = await sample(page.getByRole('button', { name: /Cliente teste/ }));
      assert.ok(
        new Set(shortSelection.map((f) => f.nameOpacity)).size >= 4,
        'customer name fades into place',
      );
      assert.equal(await page.locator('.buyer-monogram').innerText(), 'CT');
      for (const frames of [expansion, contraction, interrupted, shortRemoval, shortSelection])
        assert.ok(
          frames.every((frame) => frame.legible),
          'every visible line of the name and NIF fits in every sampled frame',
        );
      for (const frames of [expansion, contraction, interrupted]) {
        for (const field of ['accounts', 'bottom']) {
          const travel = expansion.at(-1)[field] - expansion[0][field];
          for (let i = 1; i < frames.length; i++) {
            const step = Math.abs(frames[i][field] - frames[i - 1][field]);
            const elapsed = frames[i].time - frames[i - 1].time;
            assert.ok(step <= 2 + (travel * (elapsed + 5)) / 100, field + ' jumped ' + step + 'px');
          }
        }
      }
      assert.equal(await page.locator('.buyer-name').innerText(), 'Cliente teste');
      assert.equal(await page.locator('.buyer-identification').innerText(), 'NIF 123456789');
      if (process.env.SALE_MOTION_PREVIEW_DIR && width === 1440) {
        await sample(change);
        const header = page.locator('.sheet-header');
        await header.scrollIntoViewIfNeeded();
        const clip = await header.boundingBox();
        const cdp = await page.context().newCDPSession(page);
        const frames = [];
        cdp.on('Page.screencastFrame', (frame) => {
          frames.push({ time: frame.metadata.timestamp, png: frame.data });
          void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId });
        });
        await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
        await sample(page.getByRole('button', { name: /Cliente teste/ }));
        await sample(change);
        await sample(chooseLong);
        await sample(change);
        await sample(chooseLong, true);
        await cdp.send('Page.stopScreencast');
        await cdp.detach();
        await writeFile(
          path.join(directory, 'buyer-preview.json'),
          JSON.stringify({ clip, frames }),
        );
        console.info('Gravação do resumo:', path.join(directory, 'buyer-preview.json'));
      }
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await change.evaluate((el) => el.click());
      await chooseLong.evaluate((el) => el.click());
      assert.equal(
        await page
          .locator('.summary-buyer')
          .evaluate((el) =>
            el.getAnimations({ subtree: true }).some((a) => a.effect.getTiming().duration > 0),
          ),
        false,
      );
    } finally {
      await page.close();
    }
  }
});

const alignField = (field, y) =>
  field.evaluate((el, y) => {
    window.scrollBy({ top: el.getBoundingClientRect().top - y, behavior: 'instant' });
    el.focus({ preventScroll: true });
  }, y);

test('sale calendar opens from the facing edge', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.reviewReady);
    await page.evaluate(() => document.fonts.ready);
    const input = page.locator('[name=saleDate]');
    await input.fill('2026-12-11');
    const calendar = page.getByRole('dialog', { name: 'Escolher data' });
    for (const above of [false, true]) {
      await alignField(input, above ? 755 : 150);
      await input.press('Alt+ArrowDown');
      await calendar.waitFor();
      const placement = await calendar.evaluate((el) => ({
        above: el.classList.contains('above'),
        origin: getComputedStyle(el).transformOrigin,
        height: el.offsetHeight,
      }));
      assert.equal(placement.above, above);
      assert.ok(
        Math.abs(parseFloat(placement.origin.split(' ')[1]) - (above ? placement.height : 0)) <= 1,
      );
      if (process.env.SALE_MOTION_PREVIEW_DIR && !above) {
        await calendar.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
        await calendar
          .locator('.date-heading')
          .screenshot({
            path: path.join(process.env.SALE_MOTION_PREVIEW_DIR, 'calendario-mes-ano.png'),
          });
      }
      const month = calendar.getByRole('combobox', { name: 'Mês', exact: true });
      const year = calendar.getByRole('combobox', { name: 'Ano', exact: true });
      for (const field of [month, year]) {
        assert.ok(
          await field.evaluate((el) => {
            const style = getComputedStyle(el);
            const ctx = document.createElement('canvas').getContext('2d');
            ctx.font = style.font;
            const longest = Math.max(
              ...[...el.options].map((opt) => ctx.measureText(opt.text).width),
            );
            const room =
              el.clientWidth -
              parseFloat(style.paddingLeft) -
              parseFloat(style.paddingRight) -
              parseFloat(style.columnGap) -
              parseFloat(getComputedStyle(el, '::picker-icon').width);
            return parseFloat(style.paddingLeft) >= 10 && room >= longest;
          }),
          'all option labels fit between the inset and chevron',
        );
      }
      await calendar.getByRole('button', { name: 'Mês seguinte' }).click();
      assert.equal(await month.inputValue(), '0');
      assert.equal(await year.inputValue(), '2027');
      await calendar.getByRole('button', { name: 'Mês anterior' }).click();
      await month.selectOption({ label: 'Setembro' });
      await year.selectOption({ label: '2025' });
      await calendar.getByRole('button', { name: '15 de Setembro de 2025' }).press('Enter');
      assert.equal((await input.inputValue()).replace(/\s/g, ''), '15/09/2025');
      assert.equal(await input.evaluate((el) => new FormData(el.form).get(el.name)), '2025-09-15');
      assert.equal(await input.evaluate((el) => el === document.activeElement), true);
      const closingCalendar = page
        .locator('.crm-date-popover')
        .filter({ has: page.getByLabel('Ano', { exact: true }) })
        .first();
      // A discrete exit in the top layer is observable only with the overlay property.
      if (await page.evaluate(() => CSS.supports('overlay:auto'))) {
        assert.ok(
          await closingCalendar.evaluate((el) =>
            el.getAnimations().some((a) => a.transitionProperty === 'transform'),
          ),
        );
      } else {
        assert.equal(await closingCalendar.evaluate((el) => el.matches(':popover-open')), false);
      }
      await closingCalendar.evaluate((el) =>
        Promise.all(el.getAnimations().map((a) => a.finished)),
      );
      await input.fill('2026-12-11');
    }

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await alignField(input, 180);
    await input.press('Alt+ArrowDown');
    assert.equal(await calendar.evaluate((el) => getComputedStyle(el).transitionDuration), '0s');
    await calendar.getByRole('combobox', { name: 'Mês', exact: true }).press('Space');
    assert.equal(
      await calendar
        .locator('select:open')
        .evaluate((el) => getComputedStyle(el, '::picker(select)').transitionDuration),
      '0s',
    );
    await page.keyboard.press('Escape');
    assert.ok(await calendar.isVisible());
    await page.keyboard.press('Escape');
    assert.equal(await input.evaluate((el) => el === document.activeElement), true);
  } finally {
    await page.close();
  }
});

test('calendar turns the grid, fits its weeks and confirms the day during dismissal', async () => {
  const page = await browser.newPage({ viewport: { width: 520, height: 820 } });
  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.reviewReady);
    const input = page.locator('[name=saleDate]');
    await input.fill('2027-02-11');
    await alignField(input, 130);
    await input.press('Alt+ArrowDown');
    const panel = page.getByRole('dialog', { name: 'Escolher data' });
    const grid = panel.locator('.date-days');
    const month = panel.getByLabel('Mês', { exact: true }),
      year = panel.getByLabel('Ano', { exact: true });
    const next = panel.getByRole('button', { name: 'Mês seguinte' }),
      prev = panel.getByRole('button', { name: 'Mês anterior' });
    const settle = () =>
      panel.evaluate(async (el) => {
        await Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished));
      });
    const direction = () =>
      grid.evaluate(
        (el) =>
          el
            .getAnimations()
            .flatMap((a) => a.effect.getKeyframes())
            .find((f) => f.transform?.startsWith('translateX'))?.transform,
      );
    await settle();
    const record = process.env.SALE_CALENDAR_PREVIEW && (await page.context().newCDPSession(page));
    const frames = [];
    const bounds = await panel.boundingBox(),
      anchor = await input.boundingBox();
    const left = Math.min(bounds.x, anchor.x),
      right = Math.max(bounds.x + bounds.width, anchor.x + anchor.width);
    const clip = {
      x: Math.floor(left - 8),
      y: Math.floor(anchor.y - 27),
      width: Math.ceil(right - left + 16),
      height: 443,
    };
    if (record) {
      record.on('Page.screencastFrame', (frame) => {
        frames.push({ time: frame.metadata.timestamp, png: frame.data });
        void record.send('Page.screencastFrameAck', { sessionId: frame.sessionId });
      });
      await record.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
      await page.waitForTimeout(300);
    }
    const fourWeeks = await grid.evaluate((el) => el.clientHeight);
    await next.click();
    assert.match(await direction(), /translateX\(12px\)/);
    const heights = await grid.evaluate(async (el) => {
      const start = performance.now(),
        values = [];
      do {
        values.push(el.clientHeight);
        await new Promise(requestAnimationFrame);
      } while (performance.now() - start < 260);
      return values;
    });
    assert.ok(new Set(heights).size >= 3 && heights.at(-1) === fourWeeks + 36);
    await prev.click();
    assert.match(await direction(), /translateX\(-12px\)/);
    await settle();
    assert.equal(await grid.evaluate((el) => el.clientHeight), fourWeeks);
    if (record) {
      await month.press('Space');
      await page.waitForTimeout(350);
      await month.getByRole('option', { name: 'Agosto', exact: true }).click();
    } else await month.selectOption({ label: 'Agosto' });
    assert.match(await direction(), /translateX\(12px\)/);
    await settle();
    assert.equal(await grid.evaluate((el) => el.clientHeight), fourWeeks + 72);
    if (record) {
      await year.press('Space');
      await page.waitForTimeout(350);
      await year.getByRole('option', { name: '2026', exact: true }).click();
    } else await year.selectOption({ label: '2026' });
    assert.match(await direction(), /translateX\(-12px\)/);
    await settle();
    await year.selectOption({ label: '2027' });
    await month.selectOption({ label: 'Dezembro' });
    await next.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    assert.equal(await month.inputValue(), '1');
    assert.equal(await year.inputValue(), '2028');
    await settle();
    await panel.getByRole('button', { name: '28 de Fevereiro de 2028' }).press('ArrowRight');
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
      '29 de Fevereiro de 2028',
    );
    await page.keyboard.press('Enter');
    assert.equal((await input.inputValue()).replace(/\s/g, ''), '29/02/2028');
    assert.equal(await input.evaluate((el) => new FormData(el.form).get(el.name)), '2028-02-29');
    assert.equal(await input.evaluate((el) => el === document.activeElement), true);
    assert.ok(
      await input.evaluate((el) => {
        const calendar = document.getElementById(
          el.parentElement.querySelector('.date-trigger').getAttribute('aria-controls'),
        );
        return (
          !calendar.matches(':popover-open') &&
          calendar
            .querySelector('[data-day="29"]')
            .getAnimations()
            .some((a) => a.effect.getKeyframes().some((f) => parseFloat(f.scale) > 1))
        );
      }),
    );
    if (record) {
      await input.evaluate((el) =>
        Promise.allSettled(
          el.parentElement.getAnimations({ subtree: true }).map((a) => a.finished),
        ),
      );
      await record.send('Page.stopScreencast');
      await record.detach();
      await writeFile(
        path.join(directory, 'calendar-preview.json'),
        JSON.stringify({ clip, frames }),
      );
      console.info('Gravação do calendário:', path.join(directory, 'calendar-preview.json'));
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await input.press('Alt+ArrowDown');
    await next.click();
    assert.equal(await direction(), undefined);
    await panel.getByRole('button', { name: '1 de Março de 2028', exact: true }).click();
    assert.equal((await input.inputValue()).replace(/\s/g, ''), '01/03/2028');
    assert.equal(await input.evaluate((el) => new FormData(el.form).get(el.name)), '2028-03-01');
  } finally {
    await page.close();
  }
});

async function recordControl(page, clip, file) {
  const session = await page.context().newCDPSession(page);
  const frames = [];
  session.on('Page.screencastFrame', (frame) => {
    frames.push({ time: frame.metadata.timestamp, png: frame.data });
    void session.send('Page.screencastFrameAck', { sessionId: frame.sessionId });
  });
  await session.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  return async () => {
    await session.send('Page.stopScreencast');
    await session.detach();
    await writeFile(
      path.join(process.env.SALE_SELECT_RECORD_DIR, file),
      JSON.stringify({ clip, frames }),
    );
  };
}

test('Portuguese numeric editing preserves the caret, cents and form payload', async () => {
  const page = await browser.newPage({ viewport: { width: 520, height: 820 } });
  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.reviewReady);
    const field = page.getByRole('textbox', { name: /^Preço de venda/ });
    const payload = () => field.evaluate((el) => new FormData(el.form).get(el.name));
    assert.equal(await field.inputValue(), '19\u00a0000');
    assert.equal(await payload(), '19000');
    assert.equal(
      await field.evaluate(
        (el) => document.getElementById(el.getAttribute('aria-describedby')).textContent,
      ),
      'euros',
    );
    await alignField(field, 160);
    const box = await field.boundingBox();
    const clip = {
      x: Math.floor(box.x - 12),
      y: Math.floor(box.y - 35),
      width: Math.ceil(box.width + 24),
      height: 102,
    };
    const stop =
      process.env.SALE_SELECT_RECORD_DIR &&
      (await recordControl(page, clip, 'number-preview.json'));
    if (stop) await page.waitForTimeout(420);
    await field.fill('');
    assert.equal(await payload(), '');
    await field.pressSequentially('12345,70', { delay: stop ? 180 : 15 });
    assert.equal(await field.inputValue(), '12\u00a0345,70');
    assert.equal(await payload(), '12345.70');
    await field.evaluate((el) => el.setSelectionRange(3, 3));
    await field.press('Backspace');
    assert.equal(await field.inputValue(), '1\u00a0345,70');
    await field.press('9');
    assert.equal(await field.inputValue(), '19\u00a0345,70');
    await field.evaluate((el) => el.setSelectionRange(3, 6));
    if (stop) await page.waitForTimeout(480);
    await field.pressSequentially('875', { delay: stop ? 200 : 10 });
    assert.equal(await payload(), '19875.70');
    await field.press('a');
    assert.equal(await payload(), '19875.70');
    await field.press('Control+a');
    async function paste(value) {
      if (process.env.PLAYWRIGHT_BROWSER_NAME !== 'webkit') {
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.evaluate((text) => navigator.clipboard.writeText(text), value);
        await field.press('Control+v');
      } else {
        await field.evaluate((el, text) => {
          const data = new DataTransfer();
          data.setData('text/plain', text);
          el.dispatchEvent(
            new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }),
          );
        }, value);
      }
    }
    await paste('EURABC');
    assert.equal(await payload(), '19875.70');
    await paste('24.950,08 €');
    assert.equal(await field.inputValue(), '24\u00a0950,08');
    assert.equal(await payload(), '24950.08');
    await field.press('Tab');
    if (stop) {
      await page.waitForTimeout(480);
      await stop();
    }
  } finally {
    await page.close();
  }
});

test('financial summary settles on the actual price and result during continuous editing', async () => {
  for (const width of [1280, 360]) {
    const page = await browser.newPage({ viewport: { width, height: 820 } });
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      const price = page.getByRole('textbox', { name: /^Preço de venda/ });
      const overview = page.locator('.deal-overview .num-value');
      const result = page.locator('.sale-result');
      const total = result.locator('strong');
      await page.evaluate(() => document.fonts.ready);
      const positions = () =>
        page.locator('.sale-sheet').evaluate((sheet) => {
          const rect = sheet.getBoundingClientRect();
          return [
            '.deal-overview .num-value',
            '.sale-result',
            '.result-total strong',
            '.result-label',
            '.sale-summary-actions',
          ].map((selector) => {
            const el = sheet.querySelector(selector);
            return el.getBoundingClientRect().top - rect.top;
          });
        });
      const starting = await positions();
      for (const value of ['', '9900', '10147,60', '14320,50']) {
        await price.fill(value);
        const current = await positions();
        assert.ok(
          current.every((y, i) => Math.abs(y - starting[i]) <= 1),
          JSON.stringify({ width, value, starting, current }),
        );
      }
      await page.getByRole('radio', { name: 'Comerciante' }).click();
      await price.fill('19000');
      await alignField(price, 180);
      const clip = { x: 0, y: 0, width, height: 820 };
      const recording = width === 1280 && process.env.SALE_SELECT_RECORD_DIR;
      if (recording) {
        await page.waitForTimeout(600);
        await page.screenshot();
        const input = await price.boundingBox();
        const account = await page.locator('.sheet-accounts').boundingBox();
        const sheet = await page.locator('.sale-sheet').boundingBox();
        const footer = await result.boundingBox();
        await writeFile(
          path.join(recording, 'finance-regions.json'),
          JSON.stringify({ input, account, sheet, footer }),
        );
      }
      const stop = recording && (await recordControl(page, clip, 'finance-summary.json'));
      if (stop) await page.waitForTimeout(650);
      await price.press('Control+a');
      await price.press('Backspace');
      if (stop) await page.waitForTimeout(950);
      assert.equal(await overview.innerText(), 'Por indicar');
      assert.equal(await result.locator('.result-label').innerText(), 'Resultado por apurar');
      await price.pressSequentially('9900', { delay: stop ? 230 : 15 });
      assert.equal(await result.locator('.result-label').innerText(), 'Prejuízo estimado do stand');
      assert.match(await total.innerText(), /220,00/);
      const share = () =>
        result
          .locator('.result-share')
          .innerText()
          .then((s) => s.replace(/\s/g, ''));
      assert.equal(await share(), '-2,22%davenda');
      if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
        await page.waitForTimeout(700);
        await page
          .locator('.sale-sheet')
          .screenshot({
            path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, 'prejuizo-' + width + '.png'),
          });
        await alignField(price, 180);
      }
      if (stop) await page.waitForTimeout(850);
      await price.press('Control+a');
      await price.pressSequentially('10120', { delay: 25 });
      assert.equal(await result.locator('.result-label').innerText(), 'Sem lucro nem prejuízo');
      assert.match(await total.innerText(), /^0,00/);
      assert.equal(await share(), '0,00%davenda');
      if (stop) await page.waitForTimeout(850);
      await price.press('Control+a');
      if (process.env.PLAYWRIGHT_BROWSER_NAME !== 'webkit') {
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.evaluate(() => navigator.clipboard.writeText('14.320,50 €'));
        await price.press('Control+v');
      } else await price.fill('14320,50');
      assert.equal((await overview.innerText()).replace(/\s/g, ''), '14320,50€');
      assert.equal((await total.innerText()).replace(/\s/g, ''), '4200,50€');
      assert.equal(await share(), '29,33%davenda');
      assert.equal(await result.locator('.result-label').innerText(), 'Lucro estimado do stand');
      assert.ok(await price.evaluate((el) => el === document.activeElement));
      await page.waitForFunction(() => !document.querySelector('.sale-sheet .track[data-moving]'));
      if (stop) await page.waitForTimeout(300);
      // Capture the actual boxes and ink while the last cent moves, including
      // the unchanged digits and punctuation on either side.
      const readPlaces = (el) =>
        [...el.children].map((place) => {
          const track = place.querySelector('.track[data-moving]');
          const box = place.getBoundingClientRect();
          return {
            text: place.textContent,
            x: box.x,
            y: box.y,
            width: box.width,
            moving: !!track,
            previous: track?.firstElementChild.dataset.previous,
          };
        });
      const beforeCent = await overview.evaluate(readPlaces);
      const leftmost = await overview.locator('.digit').first().elementHandle();
      await price.press('End');
      await price.press('Backspace');
      // Sample the painted face on animation frames, independently of the test driver's timing.
      await page.evaluate(() => {
        window.centFrames = new Promise((resolve) => {
          document.addEventListener(
            'input',
            () => {
              const samples = [],
                start = performance.now();
              function sample() {
                const rows = ['.deal-overview .num-value', '.result-total strong'].map((selector) =>
                  [...document.querySelectorAll(selector + ' .track[data-moving]')].map(
                    (track) => ({
                      glyph: track.textContent,
                      previous: track.firstElementChild.dataset.previous,
                      scale: new DOMMatrixReadOnly(getComputedStyle(track).transform).m22,
                      offset: new DOMMatrixReadOnly(getComputedStyle(track).transform).m42,
                      visible: getComputedStyle(track.lastElementChild).opacity,
                      clipped: getComputedStyle(track.parentElement).clipPath !== 'none',
                      height: track.getBoundingClientRect().height,
                      outgoing: new DOMMatrixReadOnly(
                        getComputedStyle(track.firstElementChild, '::before').transform,
                      ).m42,
                      duration: track.getAnimations()[0]?.effect.getTiming().duration,
                    }),
                  ),
                );
                samples.push(rows);
                if (performance.now() - start < 780) requestAnimationFrame(sample);
                else resolve(samples);
              }
              requestAnimationFrame(sample);
            },
            { once: true },
          );
        });
      });
      await price.press('7');
      const [priceFrame, resultFrame] = await Promise.all([
        overview.evaluate(readPlaces),
        total.evaluate(readPlaces),
      ]);
      for (const places of [priceFrame, resultFrame])
        assert.deepEqual(
          places.filter((place) => place.moving).map((place) => place.text),
          ['7'],
        );
      assert.deepEqual(
        priceFrame.map(({ x, y, width }) => [x, y, width]),
        beforeCent.map(({ x, y, width }) => [x, y, width]),
      );
      assert.equal((await overview.innerText()).replace(/\s/g, ''), '14320,57€');
      assert.equal((await total.innerText()).replace(/\s/g, ''), '4200,57€');
      assert.ok(
        await leftmost.evaluate((el) => el.isConnected && getComputedStyle(el).opacity === '1'),
      );
      const expectedText = await page.evaluate(() =>
        new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(14320.57),
      );
      assert.equal(await overview.innerText(), expectedText);
      const centFrames = await page.evaluate(() => window.centFrames);
      for (const index of [0, 1]) {
        const moving = centFrames.map((frame) => frame[index]);
        assert.ok(moving.every((faces) => faces.length <= 1));
        const faces = moving.flat();
        assert.ok(faces.length > 0);
        assert.ok(faces.every((face) => face.glyph === '7' && face.scale === 1));
        assert.ok(
          faces.every((face) => face.previous === '0' && face.visible === '1' && face.clipped),
        );
        assert.ok(faces.every((face) => Math.abs(face.outgoing + face.height) < 0.1));
        assert.ok(faces.some((face) => face.offset > 2 && face.offset < face.height - 1));
        assert.ok(faces.some((face) => face.offset < 1));
        assert.ok(faces.some((face) => face.duration === 260));
        assert.deepEqual(moving.at(-1), []);
      }
      if (stop) await page.waitForTimeout(380);
      // A decrease rolls the other way, including when a digit crosses zero.
      await price.fill('14320,49');
      const reverse = await total.evaluate((el) =>
        [...el.querySelectorAll('.track[data-moving]')].map((track) => ({
          previous: track.firstElementChild.dataset.previous,
          current: track.textContent,
          offset: new DOMMatrixReadOnly(
            getComputedStyle(track.firstElementChild, '::before').transform,
          ).m42,
        })),
      );
      assert.deepEqual(
        reverse.map((f) => f.previous + f.current),
        ['54', '79'],
      );
      assert.ok(reverse.every((f) => f.offset > 0));
      // Reverse twice before a colour transition settles.
      await price.fill('9899');
      await price.fill('10120');
      await price.fill('10120,01');
      assert.equal(await result.locator('.result-label').innerText(), 'Lucro estimado do stand');
      assert.match(await total.innerText(), /0,01/);
      assert.equal(await share(), '<0,01%davenda');
      for (const amount of [overview, total]) {
        const places = await amount.evaluate(readPlaces);
        assert.ok(places.every((place) => place.previous === undefined));
      }
      if (stop) {
        await page.waitForTimeout(850);
        await stop();
      }
      await price.press('End');
      for (let i = 0; i < 4; i++) await price.press('Backspace');
      assert.equal((await overview.innerText()).replace(/\s/g, ''), '1012,00€');
      await price.pressSequentially('5,36', { delay: 15 });
      assert.equal((await overview.innerText()).replace(/\s/g, ''), '10125,36€');
      assert.equal((await total.innerText()).replace(/\s/g, ''), '5,36€');
      assert.ok(await price.evaluate((el) => el === document.activeElement));
      await price.fill('0');
      assert.equal(await overview.innerText(), 'Por indicar');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await price.fill('12345');
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      assert.equal(await overview.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
      assert.deepEqual(
        await total.evaluate((el) =>
          [...el.querySelectorAll('.track')].flatMap((n) => n.getAnimations()),
        ),
        [],
      );
      assert.ok(
        await total
          .locator('span')
          .evaluateAll((nodes) => nodes.every((node) => getComputedStyle(node).opacity === '1')),
      );
      assert.equal(await result.evaluate((el) => el.scrollWidth <= el.clientWidth), true);
      if (width === 360 && process.env.SALE_SELECT_PREVIEW_DIR) {
        await result.screenshot({
          path: path.join(process.env.SALE_SELECT_PREVIEW_DIR, 'resultado-360.png'),
        });
      }
    } finally {
      await page.close();
    }
  }
});

test('sale form typography aligns dates and their guides with price and plain text', async () => {
  for (const width of [1280, 390]) {
    const mobile = width === 390;
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      await page.getByRole('checkbox', { name: /Cliente entrega carro/ }).check();
      const delivery = page.locator('[name="deliveryDate"]');
      const price = page.locator('[name="salePrice"]');
      const model = page.locator('[name="tradeIn.model"]');
      const guide = delivery.locator('..').locator('.hint').last();
      const typography = (locator) =>
        locator.evaluate((el) => {
          const style = getComputedStyle(el);
          return [
            style.fontFamily,
            style.fontWeight,
            style.fontSize,
            style.lineHeight,
            style.letterSpacing,
          ];
        });
      const standard = await typography(model);
      assert.deepEqual(standard.slice(1), [
        '530',
        mobile ? '16px' : '15px',
        mobile ? '24px' : '22.5px',
        'normal',
      ]);
      for (const field of [price, page.locator('[name="saleDate"]'), delivery, guide]) {
        const actual = await typography(field);
        if (field === price) {
          assert.equal(actual[0], standard[0]);
          assert.equal(actual[1], standard[1]);
          assert.ok(parseFloat(actual[2]) > parseFloat(standard[2]));
        } else assert.deepEqual(actual, standard);
        assert.equal(
          await field.evaluate((el) => getComputedStyle(el).fontVariantNumeric),
          'tabular-nums',
        );
      }
      await delivery.pressSequentially('2902');
      assert.deepEqual(await typography(guide), standard);
    } finally {
      await page.close();
    }
  }
});

test('date separators have equal visible clearance in empty, partial and filled dates', async () => {
  for (const width of [1280, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      hasTouch: width === 360,
      isMobile: width === 360,
    });
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.reviewReady);
      const field = page.getByRole('textbox', { name: /Data da entrega/ });
      await field.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      const guide = field.locator('..').locator('.entry-guide');
      for (const [digits, state] of [
        ['', 'vazia'],
        ['2', 'dia'],
        ['90', 'mes'],
        ['220', 'ano'],
        ['28', 'completa'],
      ]) {
        await field.pressSequentially(digits);
        const gaps = await guide.evaluate((el) => {
          const ctx = document.createElement('canvas').getContext('2d');
          const ink = [...el.children].map((node) => {
            const text = node.textContent,
              style = getComputedStyle(node);
            ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
            const start =
              node.getBoundingClientRect().left + ctx.measureText(text.match(/^\s*/u)[0]).width;
            const glyphs = ctx.measureText(text.trim());
            return {
              left: start - glyphs.actualBoundingBoxLeft,
              right: start + glyphs.actualBoundingBoxRight,
            };
          });
          return ink.slice(1).map((part, i) => Math.round((part.left - ink[i].right) * 10) / 10);
        });
        assert.ok(
          Math.max(...gaps) - Math.min(...gaps) <= 3 && Math.min(...gaps) >= 3,
          JSON.stringify({ width, state, gaps }),
        );
        if (process.env.SALE_SELECT_PREVIEW_DIR) {
          await field
            .locator('..')
            .screenshot({
              path: path.join(process.env.SALE_SELECT_PREVIEW_DIR, `folga-${width}-${state}.png`),
            });
          console.info('Folgas visíveis em píxeis CSS', width, state, gaps);
        }
      }
      assert.equal((await field.inputValue()).replace(/\s/g, ''), '29/02/2028');
    } finally {
      await page.close();
    }
  }
});

test('manual delivery date keeps a caret, editable segments and the ISO form value', async () => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 820 },
    hasTouch: true,
    isMobile: true,
  });
  page.on('pageerror', (e) => console.error(e.message));
  try {
    await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
    await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
    const field = page.getByRole('textbox', { name: /Data da entrega/ });
    const control = field.locator('..');
    const payload = () => field.evaluate((el) => new FormData(el.form).get(el.name));
    await field.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.activeElement?.blur());
    const box = await field.boundingBox();
    const clip = {
      x: Math.floor(box.x - 7),
      y: Math.floor(box.y - 29),
      width: Math.ceil(box.width + 14),
      height: 85,
    };
    async function capture(file) {
      if (process.env.SALE_SELECT_PREVIEW_DIR)
        await page.screenshot({ path: path.join(process.env.SALE_SELECT_PREVIEW_DIR, file), clip });
    }
    const segmentPositions = () =>
      control
        .locator('.hint, .divider')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().left));
    const clean = async (input) => (await input.inputValue()).replace(/\s/g, '');
    await capture('data-vazia.png');
    const stop =
      process.env.SALE_SELECT_RECORD_DIR && (await recordControl(page, clip, 'delivery-date.json'));
    await field.click({ position: { x: 18, y: 19 } });
    assert.deepEqual(await field.evaluate((el) => [el.selectionStart, el.selectionEnd]), [0, 0]);
    if (stop) await page.waitForTimeout(500);
    await field.pressSequentially('29', { delay: stop ? 220 : 20 });
    assert.ok(/\s\/\s/u.test(await field.inputValue()));
    if (stop) await page.waitForTimeout(280);
    await field.pressSequentially('02', { delay: stop ? 220 : 20 });
    assert.equal(await clean(field), '29/02/');
    const enteredPositions = await segmentPositions();
    assert.equal(await field.evaluate((el) => el.validity.valid), false);
    assert.equal(await payload(), '');
    if (process.env.SALE_SELECT_PREVIEW_DIR) {
      await page.waitForTimeout(180);
      await page.screenshot({
        path: path.join(process.env.SALE_SELECT_PREVIEW_DIR, 'data-escrita.png'),
        clip,
      });
    }
    await field.pressSequentially('2028', { delay: stop ? 200 : 15 });
    assert.equal(await clean(field), '29/02/2028');
    assert.equal(await payload(), '2028-02-29');
    assert.deepEqual(await segmentPositions(), enteredPositions);
    // Compare the actual native text advances with the empty guide's two following slots.
    const delta = await field.evaluate((el) => {
      const probe = document.createElement('span');
      const style = getComputedStyle(el);
      Object.assign(probe.style, {
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        letterSpacing: style.letterSpacing,
        fontVariantNumeric: style.fontVariantNumeric,
        whiteSpace: 'pre',
        position: 'absolute',
        width: 'max-content',
        padding: '0',
        border: '0',
      });
      el.parentElement.append(probe);
      const slots = [...el.parentElement.querySelectorAll('.hint')].map(
        (n) => n.getBoundingClientRect().left,
      );
      const errors = [...el.value.matchAll(/\/\s+/gu)].map((m, i) => {
        probe.textContent = el.value.slice(0, m.index + m[0].length);
        return Math.abs(probe.getBoundingClientRect().width - (slots[i + 1] - slots[0]));
      });
      probe.remove();
      return errors;
    });
    assert.ok(delta.length === 2 && delta.every((px) => px < 1.5), JSON.stringify(delta));
    await capture('data-preenchida.png');
    await field.press('Home');
    await field.press('Shift+ArrowRight');
    await field.press('Shift+ArrowRight');
    if (stop) await page.waitForTimeout(450);
    await field.pressSequentially('23', { delay: stop ? 180 : 15 });
    assert.equal(await clean(field), '23/02/2028');
    assert.equal(await payload(), '2028-02-23');
    if (stop) {
      await page.waitForTimeout(500);
      await stop();
    }
    await field.evaluate((el) => {
      const year = el.value.indexOf('2028');
      el.setSelectionRange(year, year);
    });
    await field.press('Backspace');
    assert.equal(await clean(field), '23/0/2028');
    await field.press('3');
    assert.equal(await payload(), '2028-03-23');
    await field.fill('29/02/2027');
    assert.equal(await field.evaluate((el) => el.validity.valid), false);
    await field.press('Alt+ArrowDown');
    await page
      .getByRole('dialog', { name: 'Escolher data' })
      .getByRole('button', { name: 'Limpar' })
      .click();
    assert.equal(await clean(field), '');
    await field.pressSequentially('15012027');
    assert.equal(await payload(), '2027-01-15');
    await field.press('Control+a');
    await field.press('Backspace');
    assert.equal(await payload(), '');
    assert.equal(await field.evaluate((el) => el.validity.valid), true);
    if (process.env.PLAYWRIGHT_BROWSER_NAME !== 'webkit') {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.evaluate(() => navigator.clipboard.writeText('2028-12-19'));
      await field.press('Control+v');
    } else await field.fill('2028-12-19');
    assert.equal(await clean(field), '19/12/2028');
    await field.press('Alt+ArrowDown');
    const panel = page.getByRole('dialog', { name: 'Escolher data' });
    await panel.getByRole('button', { name: '20 de Dezembro de 2028', exact: true }).click();
    assert.equal(await clean(field), '20/12/2028');
    assert.equal(await payload(), '2028-12-20');
    assert.equal(await field.evaluate((el) => el === document.activeElement), true);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await control.locator('.segment').count(), 0);
    assert.equal(
      await control
        .locator('.hint')
        .first()
        .evaluate((el) => getComputedStyle(el).transitionDuration),
      '0s',
    );
    await page.goto(origin + '/?campos=venda');
    await page.getByRole('button', { name: 'Marcar entrega' }).click();
    const saved = page.getByRole('textbox', { name: /Data de entrega/ });
    assert.equal(await clean(saved), '20/12/2028');
    await page.locator('[name=deliveryStatus]').selectOption('SCHEDULED');
    await saved.fill('21/12/2028');
    await page.route('**/vendas/sale-test?/delivery', async (route) => {
      const fd = await new Response(route.request().postDataBuffer(), {
        headers: { 'content-type': route.request().headers()['content-type'] },
      }).formData();
      assert.equal(fd.get('deliveryDate'), '2028-12-21');
      await route.fulfill({ json: { type: 'success', status: 200, data: {} } });
    });
    const sent = page.waitForResponse((r) => r.url().endsWith('?/delivery'));
    await page.locator('form[action="/vendas/sale-test?/delivery"] [type=submit]').click();
    await sent;
  } finally {
    await page.close();
  }
});

test('new customer dialog keeps actions visible and fades without dropping the form early', async () => {
  for (const [width, height] of [
    [1366, 800],
    [360, 640],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: width < 400 ? 'reduce' : 'no-preference',
    });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      const open = page.getByRole('button', { name: 'Novo cliente' });
      const dialog = page.locator('.customer-dialog');
      await open.click();
      const fades = await dialog.evaluate((el) =>
        el.getAnimations().some((a) => a.transitionProperty === 'opacity'),
      );
      assert.equal(fades, width > 400);
      await dialog.evaluate((el) => Promise.allSettled(el.getAnimations().map((a) => a.finished)));
      const form = dialog.locator('form');
      const name = dialog.locator('input[name=name]');
      assert.ok(await name.evaluate((el) => el === document.activeElement));
      assert.ok(await form.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      const submit = dialog.getByRole('button', { name: 'Criar e selecionar' });
      const bounds = await submit.boundingBox();
      assert.ok(bounds.y + bounds.height <= height && bounds.x + bounds.width <= width);
      if (process.env.SALE_PREVIEW_DIR) {
        await page.screenshot({
          path: path.join(process.env.SALE_PREVIEW_DIR, 'cliente-' + width + '.png'),
        });
      }
      await dialog.locator('textarea').focus();
      assert.deepEqual(await submit.boundingBox(), bounds);
      await page.keyboard.press('Escape');
      if (fades) assert.ok(await dialog.evaluate((el) => !el.open && !!el.querySelector('form')));
      await form.waitFor({ state: 'detached' });
      assert.ok(await open.evaluate((el) => el === document.activeElement));
    } finally {
      await page.close();
    }
  }
});

test('vehicle notes stay readable before the buyer and retain the complete text on acknowledgement', async () => {
  const sale = fixture();
  const notes =
    'Aguardar a confirmação da oficina antes de marcar a entrega.\nConfirmar a segunda chave e os documentos da viatura.\n' +
    Array.from({ length: 28 }, (_, i) => 'Observação de teste ' + (i + 1)).join('\n');
  sale.vehicle.description = notes;
  sale.vehicle.model = 'Série 3 Touring xDrive M Sport';
  fixtureStates.set('long-notes', sale);
  for (const width of [360, 820, 1366]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      extraHTTPHeaders: { 'x-review-case': 'long-notes' },
    });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      await page.evaluate(() => document.fonts.ready);
      const review = page.locator('.vehicle-review');
      const text = review.locator('p');
      const checkbox = review.getByRole('checkbox');
      assert.equal(await text.innerText(), notes);
      await review.getByRole('button', { name: 'Ler tudo' }).waitFor();
      await review.evaluate((el) =>
        Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
      );
      const layout = await review.evaluate((el) => ({
        visible:
          el.scrollWidth <= el.clientWidth &&
          el.querySelector('p').scrollHeight > el.querySelector('p').clientHeight,
        box: el.querySelector('input').getBoundingClientRect().toJSON(),
        bottom: el.getBoundingClientRect().bottom,
        top: el.getBoundingClientRect().top,
        docs: document.querySelector('.sale-documents').getBoundingClientRect().bottom,
        client: document.querySelector('.customer-panel').getBoundingClientRect().top,
        name: document.querySelector('.vehicle-name').getBoundingClientRect().toJSON(),
        plate: document.querySelector('.vehicle-plate').getBoundingClientRect().toJSON(),
      }));
      assert.ok(
        layout.visible &&
          (layout.name.right <= layout.plate.x ||
            layout.name.bottom <= layout.plate.y ||
            layout.plate.bottom <= layout.name.y) &&
          layout.docs <= layout.top &&
          layout.bottom <= layout.client,
        JSON.stringify(layout),
      );
      if (width >= 820)
        assert.ok(
          Math.abs(layout.box.y + layout.box.height / 2 - (layout.top + layout.bottom) / 2) < 1,
          JSON.stringify({ width, layout }),
        );
      assert.equal(await checkbox.isChecked(), false);
      assert.ok(
        await text.evaluate(
          (el) => Math.abs(el.clientHeight - 3 * parseFloat(getComputedStyle(el).lineHeight)) < 1,
        ),
      );
      const open = review.getByRole('button', { name: 'Ler tudo' });
      const modal = page.getByRole('dialog', { name: 'Notas da viatura' });
      const readAppearance = () =>
        review.evaluate(async (el) => {
          await new Promise(requestAnimationFrame);
          const animations = el.getAnimations({ subtree: true });
          await Promise.allSettled(animations.map((a) => a.finished));
          return {
            surface: getComputedStyle(el).backgroundColor,
            accent: getComputedStyle(el, '::before').opacity,
            label: getComputedStyle(el.querySelector('label')).backgroundColor,
            title: getComputedStyle(el.querySelector('h2')).color,
            height: el.getBoundingClientRect().height,
            faded: animations.some(
              (a) =>
                a.transitionProperty === 'background-color' && a.effect.getTiming().duration > 100,
            ),
          };
        });
      if (width === 820) {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
      }
      const unread = await readAppearance();
      if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
        await review.screenshot({
          path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, `nota-pendente-${width}.png`),
        });
      }
      await open.click();
      assert.equal(await modal.locator('p').innerText(), notes);
      assert.ok(await modal.locator('p').evaluate((p) => p.scrollHeight > p.clientHeight));
      if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
        await modal.evaluate((el) => Promise.allSettled(el.getAnimations().map((a) => a.finished)));
        await modal.screenshot({
          path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, `leitura-${width}.png`),
        });
      }
      await page.keyboard.press('Escape');
      assert.equal(await checkbox.isChecked(), false);
      assert.ok(await open.evaluate((el) => el === document.activeElement));
      await open.click();
      await modal.getByRole('button', { name: 'Tomei conhecimento' }).click();
      assert.equal(await checkbox.isChecked(), true);
      assert.ok(await checkbox.evaluate((el) => el === document.activeElement));
      const read = await readAppearance();
      assert.equal(unread.accent, '1');
      assert.equal(read.accent, '0');
      assert.notEqual(read.label, unread.label);
      assert.notEqual(read.surface, unread.surface);
      assert.notEqual(read.title, unread.title);
      assert.equal(read.height, unread.height);
      assert.ok(await text.isVisible());
      assert.equal(read.faded, width !== 820);
      await open.click();
      assert.equal(await modal.locator('p').innerText(), notes);
      assert.equal(await modal.getByRole('button', { name: 'Tomei conhecimento' }).count(), 0);
      await modal.getByRole('button', { name: 'Voltar' }).click();
      assert.equal(await checkbox.isChecked(), true);
      await checkbox.press('Space');
      assert.equal(await checkbox.evaluate((el) => el.validity.valueMissing), true);
      const restored = await readAppearance();
      assert.equal(restored.surface, unread.surface);
      assert.equal(restored.accent, unread.accent);
      const samples = await review.evaluate(async (el) => {
        const points = [];
        function sample() {
          const box = el.getBoundingClientRect();
          const title = el.querySelector('h2').getBoundingClientRect();
          const caption = el.querySelector('#sale-notes-ack').getBoundingClientRect();
          points.push([box.height, title.x - box.x, title.y - box.y, caption.height]);
        }
        sample();
        for (let i = 0; i < 2; i++) {
          el.querySelector('input').click();
          do {
            await new Promise(requestAnimationFrame);
            sample();
          } while (el.getAnimations({ subtree: true }).some((a) => a.playState === 'running'));
        }
        return points;
      });
      for (const point of samples) assert.deepEqual(point.slice(1), samples[0].slice(1));
      assert.equal(samples.at(-1)[0], samples[0][0]);
      const heights = new Set(samples.map((point) => point[0]));
      assert.equal(heights.size, 1, JSON.stringify(samples));
      await checkbox.press('Space');
      assert.equal(await checkbox.evaluate((el) => new FormData(el.form).get(el.name)), notes);
      assert.equal(await text.textContent(), notes);
      if (process.env.SALE_RECEIPTS_PREVIEW_DIR) {
        await page.waitForTimeout(300);
        await page.screenshot({
          path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, `notas-${width}.png`),
          clip: { x: 0, y: 0, width, height: Math.ceil(layout.client) },
        });
        await checkbox.evaluate((el) => el.blur());
        await review.screenshot({
          path: path.join(process.env.SALE_RECEIPTS_PREVIEW_DIR, `nota-confirmada-${width}.png`),
        });
      }
    } finally {
      await page.close();
    }
  }
});

test('registration plate keeps its band and original grouping in the sale and compact vehicle header', async () => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 820 },
    deviceScaleFactor: 2,
  });
  const directory = process.env.SALE_SELECT_PREVIEW_DIR;
  async function checkPlate(heading, value, portuguese = true) {
    const plate = heading.locator('.vehicle-plate');
    const registration = plate.locator('.registration');
    const band = plate.locator('.plate-band');
    assert.equal(await registration.textContent(), value);
    assert.equal(await band.getAttribute('aria-hidden'), 'true');
    assert.equal((await band.textContent()).trim(), portuguese ? 'P' : '');
    assert.equal(await band.locator('svg path').count(), portuguese ? 12 : 0);
    const [frame, strip, text] = await Promise.all([
      plate.boundingBox(),
      band.boundingBox(),
      registration.boundingBox(),
    ]);
    assert.ok(frame.width / frame.height >= 4);
    assert.ok(strip.width / frame.width >= 0.09 && strip.width / frame.width <= 0.13);
    assert.ok(Math.abs(strip.x + strip.width - text.x) <= 1);
    assert.ok(strip.height >= frame.height * 0.8);
  }
  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.reviewReady);
    for (const [width, theme] of [
      [390, 'dark'],
      [520, 'light'],
    ]) {
      await page.setViewportSize({ width, height: 820 });
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      const heading = page.locator('.sale-heading');
      await checkPlate(heading, 'AA-00-AA');
      if (directory)
        await heading.screenshot({ path: path.join(directory, 'matricula-' + theme + '.png') });
    }
    await page.goto(origin + '/?detail=1');
    await page.waitForFunction(() => window.reviewReady);
    const heading = page.locator('.vehicle-heading .header-status');
    await page.setViewportSize({ width: 390, height: 820 });
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await checkPlate(heading, 'AA-00-AA');
      if (directory)
        await heading.screenshot({
          path: path.join(
            directory,
            theme === 'dark' ? 'matricula-compacta.png' : 'matricula-compacta-light.png',
          ),
        });
    }
    const historical = fixture('detail');
    historical.vehicle.licensePlate = 'AB-12-34';
    fixtureStates.set('historical-plate', historical);
    await page.setExtraHTTPHeaders({ 'x-review-case': 'historical-plate' });
    await page.goto(origin);
    await page.waitForFunction(() => window.reviewReady);
    await checkPlate(page.locator('.sale-heading'), 'AB-12-34');
    await page.goto(origin + '/?detail=1');
    await page.waitForFunction(() => window.reviewReady);
    await checkPlate(heading, 'AB-12-34');
    const imported = fixture('detail');
    imported.vehicle.licensePlate = 'AB 123-CD';
    fixtureStates.set('imported-plate', imported);
    await page.setExtraHTTPHeaders({ 'x-review-case': 'imported-plate' });
    await page.reload();
    await page.waitForFunction(() => window.reviewReady);
    await checkPlate(heading, 'AB 123-CD', false);
    if (directory) await heading.screenshot({ path: path.join(directory, 'matricula-neutra.png') });
  } finally {
    await page.close();
  }
});

test('trade-in brand search keeps the registered selection distinct from keyboard focus', async () => {
  const page = await browser.newPage({ viewport: { width: 520, height: 820 } });
  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.reviewReady);
    await page.getByRole('checkbox', { name: /Cliente entrega carro/ }).check();
    const brand = page.getByRole('combobox', { name: 'Marca', exact: true });
    const model = page.locator('[name="tradeIn.model"]');
    await model.fill('Modelo de teste');
    await alignField(brand, 142);
    await brand.fill('citroen');
    await page.getByRole('option', { name: 'Citroën', exact: true }).waitFor();
    await brand.press('Enter');
    const saved = page.locator('[name="tradeIn.brand"]');
    assert.equal(await saved.inputValue(), 'Citroën');
    await brand.fill('BMW');
    await page.getByRole('option', { name: 'BMW', exact: true }).click();
    assert.equal(await saved.inputValue(), 'BMW');
    assert.equal(await model.inputValue(), 'Modelo de teste');
    await page.mouse.move(1, 1);
    await brand.press('ArrowDown');
    await brand.press('ArrowDown');
    const panel = page.getByRole('listbox', { name: 'Marcas registadas' });
    await page.waitForFunction(
      () => document.querySelector('.brand-list:popover-open')?.style.opacity === '',
    );
    assert.equal(await panel.locator('[aria-selected=true]').innerText(), 'BMW');
    assert.notEqual(await panel.locator('[data-active]').innerText(), 'BMW');
    assert.equal(
      await panel.locator('[data-active]').getAttribute('id'),
      await brand.getAttribute('aria-activedescendant'),
    );
    assert.equal(await brand.evaluate((el) => el === document.activeElement), true);
    const field = await page.locator('.brand-control').boundingBox();
    const box = await panel.boundingBox();
    assert.ok(
      Math.abs(box.x - field.x) < 1 &&
        Math.abs(box.width - field.width) < 1 &&
        Math.abs(box.y - field.y - field.height - 6) < 1,
      JSON.stringify({ box, field }),
    );
    if (process.env.SALE_SELECT_PREVIEW_DIR) {
      await panel
        .locator('img')
        .evaluateAll((imgs) => Promise.allSettled(imgs.map((img) => img.decode())));
      const clip = {
        x: Math.max(0, Math.floor(field.x - 12)),
        y: Math.max(0, Math.floor(field.y - 30)),
        width: Math.ceil(field.width + 24),
        height: Math.ceil(box.y + box.height - field.y + 46),
      };
      await page.screenshot({
        clip,
        path: path.join(process.env.SALE_SELECT_PREVIEW_DIR, 'marcas-retoma.png'),
      });
    }
    await brand.press('Escape');
    assert.equal(await saved.inputValue(), 'BMW');
    await brand.fill('xyz-ficticia');
    await page
      .getByText('Sem resultados. Escolhe uma marca registada.', { exact: false })
      .waitFor();
    assert.equal(await saved.inputValue(), '');
    assert.equal(await brand.evaluate((el) => el.checkValidity()), false);
    await brand.press('Tab');
    assert.equal(await brand.getAttribute('aria-expanded'), 'false');
  } finally {
    await page.close();
  }
});

test('expenses, stock filters, publication and sale corrections use canonical quantities', async () => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('pageerror', (error) => console.error(error.message));
  const posts = [];
  await page.route(
    /\?\/(addExpense|updateExpense|publish|commission|reviewCancellation)$/,
    async (route) => {
      const body = await new Response(route.request().postDataBuffer(), {
        headers: { 'content-type': route.request().headers()['content-type'] },
      }).formData();
      posts.push(Object.fromEntries(body));
      await route.fulfill({ json: { type: 'success', status: 200, data: {} } });
    },
  );
  try {
    await page.goto(origin + '/?campos=financeiro');
    await page.getByRole('button', { name: /^Filtros/, expanded: false }).click();
    const from = page.getByRole('textbox', { name: /Despesa desde/ });
    await from.pressSequentially('3102');
    await from.press('Tab');
    assert.equal(await page.evaluate(() => window.reviewNavigation), undefined);
    await from.fill('18/12/2026');
    await from.press('Tab');
    await page.waitForFunction(
      () =>
        new URL(window.reviewNavigation?.href || location.href).searchParams.get('dateFrom') ===
        '2026-12-18',
    );
    await page.getByRole('button', { name: 'Nova despesa' }).click();
    for (const [action, amount] of [
      ['addExpense', '1250.90'],
      ['updateExpense', '1780.60'],
    ]) {
      if (action === 'updateExpense') {
        await page.getByRole('button', { name: 'Mais opções de Renda de teste' }).click();
        await page.getByRole('menuitem', { name: 'Editar despesa' }).click();
      }
      const form = page.locator('form[action="/financeiro?/' + action + '"]');
      if (action === 'addExpense') {
        assert.equal(await form.locator('[name=category]').inputValue(), '');
        await form.locator('[name=category]').selectOption('RENT');
      }
      const field = form.locator('[name=amount]');
      if (action === 'updateExpense') assert.equal(await field.inputValue(), '1\u00a0500,05');
      await form.locator('[name=description]').fill('Renda de teste');
      const date = form.locator('[name=date]');
      if (action === 'updateExpense')
        assert.equal((await date.inputValue()).replace(/\s/g, ''), '01/12/2026');
      await date.fill('');
      await date.pressSequentially('19122026');
      await field.fill(amount.replace('.', ','));
      await form.locator('[type=submit]').click();
      await form.waitFor({ state: 'hidden' });
      assert.equal(posts.at(-1).amount, amount);
      assert.equal(posts.at(-1).date, '2026-12-19');
    }
    await page.goto(origin + '/?campos=filtros');
    await page.getByRole('button', { name: /^Filtros/, expanded: false }).click();
    await page.getByRole('button', { name: 'Ano e quilometragem', exact: true }).click();
    const distance = page.getByRole('textbox', { name: 'Quilometragem mín.' });
    await distance.fill('125000');
    assert.equal(await distance.inputValue(), '125\u00a0000');
    await page.waitForFunction(() => window.reviewNavigation?.href.includes('mileageMin=125000'));
    const year = page.getByRole('textbox', { name: 'Ano máximo' });
    await year.fill('2026');
    assert.equal(await year.inputValue(), '2026');
    await page.waitForFunction(() => window.reviewNavigation?.href.includes('yearMax=2026'));
    await page.goto(origin + '/?campos=publicar');
    await page.locator('[name=salePrice]').fill('15950,87');
    await page.locator('[name=description]').fill('Viatura fictícia para teste');
    assert.ok(await page.getByText('Lucro projetado').isVisible());
    await page.locator('form [type=submit]').click();
    await page.waitForFunction(() => !document.querySelector('form [type=submit]').disabled);
    assert.equal(posts.at(-1).salePrice, '15950.87');
    await page.goto(origin + '/?campos=venda');
    await page.getByRole('button', { name: 'Registar recebimento' }).click();
    const received = page.locator('[name=receivedOn]');
    await received.fill('31/12/2099');
    assert.equal(await received.evaluate((el) => el.checkValidity()), false);
    await received.fill('10/01/2020');
    assert.equal(
      await received.evaluate((el) => el.checkValidity() && new FormData(el.form).get(el.name)),
      '2020-01-10',
    );
    await received
      .locator('xpath=ancestor::form')
      .getByRole('button', { name: 'Cancelar' })
      .click();
    await page.goto(origin + '/?campos=venda&secao=resultado');
    await page.getByRole('button', { name: /Editar comissão de financiamento/ }).click();
    const commission = page.locator('input[name=commission]');
    assert.equal(await commission.inputValue(), '1\u00a0230,00');
    await commission.fill('10000000000');
    assert.equal(await commission.evaluate((el) => el.checkValidity()), false);
    await commission.fill('1320,70');
    const sentCommission = page.waitForResponse((r) => r.url().endsWith('?/commission'));
    await commission.locator('xpath=ancestor::form').locator('[type=submit]').click();
    assert.equal(new URL((await sentCommission).url()).pathname, '/vendas/sale-test');
    assert.equal(posts.at(-1).commission, '1320.70');
    await page.getByRole('button', { name: 'Anular ou corrigir' }).click();
    await page.getByRole('button', { name: /Quero desfazer o negócio/ }).click();
    await page.getByRole('button', { name: /Fica no stand/ }).click();
    const purchase = page.getByRole('textbox', { name: 'Valor de entrada' });
    assert.equal(await purchase.inputValue(), '3\u00a0500,05');
    await purchase.fill('4295,80');
    await page.getByRole('textbox', { name: 'Data de entrada' }).fill('18/12/2026');
    const review = page.waitForResponse((r) => r.url().endsWith('?/reviewCancellation'));
    await page.getByRole('button', { name: 'Rever alteração' }).click();
    await review;
    assert.equal(posts.at(-1).independentPurchasePrice, '4295.80');
    assert.equal(posts.at(-1).independentAcquisitionDate, '2026-12-18');
  } finally {
    await page.close();
  }
});

test('sale origin opens only from the control, not the caption or the gap beside it', async () => {
  for (const width of [1440, 390]) {
    const mobile = width === 390;
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      hasTouch: mobile,
      reducedMotion: 'reduce',
    });
    try {
      await page.goto(origin, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(() => window.reviewReady, null, { timeout: 60000 });
      const field = page.getByRole('combobox', { name: 'Origem do negócio' });
      const caption = page.getByText('Origem do negócio', { exact: true });
      const menu = page.getByRole('listbox', { name: 'Origem do negócio' });
      await page.evaluate(() => document.fonts.ready);
      await alignField(field, 240);
      await page.waitForFunction(
        () => document.querySelector('.documents.draft').style.getPropertyValue('--fold') === '1',
      );
      await alignField(field, 240);
      const label = await caption.boundingBox();
      const box = await field.boundingBox();
      const click = (x, y) => (mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
      const clickTitle = () => click(label.x + 30, label.y + label.height / 2);
      await clickTitle();
      assert.notEqual(await field.getAttribute('aria-expanded'), 'true');
      if (mobile) await click(box.x + 20, box.y - 4);
      else await click(box.x - 20, box.y + box.height / 2);
      assert.notEqual(await field.getAttribute('aria-expanded'), 'true');
      const position = { x: 20, y: box.height / 2 };
      if (mobile) await field.tap({ position, timeout: 4000 });
      else await field.click({ position, timeout: 4000 });
      assert.equal(await field.getAttribute('aria-expanded'), 'true', String(width));
      await menu.waitFor({ timeout: 4000 });
      await clickTitle();
      assert.notEqual(await field.getAttribute('aria-expanded'), 'true');
      await field.press('Space');
      await menu.waitFor({ timeout: 4000 });
      await page.keyboard.press('Escape');
      assert.notEqual(await field.getAttribute('aria-expanded'), 'true');
    } finally {
      await page.close();
    }
  }
});

test('simple select rows in the sale form', async () => {
  const page = await browser.newPage({ viewport: { width: 520, height: 820 } });
  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.reviewReady);
    await page.getByRole('checkbox', { name: /Cliente entrega carro/ }).check();
    await page
      .locator('.trade-fields')
      .evaluate((el) => Promise.all(el.getAnimations().map((anim) => anim.finished)));
    await page.waitForFunction(
      () => document.querySelector('.documents.draft').style.getPropertyValue('--fold') === '1',
    );
    const source = page.getByRole('combobox', { name: 'Origem do negócio' });
    const fuel = page.locator('[name="tradeIn.fuel"]');
    for (const [field, value, file] of [
      [source, 'WEBSITE', 'origem'],
      [fuel, 'DIESEL', 'combustivel'],
    ]) {
      await field.selectOption(value);
      await alignField(field, 140);
      await page.mouse.move(0, 0);
      await field.press('Space');
      const menu = page.locator('.crm-simple-options:popover-open');
      await menu.waitFor();
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(
        () => document.querySelector('.crm-simple-options:popover-open')?.style.opacity === '',
      );
      await menu.evaluate(async (el) => {
        await document.fonts.ready;
        await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished));
      });
      assert.equal(
        await menu.locator('[aria-selected="true"]').innerText(),
        await field.evaluate((el) => el.selectedOptions[0].label),
      );
      const selected = menu.getByRole('option', { selected: true }),
        focused = menu.locator('[data-active]');
      assert.equal(await selected.count(), 1);
      assert.equal(await selected.locator('.origin-icon').count(), field === source ? 1 : 0);
      const bounds = await menu.boundingBox();
      const anchorBox = await field.boundingBox();
      assert.ok(Math.abs(bounds.y - anchorBox.y - anchorBox.height - 6) < 1);
      const fieldStyle = await field.evaluate((el) => {
        const probe = document.createElement('span');
        el.parentElement.append(probe);
        probe.style.color = 'var(--brand-focus)';
        const style = getComputedStyle(el);
        const colors = [style.borderTopColor, getComputedStyle(probe).color];
        probe.remove();
        return { colors, shadow: style.boxShadow, radius: style.borderBottomLeftRadius };
      });
      for (const theme of ['dark', 'light']) {
        await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme);
        const colors = await field.evaluate(async (el) => {
          await new Promise(requestAnimationFrame);
          await Promise.allSettled(el.getAnimations().map((a) => a.finished));
          const probe = document.createElement('span');
          el.parentElement.append(probe);
          probe.style.color = 'var(--color-control, var(--color-bg-0))';
          const surface = getComputedStyle(probe).color;
          const list = document.getElementById(el.getAttribute('aria-controls'));
          probe.style.background = 'color-mix(in srgb, var(--color-bg-0) 65%, var(--color-bg-1))';
          const darkMenu = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return {
            surface,
            field: getComputedStyle(el).backgroundColor,
            darkMenu,
            menu: getComputedStyle(list).backgroundColor,
            marker: getComputedStyle(list.querySelector('[aria-selected="true"]'), '::after')
              .opacity,
            otherMarker: getComputedStyle(list.querySelector('[data-active]'), '::after').opacity,
            selected: getComputedStyle(list.querySelector('[aria-selected="true"]'))
              .backgroundColor,
            focus: getComputedStyle(list.querySelector('[data-active]')).outlineStyle,
          };
        });
        assert.equal(
          colors.field,
          colors.surface,
          file + ' preserves its input surface in ' + theme,
        );
        if (theme === 'dark') assert.equal(colors.menu, colors.darkMenu);
        assert.equal(colors.marker, '1');
        assert.equal(colors.otherMarker, '0');
        assert.notEqual(colors.selected, 'rgba(0, 0, 0, 0)');
        assert.equal(colors.focus, 'solid');
        if (process.env.SALE_SELECT_PREVIEW_DIR) {
          const anchor = await field.boundingBox(),
            box = await menu.boundingBox();
          const clip = {
            x: Math.floor(anchor.x - 12),
            y: Math.floor(anchor.y - 33),
            width: Math.ceil(anchor.width + 24),
            height: Math.ceil(box.y + box.height - anchor.y + 48),
          };
          const suffix = theme === 'light' ? '-claro' : '';
          await page.screenshot({
            path: path.join(process.env.SALE_SELECT_PREVIEW_DIR, file + suffix + '.png'),
            clip,
          });
        }
      }
      await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      assert.equal(fieldStyle.colors[0], fieldStyle.colors[1], file + ' border');
      assert.ok(parseFloat(fieldStyle.radius) > 0, file + ' retains its rounded corner');
      assert.notEqual(fieldStyle.shadow, 'none', file + ' focus ring');
      assert.notEqual(await selected.innerText(), await focused.innerText());
      const next = await focused.innerText();
      await focused.locator('.option-label').hover();
      assert.equal(await menu.getAttribute('data-navigation'), 'pointer');
      assert.equal(await focused.evaluate((el) => getComputedStyle(el).outlineStyle), 'none');
      assert.equal(await selected.evaluate((el) => getComputedStyle(el, '::after').width), '16px');
      assert.equal(await field.inputValue(), value);
      const menuId = await menu.getAttribute('id');
      await focused.locator('.option-label').click();
      assert.equal(await field.evaluate((el) => el.selectedOptions[0].label), next);
      const exit = await page.evaluate(async (id) => {
        const el = document.getElementById(id);
        while (el?.isConnected && !el.style.opacity) await new Promise(requestAnimationFrame);
        const matrix = new DOMMatrix(getComputedStyle(el).transform);
        return {
          inert: el.inert,
          scale: [matrix.a, matrix.d],
          closing: el.style.opacity !== '' && matrix.f <= 0,
        };
      }, menuId);
      assert.deepEqual(exit, { inert: true, scale: [1, 1], closing: true });
      await page.waitForFunction((id) => !document.getElementById(id), menuId);
    }
    if (process.env.SALE_SELECT_RECORD_DIR) {
      await source.selectOption('WEBSITE');
      await alignField(source, 140);
      await page.mouse.move(0, 0);
      const anchor = await source.boundingBox();
      const clip = {
        x: Math.floor(anchor.x - 12),
        y: Math.floor(anchor.y - 33),
        width: Math.ceil(anchor.width + 24),
        height: 420,
      };
      const stop = await recordControl(page, clip, 'select-preview.json');
      await page.waitForTimeout(500);
      await source.click();
      await page.waitForTimeout(460);
      await source.press('ArrowDown');
      await page.waitForTimeout(520);
      await source.press('ArrowDown');
      await page.waitForTimeout(480);
      await source.press('Enter');
      await page.waitForTimeout(520);
      await source.click();
      await page.waitForTimeout(520);
      await source.press('Escape');
      await page.waitForTimeout(260);
      await stop();
    }
  } finally {
    await page.close();
  }
});

test('simple selects always open below and expose the last option', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 450 }, hasTouch: true });
  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.reviewReady);
    await page.getByRole('checkbox', { name: /Cliente entrega carro/ }).check();
    await page
      .locator('.trade-fields')
      .evaluate((el) => Promise.all(el.getAnimations().map((anim) => anim.finished)));
    await page.waitForFunction(
      () => document.querySelector('.documents.draft').style.getPropertyValue('--fold') === '1',
    );
    const source = page.getByRole('combobox', { name: 'Origem do negócio' });
    const fuel = page.locator('[name="tradeIn.fuel"]');
    for (const field of [source, fuel]) {
      await alignField(field, 404);
      const space = await field.evaluate((el) => innerHeight - el.getBoundingClientRect().bottom);
      assert.ok(space < 12, JSON.stringify({ field: await field.getAttribute('name'), space }));
      if (field === source) await field.tap();
      else await field.press('Space');
      const menu = page.getByRole('listbox');
      await menu.waitFor();
      const frames = await menu.evaluate(async (el) => {
        const values = new Set();
        while (el.style.opacity) {
          if (el.style.clipPath || [...el.children].some((child) => child.style.opacity))
            throw new Error('Rows should move as one surface');
          values.add(el.style.opacity);
          await new Promise(requestAnimationFrame);
        }
        return values.size;
      });
      assert.ok(frames >= 2, 'the surface fades in progressively');
      const box = await menu.boundingBox(),
        anchor = await field.boundingBox();
      assert.ok(Math.abs(box.y - anchor.y - anchor.height - 6) <= 1 && box.y + box.height <= 450);
      assert.ok(await menu.evaluate((el) => el.scrollHeight > el.clientHeight));
      const last = menu.getByRole('option').last();
      const lastValue = await field.evaluate((el) => el.options[el.options.length - 1].value);
      if (field === source) {
        await menu.hover();
        await page.mouse.wheel(0, 1000);
        await page.waitForFunction(
          () => document.querySelector('.crm-simple-options:popover-open').scrollTop > 0,
        );
      } else {
        await page.keyboard.press('End');
      }
      const lastBox = await last.boundingBox();
      assert.ok(lastBox.y >= box.y && lastBox.y + lastBox.height <= box.y + box.height);
      if (field === source) await last.tap();
      else await page.keyboard.press('Enter');
      assert.equal(await field.inputValue(), lastValue);
      assert.equal(await field.evaluate((el) => el === document.activeElement), true);
      assert.equal(await menu.count(), 0);
      await page.waitForFunction(() => !document.querySelector('.crm-simple-options[inert]'));
    }
    await fuel.press('Space');
    await page.waitForTimeout(70);
    await fuel.press('Escape');
    await page.waitForTimeout(25);
    const shrinking = await page
      .locator('.crm-simple-options[inert]')
      .evaluate((el) => el.style.opacity);
    await fuel.press('Space');
    assert.ok(shrinking && (await menuIsOpening()));
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    async function menuIsOpening() {
      return page.getByRole('listbox').evaluate((el) => el.style.opacity !== '');
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await fuel.press('Space');
    const menu = page.locator('.crm-simple-options:popover-open');
    assert.equal(await menu.evaluate((el) => getComputedStyle(el).transitionDuration), '0s');
    await page.keyboard.press('Escape');
    assert.equal(await menu.count(), 0);
    assert.equal(await fuel.inputValue(), 'LPG');
  } finally {
    await page.close();
  }
});
before(async () => {
  await mkdir(path.join(appRoot, '.svelte-kit'), { recursive: true });
  directory = await mkdtemp(path.join(appRoot, '.svelte-kit/sale-document-warning-'));
  const write = (name, value) => writeFile(path.join(directory, name), value);
  await write('package.json', '{"type":"module"}');
  await write('review.css', "@import '../../src/app.css';\n@source '../../src';");
  await write(
    'App.svelte',
    `<script>import {onMount} from 'svelte';import EditPage from '$edit';import DetailPage from '$detail';import HomepageHighlightsEditor from '$lib/components/vehicle/HomepageHighlightsEditor.svelte';import VehicleTable from '$lib/components/vehicle/VehicleTable.svelte';import {Toaster} from 'svelte-sonner';let {data,detail=false,mode=""}=$props();let returned=$state(false);onMount(()=>{const navigate=()=>returned=true;window.addEventListener("fixture-navigate",navigate);return()=>window.removeEventListener("fixture-navigate",navigate);});onMount(()=>{const refresh=()=>{if(window.reviewNextData)data=structuredClone(window.reviewNextData);};window.addEventListener('fixture-invalidate',refresh);return()=>window.removeEventListener('fixture-invalidate',refresh);});</script><main style="max-width:1280px;margin:auto;padding:96px 20px 40px">{#if returned}<h1>Destino confirmado</h1><p>{window.reviewSavedModel}</p>{:else if mode === "highlights"}<HomepageHighlightsEditor editor={data.editor} selectedVehicleId={data.selectedVehicleId}/>{:else if mode === "list"}<VehicleTable items={data.items}/>{:else if detail}<DetailPage {data}/>{:else}<EditPage {data}/>{/if}</main><Toaster/>`,
  );
  await write(
    'client.js',
    `import './review.css';import '../../test/fixtures/brand.ts';import {installSimpleSelects} from '$lib/forms/simpleSelect';import {hydrate} from 'svelte';import App from './App.svelte';hydrate(App,{target:document.querySelector('#app'),props:{data:window.reviewData,detail:window.reviewDetail,mode:window.reviewMode}});installSimpleSelects();window.reviewReady=true;`,
  );
  await write(
    'ssr.js',
    `import {render} from 'svelte/server';import App from './App.svelte';export const html=(data,detail,mode)=>render(App,{props:{data,detail,mode}}).body;`,
  );
  await write(
    'stores.js',
    "import {readable} from 'svelte/store';export const navigating=readable(null);export const page=readable({data:{currentUser:{role:'ADMIN'},access:{editCatalog:true,createVehicle:true,socialPublishing:true}},url:new URL('http://localhost/')});",
  );
  await write(
    'numeric-workflows.js',
    `
    import './review.css';import '../../test/fixtures/brand.ts';
    import { mount } from 'svelte';
    import Finance from '../../src/routes/(app)/financeiro/+page.svelte';
    import Publish from '../../src/routes/(app)/viaturas/[id]/publicar/+page.svelte';
    import Filters from '$lib/components/vehicle/VehicleFilters.svelte';
    import Sale from '../../src/routes/(app)/vendas/[id]/+page.svelte';
    const expense = {id:'expense-fixture',description:'Renda de teste',category:'RENT',amount:'1500.05',date:'2026-12-01'};
    const tradeIn = {brand:'Renault',model:'Clio',year:2016,mileage:123456,fuel:'DIESEL',allowanceValue:'3500.05',disposition:'STOCK'};
    const sale = {id:'sale-test',saleDate:'2026-12-01',vehicle:window.reviewData.vehicle,customer:window.reviewData.customers[0],
      commissionGross:'1230.00',commission:'1000',commissionVat:'230',salePrice:'15950.87',tradeIn,deliveryDate:'2028-12-20',deliveryStatus:'PENDING'};
    const workflows = {
      financeiro: [Finance, {data:{expensesFilters:{},expenses:{items:[expense],total:1,totalSum:expense.amount,page:1,totalPages:1,pageSize:25}}}],
      filtros: [Filters, {filters:{}}],
      publicar: [Publish, {data:window.reviewData}],
      venda: [Sale, {data:{sale,coverPhoto:null,timeline:Promise.resolve({items:[],total:0,page:1,pageSize:100,pageCount:1}),resolutionContext:{deletionBlockers:[],tradeInDeletionBlockers:[],followingVehicles:[],
        tradeIn:{purchasePrice:'3500.05',acquisitionDate:'2026-12-01'}}}}],
    };
    const [component,props] = workflows[new URLSearchParams(location.search).get('campos')];
    if(component===Sale)history.replaceState(null,'','/vendas/sale-test'+location.search);
      mount(component,{target:document.querySelector('main'),props});`,
  );
  await write('paths.js', "export const base='';");
  await write(
    'state.js',
    "export const page = { data:{currentUser:{id:'local-review'}}, get url() { return new URL(window.location.href); } };",
  );
  await write('environment.js', "export const browser = typeof window !== 'undefined';");
  await write(
    'navigation.js',
    "import {hasUnsavedForms} from '$lib/forms/formFeedback';export const afterNavigate=(callback)=>{if(typeof window!=='undefined')queueMicrotask(()=>callback({from:window.reviewFrom?{url:new URL(window.reviewFrom,location.origin)}:null,to:{url:new URL(location.href)}}));};export const goto=async(href,options)=>{window.reviewNavigation={href,options,dirty:hasUnsavedForms()};if(window.reviewSimulateNavigation){history.pushState({},'',href);window.dispatchEvent(new Event('fixture-navigate'));}};export const invalidateAll=async()=>{if(typeof window!=='undefined')window.dispatchEvent(new Event('fixture-invalidate'));};",
  );
  await write('public.js', "export const PUBLIC_WEBSITE_URL='http://website.fixture';");
  await write(
    'session.js',
    'export const sessionFetch=(...args)=>fetch(...args);export const refreshCrmSession=async()=>{};',
  );
  await write(
    'enhance.js',
    `export function enhance(form,callback){const submit=async event=>{event.preventDefault();let cancelled=false;const formData=new FormData(form,event.submitter);const handler=await callback({formElement:form,formData,action:new URL(form.action),cancel(){cancelled=true;}});if(cancelled)return;const response=await fetch(form.action,{method:'POST',body:formData});const result=await response.json();await handler?.({result,update:async()=>{window.dispatchEvent(new Event('fixture-invalidate'));}});};form.addEventListener('submit',submit);return {destroy(){form.removeEventListener('submit',submit);}};}`,
  );
  server = httpServer(async (req, res) => {
    if (req.url.startsWith('/?campos=')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        await vite.transformIndexHtml(
          '/',
          '<main></main><script>window.reviewData=' +
            JSON.stringify(fixture()) +
            '</script><script type="module" src="/numeric-workflows.js"></script>',
        ),
      );
      return;
    }
    if (req.url.startsWith('/viaturas/')) {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<h1>Ficha de teste</h1>');
      return;
    }
    if (req.url === '/' || req.url.startsWith('/?') || req.url.startsWith('/site/destaques')) {
      try {
        const mode = req.url.includes('/site/destaques')
            ? 'highlights'
            : req.url.includes('list=1')
              ? 'list'
              : '',
          data = fixtureStates.get(req.headers['x-review-case']) ?? fixture(req.url),
          detail = req.url.includes('detail'),
          module = await vite.ssrLoadModule('/ssr.js');
        const html = await vite.transformIndexHtml(
          '/',
          `<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>window.reviewData=${JSON.stringify(data)};window.reviewDetail=${detail};window.reviewMode=${JSON.stringify(mode)}</script><div id="app">${module.html(data, detail, mode)}</div><script type="module" src="/client.js"></script></body></html>`,
        );
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(html);
      } catch (e) {
        res.writeHead(500);
        res.end(String(e));
      }
      return;
    }
    vite.middlewares(req, res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = 'http://127.0.0.1:' + server.address().port;
  vite = await createServer({
    configFile: false,
    root: directory,
    plugins: [tailwindcss(), svelte({ configFile: false })],
    ssr: { noExternal: ['lucide-svelte', 'svelte-sonner'] },
    resolve: {
      alias: [
        {
          find: '$detail',
          replacement: path.join(appRoot, 'src/routes/(app)/viaturas/[id]/+page.svelte'),
        },
        {
          find: '$edit',
          replacement: path.join(appRoot, 'src/routes/(app)/viaturas/[id]/vender/+page.svelte'),
        },
        { find: '$lib/auth/session', replacement: path.join(directory, 'session.js') },
        { find: '$lib/auth/enhance', replacement: path.join(directory, 'enhance.js') },
        { find: '$app/navigation', replacement: path.join(directory, 'navigation.js') },
        { find: '$app/state', replacement: path.join(directory, 'state.js') },
        { find: '$app/environment', replacement: path.join(directory, 'environment.js') },
        { find: '$app/stores', replacement: path.join(directory, 'stores.js') },
        { find: '$app/paths', replacement: path.join(directory, 'paths.js') },
        { find: '$env/static/public', replacement: path.join(directory, 'public.js') },
        { find: '$lib', replacement: path.join(appRoot, 'src/lib') },
      ],
    },
    server: {
      middlewareMode: true,
      hmr: { server, host: '127.0.0.1', clientPort: Number(new URL(origin).port) },
      fs: {
        allow: [
          path.resolve(appRoot, '../..'),
          await realpath(path.resolve(appRoot, '../../node_modules')),
        ],
      },
    },
    optimizeDeps: { entries: ['client.js'], include: ['heic-to/next'] },
    logLevel: 'error',
  });
  browser =
    process.env.PLAYWRIGHT_BROWSER_NAME === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({
          headless: true,
          channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || 'chrome',
        });
});
after(async () => {
  await browser?.close();
  await vite?.close();
  if (server) {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});

for (const scenario of ['normal', 'pending', 'blocked'])
  test(`sale document warning: ${scenario}`, { timeout: 120000 }, async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 900 } }),
      page = await context.newPage();
    let posts = 0;
    await page.route('**/vender/oportunidades?*', (route) =>
      route.fulfill({ json: { items: [] } }),
    );
    await page.route('**/?/submit', async (route) => {
      posts++;
      assert.match(
        route.request().postDataBuffer().toString(),
        /name="salePrice"\r?\n\r?\n19000\r?\n/,
      );
      if (scenario === 'normal') {
        assert.match(route.request().postDataBuffer().toString(), /garantia-demo\.pdf/);
        assert.match(
          route.request().postDataBuffer().toString(),
          /name="deliveryDate"\r?\n\r?\n2027-03-14\r?\n/,
        );
      }
      assert.match(route.request().postData() ?? '', /WALK_IN/);
      await route.fulfill({
        json: { type: 'failure', status: 422, data: { error: 'Falha de teste: dados mantidos.' } },
      });
    });
    try {
      await page.goto(`${origin}/?${scenario}`);
      await page.waitForFunction(() => window.reviewReady);
      if (scenario === 'normal') {
        await page.setViewportSize({ width: 1440, height: 900 });
        for (const width of [390, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate(() => document.fonts.ready);
          await page.evaluate(
            () =>
              new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          );
          await page
            .locator('.sale-documents')
            .evaluate((el) =>
              Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
            );
          const notes = await page.locator('.vehicle-review').boundingBox();
          const customer = await page.locator('.customer-panel').boundingBox();
          const heading = await page.locator('.sale-heading').boundingBox();
          assert.ok(
            heading.y + heading.height <= notes.y + 0.5 &&
              notes.y + notes.height <= customer.y + 0.5,
            JSON.stringify({ width, heading, notes, customer }),
          );
          if (process.env.SALE_PREVIEW_DIR) {
            await page.screenshot({
              path: path.join(process.env.SALE_PREVIEW_DIR, 'notas-venda-' + width + '.png'),
              clip: { x: 0, y: 0, width, height: Math.ceil(customer.y + 8) },
            });
          }
        }
        assert.equal(await page.locator('.documents-dock,.section-list').count(), 0);
        await page.setViewportSize({ width: 390, height: 900 });
      }
      if (scenario === 'blocked') {
        let requests = 0;
        await page.route('**/clientes/pesquisar?*', (route) => {
          requests++;
          return route.fulfill({ status: 503, body: '' });
        });
        const search = page.getByRole('searchbox');
        await search.fill('zzzzsemcorrespondencia'.repeat(5));
        await page.getByText('Nenhum cliente encontrado.').waitFor();
        await page.waitForTimeout(350);
        assert.equal(requests, 0);
        const createBuyer = page
          .locator('.customer-list')
          .getByRole('button', { name: 'Criar cliente' });
        assert.ok(await createBuyer.isVisible());
        assert.equal(
          await createBuyer.evaluate((el) => getComputedStyle(el).textDecorationLine),
          'none',
        );
        await createBuyer.click();
        await page.locator('.customer-dialog[open]').waitFor();
        await page.keyboard.press('Escape');
        await search.fill('');
      }
      const price = page.locator('[name=salePrice]');
      if (scenario === 'normal') {
        const search = page.getByRole('searchbox');
        await search.click();
        await search.press('Shift+Tab');
        await page.keyboard.press('Tab');
        assert.ok(
          await search.evaluate((el) => {
            const inner = getComputedStyle(el);
            const outer = getComputedStyle(el.parentElement);
            return (
              el === document.activeElement &&
              inner.boxShadow === 'none' &&
              inner.outlineStyle === 'none' &&
              inner.borderTopWidth === '0px' &&
              outer.boxShadow !== 'none'
            );
          }),
          'keyboard focus is visible on the whole buyer search field only',
        );
      }
      await page.getByRole('button', { name: 'Selecionar cliente', exact: true }).click();
      assert.equal(
        await page.getByRole('searchbox').evaluate((el) => el === document.activeElement),
        true,
      );
      assert.equal(
        await page.locator('.customer-search').evaluate((el) => {
          const probe = document.createElement('span');
          probe.style.color = 'var(--brand-focus)';
          el.append(probe);
          const matches = getComputedStyle(el).borderTopColor === getComputedStyle(probe).color;
          probe.remove();
          return matches;
        }),
        true,
      );
      if (scenario === 'normal') {
        const search = page.getByRole('searchbox');
        const rows = page.locator('.customer-option');
        let failSearch = true;
        const list = page.locator('.customer-list');
        const initialHeight = await list.evaluate((el) => el.offsetHeight);
        await page.route('**/clientes/pesquisar?*', (route) =>
          failSearch
            ? route.fulfill({ status: 503, body: '' })
            : route.fulfill({
                json: {
                  items: ['Diogo', 'Duarte'].map((name) => ({
                    id: 'remote-' + name,
                    name,
                    nif: '',
                    phone: '',
                    _count: { sales: 0 },
                  })),
                  total: 2,
                },
              }),
        );
        await search.fill('zzzzzzzzzzz');
        assert.equal(await page.getByText('Nenhum cliente encontrado.').count(), 0);
        await page
          .locator('.customer-search')
          .getByRole('status', { name: '' })
          .filter({ hasText: 'A pesquisar…' })
          .waitFor();
        await page.getByRole('button', { name: 'Tentar novamente' }).waitFor();
        assert.ok((await list.evaluate((el) => el.offsetHeight)) < initialHeight);
        await search.fill('d');
        assert.deepEqual(await rows.locator('.font-display').allTextContents(), ['Diogo']);
        await page.getByText('Resultados locais').waitFor();
        assert.equal(await page.getByText('Não foi possível concluir a pesquisa.').count(), 0);
        await page.waitForFunction(() => {
          const el = document.querySelector('.customer-list');
          return (
            el.offsetHeight ===
            el.querySelector('.customer-option').offsetHeight +
              2 * parseFloat(getComputedStyle(el).paddingTop)
          );
        });
        failSearch = false;
        await page.getByRole('button', { name: 'Repetir pesquisa' }).click();
        await page.getByRole('button', { name: /Duarte/ }).waitFor();
        assert.deepEqual(await rows.locator('.font-display').allTextContents(), [
          'Diogo',
          'Duarte',
        ]);
        await page.waitForFunction(() => {
          const el = document.querySelector('.customer-list');
          return (
            el.offsetHeight ===
            el.firstElementChild.offsetHeight + 2 * parseFloat(getComputedStyle(el).paddingTop)
          );
        });
        await search.fill('');
        await page.getByRole('radio', { name: 'Comerciante' }).click();
        await page.locator('[data-edit-tone="saved"]').waitFor();
        await page.getByRole('radio', { name: 'Particular' }).click();
        const analysisToggle = page.getByRole('button', { name: 'Cálculo do resultado e IVA' });
        await analysisToggle.click();
        const vehicleVat = page.locator('.summary-costs dt').filter({ hasText: 'IVA da viatura' });
        const vatValue = vehicleVat.locator('+ dd');
        assert.match(await vehicleVat.innerText(), /Regime da margem · 23%/);
        assert.match(await vatValue.innerText(), /1\s?682,93/);
        await price.fill('');
        assert.equal(await vatValue.innerText(), 'Por apurar');
        await price.fill('9900');
        assert.equal(await vatValue.innerText(), 'Sem cobrança');
        await price.fill('19000');
        await page.locator('[data-edit-tone="saved"]').waitFor();
        const tradeIn = page.getByRole('checkbox', { name: /Cliente entrega carro/ });
        await analysisToggle.click();
        const tradeStatus = page.locator('.trade-panel .panel-meta[aria-hidden="false"]');
        assert.equal(await tradeStatus.innerText(), 'Opcional');
        const action = await tradeIn.boundingBox(),
          header = await page.locator('.trade-intro').boundingBox();
        assert.ok(action.width >= header.width - 2 && action.height >= header.height - 2);
        assert.ok(header.height >= 92);
        if (process.env.SALE_PREVIEW_DIR) {
          await page
            .locator('.trade-panel')
            .screenshot({ path: path.join(process.env.SALE_PREVIEW_DIR, 'retoma-fechada.png') });
        }
        const opening = await tradeIn.evaluate(async (checkbox) => {
          window.scrollBy({
            top: checkbox.getBoundingClientRect().top - innerHeight + 110,
            behavior: 'instant',
          });
          const before = scrollY;
          const samples = [];
          checkbox.click();
          await new Promise((resolve) => {
            requestAnimationFrame(function sample() {
              const fields = document.getElementById('trade-in-fields');
              samples.push({
                height: fields.offsetHeight,
                y: scrollY,
                header: checkbox.offsetHeight,
              });
              if (!fields.getAnimations().length && samples.length > 2) resolve();
              else requestAnimationFrame(sample);
            });
          });
          return { before, samples };
        });
        const expanded = opening.samples.at(-1);
        assert.ok(expanded.header < header.height - 30);
        assert.ok(
          new Set(opening.samples.map((s) => s.header)).size > 2,
          'the trade-in control folds into the header',
        );
        const clearance = await page.locator('.trade-panel').evaluate((panel) => ({
          actual: innerHeight - panel.getBoundingClientRect().bottom,
          target: parseFloat(getComputedStyle(panel).scrollMarginBottom),
          header:
            panel.getBoundingClientRect().top -
            document.querySelector('.sale-documents').getBoundingClientRect().bottom,
        }));
        assert.ok(
          clearance.header >= 9 &&
            (clearance.actual >= clearance.target - 3 || clearance.header <= 15),
          JSON.stringify(clearance),
        );
        assert.ok(
          opening.samples.some(
            ({ height, y }) => height < expanded.height * 0.85 && y > opening.before + 4,
          ),
          'scroll starts while the trade-in fields are still opening',
        );
        assert.ok(expanded.y > opening.before + 20);
        await page.waitForTimeout(100);
        assert.ok(
          Math.abs((await page.evaluate(() => scrollY)) - expanded.y) <= 2,
          'no second scroll after expansion',
        );
        assert.equal(await tradeStatus.innerText(), 'Entra no stock');
        const labels = await page.locator('.sale-field-label').evaluateAll((elements) =>
          elements.map((el) => {
            const style = getComputedStyle(el);
            return [style.fontSize, style.fontWeight, style.color].join('/');
          }),
        );
        assert.equal(new Set(labels).size, 1, 'Native and custom fields use the same label style');
        const fuel = page.locator('[name="tradeIn.fuel"]');
        assert.equal(await fuel.locator('option:checked').innerText(), 'Selecionar combustível');
        const placeholderColor = await fuel.evaluate((el) => getComputedStyle(el).color);
        await fuel.selectOption('DIESEL');
        assert.notEqual(await fuel.evaluate((el) => getComputedStyle(el).color), placeholderColor);
        const pending = page.locator('[name="tradeIn.pendingDocFlags.registration"]');
        const checklist = page
          .locator('.trade-panel')
          .getByRole('group', { name: 'Documentos pendentes da retoma' });
        assert.equal(await checklist.getByRole('checkbox').count(), 4);
        assert.equal(await checklist.getByText('Sem pendência').count(), 0);
        const info = checklist.getByRole('button', { name: /Informação/ });
        const tip = page.getByRole('tooltip');
        await info.hover();
        await tip.waitFor();
        assert.equal(
          await tip.innerText(),
          'Assinale apenas o que falta regularizar nesta viatura.',
        );
        await page.keyboard.press('Escape');
        await tip.waitFor({ state: 'hidden' });
        const bounds = () =>
          pending.evaluate((box) => {
            const option = box.closest('label').getBoundingClientRect();
            const check = box.getBoundingClientRect();
            return [option.width, option.height, check.x - option.x, check.y - option.y];
          });
        const idle = await bounds();
        const mark = pending.locator('..').locator('svg path');
        const settleOption = () =>
          pending.evaluate((el) =>
            Promise.all(
              el
                .closest('label')
                .getAnimations({ subtree: true })
                .map((animation) => animation.finished),
            ),
          );
        assert.equal(await mark.evaluate((el) => getComputedStyle(el).opacity), '0');
        await pending.check();
        await settleOption();
        assert.deepEqual(await bounds(), idle);
        assert.equal(await mark.evaluate((el) => getComputedStyle(el).opacity), '1');
        assert.equal(
          await checklist.locator('.document-pending:visible').innerText(),
          'Por regularizar',
        );
        if (process.env.SALE_PREVIEW_DIR) {
          await page.locator('.trade-documents-content').screenshot({
            path: path.join(process.env.SALE_PREVIEW_DIR, 'pendencias-retoma.png'),
          });
        }
        await pending.press('Space');
        await settleOption();
        assert.deepEqual(await bounds(), idle);
        assert.equal(await checklist.locator('.document-pending:visible').count(), 0);
        await pending.press('Space');
        const destinationHelp = page.getByRole('button', { name: /Informação sobre o destino/ });
        await page.getByRole('radio', { name: 'Pôr à venda no stand' }).press('Shift+Tab');
        assert.ok(await destinationHelp.evaluate((el) => el === document.activeElement));
        await tip.waitFor();
        assert.match(await tip.innerText(), /Entra no stock como rascunho/);
        await page.getByRole('radio', { name: 'Abate / desmanche' }).click();
        assert.equal(await tradeStatus.innerText(), 'Para abate');
        await pending.waitFor({ state: 'detached' });
        await destinationHelp.hover();
        await tip.waitFor();
        assert.match(await tip.innerText(), /para abate, fora do stock/);
        await page.getByRole('radio', { name: 'Pôr à venda no stand' }).click();
        await pending.waitFor({ state: 'visible' });
        assert.ok(await pending.isChecked());
        await page.waitForFunction(() => {
          const box = document.querySelector('.trade-documents-content').getBoundingClientRect();
          const card = document.querySelector('.trade-panel').getBoundingClientRect();
          return box.height > 100 && card.bottom <= innerHeight - 78 && box.top >= 0;
        });
        const restingScroll = await page.evaluate(
          () =>
            new Promise((resolve) => {
              let previous = scrollY,
                stable = 0;
              function frame() {
                stable = previous === scrollY ? stable + 1 : 0;
                previous = scrollY;
                if (stable >= 6) resolve(scrollY);
                else requestAnimationFrame(frame);
              }
              requestAnimationFrame(frame);
            }),
        );
        assert.ok(restingScroll > 0);
        assert.ok(await pending.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight));
        await tradeIn.uncheck();
      }
      const source = page.getByRole('combobox', { name: 'Origem do negócio' });
      assert.ok(await source.isVisible());
      assert.ok(await page.locator('.customer-list').isVisible());
      if (scenario === 'normal') {
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 900 });
          const field = await source.boundingBox();
          const list = await page.locator('.customer-list').boundingBox();
          assert.ok(field.y >= list.y + list.height);
          assert.ok(Math.abs(list.x + list.width - field.x - field.width) < 2);
          if (width === 390) assert.ok(Math.abs(list.width - field.width) < 2);
          else assert.ok(field.width > list.width * 0.6 && field.width < list.width * 0.7);
          if (process.env.SALE_PREVIEW_DIR) {
            await page.locator('.customer-panel').screenshot({
              path: path.join(process.env.SALE_PREVIEW_DIR, 'origem-' + width + '.png'),
            });
          }
        }
      }
      assert.equal(await source.locator('option').first().textContent(), 'Por identificar');
      await source.selectOption('WALK_IN');
      if (scenario === 'normal') {
        const row = page.getByRole('button', { name: /Cliente teste/ });
        await row.scrollIntoViewIfNeeded();
        const travel = await row.evaluate(
          (el) =>
            el.getBoundingClientRect().top - el.closest('.buyer-stage').getBoundingClientRect().top,
        );
        assert.ok(travel > 80, 'exercise a buyer below the search field in a scrolled list');
        await row.evaluate((el) => el.click());
        const motion = await page.locator('.selected-person').evaluate((el) => {
          const transform = el
            .getAnimations()
            .flatMap((a) => a.effect.getKeyframes())
            .find((f) => f.transform);
          return { start: transform?.transform, opacity: getComputedStyle(el).opacity };
        });
        assert.match(motion.start, /translate/);
        assert.equal(motion.opacity, '1');
      } else {
        await page.getByRole('button', { name: /Cliente teste/ }).click();
      }
      if (scenario === 'normal') {
        const changeBuyer = page.getByRole('button', { name: 'Trocar', exact: true });
        const card = page.locator('.selected-person');
        const surface = (el) => getComputedStyle(el).backgroundImage;
        const fade = await card.evaluate(surface);
        assert.equal(fade, 'none');
        assert.ok(
          await card.evaluate((el) => parseFloat(getComputedStyle(el).borderBottomWidth) > 0),
        );
        assert.equal(fade, await page.locator('.customer-panel .panel-header').evaluate(surface));
        assert.equal(fade, await page.locator('.trade-intro .panel-header').evaluate(surface));
        const background = (el) => getComputedStyle(el).backgroundColor;
        const cardBackground = await card.evaluate(background);
        const buttonBackground = await changeBuyer.evaluate(background);
        await changeBuyer.hover();
        assert.equal(
          await changeBuyer.evaluate((el) => getComputedStyle(el).textDecorationLine),
          'none',
        );
        await page.waitForFunction(
          (initial) =>
            getComputedStyle(document.querySelector('.change-customer')).backgroundColor !==
            initial,
          buttonBackground,
        );
        assert.equal(await card.evaluate(background), cardBackground);
        await changeBuyer.click();
        assert.ok(
          await page.getByRole('searchbox').evaluate((el) => el === document.activeElement),
        );
        const opensDown = await page.locator('.buyer-stage').evaluate((el) => {
          const frames = el.getAnimations().flatMap((a) => a.effect.getKeyframes());
          return parseFloat(frames.at(-1)?.height) > parseFloat(frames[0]?.height);
        });
        assert.ok(opensDown, 'the picker reveals the results by growing downwards');
        await page.getByRole('button', { name: /Cliente teste/ }).click();
        await changeBuyer.evaluate((el) => el.click());
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.getByRole('button', { name: /Cliente teste/ }).click();
        assert.equal(await card.evaluate((el) => el.getAnimations().length), 0);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
      }
      assert.equal(await source.inputValue(), 'WALK_IN');
      await page.getByRole('heading', { name: 'Cliente teste', exact: true }).waitFor();
      assert.equal(await page.locator('.buyer-kind').innerText(), 'Particular');
      const tagColor = () =>
        page.locator('.buyer-kind').evaluate((el) => getComputedStyle(el).color);
      const particularColor = await tagColor();
      assert.equal(await page.locator('.buyer-identification').innerText(), 'NIF 123456789');
      const submit = page.getByRole('button', { name: 'Registar venda', exact: true });
      const readNotes = page.getByRole('checkbox', { name: 'Tomei conhecimento', exact: true });
      if (scenario === 'normal') {
        await page.getByRole('button', { name: 'Adicionar recebimento', exact: true }).click();
        const editor = page.locator('.receipt-editor');
        await editor.getByRole('button', { name: 'Adicionar à venda', exact: true }).click();
        await editor.locator('[name$=".amount"][aria-invalid=true]').waitFor();
        assert.equal(await readNotes.getAttribute('aria-invalid'), null);
        assert.equal(await page.locator('.vehicle-review .crm-field-error').count(), 0);
        await editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
        await editor.waitFor({ state: 'detached' });
      }
      if (scenario === 'pending') {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.getByRole('checkbox', { name: /Cliente entrega carro/ }).check();
      }
      if (scenario === 'blocked') assert.equal(await readNotes.count(), 0);
      else {
        const noteLayout = () =>
          readNotes.evaluate((input) => {
            const section = input.closest('section').getBoundingClientRect();
            const label = input.parentElement;
            return [
              section.height,
              ...[input, label, label.querySelector('svg')].flatMap((el) => {
                const rect = el.getBoundingClientRect();
                return [rect.x - section.x, rect.y - section.y, rect.width, rect.height];
              }),
            ];
          });
        const initialNotes = await noteLayout();
        assert.equal(await page.locator('.vehicle-review .read-more').count(), 0);
        await submit.click();
        assert.equal(await readNotes.evaluate((el) => el.validity.valueMissing), true);
        const label = readNotes.locator('..');
        assert.equal(await label.locator('.crm-field-error').innerText(), 'Confirme a leitura.');
        assert.equal(
          await page.locator('.vehicle-review [data-section-error-count]').isVisible(),
          false,
        );
        const caption = await label.locator('span').first().boundingBox();
        const hint = await label.locator('.crm-field-error').boundingBox();
        assert.ok(hint.y + hint.height <= caption.y || hint.y >= caption.y + caption.height);
        const target = await label.boundingBox();
        for (const row of [caption, hint]) {
          assert.ok(
            row.y >= target.y && row.y + row.height <= target.y + target.height,
            'Both lines stay inside the unchanged hit area',
          );
        }
        assert.deepEqual(await noteLayout(), initialNotes);
        const summary = page.locator('[data-form-error-summary]');
        if (scenario === 'pending') {
          await summary.getByRole('link', { name: /Retoma/ }).click();
          await page.waitForFunction(
            () =>
              document.activeElement?.name === 'tradeIn.allowanceValue' &&
              document.activeElement?.getAttribute('aria-invalid') === 'true',
          );
        } else assert.equal(await summary.count(), 0);
        assert.equal(posts, 0);
        await readNotes.check();
        await page
          .locator('.vehicle-review')
          .evaluate((el) =>
            Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
          );
        assert.deepEqual(await noteLayout(), initialNotes);
        assert.equal(await page.locator('.vehicle-review .crm-field-error').count(), 0);
        assert.ok(await page.locator('#sale-notes-copy').isVisible());
        if (scenario === 'pending') {
          await submit.click();
          await page.waitForFunction(
            () =>
              document.activeElement?.name === 'tradeIn.allowanceValue' &&
              document.activeElement?.getAttribute('aria-invalid') === 'true',
          );
          assert.equal(await summary.count(), 0);
          const count = page.locator('.trade-panel [data-section-error-count]');
          const before = parseInt(await count.innerText());
          await page.locator('[name="tradeIn.model"]').fill('Modelo de teste');
          assert.equal(parseInt(await count.innerText()), before - 1);
          await page.getByRole('checkbox', { name: /Cliente entrega carro/ }).uncheck();
        }
      }
      if (scenario === 'normal') {
        await page.getByRole('radio', { name: 'Comerciante' }).click();
        assert.equal(await page.locator('.buyer-kind').innerText(), 'Comerciante');
        assert.notEqual(await tagColor(), particularColor);
        await page.getByRole('button', { name: 'Cálculo do resultado e IVA' }).click();
        assert.match(await page.locator('.summary-costs').innerText(), /Sem cobrança/);
        const result = page.locator('.sale-result');
        const summaryPanel = page.locator('.sale-summary .panel-surface');
        const radius = (el) => getComputedStyle(el).borderTopLeftRadius;
        assert.equal(
          await summaryPanel.evaluate(radius),
          await page.locator('.customer-panel').evaluate(radius),
        );
        assert.ok(
          await summaryPanel
            .getByRole('button', { name: 'Registar venda', exact: true })
            .isVisible(),
        );
        const margin = page.locator('.summary-costs dt', { hasText: 'Margem após despesas' });
        await margin.waitFor({ state: 'detached' });
        assert.equal(await result.locator('.result-label').innerText(), 'Lucro estimado do stand');
        assert.deepEqual(await page.locator('.deal-overview dt').allTextContents(), [
          'Preço de venda',
          'Preço de compra',
        ]);
        const tint = () =>
          result.locator('.result-total strong').evaluate(async (el) => {
            getComputedStyle(el).color;
            await Promise.allSettled(el.getAnimations().map((a) => a.finished));
            return getComputedStyle(el).color;
          });
        const positive = await tint();
        await price.fill('');
        assert.equal(await result.locator('.result-label').innerText(), 'Resultado por apurar');
        assert.equal((await result.locator('.num-value').innerText()).trim(), '—');
        await price.fill('10120');
        assert.equal(await result.locator('.result-label').innerText(), 'Sem lucro nem prejuízo');
        assert.match(await result.locator('.num-value').innerText(), /0,00/);
        const neutral = await tint();
        await price.fill('9900');
        assert.equal(
          await result.locator('.result-label').innerText(),
          'Prejuízo estimado do stand',
        );
        const negative = await tint();
        assert.equal(new Set([positive, neutral, negative]).size, 3);
        await price.fill('19000');
        if (process.env.SALE_PREVIEW_DIR) {
          await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
          for (const width of [1440, 390]) {
            await page.setViewportSize({ width, height: 900 });
            const heading = await page.locator('.buyer-heading').boundingBox();
            const tag = await page.locator('.buyer-kind').boundingBox();
            assert.ok(Math.abs(heading.x + heading.width - tag.x - tag.width) < 1);
            const sheet = page.locator('.sale-sheet');
            for (const selector of [
              '.deal-overview dt',
              '.summary-costs dt',
              '.result-label',
              '.cancel-sale',
            ]) {
              const rect = await sheet.locator(selector).first().boundingBox();
              assert.ok(Math.abs(rect.x - heading.x) < 1, selector + ' aligns with the buyer name');
            }
            for (const selector of [
              '.deal-overview dd',
              '.summary-costs dd',
              '.result-total strong',
            ]) {
              const rect = await sheet.locator(selector).first().boundingBox();
              assert.ok(
                Math.abs(rect.x + rect.width - tag.x - tag.width) < 1,
                selector + ' aligns with the buyer tag',
              );
            }
            await page
              .locator('.sale-summary')
              .screenshot({
                path: path.join(process.env.SALE_PREVIEW_DIR, 'resumo-' + width + '.png'),
              });
            await page.locator('.documents').scrollIntoViewIfNeeded();
            await page
              .locator('.documents')
              .screenshot({
                path: path.join(process.env.SALE_PREVIEW_DIR, 'documentos-' + width + '.png'),
              });
          }
        }
        await page.getByRole('radio', { name: 'Particular' }).click();
        const saleDate = page.locator('[name=saleDate]');
        const originalDate = await saleDate.inputValue();
        await saleDate.fill('2026-03-15');
        assert.equal(await page.locator('.sheet-header time').innerText(), '15/03/2026');
        await saleDate.fill(originalDate);
        if (process.env.SALE_PREVIEW_DIR) {
          await page.locator('.sale-summary').screenshot({
            path: path.join(process.env.SALE_PREVIEW_DIR, 'resumo-particular.png'),
          });
          await page.locator('.summary-buyer').screenshot({
            path: path.join(process.env.SALE_PREVIEW_DIR, 'cabecalho-particular.png'),
          });
          await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
          await page.locator('.sale-sheet').screenshot({
            path: path.join(process.env.SALE_PREVIEW_DIR, 'ficha-clara.png'),
          });
          await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
        }
        // The narrow form keeps both entry points in a tray even at the top.
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        await page.waitForFunction(
          () => document.querySelector('.documents.draft').style.getPropertyValue('--fold') === '1',
        );
        const printTray = page.locator('.documents .print-trigger');
        await printTray.click();
        await page
          .getByRole('link', { name: 'Imprimir requerimento de registo automóvel' })
          .waitFor();
        await page.keyboard.press('Escape');
        await page.locator('.dock-menu').waitFor({ state: 'detached' });
        assert.ok(await printTray.evaluate((el) => el === document.activeElement));
        // At desktop width the same documents expand above both columns.
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForFunction(
          () => document.querySelector('.documents.draft').style.getPropertyValue('--fold') === '0',
        );
        const badge = page.locator('.documents .count');
        assert.ok(await margin.isVisible());
        assert.equal(await badge.count(), 0);
        const print = page.getByRole('group', { name: 'Imprimir documentos', exact: true });
        assert.ok(await print.isVisible());
        assert.match(
          await print
            .getByRole('link', { name: 'Imprimir requerimento de registo automóvel' })
            .getAttribute('href'),
          /registo-automovel\.pdf/,
        );
        const warranty = print.getByRole('button', { name: /garantia do stand/i });
        assert.equal(await warranty.getAttribute('aria-haspopup'), 'dialog');
        const missingTemplate = await warranty.getByText('Por configurar').isVisible();
        assert.equal(
          await warranty.getAttribute('aria-label'),
          missingTemplate
            ? 'Garantia do stand, modelo por configurar'
            : 'Imprimir garantia do stand',
        );
        await warranty.click();
        await page.getByRole('dialog').waitFor();
        if (missingTemplate)
          assert.match(await page.getByRole('dialog').innerText(), /aguarda o PDF/);
        await page.keyboard.press('Escape');
        await page
          .getByLabel('Anexar documentos da venda', { exact: true })
          .setInputFiles({
            name: 'garantia-demo.pdf',
            mimeType: 'application/pdf',
            buffer: Buffer.from('%PDF-1.7 fixture'),
          });
        assert.equal((await badge.textContent()).trim(), '1 anexo');
        await page.locator('.documents .file').waitFor();
        assert.ok(await print.isVisible());
        if (process.env.SALE_PREVIEW_DIR) {
          await page
            .locator('.documents .archive')
            .screenshot({
              path: path.join(process.env.SALE_PREVIEW_DIR, 'documentos-com-anexo.png'),
            });
        }
        await page.getByRole('button', { name: 'Remover garantia-demo.pdf' }).click();
        assert.equal(await badge.count(), 0);
        await page
          .getByLabel('Anexar documentos da venda', { exact: true })
          .setInputFiles({
            name: 'garantia-demo.pdf',
            mimeType: 'application/pdf',
            buffer: Buffer.from('%PDF-1.7 fixture'),
          });
        await page.getByRole('button', { name: 'garantia-demo.pdf', exact: true }).click();
        await page.getByRole('dialog', { name: 'Pré-visualização do documento' }).waitFor();
        await page.keyboard.press('Escape');
        await page.setViewportSize({ width: 390, height: 900 });
        await page.waitForFunction(
          () => document.querySelector('.documents.draft').style.getPropertyValue('--fold') === '1',
        );
        assert.equal(await page.locator('.files-trigger .tool-count').innerText(), '1');
        assert.ok(await page.getByText('Preço de compra', { exact: true }).last().isVisible());
        const calculation = page.getByText('Ver detalhe do IVA', { exact: true });
        await calculation.hover();
        assert.equal(
          await calculation.evaluate((element) => getComputedStyle(element).boxShadow),
          'none',
        );
        await calculation.click();
        assert.equal(await calculation.evaluate((element) => element.parentElement.open), true);
        assert.equal(await page.getByText(/regime (da|de) margem/i).count(), 1);
        const duration = () =>
          calculation.evaluate((el) =>
            parseFloat(getComputedStyle(el.parentElement, '::details-content').transitionDuration),
          );
        assert.equal(await duration(), 0.24);
        await calculation.press('Enter');
        assert.equal(await calculation.evaluate((el) => el.parentElement.open), false);
        assert.equal(await duration(), 0.2);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        assert.equal(await duration(), 0);
      }
      if (scenario === 'normal') await page.locator('[name=deliveryDate]').fill('14/03/2027');
      await submit.click();
      if (scenario !== 'normal') {
        const dialog = page.getByRole('dialog', { name: 'Vender com documentos em falta?' });
        await dialog.waitFor();
        assert.equal(posts, 0);
        await dialog.getByRole('button', { name: 'Voltar', exact: true }).click();
        await page.waitForFunction(() => !document.querySelector('dialog[open]'));
        assert.equal(posts, 0);
        assert.equal(await page.locator('[name=salePrice]').inputValue(), '19\u00a0000');
        await submit.click();
        await dialog.waitFor();
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('dialog[open]'));
        assert.equal(posts, 0);
        await submit.click();
        await dialog.waitFor();
        await dialog
          .getByRole('button', { name: 'Continuar venda com documentos em falta', exact: true })
          .click();
      }
      await page.waitForFunction(() =>
        document.querySelector('[data-sonner-toast]')?.textContent?.includes('Falha de teste'),
      );
      assert.equal(posts, 1, 'one POST after continuation, without repeat confirmation');
      assert.equal(await source.inputValue(), 'WALK_IN');
      await page
        .getByRole('dialog', { name: 'Vender com documentos em falta?' })
        .waitFor({ state: 'hidden' });
      assert.equal(await page.locator('[name=salePrice]').inputValue(), '19\u00a0000');
    } finally {
      await context.close();
    }
  });
