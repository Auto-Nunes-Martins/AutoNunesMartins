import { expect } from '@playwright/test';

export async function costLedger({ p, go, shot, origin, button }) {
  const width = p.viewportSize().width;
  if (width === 1024) await p.setViewportSize({ width, height: 600 });
  if (width === 320) await p.emulateMedia({ reducedMotion: 'reduce' });
  const desk = p.locator('.finance');
  const dialog = p.getByRole('dialog', { name: /despesa/i });
  const field = (name) => dialog.locator('[name="' + name + '"]');
  const choose = button('Nova despesa');
  const close = async () => {
    await p.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  };
  const total = desk.locator('.expense-overview strong');
  const capture = async (label) => {
    await p.mouse.move(0, 0);
    await p.waitForTimeout(330);
    await shot(label);
  };
  const exported = async () => {
    await button('Exportar seleção').click();
    const href = await p.getByRole('menuitem', { name: /CSV/ }).first().getAttribute('href');
    const url = new URL(href, origin);
    expect(url.origin).toEqual(origin);
    expect(url.pathname).toBe('/financeiro/despesas/export');
    for (const [key, value] of new URL(p.url()).searchParams)
      expect(url.searchParams.get(key)).toBe(value);
    const csv = await p.request.get(url.href, { maxRedirects: 0 });
    expect(csv.ok()).toBe(true);
    await p.keyboard.press('Escape');
    return await csv.text();
  };
  await go('/financeiro');
  await capture('despesas');
  await choose.click();
  await expect(field('category')).toHaveValue('');
  await expect(field('amount')).toHaveValue('');
  await field('description').fill('Revisão do elevador');
  await field('amount').fill('612,50');
  await button('Adicionar').click();
  await expect(field('category')).toBeFocused();
  await field('category').selectOption({ label: 'Serviços' });
  await p.keyboard.press('Escape');
  await expect(button('Continuar a editar')).toBeFocused();
  await button('Continuar a editar').press('Enter');
  await expect(field('amount')).toHaveValue('612,50');
  await p.keyboard.press('Escape');
  await button('Descartar').click();
  await expect(choose).toBeFocused();
  await go('/financeiro?category=RENT&q=renda');
  if (width < 768) {
    const select = p.getByRole('combobox', { name: 'Ordenar despesas' });
    await select.selectOption('Maior valor');
  } else {
    await button('Ordenar despesas por valor').click();
  }
  await expect(p).toHaveURL(/sortBy=amount/);
  await expect(total).toContainText(/2\s*900,00/);
  const csv = await exported();
  expect(csv.match(/Renda do stand/g)?.length).toBe(2);
  expect(csv).not.toContain('Energia');
  await capture('rendas');
  await choose.click();
  await expect(field('category')).toHaveValue('RENT');
  await close();
  const unique = 'Serviço ' + width + '-' + Date.now().toString(36);
  const description =
    unique +
    ' · Preparação extraordinária das instalações de manutenção e do espaço de receção para as jornadas de assistência às frotas';
  const qs = new URLSearchParams({
    category: 'SERVICES',
    dateFrom: '2025-03-19',
    dateTo: '2025-03-19',
    q: unique,
  });
  await go('/financeiro?' + qs);
  await expect(total).toHaveText(/0,00/);
  await capture('sem-resultados');
  await choose.click();
  await expect(field('category')).toHaveValue('SERVICES');
  await field('description').fill(description);
  await field('amount').fill('128995,47');
  await field('date').fill('19/03/2025');
  await field('date').press('Tab');
  const urlBefore = p.url();
  let requests = 0;
  await p.route('**/financeiro?/addExpense', async (route) => {
    requests++;
    if (requests === 1)
      await route.fulfill({
        contentType: 'application/json',
        status: 400,
        body: JSON.stringify({
          type: 'failure',
          status: 400,
          data: '[{"error":1},"Confirme o valor indicado."]',
        }),
      });
    else await route.continue();
  });
  await button('Adicionar').click();
  await expect(dialog.getByRole('alert')).toHaveText('Confirme o valor indicado.');
  await expect(field('amount')).toHaveValue(/128\s995,47/);
  await capture('corrigir');
  await dialog.locator('form').evaluate((form) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(dialog).toHaveCount(0);
  expect(requests).toBe(2);
  await expect(total).toContainText(/128\s995,47/);
  expect(p.url()).toBe(urlBefore);
  await capture('periodo-longo');
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await p.getByRole('button', { name: /Mais opções de Serviço/ }).click();
  await p.getByRole('menuitem', { name: 'Editar despesa' }).click();
  await expect(field('amount')).toHaveValue(/128\s995,47/);
  await field('amount').fill('1450,00');
  await button('Guardar').click();
  await expect(dialog).toHaveCount(0);
  await expect(total).toContainText(/1\s450,00/);
  expect(p.url()).toBe(urlBefore);
  await p.reload();
  await p.waitForSelector('#svelte-announcer', { state: 'attached' });
  await expect(total).toContainText(/1\s450,00/);
  const after = await exported();
  expect(after.match(/Preparação extraordinária/g)?.length).toBe(1);
  expect(after).not.toContain('Renda do stand');
  await capture('alterada');
}
export async function permissionScope({ p, go, shot, button, origin }) {
  await go('/equipa/permissoes');
  const scope = p.locator('form.permissions');
  const change = scope.locator('[name=createVehicle]');
  const save = scope.getByRole('button', { name: 'Guardar permissões' });
  await expect(scope.locator('aside li')).toHaveText(['Duarte Ramos', 'Madalena Silva']);
  await expect(change).toBeChecked();
  const second = await p.context().newPage();
  await second.goto(origin + '/equipa/permissoes');
  await second.waitForSelector('#svelte-announcer', { state: 'attached' });
  await second.locator('input[name=socialPublishing]').press('Space');
  await change.press('Space');
  await expect(scope.getByRole('status')).toContainText('1 alteração');
  await p
    .locator('.tb-normal a[href="/dashboard"]')
    .first()
    .evaluate((a) => a.click());
  await button('Ficar na página').click();
  await expect(change).not.toBeChecked();
  await shot('alteracao');
  let needsRestoring = false;
  try {
    let posts = 0;
    p.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/equipa/permissoes')) posts++;
    });
    await scope.evaluate((form) => {
      form.requestSubmit();
      form.requestSubmit();
    });
    needsRestoring = true;
    await expect(scope.getByRole('status')).toContainText('Permissões guardadas');
    await expect(save).toBeDisabled();
    expect(posts).toBe(1);
    await p.mouse.move(0, 0);
    await shot('guardado');
    await expect(save).toHaveCSS(
      'background-color',
      await p.evaluate(() => {
        const sample = document.createElement('span');
        sample.style.backgroundColor = 'var(--color-bg-3)';
        document.body.append(sample);
        const color = getComputedStyle(sample).backgroundColor;
        sample.remove();
        return color;
      }),
    );
    await second.locator('form.permissions [type=submit]').click();
    await expect(
      second.getByRole('status').filter({ hasText: 'alterado entretanto' }),
    ).toBeVisible();
    await second.getByRole('button', { name: 'Repor dados' }).click();
    await expect(second.locator('input[name=socialPublishing]')).toBeChecked();
    await expect(second.locator('input[name=createVehicle]')).not.toBeChecked();
    await second.close();
    await p
      .locator('.tb-normal a[href="/dashboard"]')
      .first()
      .evaluate((a) => a.click());
    await expect(p).toHaveURL(origin + '/dashboard');
    const select = async (name) => {
      const response = await p.request.get(origin + '/__stand/' + name, { maxRedirects: 0 });
      expect(response.status()).toBe(303);
    };
    await select('comercial');
    expect(await go('/viaturas/nova')).toBe(403);
    await shot('sem-entrada');
    expect(await go('/equipa/permissoes')).toBe(403);
    await go('/definicoes');
    await expect(
      p.locator(
        '.settings-area .setting-controls,.settings-area a[href*="equipa"],.settings-area nav [href*="oportunidades"]',
      ),
    ).toHaveCount(0);
    await shot('pessoal');
    await select('gestao');
  } finally {
    if (needsRestoring) {
      await p.request.get(origin + '/__stand/gestao', { maxRedirects: 0 });
      await go('/equipa/permissoes');
      if (!(await change.isChecked())) {
        await change.press('Space');
        await save.click();
        await expect(scope.getByRole('status')).toContainText('Permissões guardadas');
      }
    }
  }
  await p.request.get(origin + '/__stand/comercial', { maxRedirects: 0 });
  expect(await go('/viaturas/nova')).toBe(200);
  await p.request.get(origin + '/__stand/gestao', { maxRedirects: 0 });
  await go('/equipa/adicionar');
  await expect(p.locator('main')).toContainText('contas locais');
  await expect(p.locator('main form')).toHaveCount(0);
}

