// Run before the mutating workflow exercises. All calls are routed to the local stand only.
import { expect } from '@playwright/test';

export const compareStock = async ({ p, go, shot, button }) => {
  const mobile = p.viewportSize().width < 768;
  const open = async (el) => (mobile ? el.tap() : el.click());
  const search = p.getByRole('searchbox', { name: /Pesquisar viaturas/ });
  const gallery = p.locator('.catalogue');
  const dialog = p.getByRole('dialog', { name: 'Comparação de viaturas' });
  const presenter = p.locator('.selection .inspect');
  const watch = p.locator('.review');
  async function filter(q) {
    await search.fill(q);
    await search.press('Enter');
    await expect.poll(() => new URL(p.url()).searchParams.get('q') ?? '').toBe(q);
    await expect(p.locator('.panel-surface.results [inert].obscured')).toHaveCount(0);
  }
  await go('/viaturas');
  await expect(gallery).toBeVisible();
  await open(button('Lista compacta'));
  const photo = p.locator('[data-stock-photo="vehicle000000"]:visible img');
  await expect(photo).toHaveCount(1);
  await expect.poll(() => photo.evaluate((n) => n.naturalWidth)).toBeGreaterThan(0);
  await shot('lista');
  await go('/viaturas');
  await expect(button('Lista compacta')).toHaveAttribute('aria-pressed', 'true');
  await open(button('Galeria'));
  await expect(gallery).toBeVisible();
  await open(button('Comparar viaturas'));
  for (const [q, model] of [
    ['XX-10-ZZ', 'Peugeot'],
    ['XX-13-ZZ', 'BMW'],
    ['XX-18-ZZ', 'Audi'],
  ]) {
    await filter(q);
    const v = p.locator('.entry .view').filter({ hasText: q });
    await expect(v).toContainText(model);
    await open(v);
    await expect(v).toHaveAttribute('aria-pressed', 'true');
  }
  await open(p.locator('.view-selection'));
  await expect(watch).toHaveCSS('display', 'block');
  const icons = watch.locator('button svg');
  await expect(icons).toHaveCount(4);
  expect(
    await icons.evaluateAll((ns) => ns.every((n) => n.getBoundingClientRect().width >= 15)),
  ).toBe(true);
  await watch.locator('button').first().focus();
  await p.keyboard.press('Tab');
  await expect(watch.locator('button').nth(1)).toBeFocused();
  await shot('escolha');
  const r = await watch.locator('button').nth(1).boundingBox();
  expect(r.width).toBeGreaterThanOrEqual(44);
  expect(r.height).toBeGreaterThanOrEqual(44);
  await p.mouse.move(r.x + 22, r.y + 22);
  await p.mouse.down();
  await p.waitForTimeout(180);
  await shot('premir');
  await p.mouse.move(2, 2);
  await p.mouse.up();
  await expect(icons).toHaveCount(4);
  if (await watch.isVisible()) await p.keyboard.press('Escape');
  await open(button('Exportar seleção'));
  const csv = p.locator('.selection [href*="format=csv"]');
  const downloaded = await csv.evaluate(async (n) => {
    const url = new URL(n.href);
    if (url.origin !== location.origin) throw Error('invalid origin');
    const res = await fetch(url);
    const lines = (await res.text()).trim().split(/\r?\n/);
    return {
      status: res.status,
      rows: lines.length,
      selected: url.searchParams.getAll('escolha').length,
      matching: ['Peugeot', 'BMW', 'Audi'].map((m, i) => lines[i + 1]?.includes(m)),
    };
  });
  expect(downloaded).toEqual({ status: 200, rows: 4, selected: 3, matching: [true, true, true] });
  await p.keyboard.press('Escape');
  const before = await p.evaluate(() => [location.href, scrollY]);
  const comparison = p.waitForResponse((r) => r.url().includes('/viaturas/comparar?'));
  await open(presenter);
  await expect(dialog.locator('th')).toHaveCount(3);
  const response = await comparison;
  expect(response.headers()['cache-control']).toContain('no-store');
  const payload = await response.json();
  expect(payload.items.map((x) => x.brand)).toEqual(['Peugeot', 'BMW', 'Audi']);
  for (const item of payload.items) {
    for (const forbidden of [
      'purchasePrice',
      'licensePlate',
      'vin',
      'sale',
      'customer',
      'description',
      'pendingDocFlags',
      'soldDate',
      'photos',
      'reservation',
      'expenses',
      'user',
    ])
      expect(item).not.toHaveProperty(forbidden);
  }
  await expect(dialog.locator('a')).toHaveCount(0);
  await expect(dialog).toContainText('Sem fotografia');
  await expect(dialog).not.toContainText(
    /XX-\d\d-ZZ|Moura|Exportar|Despesas|Retoma|Lucro|Margem|notificaç/i,
  );
  await p.keyboard.press('Control+k');
  await p.keyboard.press('/');
  expect(
    await dialog.evaluate((el) => el.matches(':modal') && el.contains(document.activeElement)),
  ).toBe(true);
  expect(
    await dialog.evaluate((el) =>
      [
        [9, 8],
        [innerWidth / 2, 135],
        [innerWidth - 18, innerHeight - 18],
      ].every(([x, y]) => el.contains(document.elementFromPoint(x, y))),
    ),
  ).toBe(true);
  await shot('comparar');
  if (mobile) {
    await open(button('Viatura seguinte'));
    await expect(dialog.locator('.controls')).toContainText('2–3 de 3');
    await expect(dialog.locator('.reference')).toContainText('Peugeot');
    await shot('terceira');
  }
  await p.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(presenter).toBeFocused();
  expect(await p.evaluate(() => [location.href, scrollY])).toEqual(before);
  await expect(search).toHaveValue('XX-18-ZZ');
  await expect(p.locator('.view-selection')).toHaveAttribute(
    'aria-label',
    'Rever seleção · 3 de 4',
  );
  await open(p.locator('.view-selection'));
  await open(watch.getByRole('button', { name: /Retirar BMW/ }));
  await expect(p.locator('.view-selection')).toHaveAttribute(
    'aria-label',
    'Rever seleção · 2 de 4',
  );
  await open(button('Fechar seleção'));
  await open(presenter);
  await expect(dialog.locator('th')).toHaveCount(2);
  await open(button('Voltar ao stock'));
  await expect(presenter).toBeFocused();
  await open(button('Sair da seleção'));
  await expect(button('Comparar viaturas')).toBeFocused();
};

