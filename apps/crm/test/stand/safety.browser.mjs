import { expect } from '@playwright/test';

export async function keepEdits({ p, go, shot, button, origin }) {
  const width = p.viewportSize().width;
  if (width === 320) await p.emulateMedia({ reducedMotion: 'reduce' });
  if (width === 1024) await p.setViewportSize({ width, height: 600 });
  const modal = p.locator('dialog[data-protect-edits][open]');
  const keep = modal.locator('button.keep-editing');
  const dialog = async () => {
    await expect(modal).toHaveCount(1);
    await expect(keep).toBeFocused();
    const [main, minor] = await modal
      .locator('button:is(.keep-editing,.dialog-confirm)')
      .evaluateAll((rows) => rows.map((b) => getComputedStyle(b).backgroundColor));
    expect(main).not.toEqual(minor);
  };
  const closed = async () => {
    await expect(modal).toHaveCount(0);
    await p.waitForTimeout(425);
  };
  const attempts = [];
  p.on('request', (req) => {
    if (!['GET', 'OPTIONS', 'HEAD'].includes(req.method()))
      attempts.push(new URL(req.url()).pathname);
  });
  const href = async (path) =>
    p.evaluate((path) => {
      const a = document.createElement('a');
      a.href = path;
      a.textContent = 'Continuar';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }, path);
  const tap = async (x, y) =>
    width < 768 ? await p.touchscreen.tap(x, y) : await p.mouse.click(x, y);
  const twice = async (target) => {
    await p.waitForTimeout(420);
    const pos = await target.boundingBox();
    if (!pos) throw Error('No control to tap');
    await p.evaluate(() => {
      window.foregroundLeaks = [];
      document.addEventListener(
        'click',
        (event) => {
          if (!event.target.closest('dialog[data-protect-edits]'))
            window.foregroundLeaks.push(event.target.nodeName);
        },
        { capture: true, signal: AbortSignal.timeout(420) },
      );
    });
    for (let i = 0; i < 2; i++) await tap(pos.x + pos.width / 2, pos.y + pos.height / 2);
    await closed();
    expect(await p.evaluate(() => window.foregroundLeaks)).toEqual([]);
  };
  await go('/clientes/customer000000');
  await p.locator('.client-file .edit').click();
  const notes = p.locator('.edit-person [name=notes]');
  const phrase = 'Conservar a marcação e a segunda chave.';
  await notes.fill(phrase);
  const edited = p.url();
  const leave = p.getByRole('link', { name: 'Cancelar', exact: true });
  await leave.click();
  await dialog();
  await shot('cliente');
  await p.keyboard.press('Enter');
  await closed();
  await expect(notes).toHaveValue(phrase);
  await expect(leave).toBeFocused();
  await leave.click();
  await dialog();
  await p.keyboard.press('Escape');
  await closed();
  await expect(notes).toHaveValue(phrase);
  await p.evaluate(() => history.back());
  await dialog();
  await expect(p).toHaveURL(edited);
  await p.evaluate(() => history.back());
  await closed();
  await expect(p).toHaveURL(edited);
  await expect(notes).toHaveValue(phrase);
  await leave.click();
  await dialog();
  await p.waitForTimeout(360);
  await tap(5, 12);
  await closed();
  await expect(notes).toHaveValue(phrase);
  await leave.click();
  await dialog();
  await twice(keep);
  await expect(notes).toHaveValue(phrase);
  await leave.click();
  await dialog();
  await modal.locator('.dialog-confirm').click();
  await expect(p).toHaveURL(origin + '/clientes/customer000000');
  await go('/viaturas/vehicle000002/vender');
  const price = p.locator('input[name=salePrice]');
  await price.fill('23280,25');
  const amount = await price.inputValue();
  await href('/vendas');
  await dialog();
  await shot('venda');
  await p.keyboard.press('Escape');
  await closed();
  await expect(price).toHaveValue(amount);
  await button('Novo cliente').click();
  const buyer = p.locator('.customer-dialog [name=name]');
  await buyer.fill('Afonso Ventura');
  await p.keyboard.press('Escape');
  await dialog();
  await shot('comprador');
  await p.keyboard.press('Enter');
  await closed();
  await expect(buyer).toHaveValue('Afonso Ventura');
  await p.keyboard.press('Escape');
  await dialog();
  await modal.locator('.dialog-confirm').click();
  await expect(p.locator('.customer-dialog[open]')).toHaveCount(0);
  await expect(price).toHaveValue(amount);
  await p.waitForTimeout(500);
  await href('/site/reviews');
  await dialog();
  await modal.locator('.dialog-confirm').click();
  await expect(p).toHaveURL(origin + '/site/reviews');
  await button('Adicionar avaliação').click();
  const editor = p.locator('form.editor');
  const text = editor.locator('textarea');
  await text.fill(phrase);
  await editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await dialog();
  await shot('avaliacao');
  await twice(keep);
  await expect(text).toHaveValue(phrase);
  await editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await dialog();
  await p.keyboard.press('Escape');
  await closed();
  await expect(text).toHaveValue(phrase);
  await p.locator('.site-workspace nav a').first().click();
  await dialog();
  await p.keyboard.press('Enter');
  await closed();
  await expect(text).toHaveValue(phrase);
  expect(attempts).toEqual([]);
}