export async function settingsWalk({ p, go, shot, button, origin }) {
  const size = p.viewportSize().width;
  if (size === 320) await p.emulateMedia({ reducedMotion: 'reduce' });
  await go('/definicoes');
  const theme = p.locator('.choose-theme');
  await theme.locator('[aria-pressed=false]').click();
  const selected = await p.evaluate(() => document.documentElement.dataset.theme);
  await expect(theme.locator('[aria-pressed=true]')).toHaveText(
    selected === 'light' ? 'Claro' : 'Escuro',
  );
  expect(await p.evaluate(() => localStorage.getItem('app-theme'))).toEqual(selected);
  await shot('tema');
  const limit = p.locator('.setting-controls input[name=value]');
  const old = await limit.inputValue();
  const tab = p.locator('.settings-area nav [href$="/definicoes/oportunidades"]');
  await limit.fill('89');
  await tab.click();
  await button('Ficar na página').click();
  await expect(limit).toHaveValue('89');
  await limit.press('Escape');
  await expect(limit).toHaveValue(old);
  await tab.click();
  const form = p.locator('.routing');
  const radio = (mode) => form.locator('input[name=mode][value=' + mode + ']');
  await expect(radio('manual')).toBeChecked();
  await radio('manual').press('ArrowRight');
  await expect(radio('fixed')).toBeChecked();
  await p.keyboard.press('ArrowRight');
  await expect(radio('rotation')).toBeChecked();
  const seller = form.locator('li.seller input[name=sellers]');
  await seller.nth(1).press('Space');
  await seller.first().press('Space');
  await form.locator('li.seller input[name=paused]').first().press('Space');
  await form.locator('.seller').nth(1).getByRole('button', { name: /Subir/ }).press('Enter');
  await expect(form.locator('.seller').first()).toContainText('Laura');
  await expect(form.locator('.rotation-status')).toContainText('1 vendedor');
  const order = await form
    .locator('input[name=stageName]')
    .evaluateAll((els) => els.map((e) => e.value));
  await shot('rodizio');
  await button('Adicionar etapa').click();
  const last = form.locator('input[name=stageName]').last();
  await expect(last).toBeFocused();
  await last.fill(order[0]);
  const save = button('Guardar definições');
  await save.click();
  await expect(form.getByRole('alert')).toContainText('nome repetido');
  await shot('repetido');
  await form.locator('.cancel').click();
  await expect(form.locator('input[name=stageName]')).toHaveCount(order.length);
  await expect(radio('manual')).toBeChecked();
  await expect(save).toBeDisabled();
  await p.locator('.settings-area nav [href="/definicoes"]').click();
  await expect(p).toHaveURL(origin + '/definicoes');
}
export async function assignmentCycle({ p, go, button, shot, origin }) {
  await go('/definicoes/oportunidades');
  const route = p.locator('form.routing');
  const mode = (value) => route.locator('.modes label:has([name=mode][value=' + value + '])');
  const steps = route.locator('input[name=stageName]');
  const names = await steps.evaluateAll((els) => els.map((e) => e.value));
  const baselineRevision = Number(await route.locator('[name=revision]').inputValue());
  const save = button('Guardar definições');
  await expect(mode('manual').getByRole('radio')).toBeChecked();
  const pick = p.locator('#seller');
  const pause = p.locator('.fixed-owner [name=paused]');
  const persist = async () => {
    await expect(save).toBeEnabled();
    const res = p.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url() === origin + '/definicoes/oportunidades',
    );
    await save.click();
    expect((await res).ok()).toBe(true);
    await expect(route.getByRole('status')).toContainText('Definições guardadas.');
    await expect(save).toBeDisabled();
    await go('/definicoes/oportunidades');
  };
  try {
    await mode('fixed').click();
    await expect(pause).not.toBeVisible();
    await pick.selectOption({ label: 'Laura Matos' });
    await pause.press('Space');
    await expect(pause).toBeChecked();
    await shot('pausa');
    await route.locator('.stages .row-buttons button').nth(1).press('Enter');
    await persist();
    await expect(pause).toBeChecked();
    await expect(pick).toHaveValue('local0');
    await expect(steps.first()).toHaveValue(names[1]);
    await shot('ordem');
    await mode('rotation').click();
    const people = route.locator('.seller input[name=sellers]');
    const pauses = route.locator('.seller input[name=paused]');
    for (let i = 0; i < 2; ++i)
      if (!(await people.nth(i).isChecked())) await people.nth(i).press('Space');
    if (!(await pauses.first().isChecked())) await pauses.first().press('Space');
    if (await pauses.nth(1).isChecked()) await pauses.nth(1).press('Space');
    await persist();
    await expect(mode('rotation').getByRole('radio')).toBeChecked();
    await expect(route.locator('.rotation-status')).toContainText('1 vendedor');
    await shot('rodizio');
    expect(Number(await route.locator('[name=revision]').inputValue())).toBeGreaterThan(
      baselineRevision,
    );
  } finally {
    await go('/definicoes/oportunidades');
    if ((await steps.first().inputValue()) === names[1])
      await route.locator('.stages .row-buttons button').nth(1).press('Enter');
    await mode('manual').click();
    if (await save.isEnabled()) await persist();
    await expect(mode('manual').getByRole('radio')).toBeChecked();
    expect(await steps.evaluateAll((els) => els.map((el) => el.value))).toEqual(names);
  }
  await p.locator('.settings-area nav [href="/definicoes"]').click();
  await expect(p).toHaveURL(origin + '/definicoes');
}