export const comparisonRecovery = async ({ p, go, shot, button }) => {
  const mobile = p.viewportSize().width < 768;
  const open = (el) => (mobile ? el.tap() : el.click());
  const viewer = p.getByRole('dialog', { name: 'Comparação de viaturas' });
  const presenter = p.locator('.selection .inspect');
  let mode = 'unavailable';
  let release, started;
  const call = new Promise((r) => (started = r));
  const wait = new Promise((r) => (release = r));
  const path = '**/viaturas/comparar?*';
  await p.route(path, async (route) => {
    const task = mode;
    if (task === 'unavailable') return route.fulfill({ status: 503, body: '{}' });
    if (task === 'sold') return route.fulfill({ status: 409, body: '{}' });
    const api = await route.fetch();
    const data = await api.json();
    if (task === 'delayed') {
      started();
      await wait;
      data.items[0].model = 'Resposta anterior';
    }
    if (task === 'wrong') data.items.reverse();
    if (task === 'missing' || task === 'equal') {
      data.items.forEach((v, i) => {
        v.price = task === 'missing' && i === 0 ? null : '128995.47';
        v.priceOnRequest = v.price === null;
        v.validUntil = null;
        v.mileage = i === 0 ? null : 0;
        v.transmission = i ? 'MANUAL' : null;
        v.specifications = i
          ? { equipment: ['Ar condicionado', 'Sensores de estacionamento traseiros'] }
          : null;
      });
    }
    return route.fulfill({ response: api, json: data }).catch(() => {});
  });
  try {
    await go('/viaturas');
    await open(button('Comparar viaturas'));
    const choices = p.locator('.catalogue .entry .view');
    await open(choices.nth(0));
    await open(choices.nth(1));
    await open(presenter);
    await expect(viewer.getByRole('alert')).toContainText('confirmar os preços');
    await expect(viewer.locator('table')).toHaveCount(0);
    await shot('indisponivel');
    mode = 'missing';
    await open(button('Tentar novamente'));
    await expect(viewer).toContainText('Sob consulta');
    await expect(viewer.locator('.prices td').nth(1)).toContainText(/128\s995,47/);
    await expect(viewer).toContainText(/0\s+km/);
    await expect(viewer).toContainText('Sem indicação');
    await expect(viewer).not.toContainText(/mais baixo|Referência|Diferenças face a/);
    await expect(viewer).toContainText('Manual');
    await expect
      .poll(() =>
        viewer
          .locator('.prices strong')
          .nth(1)
          .evaluate(
            (n) =>
              n.getBoundingClientRect().right <=
                n.closest('td').getBoundingClientRect().right + 1 &&
              n.getClientRects().length === 1,
          ),
      )
      .toBe(true);
    await shot('sob-consulta');
    mode = 'equal';
    await open(button('Atualizar preços e disponibilidade'));
    await expect(viewer).toContainText('Todas com o mesmo preço.');
    await shot('empate');
    mode = 'wrong';
    await open(button('Atualizar preços e disponibilidade'));
    await expect(viewer.getByRole('alert')).toContainText('O stock mudou');
    await expect(viewer.locator('table')).toHaveCount(0);
    await open(button('Voltar ao stock'));
    mode = 'delayed';
    await open(presenter);
    await call;
    await shot('carregar');
    await p.keyboard.press('Escape');
    await expect(presenter).toBeFocused();
    mode = 'normal';
    await open(presenter);
    await expect(viewer).toContainText('Peugeot');
    release();
    await p.waitForTimeout(500);
    await expect(viewer).not.toContainText('Resposta anterior');
    mode = 'sold';
    await open(button('Atualizar preços e disponibilidade'));
    await expect(viewer.getByRole('alert')).toContainText('O stock mudou');
    await expect(viewer.locator('table')).toHaveCount(0);
    await shot('vendida');
    await open(button('Voltar ao stock'));
    await expect(p.locator('.chosen .choice')).toHaveCount(2);
  } finally {
    release();
    await p.unroute(path);
  }
};
