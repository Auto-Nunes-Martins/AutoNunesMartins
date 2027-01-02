import { expect } from '@playwright/test';

const currency = (cents) =>
  new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: 'EUR',
    useGrouping: 'always',
  }).format(cents / 100);
const sales = (p) => p.locator('.deal-rows article');

export async function portfolio({ p, origin, go, shot, button }) {
  await go('/vendas');
  const mobile = p.viewportSize().width < 768;
  const choose = (el) => (mobile ? el.tap() : el.click());
  const due = p.locator('.scope .due');
  const waiting = p.locator('.scope .group').filter({ hasText: 'Por confirmar' });
  const settled = p.locator('.scope .group').filter({ hasText: 'Liquidadas' });
  const rows = sales(p);
  const items = async (where) => {
    const response = await p.request.get(origin + '/listas/sales' + where, { maxRedirects: 0 });
    expect(response.headers()['x-anm-preview']).toBe('stand-test');
    expect(response.ok()).toBe(true);
    return (await response.json()).list;
  };
  const full = await items('');
  const second = await items('?page=2');
  const all = [...full.items, ...second.items];
  const count = (group) => full.collections.count[group];
  expect(full.total).toBe(29);
  expect(second.total).toBe(full.total);
  expect(second.totals).toEqual(full.totals);
  expect(second.collections).toEqual(full.collections);
  expect(count('DUE')).toBe(3);
  expect(count('UNVERIFIED')).toBe(1);
  expect(count('SETTLED')).toBe(25);
  expect(full.totals.taxReview).toBe(1);
  const amount = all.reduce((total, row) => total + Math.max(0, row.progress?.remaining ?? 0), 0);
  expect(amount).toBe(4799055);
  expect(Math.round(Number(full.collections.amountDue) * 100)).toBe(amount);
  await expect(due).toContainText(currency(amount));
  await expect(waiting).toContainText('1');
  await expect(settled).toContainText('25');
  await expect(rows).toHaveCount(25);
  await expect(rows.first()).toContainText('Inês Moura');
  await expect(rows.first()).toContainText('12 000,00');
  await expect(rows.first()).toContainText('9 350,00');
  await shot('acompanhar');
  await choose(p.getByRole('link', { name: 'Página seguinte', exact: true }));
  await expect(rows).toHaveCount(4);
  await expect(due).toContainText(currency(amount));
  await choose(due);
  await expect(rows).toHaveCount(3);
  expect(new URL(p.url()).searchParams.has('page')).toBe(false);
  await expect(due).toHaveAttribute('aria-pressed', 'true');
  await choose(button('Entregues'));
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('MINI Cooper');
  await expect(rows.locator('.settle')).toContainText('1 200,55');
  await expect(due).toContainText('1 200,55');
  await shot('entregue-em-divida');
  const before = p.url();
  await choose(rows.locator('.settle'));
  await p.waitForURL(/sale000034#recebimentos/);
  await expect(p.locator('.account')).toContainText('1 200,55');
  await expect(p.locator('.payer').filter({ hasText: 'Financeira' })).toContainText('1 200,55');
  await shot('entregue-financeira');
  await p.goBack();
  await expect(p).toHaveURL(before);
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('MINI Cooper');
  const csv = await p.request.get(
    origin + '/vendas/export?format=csv&' + new URL(before).searchParams,
    { maxRedirects: 0 },
  );
  expect(csv.ok()).toBeTruthy();
  const data = await csv.text();
  expect(data).toContain('MINI Cooper');
  expect(data).not.toContain('BMW 320');
  expect(data.trim().split(/\r?\n/)).toHaveLength(2);
  await choose(settled);
  await expect(rows).toHaveCount(24);
  await choose(button('Por marcar'));
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Audi A3');
  await expect(rows.locator('.settle')).toContainText('Liquidado');
  await expect(due).not.toContainText('€');
  await expect(settled).toHaveAttribute('aria-pressed', 'true');
  await expect(settled.locator('i')).toBeVisible();
  await shot('paga-por-entregar');
  const paidURL = p.url();
  await choose(rows.locator('.appointment'));
  await p.waitForURL(/sale000035\?marcar=1$/);
  const state = p.locator('#entrega [name="deliveryStatus"]');
  await expect(state).toBeFocused();
  await expect(state).toHaveValue('PENDING');
  await expect(button('Atualizar entrega')).toBeDisabled();
  await shot('marcar-audi');
  await expect(state).toBeInViewport({ ratio: 1 });
  await expect(state).toBeFocused();
  if (mobile) {
    const bounds = await p.evaluate(() => ({
      bottom: document.querySelector('[data-sale-ribbon]').getBoundingClientRect().bottom,
      tab: document.querySelector('.sale-record .tabs').getBoundingClientRect().bottom,
      heading: document.querySelector('#entrega .heading').getBoundingClientRect().top,
    }));
    expect(bounds.tab).toBeLessThanOrEqual(bounds.bottom + 1);
    expect(bounds.heading).toBeGreaterThanOrEqual(bounds.bottom - 1);
  }
  await p.goBack();
  await expect(p).toHaveURL(paidURL);
  await expect(rows).toHaveCount(1);
  await choose(button('Resultados'));
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Audi A3');
  const selected = await items('?deliveryStatus=PENDING&balance=SETTLED');
  await expect(p.locator('.business')).toContainText(
    currency(Number(selected.totals.revenue) * 100),
  );
  await expect(p.locator('.business')).toContainText(
    currency(Number(selected.totals.profit) * 100),
  );
  await shot('resultado-audi');
  await choose(button('Acompanhar'));
  await expect(settled).toHaveAttribute('aria-pressed', 'true');
  await choose(waiting);
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Peugeot 208');
  await expect(rows.locator('.settle')).toContainText('Saldo por confirmar');
  await expect(due).not.toContainText('€');
  await shot('por-confirmar');
  await choose(waiting);
  await choose(button('Todas'));
  await expect(rows).toHaveCount(25);
  await choose(button('Resultados'));
  await expect(p.locator('.business')).toContainText('IVA por apurar em 1 venda');
  await expect(p.locator('.business')).toContainText(currency(Number(full.totals.profit) * 100));
  await expect(p.locator('.business')).toContainText(currency(Number(full.totals.revenue) * 100));
  await shot('resultados');
  await choose(button('Detalhe dos totais'));
  await expect(p.locator('.business .detail')).toContainText(
    currency(Number(full.totals.expenses) * 100),
  );
  await p.getByLabel('Ordenar vendas por', { exact: true }).selectOption('realProfit');
  await expect(p.locator('.order select')).toHaveValue('realProfit');
  await choose(button('Ordenar por ordem crescente'));
  const minimum = Math.min(...all.map((x) => Number(x.realProfit)));
  expect(minimum).toBeLessThan(0);
  await expect(rows.first().locator('.profit dd')).toContainText(currency(minimum * 100));
  await choose(rows.first().locator('.more'));
  await expect(rows.first()).toContainText('Viatura de');
  await expect(rows.first().locator('.inside')).toContainText('4 000,00');
  await shot('perda');
  if (!mobile) {
    for (const selector of ['.profit dd', '.rate dd']) {
      const positions = await p
        .locator('.result ' + selector)
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right));
      expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(1);
    }
  }
  await choose(p.getByRole('link', { name: 'Página seguinte', exact: true }));
  const highest = all
    .map((x) => +x.realProfit)
    .sort((a, b) => a - b)
    .at(-1);
  await expect(rows).toHaveCount(4);
  await expect(rows.last().locator('.profit dd')).toContainText(currency(highest * 100));
  const search = p.getByRole('searchbox', { name: 'Pesquisar vendas' });
  await search.fill('FT DEMO/032');
  await search.press('Enter');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Golf 1.5 TSI');
  expect(new URL(p.url()).searchParams.has('page')).toBe(false);
  await search.fill('XX44ZZ');
  await search.press('Enter');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('MINI Cooper');
  await shot('matricula');
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
}

