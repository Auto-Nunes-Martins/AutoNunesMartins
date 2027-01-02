import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { servePreview } from './fixtures/opportunities/serve.mjs';

const captureDir = process.env.ANM_OPPORTUNITY_PREVIEWS;
const shot = async (page, name) => {
  await page.evaluate(() => document.fonts.ready);
  if (captureDir) await page.screenshot({ path: path.join(captureDir, name + '.png') });
};
async function layout(page) {
  await page.evaluate(() => document.fonts.ready);
  const clipped = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        'main button, main a, main label, main input, main select, main time',
      ),
    ]
      .filter(
        (el) =>
          el.offsetWidth > 0 &&
          !el.closest('[inert]') &&
          el.getBoundingClientRect().right > innerWidth + 1,
      )
      .map((el) => el.getAttribute('aria-label') || el.innerText),
  );
  assert.deepEqual(clipped, []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
}

test('direct email review and prospect management in the CRM', { timeout: 180000 }, async (t) => {
  if (captureDir) await mkdir(captureDir, { recursive: true });
  const server = await servePreview();
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const errors = [];
  const open = async (width = 1440, reducedMotion = 'reduce') => {
    const page = await browser.newPage({
      viewport: { width, height: width < 768 ? 844 : 900 },
      reducedMotion,
      ...(width < 768 && { hasTouch: true, isMobile: true }),
    });
    page.setDefaultTimeout(5000);
    page.on('pageerror', (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    page.on('request', (req) => {
      if (
        !['blob:', 'data:'].includes(new URL(req.url()).protocol) &&
        (!req.url().startsWith(new URL(server.url).origin) || req.method() !== 'GET')
      )
        errors.push(req.url());
    });
    return page;
  };

  for (const width of process.env.ANM_DETAIL_ONLY ? [] : [1440, 390, 320, 768, 1120, 1920]) {
    const page = await open(width);
    for (const theme of ['escuro', 'claro']) {
      const prefix = theme + '-' + width;
      await page.goto(server.url + '?tema=' + theme);
      const queue = page.getByRole('region', { name: 'Caixa de oportunidades' });
      await expect(queue).toBeVisible();
      await layout(page);
      await shot(page, prefix + '-pedidos');
      await page.getByRole('link', { name: /Emails por associar 3/ }).click();
      await expect(page.getByText('Miguel Santos')).toBeVisible();
      await layout(page);
      await shot(page, prefix + '-inbox');
      await queue.getByRole('link', { name: /Inês Carvalho/ }).click();
      const review = page.getByRole('region', { name: 'Rever email' });
      await expect(review).toBeVisible();
      await expect(review.getByRole('radio')).toHaveCount(2);
      await expect(review.getByRole('button', { name: 'Associar ao pedido' })).toBeDisabled();
      await layout(page);
      await shot(page, prefix + '-triagem');
      await review.getByRole('radio', { name: /BMW/ }).check();
      await review.getByRole('button', { name: 'Associar ao pedido' }).click();
      await expect(page.getByRole('region', { name: 'Ficha da oportunidade' })).toBeVisible();
      await expect(page.locator('.history').getByText(/Envio a fotografia/)).toBeVisible();
      await layout(page);
      await shot(page, prefix + '-pedido');
      await page.getByRole('button', { name: 'Repor exemplos' }).click();
      await expect(page.getByRole('link', { name: /Emails por associar 3/ })).toBeVisible();
    }
    await page.close();
  }

  const by = (page, name) => page.getByRole('button', { name, exact: true });
  for (const width of [1440, 390]) {
    const page = await open(width, 'no-preference');
    await page.goto(server.url);
    const bell = by(page, 'Contactos por rever');
    await bell.click();
    await expect(page.getByRole('link', { name: /Rever email/ })).toHaveCount(3);
    await shot(page, 'avisos-' + width);
    await page
      .getByRole('link', { name: /Rever email/ })
      .first()
      .click();
    const attach = page.getByRole('link', { name: /Retoma.png/ });
    await page.evaluate(() => (window.fixtureFileError = true));
    await attach.click();
    await expect(page.getByRole('alert')).toContainText('Não foi possível descarregar');
    await page.evaluate(() => (window.fixtureFileError = false));
    const [download] = await Promise.all([page.waitForEvent('download'), attach.click()]);
    assert.equal(download.suggestedFilename(), 'Retoma.png');
    await expect(page.getByRole('alert')).toHaveCount(0);

    const confirm = by(page, 'Associar ao pedido');
    await expect(confirm).toBeDisabled();
    await confirm.scrollIntoViewIfNeeded();
    let pos = await confirm.boundingBox();
    await page.mouse.move(pos.x + 20, pos.y + 20);
    await page.mouse.down();
    assert.equal(await confirm.getAttribute('data-crm-press'), null);
    await page.mouse.up();
    await page.getByRole('radio', { name: /Audi/ }).check();
    await page.getByRole('radio', { name: /BMW/ }).check();
    await expect(confirm).toBeEnabled();
    await confirm.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    pos = await confirm.boundingBox();
    assert.ok(
      await confirm.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(b.x + 20, b.y + 20));
      }),
      JSON.stringify(pos),
    );
    await page.mouse.move(pos.x + 20, pos.y + 20);
    const unpressed = await confirm.evaluate((el) => getComputedStyle(el).boxShadow);
    await page.mouse.down();
    await expect(confirm).toHaveAttribute('data-crm-press', '');
    await page.waitForTimeout(100);
    assert.notEqual(await confirm.evaluate((el) => getComputedStyle(el).boxShadow), unpressed);
    assert.deepEqual(await confirm.boundingBox(), pos);
    await shot(page, 'premido-' + width);
    await page.mouse.move(3, 3);
    await expect(confirm).not.toHaveAttribute('data-crm-press', '');
    await page.mouse.move(pos.x + 20, pos.y + 20);
    await expect(confirm).toHaveAttribute('data-crm-press', '');
    await page.mouse.move(3, 3);
    await page.mouse.up();
    await expect(confirm).toBeVisible();
    for (const reason of ['pointercancel', 'scroll', 'blur', 'contextmenu']) {
      const style = await confirm.evaluate((el, reason) => {
        const pointer = {
          pointerId: 162,
          pointerType: 'touch',
          isPrimary: true,
          buttons: 1,
          bubbles: true,
        };
        el.dispatchEvent(new PointerEvent('pointerdown', pointer));
        const pressed = el.hasAttribute('data-crm-press');
        if (reason === 'pointercancel') el.dispatchEvent(new PointerEvent(reason, pointer));
        else if (reason === 'blur') window.dispatchEvent(new Event('blur'));
        else el.dispatchEvent(new Event(reason, { bubbles: true }));
        return [pressed, el.hasAttribute('data-crm-press')];
      }, reason);
      assert.deepEqual(style, [true, false], reason);
    }
    await confirm.focus();
    await page.keyboard.down('Space');
    await expect(confirm).toHaveAttribute('data-crm-press', '');
    await page.keyboard.press('Escape');
    await expect(confirm).not.toHaveAttribute('data-crm-press', '');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Space');
    assert.equal(await page.evaluate(() => window.fixtureSubmission), undefined);
    await page.evaluate(() => (window.fixtureError = 'A conversa mudou entretanto.'));
    await confirm.click();
    await expect(page.getByRole('alert')).toBeFocused();
    await expect(page.getByRole('radio', { name: /BMW/ })).toBeChecked();
    await confirm.click();
    const file = page.getByRole('region', { name: 'Ficha da oportunidade' });
    const filter = file.getByRole('combobox', { name: 'Ver conversa' });
    await expect(filter).toBeVisible();
    await filter.selectOption('visita');
    await expect(
      file.locator('.history').getByText('Sim, podem contar comigo. Obrigada!'),
    ).toBeVisible();
    await expect(file.getByText(/Envio a fotografia/)).toHaveCount(0);
    await filter.selectOption('fotos');
    await expect(file.locator('.history').getByText(/Envio a fotografia/)).toBeVisible();
    await expect(file.getByText('Sim, podem contar comigo. Obrigada!')).toHaveCount(0);
    await filter.selectOption('');
    await expect(file.getByRole('button', { name: /Mostrar 3 mensagens/ })).toBeVisible();
    await by(file, 'Associar cliente').click();
    await file.getByRole('radio', { name: /Inês/ }).check();
    await file.locator('form').getByRole('button', { name: 'Associar cliente' }).click();
    await expect(file.getByText('Cliente associado.')).toBeVisible();
    await by(file, 'Cliente associado').click();
    const number = file.locator('.contact-number a');
    await expect(number).toBeVisible();
    await expect(number).toHaveAttribute('href', 'tel:900000000');
    await expect(
      file.locator('#buyer-details').getByRole('link', { name: /900 000 000/ }),
    ).toBeVisible();
    await file.getByRole('link', { name: 'Inês Carvalho', exact: true }).click();
    await expect(page.getByText('Este cliente ainda não tem compras registadas')).toBeVisible();
    await page.getByRole('button', { name: /Ver pedidos anteriores/ }).click();
    await expect(page.getByRole('link', { name: /Informações sobre um citadino/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Audi A3/ })).toHaveCount(0);
    await layout(page);
    await shot(page, 'historico-' + width);
    await page.getByRole('link', { name: /BMW Série 1/ }).click();
    await by(file, 'Cliente associado').click();
    await by(file, 'Desassociar cliente').click();
    await by(file, 'Remover ligação').click();
    await expect(file.getByText('Ligação removida.')).toBeVisible();
    await by(file, 'Outros pedidos').click();
    await expect(file.getByRole('link', { name: /Audi/ })).toBeVisible();
    await by(file, 'Outros pedidos').click();
    await file.getByRole('link', { name: 'Responder', exact: true }).click();
    const body = page.locator('#responder textarea');
    await expect(body).toBeFocused();
    await body.fill('Rascunho sobre a retoma');
    await filter.selectOption('visita');
    await expect(body).toHaveCount(0);
    await expect(
      file.locator('.history').getByText('Sim, podem contar comigo. Obrigada!'),
    ).toBeVisible();
    await file.getByRole('button', { name: /Retomar rascunho.*Fotografias/ }).click();
    await expect(body).toHaveValue('Rascunho sobre a retoma');
    await expect(filter).toHaveValue('');
    await by(file, 'Fechar resposta').click();
    await by(file, 'ines@example.test').click();
    await expect(body).toHaveValue('');
    await body.fill('Uma nova pergunta');
    await page.locator('#responder input[name=subject]').fill('Nova pergunta');
    await by(file, 'Fechar resposta').click();
    const resume = page.getByRole('button', { name: /Retomar rascunho/ });
    await expect(resume).toHaveCount(2);
    await page.getByRole('button', { name: /Retomar rascunho.*Fotografias/ }).click();
    await expect(body).toHaveValue('Rascunho sobre a retoma');
    await expect(page.locator('#responder input[name=replyToEventId]')).toHaveValue('mail-fotos');
    const upload = page.locator('#responder input[type=file]');
    await upload.setInputFiles({
      name: 'indevido.exe',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('abc'),
    });
    await expect(page.getByRole('alert')).toContainText('PDF');
    await expect(by(page, 'Enviar email')).toBeDisabled();
    await upload.setInputFiles({
      name: 'proposta.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 example'),
    });
    await by(file, 'Remover proposta.pdf').click();
    await expect(by(file, 'Remover proposta.pdf')).toHaveCount(0);
    await upload.setInputFiles({
      name: 'proposta.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 example'),
    });
    await layout(page);
    await body.scrollIntoViewIfNeeded();
    await shot(page, 'resposta-' + width);
    await page.evaluate(() => (window.fixtureError = 'Falha simulada de envio.'));
    await by(file, 'Enviar email').click();
    await expect(file.getByRole('alert')).toBeFocused();
    await expect(body).toHaveValue('Rascunho sobre a retoma');
    await expect(by(file, 'Remover proposta.pdf')).toBeVisible();
    await by(file, 'Enviar email').click();
    await expect(file.getByText('Email enviado.', { exact: true })).toBeVisible();
    await expect(file.getByText('Rascunho sobre a retoma', { exact: true })).toBeVisible();
    await expect(filter.locator('option[value="visita"]')).toContainText('Por responder');
    await expect(filter.locator('option[value="fotos"]')).not.toContainText('Por responder');
    await expect(resume).toHaveCount(1);
    await resume.click();
    await expect(body).toHaveValue('Uma nova pergunta');
    await expect(page.locator('#responder input[name=replyToEventId]')).toHaveValue('');
    await by(file, 'Descartar').click();
    await page.keyboard.press('Escape');
    await expect(body).toHaveValue('Uma nova pergunta');
    await by(file, 'Descartar').click();
    await by(page, 'Descartar rascunho').click();
    await expect(resume).toHaveCount(0);
    await expect(body).toHaveCount(0);
    await by(file, 'Atualizar histórico').click();
    await expect(file.getByText('Histórico atualizado.')).toBeVisible();
    // Measure both sides of the editor animation without depending on the page
    // scroll that keeps the focused textarea visible on a small screen.
    const composerMotion = await file.evaluate(async (el) => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const fresh = el.querySelector('button[aria-label="Novo email"]');
      const editor = el.querySelector('.history > .reply-area');
      const next = el.querySelector('.case-file');
      const separate = next.getBoundingClientRect().left >= editor.getBoundingClientRect().right;
      const read = () => [
        editor.getBoundingClientRect().height,
        next.getBoundingClientRect().top - editor.getBoundingClientRect().top,
      ];
      await frame();
      await frame();
      await Promise.allSettled(editor.getAnimations().map((anim) => anim.finished));
      const start = read();
      fresh.click();
      await frame();
      await frame();
      await new Promise((resolve) => setTimeout(resolve, 65));
      const mid = read();
      const fold = () => el.querySelector('.fold').click();
      fold();
      await frame();
      await frame();
      fresh.click();
      await frame();
      await frame();
      await Promise.allSettled(editor.getAnimations().map((anim) => anim.finished));
      const end = read();
      const count = el.querySelectorAll('#responder').length;
      fold();
      await frame();
      await frame();
      await Promise.allSettled(editor.getAnimations().map((anim) => anim.finished));
      return { start, mid, end, after: read(), count, separate };
    });
    const { start, mid, end: openSize, after, count } = composerMotion;
    assert.ok(mid[0] > start[0] && mid[0] < openSize[0], JSON.stringify(composerMotion));
    assert.ok(
      Math.abs(mid[1] - start[1] - (composerMotion.separate ? 0 : mid[0] - start[0])) < 2,
      JSON.stringify(composerMotion),
    );
    assert.equal(count, 1);
    assert.deepEqual(after, start);
    await by(file, 'Novo email').click();
    await body.fill('Envio por confirmar');
    await page.evaluate(() => (window.fixtureUncertain = true));
    await by(file, 'Enviar email').click();
    await expect(file.locator('#email-check')).toBeFocused();
    await expect(body).toHaveValue('Envio por confirmar');
    await expect(body).not.toBeEditable();
    await expect(by(file, 'Enviar email')).toBeDisabled();
    await by(file, 'Fechar resposta').click();
    await file.getByRole('button', { name: /Rever envio/ }).click();
    await expect(body).toHaveValue('Envio por confirmar');
    await by(file, 'Descartar').click();
    await by(page, 'Descartar rascunho').click();
    await expect(body).toHaveCount(0);
    await page.goto(server.url + '?caixa=entrada&email=outro');
    await by(page, 'Arquivar').click();
    await page.getByRole('link', { name: 'Ver arquivo' }).click();
    await page.getByRole('link', { name: /Oficina Central/ }).click();
    await by(page, 'Repor na entrada').click();
    await expect(page.getByRole('heading', { name: 'Horário de atendimento' })).toBeVisible();
    await page.goto(server.url + '?caixa=entrada&email=direto&offline');
    await expect(page.getByText(/Não foi possível abrir o email/)).toBeVisible();
    await expect(by(page, 'Criar oportunidade')).toHaveCount(0);
    await page.getByRole('link', { name: 'Tentar novamente' }).click();
    const create = by(page, 'Criar oportunidade');
    await create.click();
    const input = page.getByRole('textbox', { name: 'Nome do contacto' });
    await expect(input).toHaveValue('Miguel Santos');
    await expect(input).toBeFocused();
    await layout(page);
    await by(page, 'Criar e abrir').click();
    await expect(file.getByRole('heading', { name: 'Miguel Santos', exact: true })).toBeVisible();
    await expect(
      file.locator('.field-label:visible,.channel:visible').filter({ hasText: 'Email direto' }),
    ).toBeVisible();

    const plus = by(file, 'Criar cliente');
    const panel = page.locator('#buyer-details');
    const neighbour = page.locator('.management');
    await plus.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const initial = await neighbour.evaluate((el) => el.offsetTop);
    await plus.click();
    await page.waitForTimeout(85);
    const during = await panel.evaluate((el) => el.getBoundingClientRect().height);
    await shot(page, 'abrir-cliente-' + width);
    await plus.click();
    await page.waitForTimeout(55);
    await plus.click();
    await page.waitForTimeout(310);
    const end = await panel.evaluate((el) => el.getBoundingClientRect().height);
    assert.ok(during > 0 && during < end, JSON.stringify({ during, end }));
    await layout(page);
    await panel.scrollIntoViewIfNeeded();
    await shot(page, 'cliente-' + width);
    await plus.click();
    await page.waitForTimeout(300);
    assert.equal(await panel.evaluate((el) => el.clientHeight), 0);
    assert.equal(await neighbour.evaluate((el) => el.offsetTop), initial);
    await plus.click();
    await by(file, 'Preparar pedido de telefone').click();
    await expect(body).toHaveValue(/número de telefone/);
    await expect(body).toBeFocused();
    assert.equal(await page.evaluate(() => window.fixtureSubmission), undefined);
    await by(file, 'Fechar resposta').click();
    await by(file, 'Gerir oportunidade').click();
    await by(file, 'Encerrar como perdida').click();
    await file.getByRole('textbox', { name: 'Motivo' }).fill('Não pretende avançar');
    const warning = file.getByRole('checkbox', { name: /Encerrar e descartar/ });
    await expect(warning).toBeVisible();
    await by(file, 'Confirmar encerramento').click();
    await expect(warning).toBeFocused();
    assert.equal(await page.evaluate(() => window.fixtureSubmission), undefined);
    await file.getByRole('textbox', { name: 'Motivo' }).fill('');
    await by(file, 'Gerir oportunidade').click();
    await file.getByRole('textbox', { name: 'Telefone' }).fill('900123456');
    await by(file, 'Criar cliente').click();
    await by(file, 'Criar cliente').click();
    await expect(file.getByRole('textbox', { name: 'Telefone' })).toHaveValue('900123456');
    await by(panel, 'Cancelar').click();
    await by(file, 'Criar cliente').click();
    await expect(file.getByRole('textbox', { name: 'Telefone' })).toHaveValue('');
    await file.getByRole('textbox', { name: 'Telefone' }).fill('900000000');
    await file.getByRole('textbox', { name: 'NIF' }).fill('111111111');
    await by(file, 'Criar e associar').click();
    await expect(file.getByText('Cliente criado e associado.')).toBeVisible();
    await resume.click();
    await expect(body).toHaveValue(/número de telefone/);
    await by(file, 'Descartar').click();
    await by(page, 'Descartar rascunho').click();
    await page.close();
  }
  assert.deepEqual(errors, []);
});
