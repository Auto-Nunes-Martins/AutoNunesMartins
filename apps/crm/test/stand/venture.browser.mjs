// These checks never submit the sale or consume the reservation.
import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

export async function vehicleStatus({ p, go, button, shot }) {
  await go('/viaturas/vehicle000004');
  await expect(button('Reservar')).toHaveCount(0);
  await button('Gerir reserva').click();
  await expect(p.getByText('Completar reserva')).toBeVisible();
  await expect(button('Associar dados')).toBeDisabled();
  await p.keyboard.press('Escape');
  await expect(button('Gerir reserva')).toBeFocused();
  await go('/viaturas/vehicle000032');
  await expect(p.locator('.highlight-action')).toHaveCount(0);
  await go('/viaturas/vehicle000002');
  await expect(p.locator('.header-status')).toContainText('Documentação em falta');
  await expect(p.locator('.highlight-action')).toHaveCount(0);
  await p.locator('.pending').click();
  await expect(p.locator('#estado-documentos')).toBeInViewport();

  const reserved = '/viaturas/c' + String(13).padStart(24, '0');
  await go(reserved);
  await expect(button('Reservar')).toHaveCount(0);
  await expect(p.locator('.reservation-state')).toContainText('750,00');
  const customer = await p.locator('.reservation-state a').innerText();
  await button('Ver reserva').press('Enter');
  await expect(p.getByRole('dialog')).toContainText(customer);
  await expect(button('Cancelar reserva')).toBeVisible();
  await shot('sinal');
  await p.keyboard.press('Escape');
  await go(reserved + '/vender');
  await expect(p.locator('.selected-person')).toContainText(customer);
  await expect(button('Trocar')).toHaveCount(0);
  await expect(p.locator('[name=customerId]')).toHaveValue('customer000013');
  await expect(p.locator('.settlement-total')).toContainText(/16\s*200,00/);
  await expect(p.locator('.opening .deposit')).toContainText('750,00');
  await shot('sinal-venda');

  const golf = '/viaturas/c' + String(5).padStart(24, '0');
  await go(golf);
  await expect(p.locator('.asking-price')).toContainText(/18\s*950,00/);
  await expect(p.getByRole('link', { name: 'Destacar no site' })).toHaveAttribute(
    'href',
    /site\/destaques\?viatura=/,
  );
  const channel = p.getByRole('link', { name: /Ver no site · ficha pública/ });
  await expect(channel).toHaveAttribute('target', '_blank');
  expect((await channel.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await channel.focus();
  await p.keyboard.press('Tab');
  await p.keyboard.press('Shift+Tab');
  await expect(channel).toBeFocused();
  const link = new URL(await channel.getAttribute('href'));
  expect(link.origin).toEqual(new URL(p.url()).origin);
  expect(link.pathname).toMatch(/^\/__stand\/anuncios\/viaturas\//);
  const [notice] = await Promise.all([p.waitForEvent('popup'), channel.press('Enter')]);
  await expect(notice.getByRole('heading')).toHaveText('Publicação simulada');
  await notice.close();
  await go(golf + '/vender');
  await expect(p.locator('.settlement-total')).toContainText(/19\s*500,00/);
  await button('Usar preço da campanha').click();
  await expect(p.locator('.settlement-total')).toContainText(/18\s*950,00/);
  await expect(p.locator('[name=salePrice]')).toHaveValue(/18\s*950(,00)?/);
  await shot('preco-campanha');
}

export async function saleSections({ p, go, button, shot }) {
  await go('/viaturas/vehicle000000/vender?oportunidade=cc940d54-0234-4572-8857-000000000000');
  await expect(p.locator('.selected-person')).toContainText('Inês Moura');
  const trigger = button('Secções da venda');
  const panel = p.locator('dialog.sale-index-dialog');
  const summary = panel.getByRole('button', { name: /Resumo da venda/ });
  const selected = p.locator('.bottom-nav a[aria-current=page]');
  for (const method of ['tap', 'key']) {
    if (method === 'tap') {
      await trigger.tap();
      await summary.tap();
    } else {
      await trigger.press('Enter');
      await summary.press('Space');
    }
    await expect(selected).toHaveAttribute('href', '/viaturas');
    await expect(p.locator('#sale-summary-title')).toBeFocused();
    await expect(p.locator('.pocket-balance')).toHaveCSS('opacity', '0');
    await expect(p.locator('.settlement-total')).toBeInViewport();
    await expect(p.locator('.bottom-nav a[href="/vendas"]')).toHaveCSS(
      'background-color',
      'rgba(0, 0, 0, 0)',
    );
    await trigger.tap();
    await panel.getByRole('button', { name: /^Preço/ }).tap();
    await expect(p.locator('#sale-conditions-title')).toBeFocused();
    await expect(p.locator('[name=salePrice]')).toBeInViewport();
    await expect(p.locator('.pocket-balance')).toHaveCSS('opacity', '1');
  }
  await trigger.tap();
  await p.keyboard.press('Escape');
  await trigger.press('Enter');
  await p.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(panel).not.toBeVisible();
  await shot('seccoes');
  // Simulate the visual viewport of an on-screen keyboard without changing
  // the layout viewport or sending any OS-level keyboard events.
  await p.evaluate(() => {
    const v = window.visualViewport;
    const fullHeight = v.height;
    window.keyboardArea = (height, top = 0) => {
      Object.defineProperty(v, 'height', { configurable: true, value: height || fullHeight });
      Object.defineProperty(v, 'offsetTop', { configurable: true, value: top });
      v.dispatchEvent(new Event('resize'));
      v.dispatchEvent(new Event('scroll'));
    };
  });
  const price = p.locator('[name=salePrice]');
  await price.tap();
  await p.evaluate(() => window.keyboardArea(264, 56));
  await price.fill('128995,47');
  await expect(p.locator('.keyboard-ledger')).toContainText(/128\s*995,47/);
  await expect
    .poll(async () => {
      const r = await price.boundingBox();
      return r.y >= 102 && r.y + r.height <= 320;
    })
    .toBe(true);
  await button('Fechar teclado').tap();
  await expect(price).not.toBeFocused();
  await p.evaluate(() => window.keyboardArea(0));
  await p.locator('.pocket-balance button').press('Enter');
  await expect(p.locator('#sale-summary-title')).toBeFocused();
  await expect(p.locator('.settlement-total')).toContainText(/128\s*995,47/);
  await button('Cálculo do resultado e IVA').click();
  await expect(p.locator('.summary-costs')).toContainText('IVA da viatura');
  await expect(p.locator('.settlement-total')).toContainText(/128\s*995,47/);
}

export const campaignEdit = async ({ p, go, button, shot }) => {
  const golf = '/viaturas/c' + String(5).padStart(24, '0');
  await go(golf + '/editar');
  const price = p.locator('#preco input[name=salePrice]'),
    campaign = p.locator('#sale-edit-campaign');
  await expect(price).toHaveValue(/19\s*500/);
  await expect(campaign).toContainText(/18\s*950,00/);
  await expect(campaign).toContainText('Até');
  await expect(p.locator('.edit-identity .vehicle-plate')).toBeVisible();
  await shot('campanha');
  const posts = [];
  const onRequest = (r) => {
    if (r.method() === 'POST') posts.push(new URL(r.url()).pathname);
  };
  p.on('request', onRequest);
  await price.fill('20500');
  const actions = p.locator('#vehicle-edit-actions');
  await expect(actions.locator('.state-copy small')).toHaveText('Preço base');
  await expect(price).not.toHaveAttribute('aria-invalid', 'true');
  await shot('alteracao');
  const save = button('Guardar alterações');
  const savedBox = await save.boundingBox();
  for (const amount of ['18950', '18749,99', '', '18949,99']) {
    await price.fill(amount);
    await expect(price).toHaveAttribute('aria-invalid', 'true');
    await expect(campaign).toContainText('tem de superar');
    const changedBox = await save.boundingBox();
    expect(Math.abs(savedBox.y - changedBox.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(savedBox.x - changedBox.x)).toBeLessThanOrEqual(1);
  }
  await shot('invalida');
  await save.click();
  await expect(p.locator('.edit-errors')).toContainText('superior');
  expect(posts).toEqual([]);
  await price.fill('19950,99');
  await price.blur();
  await expect(price).not.toHaveAttribute('aria-invalid', 'true');
  await expect(campaign).toContainText('mantém');
  await button('Secções da viatura').click();
  await p.locator('.vehicle-stops dialog a[href="#publicacao"]').click();
  const website = button('Website · detalhes de publicação');
  if ((await website.getAttribute('aria-expanded')) === 'false') await website.click();
  const preview = p.locator('details.publication-preview');
  await preview.locator('summary').click();
  await expect(preview.locator('.preview-price')).toContainText(/18\s*950/);
  await expect(preview.locator('.preview-price s')).toHaveText(/19\s*950,99/);
  await preview
    .locator('.preview-price')
    .evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await shot('anuncio');
  expect(posts).toEqual([]);
  p.off('request', onRequest);
};

export const editMobileSaving = async ({ p, go, shot, button }) => {
  const bmw = '/viaturas/vehicle000003';
  await go(bmw);
  const edit = p.locator('main a[href="' + bmw + '/editar"]').first();
  await edit.tap();
  const price = p.locator('main [name=salePrice]'),
    saved = p.locator('#vehicle-edit-actions');
  await expect(p.locator('.edit-identity .vehicle-plate')).toContainText('XX-13-ZZ');
  const next = /32\s*440,87/.test(await price.inputValue()) ? '32450.51' : '32440.87';
  const display = next === '32450.51' ? /32\s*450,51/ : /32\s*440,87/;
  const before = await saved.boundingBox();
  await price.fill(next.replace('.', ','));
  await expect(saved.locator('.state-copy small')).toHaveText('Preço base');
  const after = await saved.boundingBox();
  expect(Math.abs(after.y - before.y) + Math.abs(after.height - before.height)).toBeLessThan(1.1);
  const save = button('Guardar alterações');
  const response = p.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/editar/save'),
  );
  await save.tap();
  const change = await response;
  expect(change.url()).toEqual(new URL(bmw + '/editar/save', p.url()).href);
  expect(change.request().postDataJSON()).toMatchObject({
    data: { salePrice: next, licensePlate: 'XX-13-ZZ' },
  });
  expect(change.ok()).toBe(true);
  await expect(saved).toContainText('Alterações guardadas');
  await shot('preco-guardado');
  await p.goBack();
  await expect(p.locator('.vehicle-detail')).toContainText(display);
  await edit.tap();
  await expect(price).toHaveValue(display);
  await expect(saved).toContainText('Sem alterações');
  await shot('preco-reaberto');
};

async function draftPhotos({ p, shot, button }) {
  const w = p.viewportSize().width,
    tap = (selector) => (w < 768 ? selector.tap() : selector.click());
  const tray = p.locator('.photo-draft');
  const input = tray.locator('input[type=file]');
  const add = tray.locator('.empty-gallery');
  const card = tray.locator('.photo-card');
  const pathOf = (n) => card.nth(n).getAttribute('data-photo-path');
  const before = await tray.locator('[name=photoDraft]').count();
  expect(before).toBe(0);
  const body = await readFile(new URL('./media/car-2.webp', import.meta.url));
  const photo = (n) => ({ buffer: body, name: 'mazda-' + n + '.webp', mimeType: 'image/webp' });
  const requests = [];
  const intercept = async (r) => {
    if (r.request().method() === 'POST') {
      requests.push(new URL(r.request().url()).pathname);
      return r.abort();
    }
    return r.fallback();
  };
  await p.route('**/*', intercept);
  try {
    const nav = p.locator('.wizard-steps button');
    const choose = p.getByRole('link', { name: 'Escolher canais' });
    await expect(add).toHaveAccessibleName('Adicionar fotografias');
    await expect(add).toBeInViewport();
    await choose.focus();
    await p.keyboard.press('Enter');
    await expect(p.getByRole('heading', { name: 'Destinos de publicação' })).toBeFocused();
    await p.waitForTimeout(650);
    await expect(
      p.getByRole('button', { name: 'Website · detalhes de publicação' }),
    ).toBeInViewport({ ratio: 1 });
    await shot('canais');
    await add.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await add.focus();
    await input.setInputFiles(photo(1));
    await expect(card).toHaveCount(1);
    await expect(button('Enquadrar')).toBeEnabled();
    await expect(card.locator('img')).toBeVisible();
    await expect(card.first()).toHaveClass(/is-cover/);
    const first = await pathOf(0);
    await shot('uma');
    await input.setInputFiles(photo(2));
    await expect(card).toHaveCount(2);
    await expect(card.locator('img')).toHaveCount(2);
    await expect(card.last().getByRole('button', { name: 'Enquadrar' })).toBeEnabled();
    const second = await pathOf(1);
    expect(first).not.toBe(second);
    await button('Definir fotografia 2 como principal').click();
    await expect(card.first()).toHaveAttribute('data-photo-path', second);
    await shot('duas');
    const sizes = await card
      .locator('.actions button')
      .evaluateAll((nodes) => nodes.map((el) => [el.offsetWidth, el.offsetHeight]));
    expect(sizes).toHaveLength(6);
    for (const [width, height] of sizes) {
      expect(width).toBeGreaterThanOrEqual(44);
      expect(height).toBeGreaterThanOrEqual(44);
    }
    await tap(nav.first());
    await expect(tray).not.toBeVisible();
    await tap(nav.last());
    await expect(card).toHaveCount(2);
    await expect(card.first()).toHaveAttribute('data-photo-path', second);
    await p.evaluate(() => {
      const b = document.querySelectorAll('.wizard-steps button');
      b[0].click();
      setTimeout(() => b[1].click(), 100);
    });
    await p.waitForTimeout(590);
    await expect(nav.last()).toHaveAttribute('aria-current', 'step');
    await expect(card.first()).toHaveAttribute('data-photo-path', second);
    await button('Eliminar fotografia 1').click();
    await expect(card).toHaveCount(1);
    await expect(card.first()).toHaveAttribute('data-photo-path', first);
    await button('Eliminar fotografia 1').click();
    await expect(card).toHaveCount(0);
    await expect(add).toBeFocused();
    await expect(tray.locator('[name=photoDraft]')).toHaveCount(0);
    await expect(p.locator('.creation-step-header .channels')).toHaveText('Só no stock do stand');
    await shot('prova');
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(requests).toEqual([]);
  } finally {
    await p.unroute('**/*', intercept);
  }
}

export const createAndResume = async ({ p, go, shot, button }) => {
  await go('/viaturas/nova');
  const next = p.locator('.progression');
  const brand = p.getByRole('combobox', { name: 'Marca' });
  const tap = (selector) => (p.viewportSize().width < 768 ? selector.tap() : selector.click());
  const field = (n) => p.locator('main [name="' + n + '"]');
  const total = async (count, fragment) => {
    await expect(next).toHaveAttribute('aria-label', new RegExp(count + ' de 7.*' + fragment));
  };
  await total(1, 'Marca');
  await expect(p.locator('h1')).toHaveText('Nova viatura');
  await shot('entrada');
  await tap(next);
  await expect(brand).toBeFocused();
  await brand.fill('Mazda');
  await p.getByRole('option', { name: 'Mazda', exact: true }).click();
  await total(2, 'Modelo');
  await field('model').fill('CX-30 Skyactiv-G');
  const plate = 'ZZ' + (p.viewportSize().width === 320 ? '61' : '62') + 'XX';
  await field('licensePlate').fill(plate);
  await field('year').fill('2023');
  await total(5, 'Combustível');
  await tap(next);
  await expect(field('fuel')).toBeFocused();
  await field('fuel').selectOption('GASOLINE');
  await total(6, 'Compra');
  await tap(next);
  await expect(field('purchasePrice')).toBeFocused();
  await field('purchasePrice').fill('12490,33');
  await total(7, 'Preenchidos');
  await field('salePrice').fill('18500');
  await field('mileage').fill('22576');
  await shot('preenchidos');
  await expect(p.locator('.draft-status')).toContainText('Dados guardados neste dispositivo');
  await go('/viaturas/nova');
  await expect(p.locator('.recovered-draft')).toBeVisible();
  await expect(field('purchasePrice')).toHaveValue(/12\s*490,33/);
  await total(7, 'Preenchidos');
  await p.evaluate(() => scrollTo(0, 0));
  await shot('recuperados');
  const captures = [];
  // No test can publish, enqueue external jobs or mutate any other vehicle.
  let subject = '';
  await p.route('**/editar/save', async (route) => {
    const req = route.request();
    if (req.method() !== 'POST') return route.continue();
    const data = req.postDataJSON();
    if (
      !subject ||
      new URL(req.url()).pathname !== subject + '/editar/save' ||
      data.publication.published !== false ||
      data.facebook ||
      data.data.status !== 'AVAILABLE'
    )
      return route.abort();
    captures.push(data);
    return route.continue();
  });
  await tap(button('Criar rascunho'));
  await p.waitForURL(/viaturas\/nova\?viatura=/);
  const id = new URL(p.url()).searchParams.get('viatura');
  expect(id).toMatch(/^c[a-z0-9]{24}$/);
  subject = '/viaturas/' + id;
  await expect(p.locator('.creation-wizard')).toHaveAttribute('aria-busy', 'false');
  await expect(p.locator('.creation-step-header .channels')).toHaveText('Só no stock do stand');
  await expect(p.locator('.draft-identification')).toContainText('Passo 2 de 2');
  await expect(p.locator('.ready-facts')).toContainText(/18\s*500/);
  await shot('preparacao');
  await draftPhotos({ p, shot, button });
  await tap(p.locator('.wizard-steps button').first());
  await expect(field('model')).toBeVisible();
  await expect(field('model')).toHaveValue('CX-30 Skyactiv-G');
  await expect(field('mileage')).toHaveValue(/22\s*576/);
  await expect(field('purchasePrice')).toHaveValue(/12\s*490,33/);
  await field('model').fill('CX-30 Skyactiv-G Takumi');
  await tap(button('Continuar'));
  await expect(p.locator('.draft-identification')).toContainText('Takumi');
  await expect(p.locator('.editor-action-status')).toContainText('guardad');
  await go(subject);
  await expect(p.locator('.vehicle-heading')).toContainText('Rascunho');
  await expect(p.locator('.vehicle-heading')).not.toContainText('dias em stock');
  await expect(p.locator('.vehicle-actions a')).toHaveCount(1);
  await shot('rascunho');
  await tap(p.getByRole('link', { name: 'Completar ficha' }));
  await expect(p.locator('.creation-wizard')).toHaveAttribute('aria-busy', 'false');
  await expect(p.locator('.draft-identification')).toContainText('Takumi');
  await expect(p.locator('.creation-step-header .channels')).toHaveText('Só no stock do stand');
  await shot('retomar');
  await tap(button('Concluir'));
  await p.waitForURL((u) => u.pathname === subject);
  expect(captures).toHaveLength(1);
  expect(captures[0].data).toMatchObject({
    model: 'CX-30 Skyactiv-G Takumi',
    mileage: '22576',
    salePrice: '18500',
  });
  await expect(p.locator('.vehicle-heading')).toContainText('Disponível');
  await expect(p.locator('.vehicle-heading')).toContainText('Takumi');
  await expect(p.locator('.vehicle-heading .published-channels')).toHaveCount(0);
  await expect(p.locator('.sell-vehicle-action')).toBeVisible();
  await shot('stock');
};