export async function collectionChange({ p, go, button, shot }) {
  await go('/vendas');
  const rows = sales(p);
  await expect(rows).toHaveCount(25);
  let hold, started;
  const stall = new Promise((done) => (hold = done));
  const start = new Promise((done) => (started = done));
  await p.route(
    (u) => u.pathname === '/listas/sales' && u.searchParams.get('deliveryStatus') === 'SCHEDULED',
    async (r) => {
      started();
      await stall;
      await r.fallback().catch(() => {});
    },
  );
  const click = (el) => (p.viewportSize().width < 768 ? el.tap() : el.click());
  await click(button('Agendadas'));
  try {
    await start;
    await expect(button('Agendadas')).toHaveAttribute('aria-pressed', 'true');
    await expect(p.locator('.sales-report [inert].obscured')).toHaveCount(1);
    await expect(p.locator('.scope .due')).not.toContainText('47 990');
    await shot('a-filtrar');
    await click(button('Entregues'));
    await expect(rows).toHaveCount(25);
    await expect(rows.first().locator('.appointment')).toContainText('Entregue');
  } finally {
    hold();
  }
  await p.waitForTimeout(600);
  await expect(p.locator('.sales-report .obscured')).toHaveCount(0);
  await expect(p.locator('.scope .due')).toContainText('1 200,55');
  await expect(button('Entregues')).toHaveAttribute('aria-pressed', 'true');
  await shot('invertido');
}
