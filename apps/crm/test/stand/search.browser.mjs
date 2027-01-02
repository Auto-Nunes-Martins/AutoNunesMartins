import { expect } from '@playwright/test';

export async function searchProof({ p, go, button, shot }, invoice = 'FT DEMO/032') {
  const w = p.viewportSize().width,
    mobile = w < 768;
  const index = Number(invoice.slice(-3));
  const sale = '/vendas/sale' + String(index).padStart(6, '0');
  await go('/dashboard');
  const field = p.getByRole('combobox', { name: 'Pesquisar', exact: true });
  const trigger = p.locator('.tb-search-toggle');
  const open = async () => {
    if (await trigger.isVisible()) {
      if (mobile) await trigger.tap();
      else await trigger.click();
    } else await field.focus();
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('aria-expanded', 'true');
  };
  const result = p.locator('.gs-scroll:not(.pending)').getByRole('option');
  const area = async (height) =>
    p.evaluate((height) => {
      const v = window.visualViewport;
      Object.defineProperty(v, 'height', {
        configurable: true,
        value: height || window.innerHeight,
      });
      v.dispatchEvent(new Event('resize'));
      v.dispatchEvent(new Event('scroll'));
    }, height);
  const visible = async () => {
    await p.waitForTimeout(360);
    const metrics = await p.evaluate(() => {
      const input = document.querySelector('[role=combobox][aria-expanded=true]');
      const list = input?.closest('.gs-root')?.querySelector('.gs-scroll');
      const selected = document.getElementById(input?.getAttribute('aria-activedescendant') ?? '');
      const rect = selected?.getBoundingClientRect();
      const l = list?.getBoundingClientRect();
      return {
        selected: !!selected,
        line:
          !!rect &&
          !!l &&
          rect.top >= l.top - 1 &&
          rect.bottom <= Math.min(l.bottom, visualViewport.height) + 1,
        panel: !!l && l.bottom <= visualViewport.height + 1,
      };
    });
    expect(metrics).toEqual({ selected: true, line: true, panel: true });
  };
  await open();
  await expect(result.filter({ hasText: 'Pedidos' })).toHaveCount(1);
  const height = w === 320 ? 264 : 344;
  if (mobile) await area(height);
  await field.press('ArrowUp');
  await visible();
  await shot('atalho');
  await field.fill('oportunidades');
  await expect(result.filter({ hasText: 'Pedidos' })).toHaveCount(1);
  await field.press('ArrowDown');
  await visible();
  await field.fill('XX10ZZ');
  await expect(result.filter({ hasText: 'XX-10-ZZ' })).toBeVisible();
  await expect(result.filter({ hasText: 'Peugeot 3008' })).toBeVisible();
  await field.press('ArrowDown');
  await visible();
  await shot('matricula');
  await field.fill('Inês Moura');
  await expect(result.filter({ hasText: 'Inês Moura' }).first()).toBeVisible();
  // Select during the entry animation, then reverse direction. Both after
  // settling and after returning, the complete last option must be visible.
  await field.press('ArrowUp');
  await visible();
  const last = await field.getAttribute('aria-activedescendant');
  await field.press('ArrowUp');
  await expect(field).not.toHaveAttribute('aria-activedescendant', last);
  await field.press('ArrowDown');
  await expect(field).toHaveAttribute('aria-activedescendant', last);
  await visible();
  await shot('nome');
  await field.fill(invoice.toLowerCase());
  await expect(result.filter({ hasText: invoice })).toBeVisible();
  await expect(result.filter({ hasText: 'XX-' + (index + 10) + '-ZZ' })).toBeVisible();
  await field.press('ArrowDown');
  await visible();
  const identity = result.filter({ hasText: invoice }).locator('.invoice-vehicle');
  await expect(identity).toContainText('· XX-' + (index + 10) + '-ZZ');
  await expect(identity.locator('span').last()).toHaveCSS('white-space', 'nowrap');
  await shot('numero');
  await field.press('Enter');
  await expect(p).toHaveURL((url) => url.pathname === sale && url.hash === '#ficheiros');
  if (mobile) await area(0);
  const heading = p.getByRole('heading', { name: 'Fatura da venda', exact: true });
  await expect(heading).toBeFocused();
  await expect(p.getByRole('heading', { name: 'Outros documentos' })).toBeVisible();
  await expect(p.locator('.files')).not.toContainText('Sem documentos anexados.');
  const link = p.locator('.invoice .document');
  await expect(link).toContainText(invoice);
  await expect(link).toBeInViewport();
  await shot('fatura');
  await p.keyboard.press('Tab');
  await expect(link).toBeFocused();
  const url = await link.getAttribute('href');
  expect(url).toBe(sale + '/fatura');
  expect(
    await p.evaluate(async (url) => {
      const pdf = await fetch(url);
      const bytes = new Uint8Array(await pdf.arrayBuffer());
      return (
        pdf.ok &&
        pdf.headers.get('content-type')?.includes('application/pdf') &&
        String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-'
      );
    }, url),
  ).toBe(true);
  await open();
  await field.fill('oportunidade');
  await expect(result.filter({ hasText: 'Pedidos' })).toBeVisible();
  await field.press('ArrowDown');
  await field.press('Enter');
  await expect(p).toHaveURL((url) => url.pathname === '/oportunidades');
  await open();
  await field.fill('semnenhumresultado');
  await expect(p.getByText('Sem resultados', { exact: true })).toBeVisible();
  await p.route(
    '**/api/search?**',
    (r) => r.fulfill({ status: 503, body: '{}', contentType: 'application/json' }),
    { times: 1 },
  );
  await field.fill('Duarte');
  await expect(
    p.locator('.gs-message').getByRole('button', { name: 'Tentar novamente' }),
  ).toBeVisible();
  await p.locator('.gs-message').getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(field).toBeFocused();
  await expect(result.filter({ hasText: 'Duarte' }).first()).toBeVisible();
  await field.press('Escape');
  await expect(p.locator('.gs-dropdown:visible')).toHaveCount(0);
  if (mobile) await expect(trigger).toBeFocused();
}

