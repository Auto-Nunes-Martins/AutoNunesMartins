// Run against the local V2 with the development catalogue. No requests reach the email service.
// node test/catalogNotice.browser.mjs http://localhost:5173/
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL(process.argv[2]);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  for (const width of [320, 390, 1440]) {
    const mobile = width <= 390;
    const context = await browser.newContext({
      viewport: { width, height: 900 }, isMobile: mobile, hasTouch: mobile,
      reducedMotion: 'reduce', serviceWorkers: 'block',
    });
    const attempts = [];
    await context.route('**/*', async route => {
      const request = route.request();
      if (request.method() === 'GET') return route.continue();
      if (new URL(request.url()).pathname !== '/api/contact') return route.abort();
      attempts.push(request.postDataJSON());
      return attempts.length === 1
        ? route.fulfill({ status: 502, json: { error: 'Interrupção' } })
        : route.fulfill({ status: 202, json: { ok: true } });
    });
    await context.addInitScript(() => localStorage.setItem('anm-site-consent-v1', JSON.stringify({
      preferences: false, ads: false, analytics: false, maps: false, expires: Date.now() + 600000,
    })));
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const visit = async path => {
      await page.goto(new URL('/viaturas' + path, url).href, { waitUntil: 'domcontentloaded' });
      await page.locator('.catalog-results[aria-busy=false]').waitFor();
      if (path.endsWith('#aviso')) {
        // The visibility observer runs after hydration, once the notice is in the viewport.
        await page.locator('.whatsapp-float.near-contacts').waitFor({ state: 'attached' });
      }
    };
    const activate = locator => mobile ? locator.tap() : locator.click();
    const notice = page.locator('#aviso');
    const email = notice.locator('input[type=email]');
    const price = notice.locator('input[inputmode=decimal]');
    const options = notice.getByRole('button', { name: 'Afinar preferências', exact: true });
    const submit = notice.locator('.request');
    const a3 = '?marca=Audi&modelo=A3';
    await visit(a3 + '&preco_max=10000#aviso');
    assert.equal(await notice.count(), 1);
    assert.equal(await page.locator('.empty-state,.catalog-editorial').count(), 0);
    assert.equal(await notice.locator('a[href="/viaturas"]').count(), 1);
    await activate(notice.getByRole('link', { name: 'Ver todas as viaturas' }));
    await page.waitForURL(new URL('/viaturas', url).href);
    await page.locator('.catalog-results[aria-busy=false]').waitFor();
    assert.equal(await page.locator('#aviso.empty').count(), 0);
    await page.goBack();
    await page.locator('#aviso.empty').waitFor();
    assert.equal(await notice.locator('h3').innerText().then(s => s.replaceAll('\u00a0', ' ')),
      'Avisamos quando chegar um Audi A3 até 10 000 €.');
    const currentURL = page.url();
    const button = name => notice.getByRole('button', { name, exact: typeof name === 'string' });
    const choose = name => activate(button(name));
    const question = async expected => {
      assert.equal(await notice.locator('h4').innerText(), expected);
      assert.equal(await notice.locator('.question').count(), 1);
      assert.ok(await notice.evaluate(el => el.scrollWidth <= el.clientWidth));
    };
    await question('De momento, não temos viaturas com estes critérios.');
    assert.equal(await email.count(), 0);
    assert.equal(await submit.count(), 0);
    await activate(options);
    assert.equal(await email.count(), 0);
    await choose('Voltar');
    await choose('Continuar com esta procura');
    await question('Para que email enviamos o aviso?');
    await email.fill('visitante@example.test');
    await choose('Voltar');
    assert.equal(await email.count(), 0);
    await activate(options);
    assert.ok(await button('Repor').isHidden());
    await choose(/^Preço máximo/);
    await price.fill('15000');
    await price.press('Enter');
    await choose(/^Ano mínimo/);
    await notice.locator('input[inputmode=numeric]').fill('2011');
    await choose('Guardar');
    await choose('Ir para o email');
    assert.equal(await email.inputValue(), 'visitante@example.test');
    assert.equal(attempts.length, 0);
    await activate(submit);
    await notice.getByRole('alert').waitFor();
    assert.equal(await email.inputValue(), 'visitante@example.test');
    await activate(submit);
    await notice.getByRole('status').waitFor();
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    assert.equal(attempts[0].page, '/viaturas');
    assert.match(attempts[0].message.replaceAll('\u00a0', ' '), /Audi A3[\s\S]*15 000 €[\s\S]*2011/);
    assert.equal(page.url(), currentURL);
    await visit('?marca=Volkswagen#aviso');
    assert.match(await notice.locator('h3').innerText(), /um Volkswagen\./);
    await question('Para que email enviamos o aviso?');
    await email.fill('invalido');
    await activate(submit);
    assert.ok(await email.evaluate(el => !el.validity.valid));
    await email.fill('visitante@example.test');
    await activate(options);
    await choose(/^Modelo/);
    const model = notice.getByRole('combobox', { name: 'E o modelo?', exact: true });
    await model.fill('Golf');
    await model.press('Escape');
    assert.equal(await model.getAttribute('aria-expanded'), 'false');
    await choose('Guardar');
    assert.match(await notice.locator('h3').innerText(), /Volkswagen Golf/);
    await choose('Repor');
    await choose('Ir para o email');
    assert.doesNotMatch(await notice.locator('h3').innerText(), /Golf/);
    assert.equal(await email.inputValue(), 'visitante@example.test');

    await visit('#aviso');
    const make = notice.getByRole('combobox', { name: 'Que marca procura?', exact: true });
    const start = await make.boundingBox();
    assert.ok(await email.isHidden());
    await make.fill('Volk');
    assert.match(await notice.locator('h3').innerText(), /o carro que procura/);
    assert.ok(await email.isHidden());
    assert.deepEqual(await make.boundingBox(), start);
    await activate(notice.getByRole('option', { name: 'Volkswagen', exact: true }));
    assert.match(await notice.locator('h3').innerText(), /um Volkswagen\./);
    await question('E o modelo?');
    await model.press('ArrowDown');
    await notice.locator('#notice-models').waitFor();
    await model.press('Escape');
    assert.equal(await model.getAttribute('aria-expanded'), 'false');
    await choose('Saltar');
    await question('Até quanto quer gastar?');
    await choose('Voltar');
    await choose('Ir para o email');
    await question('Para que email enviamos o aviso?');
    await choose('Voltar');
    await choose('Voltar');
    assert.equal(await make.inputValue(), 'Volkswagen');
    await make.fill('Audi');
    await make.press('Enter');
    await model.fill('A3');
    await model.press('Enter');
    await price.fill('16000');
    await choose('Continuar');
    assert.match(await notice.locator('h3').innerText(), /Audi A3/);
    await activate(options);
    await choose(/^Marca/);
    await make.fill('Outra marca');
    await make.press('Enter');
    assert.match(await notice.locator('h3').innerText(), /Outra marca/);
    assert.doesNotMatch(await notice.locator('h3').innerText(), /A3/);
    await choose('Repor');
    await question('Que marca procura?');
    assert.ok(await button('Voltar').isHidden());
    await choose('Qualquer marca');
    await question('Até quanto quer gastar?');
    assert.ok(await button('Ir para o email').isHidden());
    await choose('Outro detalhe');
    assert.ok(await button('Ir para o email').isHidden());
    await choose('Outra preferência');
    await notice.getByPlaceholder('Ex. caixa automática').fill('Caixa automática');
    await choose('Guardar');
    await choose('Ir para o email');
    await question('Para que email enviamos o aviso?');
    assert.ok(!page.url().includes('autom'));
    assert.equal(attempts.length, 2);
    await visit('?preco_max=-1');
    assert.equal(await notice.count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS catalogue notice', width);
    await context.close();
  }
} finally {
  await browser.close();
}
