import { expect } from '@playwright/test';

const mazda = '/vendas/sale000029';

async function openPad({ p, go, button }) {
  await go(mazda + '#recebimentos');
  const width = p.viewportSize().width;
  const open = (el) => (width < 768 ? el.tap() : el.click());
  const amount = p.locator('.editor [name=amount]:visible');
  const receipt = p.locator('.editor form[action$="?/receipt"]');
  const payment = button('Registar recebimento do cliente');
  const lender = button('Registar recebimento da financeira');
  const total = p.locator('.account .balance-link');
  await expect(total).toContainText(/21\s*350,00/);
  await expect(p.locator('.account .money')).toContainText('3 000,00');
  for (const name of [payment, lender]) {
    const rect = await name.boundingBox();
    expect(rect.width).toBeGreaterThanOrEqual(44);
    expect(rect.height).toBeGreaterThanOrEqual(44);
  }
  return { open, amount, receipt, payment, lender, total };
}

export async function amountEntry(ctx) {
  const { p, shot, button } = ctx;
  const { open, amount, receipt, lender, total } = await openPad(ctx);
  const mobile = p.viewportSize().width < 768;
  await open(lender);
  await expect(receipt.locator('[name=payer]')).toHaveValue('LENDER');
  await expect(amount).toBeFocused();
  await p.waitForTimeout(650);
  if (mobile) {
    await p.evaluate(() => {
      const view = window.visualViewport;
      const full = view.height;
      window.keyboardArea = (active) => {
        Object.defineProperty(view, 'height', { configurable: true, value: active ? 264 : full });
        Object.defineProperty(view, 'offsetTop', { configurable: true, value: active ? 56 : 0 });
        view.dispatchEvent(new Event('resize'));
        view.dispatchEvent(new Event('scroll'));
      };
      window.keyboardArea(true);
    });
  }
  const compact = p.locator('.ribbon');
  for (const [text, formatted, pending] of [
    ['999,99', '999,99', '20 350,01'],
    ['1000', '1 000', '20 350,00'],
    ['10000', '10 000', '11 350,00'],
    ['1000,01', '1 000,01', '20 349,99'],
    ['999', '999', '20 351,00'],
  ]) {
    await amount.fill(text);
    expect((await amount.inputValue()).replaceAll('\u00a0', ' ')).toBe(formatted);
    await expect(receipt.locator('.projection')).toContainText(pending);
    await expect(total).toContainText('21 350,00');
    if (mobile) {
      await expect(compact).toContainText('Inês Moura');
      await expect(compact).toContainText('Mazda CX-30');
      await expect(compact).toContainText(pending);
      await expect
        .poll(async () => {
          const [bar, field] = await Promise.all([compact.boundingBox(), amount.boundingBox()]);
          return (
            bar &&
            field &&
            bar.y >= 55 &&
            bar.y + bar.height <= field.y + 1 &&
            field.y + field.height <= 321
          );
        })
        .toBeTruthy();
    }
  }
  await amount.fill('12000,01');
  await expect(button('Guardar recebimento')).toBeDisabled();
  await expect(receipt.locator('.projection')).toContainText(/excede/);
  await amount.fill('12000');
  await expect(receipt.locator('.projection')).toContainText('9 350,00');
  if (mobile) {
    await shot('teclado-valor');
    await p.evaluate(() => window.keyboardArea(false));
  }
  await open(button('Cancelar'));
  await expect(receipt).toHaveCount(0);
  await expect(lender).toBeFocused();
  await open(button('Alterar entrega'));
  const delivery = p.locator('[name=deliveryStatus]');
  await delivery.selectOption('DELIVERED');
  await p.locator('[name=deliveryDate]').fill('05062999');
  await p.locator('[name=deliveryDate]').blur();
  await expect(button('Atualizar entrega')).toBeDisabled();
  await expect(p.locator('.future')).toContainText('escolha hoje');
  await shot('data-invalida');
  await open(button('Usar hoje'));
  await expect(button('Atualizar entrega')).toBeEnabled();
  await p.waitForTimeout(500);
  const day = p.locator('[name=deliveryDate]');
  if (mobile) {
    await day.focus();
    await p.evaluate(() => window.keyboardArea(true));
    await expect
      .poll(async () => {
        const [bar, field] = await Promise.all([compact.boundingBox(), day.boundingBox()]);
        return (
          bar &&
          field &&
          bar.y >= 55 &&
          bar.y + bar.height <= field.y + 1 &&
          field.y + field.height <= 321
        );
      })
      .toBeTruthy();
    await shot('teclado-data');
    await p.evaluate(() => window.keyboardArea(false));
  }
  await expect(p.locator('.readiness')).toContainText('21 350,00');
  await open(button('Cancelar'));
  await expect(delivery).toHaveCount(0);
  await expect(button('Alterar entrega')).toBeFocused();
}