export async function invoiceProof({ p, go, shot, button }) {
  const number = 'FT DEMO/033';
  await go('/vendas/sale000033?secao=documentos#ficheiros');
  const root = p.locator('.invoice');
  await expect(root).toBeVisible();
  if ((await root.locator('.document').count()) === 0) {
    const { sampleDocument } = await import('./sampleDocument.mjs');
    const pdf = root.locator('[name=pdf]');
    const filename =
      'Fatura de venda FT DEMO 033 - Volvo XC40 T3 - dossier de entrega do stand.pdf';
    const choose = async (name, keyboard) => {
      const dialog = p.waitForEvent('filechooser');
      if (keyboard) await pdf.press('Enter');
      else await pdf.tap();
      const native = await dialog;
      expect(native.isMultiple()).toBe(false);
      await native.setFiles({
        name,
        mimeType: 'application/pdf',
        buffer: await sampleDocument(number, 'Volvo XC40 T3'),
      });
      const label = root.locator('.filename');
      await expect(label).toHaveText(name);
      expect(await pdf.evaluate((e) => e.files[0]?.name)).toBe(name);
      expect(await label.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
      await expect(pdf).toHaveAccessibleName(/Trocar PDF/);
    };
    await button('Associar fatura').click();
    await expect(pdf).toHaveAccessibleName(/Escolher PDF/);
    await choose('Cópia para o arquivo do stand.pdf', true);
    await choose(filename, false);
    await root.getByRole('button', { name: 'Cancelar' }).click();
    await expect(button('Associar fatura')).toBeFocused();
    await expect(pdf).toHaveCount(0);
    await button('Associar fatura').click();
    await expect(pdf).toHaveAccessibleName(/Escolher PDF/);
    expect(await pdf.evaluate((e) => e.files.length)).toBe(0);
    await root.locator('[name=number]').fill(number);
    await choose(filename, true);
    await shot('associar');
    await button('Guardar fatura').click();
  }
  await expect(root.locator('.document')).toContainText(number);
  await searchProof({ p, go, shot, button }, number);
}