// A real write, concurrent keyboard/API submission from the same form, the
// reply lost after commit, a failed status probe and then read-only recovery.
// The synthetic correction leaves the original balance for the last journey.
export async function lostReceipt(ctx) {
  const { origin, p, button, shot } = ctx;
  const { payment, open, amount, receipt, total } = await openPad(ctx);
  await open(payment);
  await amount.fill('1000,01');
  const value = receipt.locator('input[name=id]');
  const id = await value.inputValue();
  const save = button('Guardar recebimento');
  let posts = 0,
    probes = 0,
    settle,
    started;
  const didSend = new Promise((done) => {
    started = done;
  });
  const pause = new Promise((done) => {
    settle = done;
  });
  const target = origin + mazda;
  await p.route(
    (url) => url.href === target + '?/receipt',
    async (route) => {
      posts++;
      if (posts !== 1) return route.fulfill({ status: 409, body: 'duplicate' });
      const answer = await route.fetch();
      expect(answer.ok()).toBeTruthy();
      started();
      await pause;
      await route.fulfill({ status: 503, body: 'Uncertain' });
    },
  );
  await p.route(target + '/estado', async (route) => {
    probes++;
    if (probes === 1) return route.fulfill({ status: 503, json: null });
    return route.fallback();
  });
  await save.focus();
  await save.press('Enter');
  try {
    await didSend;
    await receipt.evaluate((f) => f.requestSubmit());
    await p.keyboard.press('Enter');
    await expect(save).toBeDisabled();
    await shot('a-guardar');
    expect(posts).toBe(1);
  } finally {
    settle();
  }
  await expect(receipt.getByRole('alert')).toContainText(/confirmar/);
  await expect(button('Verificar gravação')).toBeVisible();
  expect(await value.inputValue()).toBe(id);
  await expect(save).toHaveCount(0);
  await expect(amount).toBeDisabled();
  await expect
    .poll(async () => {
      const b = await button('Verificar gravação').boundingBox();
      return b && b.y + b.height <= p.viewportSize().height - 82;
    })
    .toBeTruthy();
  await shot('por-confirmar');
  await open(button('Verificar gravação'));
  await expect(receipt).toHaveCount(0);
  await expect(total).toContainText('20 349,99');
  const entry = p.locator('li:not(.voided) .entry').filter({ hasText: /1\s*000,01/ });
  await expect(entry).toHaveCount(1);
  expect(posts).toBe(1);
  expect(probes).toBe(2);
  await shot('recuperado');
  await p.reload();
  await p.waitForSelector('#svelte-announcer', { state: 'attached' });
  await expect(entry).toHaveCount(1);
  await expect(total).toContainText('20 349,99');
  await open(entry);
  await expect(entry).toHaveAttribute('aria-expanded', 'true');
  await open(button('Anular registo'));
  await expect(p.locator('.editor .projection')).toContainText('1 000,01');
  await p.locator('.editor [name=reason]').fill('Correção do movimento de ensaio');
  await shot('corrigir');
  await open(button('Confirmar anulação'));
  await expect(entry).toHaveCount(0);
  await expect(
    p
      .locator('li.voided .entry')
      .filter({ hasText: /1\s*000,01/ })
      .first(),
  ).toBeVisible();
  await expect(total).toContainText('21 350,00');
  await p.reload();
  await p.waitForSelector('#svelte-announcer', { state: 'attached' });
  await expect(total).toContainText('21 350,00');
  await shot('corrigido');
}
// A network failure before the database sees any request, followed by a lost
// response after a real commit. Closing, leaving and reloading must not turn
// either ambiguous attempt into a new operation.
export async function closedReceipt(ctx) {
  const { p, origin, go, shot, button } = ctx;
  const { payment, open, amount, receipt, total } = await openPad(ctx);
  const target = origin + mazda;
  const marker = () =>
    p.evaluate(() =>
      Object.entries(localStorage)
        .filter(([k]) => k.startsWith('crm:receipt:'))
        .map(([, id]) => id),
    );
  const posts = [];
  let blocked = true;
  const save = button('Guardar recebimento');
  const recovery = p.locator('.ledger .recovery');
  const check = button('Verificar gravação');
  const close = receipt.getByRole('button', { name: 'Fechar', exact: true });
  await p.route(
    (url) => url.href === target + '?/receipt',
    async (route) => {
      const params = new URLSearchParams(route.request().postData());
      posts.push(params.get('id'));
      if (posts.length === 2) {
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
      }
      await route.fulfill({ status: 503, body: 'Confirmation missing' });
    },
  );
  await p.route(target + '/estado', (route) =>
    blocked ? route.fulfill({ status: 503, json: null }) : route.fallback(),
  );
  await open(payment);
  const id = await receipt.locator('[name=id]').inputValue();
  const prepare = async () => {
    await amount.fill('875,55');
    await receipt.locator('[name=reference]').fill('Referência de prova');
    await open(save);
    await expect(close).toBeVisible();
    await open(close);
    await expect(receipt).toHaveCount(0);
    await expect(check).toBeFocused();
    expect(await marker()).toEqual([id]);
    await expect(payment).toBeDisabled();
    await expect(recovery).toContainText('Recebimento por confirmar');
    await expect
      .poll(async () => {
        const [bar, strip] = await Promise.all([
          p.locator('.ribbon').boundingBox(),
          recovery.boundingBox(),
        ]);
        return (
          strip &&
          strip.y >= (bar ? bar.y + bar.height : 70) - 1 &&
          strip.y + strip.height <= p.viewportSize().height - 82
        );
      })
      .toBeTruthy();
  };
  await prepare();
  await shot('fechado');
  await open(check);
  await expect(recovery).toContainText('Ainda não foi possível');
  expect(posts).toEqual([id]);
  await go('/vendas/sale000030#recebimentos');
  await expect(recovery).toHaveCount(0);
  expect(await marker()).toEqual([id]);
  await go(mazda + '#recebimentos');
  await expect(check).toBeVisible();
  await expect(payment).toBeDisabled();
  blocked = false;
  await open(check);
  await expect(recovery).toContainText('Confirme quem pagou');
  await shot('ausente');
  await open(payment);
  await expect(receipt.locator('[name=id]')).toHaveValue(id);
  await expect(amount).toHaveValue('');
  await expect(receipt.locator('[name=reference]')).toHaveValue('');
  blocked = true;
  await prepare();
  await p.reload();
  await p.waitForSelector('#svelte-announcer', { state: 'attached' });
  await expect(p.locator('.ledger .saved')).toContainText('Confirmação recuperada');
  await expect(total).toContainText('20 474,45');
  await expect(recovery).toHaveCount(0);
  expect(await marker()).toEqual([]);
  expect(posts).toEqual([id, id]);
  const entry = p.locator('li:not(.voided) .entry').filter({ hasText: /875,55/ });
  await expect(entry).toHaveCount(1);
  await shot('reaberto');
  await open(payment);
  expect(await receipt.locator('[name=id]').inputValue()).not.toBe(id);
  await open(receipt.getByRole('button', { name: 'Cancelar', exact: true }));
  await open(entry);
  await open(button('Anular registo'));
  await p.locator('.editor [name=reason]').fill('Correção após verificação de recuperação');
  await open(button('Confirmar anulação'));
  await expect(entry).toHaveCount(0);
  await expect(total).toContainText('21 350,00');
}
// The first POST reaches the service only after the user chose another payer
// and amount. A duplicate id cannot overwrite the first movement or prompt a
// third POST. The confirmed payer and amount must come from the ledger.
export async function delayedReceipt(ctx) {
  const { p, origin, shot, button } = ctx;
  await p.emulateMedia({ reducedMotion: 'reduce' });
  const { payment, lender, open, amount, receipt, total } = await openPad(ctx);
  const target = origin + mazda;
  let posts = 0,
    probes = 0,
    original,
    conflict;
  await p.route(
    (url) => url.href === target + '?/receipt',
    async (route) => {
      posts++;
      if (posts === 1) {
        original = route.request().postData();
        return route.fulfill({ status: 503, body: 'Confirmation missing' });
      }
      if (posts !== 2) return route.fulfill({ status: 500, body: 'Unexpected write' });
      const first = await route.fetch({ postData: original });
      expect(first.ok()).toBe(true);
      const second = await route.fetch();
      const response = await second.json();
      conflict = response.type === 'failure' && response.status === 409;
      await route.fulfill({ response: second });
    },
  );
  await p.route(target + '/estado', (route) =>
    ++probes === 1 ? route.fulfill({ status: 503, json: null }) : route.fallback(),
  );
  const check = button('Verificar gravação');
  await open(payment);
  await amount.fill('875,55');
  await receipt.locator('[name=reference]').fill('Referência de prova');
  const id = await receipt.locator('[name=id]').inputValue();
  await open(button('Guardar recebimento'));
  await open(receipt.getByRole('button', { name: 'Fechar', exact: true }));
  await expect(check).toBeFocused();
  await expect
    .poll(async () => {
      const [bar, strip] = await Promise.all([
        p.locator('.ribbon').boundingBox(),
        p.locator('.ledger .recovery').boundingBox(),
      ]);
      return (
        strip &&
        strip.y >= (bar ? bar.y + bar.height : 70) - 1 &&
        strip.y + strip.height <= p.viewportSize().height - 82
      );
    })
    .toBeTruthy();
  await shot('fechado');
  await check.press('Enter');
  await expect(p.locator('.ledger .recovery')).toContainText('Confirme quem pagou');
  await open(lender);
  await expect(receipt.locator('[name=id]')).toHaveValue(id);
  await amount.fill('333,99');
  await open(button('Guardar recebimento'));
  await expect(p.locator('.ledger .saved')).toContainText('Os novos dados não foram gravados');
  await expect(p.locator('.ledger .saved')).toContainText('Cliente · 875,55 €');
  await expect(total).toContainText('20 474,45');
  const entry = p.locator('li:not(.voided) .entry').filter({ hasText: /875,55/ });
  await expect(entry).toHaveCount(1);
  await expect(p.locator('.ledger')).not.toContainText('333,99');
  expect(posts).toBe(2);
  expect(conflict).toBe(true);
  await shot('chegada-tardia');
  await open(entry);
  await open(button('Anular registo'));
  await p.locator('.editor [name=reason]').fill('Correção após verificação de atraso');
  await open(button('Confirmar anulação'));
  await expect(entry).toHaveCount(0);
  await expect(total).toContainText('21 350,00');
}
