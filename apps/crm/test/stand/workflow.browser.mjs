// Real CRM + API + isolated PostgreSQL. Writes only on a fresh stand-test
// launched with ANM_STAND_CHECK=1. Never point a normal server at this test.
import { offers, offerDate, highlights } from './showcase.browser.mjs';
import { keepEdits } from './safety.browser.mjs';
import { costLedger, permissionScope, settingsWalk, assignmentCycle } from './desk.browser.mjs';
import {
  notificationWalk,
  notificationResilience,
  notificationSafety,
  notificationSeen,
} from './notifications.browser.mjs';
import { portfolio, collectionChange } from './portfolio.browser.mjs';
import { amountEntry, lostReceipt, closedReceipt, delayedReceipt } from './collections.browser.mjs';
import {
  taskFilters,
  proveSchedule,
  completeTask,
  repeatAppointment,
  generalShift,
  quickAppointment,
  boardMovement,
  reverseTasks,
} from './agenda.browser.mjs';
import {
  customerToLead,
  customerCases,
  customerEditCheck,
  customerStartup,
} from './customer.browser.mjs';
import { intakeChoice, intakeContext, intakeJourney } from './manual.browser.mjs';
import {
  vehicleStatus,
  saleSections,
  campaignEdit,
  editMobileSaving,
  createAndResume,
} from './venture.browser.mjs';
import { searchProof, invoiceProof } from './search.browser.mjs';
import { compareStock, comparisonRecovery } from './catalogue.browser.mjs';
import { chromium, expect } from '@playwright/test';
import { test, after, before } from 'node:test';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';

const enabled = !!process.env.ANM_STAND_TEST_PORT;
const port = Number(process.env.ANM_STAND_TEST_PORT);
if (enabled && (!Number.isInteger(port) || port < 1024 || port > 65535))
  throw Error('Supply ANM_STAND_TEST_PORT');
const origin = 'http://127.0.0.1:' + port;
const out = process.env.ANM_STAND_CAPTURES;
let browser;
before(async () => {
  if (!enabled) return;
  const response = await fetch(origin + '/__stand/gestao', { redirect: 'manual' });
  if (response.status !== 303 || response.headers.get('x-anm-preview') !== 'stand-test')
    throw Error('Not an isolated test server');
  if (out) await mkdir(out, { recursive: true });
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => await browser?.close());
function workflow(name, width, theme, steps) {
  test(
    name,
    { timeout: 150000, skip: enabled ? false : 'Requires a fresh local stand-test' },
    async () => {
      const context = await browser.newContext({
        viewport: { width, height: width === 320 ? 680 : 844 },
        isMobile: width < 768,
        hasTouch: width < 768,
        locale: 'pt-PT',
        timezoneId: 'Europe/Lisbon',
        serviceWorkers: 'block',
      });
      try {
        let scripts;
        let release;
        const delayScripts = () => {
          scripts = new Promise((done) => {
            release = done;
          });
          return () => {
            scripts = null;
            release();
          };
        };
        await context.route('**/*', async (route) => {
          if (
            !route
              .request()
              .url()
              .startsWith(origin + '/')
          )
            return route.abort();
          if (scripts && route.request().resourceType() === 'script') await scripts;
          await route.continue();
        });
        await context.addInitScript((t) => {
          if (location.protocol === 'http:') localStorage.setItem('app-theme', t);
        }, theme);
        const p = await context.newPage();
        const errors = [];
        p.on('pageerror', (err) => errors.push(err.message));
        p.setDefaultTimeout(12000);
        async function go(url) {
          const page = await p.goto(origin + url, {
            waitUntil: 'domcontentloaded',
            timeout: 85000,
          });
          expect(page?.headers()['x-anm-preview']).toBe('stand-test');
          await p.waitForSelector('#svelte-announcer', { state: 'attached', timeout: 30000 });
          await p.evaluate(() => document.fonts.ready);
          return page.status();
        }
        async function shot(label) {
          if (!out) return;
          await p.waitForTimeout(510);
          await p.screenshot({ path: join(out, width + '-' + theme + '-' + label + '.png') });
        }
        try {
          await steps({
            p,
            go,
            shot,
            delayScripts,
            origin,
            button: (name) => p.getByRole('button', { name, exact: true }),
          });
          // Keep the loopback route in force until all requests from the final
          // interaction have reached the browser, including deferred media.
          await p.waitForLoadState('networkidle');
          expect(errors).toEqual([]);
        } catch (error) {
          await shot('erro-' + name.split(' ')[0]);
          throw error;
        }
      } finally {
        await context.close();
      }
    },
  );
}

for (const [width, theme] of [
  [320, 'dark'],
  [390, 'light'],
  [1024, 'dark'],
  [1440, 'light'],
]) {
  workflow('Sino · agenda, tarefas, pedidos e diário ' + width, width, theme, notificationWalk);
}
for (const [width, theme] of [
  [320, 'light'],
  [1440, 'dark'],
]) {
  workflow('Sino · atualização e acesso ' + width, width, theme, notificationResilience);
  workflow('Sino · sair com alterações ' + width, width, theme, notificationSafety);
}
workflow('Sino · visto individual e falha', 390, 'dark', notificationSeen);
for (const [width, theme] of [
  [320, 'dark'],
  [390, 'light'],
  [1024, 'dark'],
  [1440, 'light'],
]) {
  workflow('Cobranças · saldos, cliente e resultado ' + width, width, theme, portfolio);
}
for (const [width, theme] of [
  [390, 'dark'],
  [1440, 'light'],
]) {
  workflow('Cobranças · inversão em espera ' + width, width, theme, collectionChange);
}
workflow('Clientes 390 · dois assuntos e regresso à pesquisa', 390, 'light', customerCases);
workflow('Clientes 1440 · dois assuntos e regresso à pesquisa', 1440, 'dark', customerCases);
workflow('Clientes 320 · arranque antes do JavaScript', 320, 'dark', customerStartup);
workflow('Clientes 320 · guardar e limpar uma nota', 320, 'dark', customerEditCheck);

// A document load always starts with a fresh draft. Exercise the Kit router
// without visiting a list between two records, as with a multi-step Back.
async function followRecord(p, href) {
  await p.evaluate((href) => {
    const link = document.createElement('a');
    link.href = href;
    document.body.append(link);
    link.click();
    link.remove();
  }, href);
}

async function switchRecord(p, href, decision) {
  const shell = await p.locator('main').elementHandle();
  const previous = p.url();
  await followRecord(p, href);
  if (decision) {
    await p.getByRole('button', { name: decision, exact: true }).click();
    await expect(p.getByText('Sair desta página?', { exact: true })).toBeHidden();
  }
  await expect(p).toHaveURL(decision === 'Ficar na página' ? previous : origin + href);
  expect(await shell.evaluate((el) => el === document.querySelector('main'))).toBe(true);
}

workflow('Pesquisa com associação de PDF em dispositivo móvel', 390, 'dark', invoiceProof);
workflow('Pesquisa com teclado e recuperação a 320', 320, 'light', searchProof);
workflow('Pesquisa global com teclado no computador', 1440, 'light', searchProof);

workflow('Montra · campanhas, desconto e sessão concorrente', 390, 'light', offers);
workflow('Montra · destaques e recorte', 1440, 'dark', highlights);
workflow('Montra · expiração da campanha enquanto se edita', 320, 'dark', offerDate);
for (const w of [320, 390, 1024, 1440])
  workflow(
    'Guardar trabalho · recuperação, duplo toque e teclado ' + w,
    w,
    w === 320 || w === 1440 ? 'dark' : 'light',
    keepEdits,
  );
workflow('Definições · gravar e recuperar atribuição e etapas', 390, 'light', assignmentCycle);
workflow('Equipa · alcance, conflito e revisão de acesso', 1440, 'dark', permissionScope);
for (const width of [320, 390, 1024, 1440])
  workflow(
    'Definições · campo, atribuição e etapas ' + width,
    width,
    width === 320 || width === 1440 ? 'dark' : 'light',
    settingsWalk,
  );
for (const width of [320, 390, 1024])
  workflow(
    'Despesas · lançamento, filtros e exportação ' + width,
    width,
    width === 320 ? 'dark' : 'light',
    costLedger,
  );

const peugeot = '/viaturas/vehicle000000';
const mazda = '/viaturas/vehicle000002';
const requestId = 'cc940d54-0234-4572-8857-000000000000';
const firstRequest = '/oportunidades?id=' + requestId;
const otherRequest = '/oportunidades?id=cc940d54-0234-4572-8857-000000000012';
const saleFromRequest = peugeot + '/vender?oportunidade=' + requestId;

for (const width of [320, 390, 1024, 1440]) {
  workflow(
    'Negociar a retoma e corrigir sem perder a venda · ' + width,
    width,
    width === 320 || width === 1440 ? 'dark' : 'light',
    async ({ p, go, shot, button }) => {
      if (width === 1024) await p.setViewportSize({ width, height: 600 });
      if (width === 320) await p.emulateMedia({ reducedMotion: 'reduce' });
      await go(saleFromRequest);
      const check = p.getByLabel('Cliente entrega carro como retoma', { exact: true });
      const allowance = p.locator('[name="tradeIn.allowanceValue"]');
      const balance = p.locator('.settlement-total');
      const wait = async (label) => {
        await expect.poll(async () => (await balance.textContent()).replace(/\s/g, '')).toBe(label);
        await p.waitForTimeout(330);
      };
      const within = async (el) => {
        const bounds = await el.evaluate((node) => {
          const area = node.getBoundingClientRect();
          const docs = document.querySelector('.sale-documents').getBoundingClientRect();
          const bottom = document.querySelector('.bottom-nav')?.getBoundingClientRect();
          return [area.y - docs.bottom, (bottom?.height ? bottom.y : innerHeight) - area.bottom];
        });
        expect(Math.min(...bounds)).toBeGreaterThanOrEqual(1);
      };
      await p.getByText('Tomei conhecimento', { exact: true }).click();
      const jump = async (title) => {
        if (width >= 1024) {
          await p
            .locator('.trade-intro')
            .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await p.waitForTimeout(550);
          await p.locator('.sale-index').getByRole('button', { name: title, exact: true }).click();
        } else {
          await button('Secções da venda').tap();
          await p
            .locator('.index-items')
            .getByRole('button', { name: new RegExp(title) })
            .first()
            .tap();
        }
        await p.waitForTimeout(740);
      };
      await jump('Preço');
      await within(p.locator('[name=salePrice]'));
      await shot('preco');
      await jump('Retoma');
      await check.check();
      await wait('Porapurar');
      await expect(allowance).toHaveValue('');
      await expect(allowance).toHaveAttribute('placeholder', 'Indicar valor');
      await within(allowance);
      await shot('sem-valor');
      await allowance.fill('0');
      await wait('22950,00€');
      await shot('zero');
      await allowance.fill('');
      await allowance.pressSequentially('5000,45', { delay: 45 });
      await wait('17949,55€');
      await within(allowance);
      await shot('proposta');
      const scrap = p.getByRole('radio', { name: /Abate/ }),
        stock = p.getByRole('radio', { name: /Pôr à venda/ });
      await scrap.click();
      await expect(p.locator('[name="tradeIn.licensePlate"]')).not.toHaveAttribute('required');
      await wait('17949,55€');
      await shot('abate');
      await stock.click();
      await scrap.press('Space');
      await stock.press('Space');
      await expect(p.locator('[name="tradeIn.licensePlate"]')).toHaveAttribute('required');
      await wait('17949,55€');
      await within(allowance);
      await p.locator('[name="tradeIn.model"]').fill('Proposta local');
      await check.uncheck();
      await wait('22950,00€');
      await p.waitForTimeout(280);
      await expect(allowance).toHaveCount(0);
      await within(p.locator('.trade-switch'));
      await shot('sem-retoma');
      await check.press('Space');
      await p.waitForTimeout(145);
      await check.press('Space');
      await p.waitForTimeout(62);
      await check.press('Space');
      await wait('17949,55€');
      await expect(allowance).toHaveValue(/5\s?000,45/);
      await expect(p.locator('[name="tradeIn.model"]')).toHaveValue('Proposta local');
      await p.waitForTimeout(330);
      await within(p.locator('.trade-switch'));
      await shot('reativada');
      await allowance.fill('25000');
      await wait('2050,00€');
      await expect(p.locator('.settlement')).toContainText('A devolver');
      await switchRecord(p, mazda + '/vender', 'Ficar na página');
      await wait('2050,00€');
      await switchRecord(p, mazda + '/vender', 'Sair sem guardar');
      await wait('23900,00€');
      await expect(check).not.toBeChecked();
      await check.check();
      await expect(allowance).toHaveValue('');
      await expect(p.locator('[name="tradeIn.model"]')).toHaveValue('');
      await switchRecord(p, saleFromRequest, 'Sair sem guardar');
      await wait('22950,00€');
      await expect(check).not.toBeChecked();
      await button('Adicionar recebimento').click();
      await p.waitForTimeout(620);
      await within(p.locator('.fill-balance'));
      await within(p.locator('.receipt-editor .amount'));
      await shot('montante');
    },
  );
}

for (const width of [320, 1280]) {
  workflow(
    'Editar o preço base em campanha · ' + width,
    width,
    width === 320 ? 'light' : 'dark',
    campaignEdit,
  );
  workflow(
    'Reserva, sinal e preço de campanha · ' + width,
    width,
    width === 320 ? 'light' : 'dark',
    vehicleStatus,
  );
  workflow(
    'Comparar alternativas de stock e retomar a pesquisa · ' + width,
    width,
    width === 320 ? 'dark' : 'light',
    compareStock,
  );
  workflow(
    'Preço sob consulta, indisponibilidade e recuperação · ' + width,
    width,
    width === 320 ? 'light' : 'dark',
    comparisonRecovery,
  );
}

for (const width of [320, 390])
  workflow(
    'Índice da venda por toque e teclado · ' + width,
    width,
    width === 320 ? 'light' : 'dark',
    saleSections,
  );

for (const width of [390, 1280]) {
  workflow(
    'Identidade da edição e da venda ao trocar de viatura a ' + width,
    width,
    width === 390 ? 'dark' : 'light',
    async ({ p, go, shot }) => {
      const field = (name) => p.locator('main [name="' + name + '"]');
      const price = field('salePrice');
      const balance = p.locator('.settlement-total');
      const documents = () =>
        field('documents').evaluate((input) => Array.from(input.files, (file) => file.name));
      async function expectCar(first) {
        const photo = origin + '/__stand/demo/' + (first ? 0 : 2) + '.webp';
        await expect(field('vehicleId')).toHaveValue(first ? 'vehicle000000' : 'vehicle000002');
        await expect(p.locator('main .vehicle-name')).toContainText(first ? 'Peugeot' : 'Mazda');
        await expect(price).toHaveValue(first ? /22\s*950/ : /23\s*900/);
        // Cover, editor and listing preview must all show only this car.
        // Buyer portraits are verified separately from inventory photographs.
        await expect(
          p.locator('main img[src*="/__stand/"]:not(.portrait img)').first(),
        ).toHaveAttribute('src', photo);
        await expect(
          p.locator('main img[src*="/__stand/"]:not(.portrait img):not([src="' + photo + '"])'),
        ).toHaveCount(0);
      }

      await go(peugeot + '/editar');
      await expectCar(true);
      await price.fill('21999');
      await switchRecord(p, mazda + '/editar', 'Ficar na página');
      await expect(price).toHaveValue(/21\s*999/);
      await switchRecord(p, mazda + '/editar', 'Sair sem guardar');
      await expectCar(false);
      await expect(field('licensePlate')).toHaveValue('XX-12-ZZ');
      await expect(field('pendingDocFlags.docs')).toBeChecked();
      await expect(field('description')).toHaveValue('');
      await expect(p.locator('#vehicle-edit-actions .primary')).toBeDisabled();
      await switchRecord(p, peugeot + '/editar');
      await expectCar(true);
      await expect(field('licensePlate')).toHaveValue('XX-10-ZZ');
      await expect(field('pendingDocFlags.docs')).not.toBeChecked();

      await switchRecord(p, saleFromRequest);
      await expectCar(true);
      await expect(field('customerId')).toHaveValue('customer000000');
      await expect(field('opportunityId')).not.toHaveValue('');
      await expect(p.locator('.selected-person .portrait img')).toHaveAttribute(
        'src',
        '/__stand/media/p3.webp',
      );
      await p.getByLabel('Anexar documentos da venda', { exact: true }).setInputFiles({
        name: 'proposta.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.7 teste'),
      });
      await price.fill('21234,39');
      await p.getByLabel('Cliente entrega carro como retoma', { exact: true }).check();
      await field('tradeIn.allowanceValue').fill('1900');
      await switchRecord(p, mazda + '/vender', 'Ficar na página');
      await expect(balance).toContainText(/19\s*334,39/);
      await expect(field('customerId')).toHaveValue('customer000000');
      expect(await documents()).toEqual(['proposta.pdf']);
      await switchRecord(p, mazda + '/vender', 'Sair sem guardar');
      await expectCar(false);
      await expect(field('customerId')).toHaveValue('');
      await expect(field('hasTradeIn')).toHaveValue('false');
      await expect(p.locator('.selected-person')).toHaveCount(0);
      await expect(field('tradeIn.allowanceValue')).toHaveCount(0);
      await expect(field('reviewedVehicleNotes')).toHaveCount(0);
      expect(await documents()).toEqual([]);
      await expect(balance).toContainText(/23\s*900,00/);
      await shot('venda-mazda');
      await switchRecord(p, saleFromRequest);
      await expectCar(true);
      await expect(field('customerId')).toHaveValue('customer000000');
      await expect(balance).toContainText(/22\s*950,00/);
      await expect(field('reviewedVehicleNotes')).not.toBeChecked();
      expect(await documents()).toEqual([]);
      await switchRecord(p, peugeot + '/vender');
      await expect(field('customerId')).toHaveValue('');
      await switchRecord(p, saleFromRequest);
      await expect(field('customerId')).toHaveValue('customer000000');
    },
  );
}

workflow(
  'Identidade do cliente, tarefa e recebimento na navegação interna',
  390,
  'dark',
  async ({ p, go }) => {
    await go('/tarefas');
    const unassigned = await p
      .locator('.task-card')
      .filter({ hasText: 'Pedir a segunda chave' })
      .locator('a[href$="/editar"]')
      .first()
      .getAttribute('href');
    expect(unassigned).toMatch(/^\/tarefas\/[^/]+\/editar$/);
    for (const [a, b] of [
      ['/clientes/customer000000/editar', '/clientes/customer000001/editar'],
      ['/tarefas/task000000/editar', unassigned],
    ]) {
      const values = () =>
        p
          .locator('main form[action="?/submit"]')
          .evaluate((el) => Object.fromEntries(new FormData(el)));
      await go(b);
      const second = await values();
      await go(a);
      const first = await values();
      if (first.nif) expect(first.nif).not.toBe(second.nif);
      else {
        expect(first.dueDate).not.toBe(second.dueDate);
        expect(first.assigneeId).not.toBe(second.assigneeId);
      }
      await switchRecord(p, b);
      await expect.poll(values).toEqual(second);
      await switchRecord(p, a);
      await expect.poll(values).toEqual(first);
    }
    await go('/vendas/sale000029');
    await p.locator('.add-receipt').tap();
    await p.locator('select[name=payer]').selectOption('LENDER');
    await p.locator('[name=amount]:visible').fill('2121');
    await switchRecord(p, '/vendas/sale000030');
    await expect(p.locator('.balance-link')).toContainText(/25\s*440,00/);
    await expect(p.locator('select[name=payer]')).toHaveCount(0);
    await switchRecord(p, '/vendas/sale000029');
    await expect(p.locator('.balance-link')).toContainText(/21\s*350,00/);
    await expect(p.locator('select[name=payer]')).toHaveCount(0);
  },
);

workflow('Identidade do rascunho ao completar outra ficha', 1280, 'light', async ({ p, go }) => {
  const clio = '/viaturas/c' + String(28).padStart(24, '0') + '/publicar';
  await go(clio);
  // The sample fleet starts with a single draft. Prepare a second one via
  // the same guarded creation action, without making either car available.
  const response = await p.request.post(origin + '/viaturas/nova?/submit', {
    headers: { origin, accept: 'application/json', 'x-sveltekit-action': 'true' },
    form: {
      creationRequestKey: 'c17ea656-b6d6-4b9c-b7ce-d52b98990399',
      brand: 'Mazda',
      model: '3 Ensaio',
      licensePlate: 'XX-97-ZZ',
      year: '2018',
      fuel: 'DIESEL',
      purchasePrice: '8050',
      acquisitionDate: '2026-10-19',
      description: 'Verificar as duas chaves e o manual.',
      status: 'DRAFT',
    },
    maxRedirects: 0,
  });
  const result = await response.json();
  expect(result.type).toBe('redirect');
  const id = new URL(result.location, origin).searchParams.get('viatura');
  expect(id).toMatch(/^c[a-z0-9]{24}$/);
  const second = '/viaturas/' + id + '/publicar';
  const description = p.locator('main [name=description]');
  const price = p.locator('main [name=salePrice]');
  const savedPrice = await price.inputValue();
  await expect(price).toHaveValue(/^16\s*200(?:,00)?$/);
  await expect(p.locator('#recorded-price')).toContainText(/16\s*200,00/);
  await switchRecord(p, second);
  await expect(description).toHaveValue(/duas chaves/);
  await price.fill('12500');
  await switchRecord(p, clio, 'Ficar na página');
  await expect(price).toHaveValue(/12\s*500/);
  await switchRecord(p, clio, 'Sair sem guardar');
  await expect(description).toHaveValue('');
  await expect(price).toHaveValue(savedPrice);
  await expect(p.locator('#recorded-price')).toContainText(/16\s*200,00/);
  await switchRecord(p, second);
  await expect(p.locator('#recorded-price')).toHaveCount(0);
  await expect(description).toHaveValue(/duas chaves/);
  await expect(price).toHaveValue('');
});

workflow('Guardar preço e reabrir sem saltos', 320, 'dark', editMobileSaving);

workflow(
  'Gravar depois de trocar de viatura, voltar e rever o saldo e o IMT',
  390,
  'light',
  async ({ p, go, button, shot }) => {
    const bmw = '/viaturas/vehicle000003';
    const edit = bmw + '/editar';
    const price = p.locator('main [name=salePrice]');
    const imt = p.locator('main [name="pendingDocFlags.imt"]');
    await go(bmw);
    const openEdit = () =>
      p
        .locator('main a[href="' + edit + '"]')
        .first()
        .tap();
    await openEdit();
    await expect(imt).toBeVisible();
    await switchRecord(p, peugeot + '/editar');
    await expect(price).toHaveValue(/22\s*950/);
    await switchRecord(p, edit);
    const alternate = /32\s*945,18/.test(await price.inputValue());
    const amount = alternate ? '32947.83' : '32945.18';
    const displayed = alternate ? /32\s*947,83/ : /32\s*945,18/;
    await price.fill(amount.replace('.', ','));
    await imt.check();
    const response = p.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/editar/save'),
    );
    await p.locator('#vehicle-edit-actions .primary').tap();
    const saved = await response;
    expect(saved.url()).toBe(origin + edit + '/save');
    expect(saved.request().postDataJSON()).toMatchObject({
      data: { licensePlate: 'XX-13-ZZ', salePrice: amount, pendingDocFlags: { imt: true } },
      photos: ['demo/3.webp'],
    });
    expect(saved.ok()).toBe(true);
    await expect(p.locator('#vehicle-edit-actions')).toContainText('Alterações guardadas');
    await p.goBack();
    await expect(p).toHaveURL(origin + peugeot + '/editar');
    await expect(price).toHaveValue(/22\s*950/);
    await expect(imt).not.toBeChecked();
    await p.evaluate(() => history.go(-2));
    await expect(p).toHaveURL(origin + bmw);
    await expect(p.locator('.vehicle-detail')).toContainText(displayed);
    await expect(p.locator('a.pending')).toContainText('IMT');
    await openEdit();
    await expect(price).toHaveValue(displayed);
    await expect(imt).toBeChecked();
    await p.goBack();
    await p
      .locator('main a[href="' + bmw + '/vender"]')
      .first()
      .tap();
    await expect(p.locator('.settlement-total')).toContainText(displayed);
    await p.locator('.customer-search input').fill('Inês Moura');
    await p.locator('.customer-option').filter({ hasText: 'Inês Moura' }).first().tap();
    await p.route('**/vender?/**', (route) => route.abort());
    await button('Registar venda').tap();
    await expect(p.locator('dialog[open]')).toContainText('IMT');
    await shot('documentos-apos-edicao');
    await button('Voltar').tap();
    await expect(p).toHaveURL(origin + bmw + '/vender');
  },
);

for (const [width, payment] of [
  [390, true],
  [1280, true],
  [320, false],
]) {
  workflow(
    'Anterior com resposta pendente protege ' +
      (payment ? 'o recebimento' : 'o pedido') +
      ' a ' +
      width,
    width,
    width === 390 ? 'dark' : 'light',
    async ({ p, go, button }) => {
      const first = payment ? '/vendas/sale000029' : otherRequest;
      const second = payment ? '/vendas/sale000030' : firstRequest;
      const requests = [];
      // Intercept all writes, even when exercising a regression on the test stand.
      await p.route('**/*', (route) => {
        const request = route.request();
        if (request.method() !== 'POST') return route.fallback();
        requests.push(request.url());
        return route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({ type: 'failure', status: 422, data: '[{"error":1},"Ensaio"]' }),
        });
      });
      await go(first);
      await switchRecord(p, second);
      const amount = p.locator('[name=amount]:visible');
      if (payment) {
        await p.locator('.add-receipt').click();
        await amount.fill('2121');
        // Compare positions in the fully opened editor, not halfway through its slide.
        await amount.evaluate(async (field) => {
          const editor = field.closest('.editor');
          await Promise.all(
            editor.getAnimations().map((motion) => motion.finished.catch(() => {})),
          );
        });
      }
      const save = button(payment ? 'Guardar recebimento' : 'Concluir');
      await save.evaluate((el) => {
        el.scrollIntoView({ block: 'center', behavior: 'instant' });
        el.focus({ preventScroll: true });
      });
      await expect(save).toBeInViewport();
      const box = await save.boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      let release;
      const paused = new Promise((resolve) => (release = resolve));
      const target = new URL(first, origin);
      const firstData = (url) =>
        url.pathname === target.pathname + '/__data.json' &&
        url.searchParams.get('id') === target.searchParams.get('id');
      await p.route(
        firstData,
        async (route) => {
          await paused;
          await route.continue();
        },
        { times: 1 },
      );
      try {
        const loading = p.waitForRequest((request) => firstData(new URL(request.url())));
        await p.evaluate(() => history.back());
        await loading;
        await expect(p).toHaveURL(origin + first);
        await expect(p.locator('main')).toHaveAttribute('inert', '');
        await p.keyboard.press('Enter');
        if (width < 768) await p.touchscreen.tap(x, y);
        else await p.mouse.click(x, y);
        await save.evaluate((el) => el.form.requestSubmit(el));
        await p.evaluate(() => history.forward());
        await expect(p).toHaveURL(origin + second);
        await expect(save).toBeFocused();
        await expect(save).toBeInViewport();
        await expect
          .poll(async () => Math.abs((await save.boundingBox()).y - box.y))
          .toBeLessThan(2);
        if (payment) await expect(amount).toHaveValue(/2\s*121/);
        else await expect(p.locator('.resolve [name=taskId]')).toHaveValue('task000000');
      } finally {
        release();
      }
      expect(requests).toEqual([]);
      // The exact same control must work again on the retained record.
      const posted = p.waitForResponse((response) => response.request().method() === 'POST');
      await p.keyboard.press('Enter');
      const sent = await posted;
      const expected = origin + second + (payment ? '?/receipt' : '');
      expect(requests).toEqual([expected]);
      const payload = new URLSearchParams(sent.request().postData());
      if (payment) expect(payload.get('amount')).toBe('2121');
      else expect(payload.get('taskId')).toBe('task000000');
    },
  );
}

workflow(
  'A resposta tardia de uma ação não acompanha o próximo pedido',
  390,
  'dark',
  async ({ p, go, button }) => {
    await p.route('**/*', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.fallback(),
    );
    await go(firstRequest);
    for (const outcome of [
      { type: 'success', status: 200, data: '[{"action":1,"saved":2},"follow-up",true]' },
      {
        type: 'failure',
        status: 409,
        data: '[{"action":1,"error":2},"follow-up","Falha no primeiro pedido"]',
      },
    ]) {
      if (p.url() !== origin + firstRequest) await switchRecord(p, firstRequest);
      let release;
      const paused = new Promise((resolve) => (release = resolve));
      const posted = p.waitForRequest((request) => request.method() === 'POST');
      const reply = p.waitForResponse((response) => response.request().method() === 'POST');
      await p.route(
        (url) => url.href === origin + firstRequest,
        async (route) => {
          await paused;
          await route.fulfill({
            status: outcome.status,
            contentType: 'application/json',
            body: JSON.stringify(outcome),
          });
        },
        { times: 1 },
      );
      try {
        await button('Concluir').tap();
        const sent = await posted;
        expect(sent.url()).toBe(origin + firstRequest);
        expect(new URLSearchParams(sent.postData()).get('taskId')).toBe('task000000');
        await switchRecord(p, otherRequest);
        await expect(p.locator('.resolve [name=taskId]')).toHaveValue('task000012');
      } finally {
        release();
      }
      await (await reply).finished();
      await p.waitForLoadState('networkidle');
      await expect(p.locator('.resolution')).toHaveCount(0);
      await expect(p).toHaveURL(origin + otherRequest);
    }
  },
);
workflow(
  'Percorrer pedidos, retomar a mesma linha e preservar a identidade',
  320,
  'dark',
  async ({ p, go, shot }) => {
    await go('/oportunidades');
    const row = p.locator('.queue-item').filter({ hasText: 'Vasco Manuel' }).first();
    await row.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await p.waitForTimeout(360);
    const before = await row.boundingBox();
    const devtools = await p.context().newCDPSession(p);
    await devtools.send('Animation.enable');
    await devtools.send('Animation.setPlaybackRate', { playbackRate: 0.12 });
    await row.tap();
    await p.waitForFunction(() =>
      document
        .getAnimations()
        .some((a) => a.effect?.pseudoElement === '::view-transition-group(request-buyer)'),
    );
    await devtools.send('Animation.setPlaybackRate', { playbackRate: 0 });
    for (const step of [0.08, 0.28, 0.46, 0.85]) {
      const visible = await p.evaluate((fraction) => {
        const animations = document
          .getAnimations()
          .filter((a) => a.effect?.pseudoElement?.includes('view-transition'));
        for (const a of animations) {
          a.pause();
          a.currentTime = fraction * 290;
        }
        const style = (el) => getComputedStyle(document.documentElement, el);
        const incoming = animations
          .map((a) => a.effect.pseudoElement)
          .filter((el) => el.includes('new(detail-copy-'));
        return {
          masked: ['new', 'old'].every((k) =>
            style('::view-transition-' + k + '(root)').maskImage.includes('linear-gradient'),
          ),
          labels: incoming.map((el) => parseFloat(style(el).opacity)),
          buyer: Number(style('::view-transition-new(request-buyer)').opacity),
        };
      }, step);
      expect(visible.masked).toBe(true);
      expect(visible.buyer).toEqual(1);
      expect(visible.labels.length).toBeGreaterThan(0);
      expect(visible.labels.every((o) => (step < 0.6 ? o === 0 : o > 0))).toBe(true);
      await shot('continuidade-' + Math.round(step * 100));
    }
    await p.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.effect?.pseudoElement?.includes('view-transition'))
        .forEach((a) => a.play()),
    );
    await devtools.send('Animation.setPlaybackRate', { playbackRate: 1 });
    await expect(p.locator('html[data-request-transition]')).toHaveCount(0);
    // The fallback must not start a second entrance once the snapshots go away.
    const still = (selector) =>
      p
        .locator(selector)
        .evaluate((el) => el.getAnimations().every((a) => a.playState === 'finished'));
    expect(await still('.reader')).toBe(true);
    const targets = await p.locator('.directions a').evaluateAll((nodes) =>
      nodes.map((el) => {
        const b = el.getBoundingClientRect();
        return [Math.round(b.top), b.width, b.height, el.ariaLabel];
      }),
    );
    expect(targets.length).toBe(2);
    for (const [y, w, h, label] of targets) {
      expect(y).toBe(targets[0][0]);
      expect(w).toBeGreaterThanOrEqual(44);
      expect(h).toBeGreaterThanOrEqual(44);
      expect(label).toBeTruthy();
    }
    await p.locator('.stepper .back').tap();
    await expect(row).toBeFocused();
    await expect(p.locator('html[data-request-transition]')).toHaveCount(0);
    expect(await still('.queue-scroll')).toBe(true);
    const after = await row.boundingBox();
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await row.tap();
    await expect(p.locator('.buyer')).toContainText('Vasco Manuel');
    await expect(p.locator('html[data-request-transition]')).toHaveCount(0);
  },
);

workflow('Perfis e fronteiras de acesso', 390, 'light', async ({ p, go, shot }) => {
  // Open the link as a user would from a separate report, outside the
  // preview origin. The first render must already use the selected role.
  await p.goto(
    'data:text/html,' +
      encodeURIComponent('<a href="' + origin + '/__stand/comercial">Comercial</a>'),
  );
  await p.getByRole('link', { name: 'Comercial' }).click();
  await p.waitForURL(origin + '/dashboard', { timeout: 35000 });
  await p.waitForSelector('#svelte-announcer', { state: 'attached', timeout: 30000 });
  await expect(p.locator('.personal-view h1')).toContainText('Duarte');
  await expect(p.locator('.brief .counters a').filter({ hasText: 'Meus pedidos' })).toHaveAttribute(
    'href',
    '/oportunidades?filtro=minhas',
  );
  await expect(p.locator('.brief')).toContainText('João Neves');
  await expect(p.locator('.brief')).not.toContainText('Inês Moura');
  await expect(p.locator('.brief')).not.toContainText('Próximas entregas');
  await shot('pessoal');
  expect(await go('/equipa/permissoes')).toBe(403);
  await expect(p.locator('main')).toContainText('Acesso negado');
  await expect(p.locator('main')).not.toContainText('/equipa/permissoes');
  await expect(p.getByRole('button', { name: 'Tentar novamente' })).toHaveCount(0);
  await shot('bloqueado');
  await p.getByRole('link', { name: 'Ir para Hoje' }).tap();
  await expect(p.locator('.personal-view h1')).toContainText('Duarte');
  await go('/__stand/gestao');
  await expect(p.locator('.dateline h1')).toContainText('Laura');
  await expect(p.locator('.brief')).toContainText('Inês Moura');
  await expect(p.locator('.brief')).toContainText('Próximas entregas');
  await shot('gerencia');
  expect(await go('/equipa/permissoes')).toBe(200);
});

workflow(
  'Agenda, criação rápida sem perder a edição e estado persistente no quadro',
  390,
  'dark',
  async ({ p, go, shot, button }) => {
    await go('/viaturas/vehicle000000/editar');
    const price = p.locator('input[name=salePrice]');
    await price.fill('23200');
    const original = await price.inputValue();
    await button('Criar').tap();
    await button('Nova tarefa rápida').tap();
    const title = 'Rever avaliação da retoma';
    await p.locator('.qt-input').fill(title);
    await shot('tarefa');
    await p.locator('.qt-submit').tap();
    await expect(p.locator('.qt-input')).toHaveValue('');
    await p.keyboard.press('Escape');
    await expect(price).toHaveValue(original);
    await go('/tarefas');
    const status = p.getByLabel('Estado de ' + title, { exact: true });
    await status.selectOption('IN_PROGRESS');
    await expect(status).toHaveValue('IN_PROGRESS');
    await expect(button('Quadro')).toBeEnabled();
    await button('Quadro').tap();
    await p.locator('.column-picker button').filter({ hasText: 'Em Curso' }).tap();
    await expect(status).toBeVisible();
    await expect(status).toHaveValue('IN_PROGRESS');
    await shot('quadro');
    await go('/tarefas');
    await expect(status).toHaveValue('IN_PROGRESS');
    await status.selectOption('DONE');
    await expect(button('Quadro')).toBeEnabled();
    await go('/tarefas?vista=quadro');
    await p.locator('.column-picker button').filter({ hasText: 'Concluído' }).tap();
    await expect(status).toHaveValue('DONE');
  },
);

// Check the 14:00 appointment while it is still pending. These edits
// restore its date, time and status. The next queue journey then completes
// it as Pedro's follow-up after the operator reschedules Inês's call.
workflow('Receber 320 · número partilhado, revisão e recuperação', 320, 'dark', intakeChoice);
workflow('Receber 1440 · cliente e viatura escolhidos', 1440, 'light', intakeContext);
workflow('Receber 390 · da chamada às 15h30 até à venda', 390, 'light', intakeJourney);
workflow('Agenda 390 · marcar, corrigir, confirmar e recuperar', 390, 'light', proveSchedule);
workflow('Agenda 320 · concluir e desfazer', 320, 'dark', completeTask);
workflow('Agenda 1440 · concluir e desfazer', 1440, 'light', completeTask);
workflow('Agenda 390 · âmbito e regresso à pesquisa', 390, 'dark', taskFilters);

workflow(
  'Pedido antigo, contacto protegido, nota, adiamento, compromisso seguinte e regresso',
  390,
  'dark',
  async ({ p, go, shot, button }) => {
    const first = p.locator('.queue-item').first();

    await go('/oportunidades');
    await expect(first).toHaveAttribute('data-record', 'cc940d54-0234-4572-8857-000000000000');
    await first.tap();
    await p.waitForSelector('.quote');
    await shot('abertura');
    await expect(p.locator('.quote')).toContainText('almoço');
    const call = p.locator('.contact-number a');
    await expect(call).toBeInViewport();
    await call.tap();
    await expect(p.getByText('Demonstração local.', { exact: false }).first()).toBeVisible();
    await expect(p.locator('.task-summary')).toContainText('Em atraso');
    await button('Adiar').tap();
    await p.waitForTimeout(70);
    await shot('prazo-meio');
    await button('Adiar').tap();
    await button('Adiar').tap();
    await expect(button('Concluir')).toBeDisabled();
    await expect(p.locator('.resolve input[type=date]')).toBeEnabled();
    await expect(p.locator('[data-sonner-toast].brief-notice')).toHaveCount(0);
    await expect(p.locator('.resolve input[type=date]')).toHaveCSS('color-scheme', 'dark');
    await shot('adiar');
    await button('Adiar').tap();
    await button('Nota interna').tap();
    const note = 'Cliente indisponível. Voltar a ligar depois do almoço.';
    await p.getByLabel('Nota para a equipa').fill(note);
    await button('Guardar nota').tap();
    await expect(p.locator('.resolution')).toContainText('Nota guardada');
    await expect(p.locator('.task-summary')).toContainText('Em atraso');
    await p.locator('.resolution a').tap();
    await expect(p.locator('#registos')).toContainText(note);
    await button('Adiar').tap();
    const date = p.locator('.resolve input[type=date]');
    const next = await date.getAttribute('min');
    await date.fill(next);
    await button('Guardar prazo').tap();
    await expect(p.locator('.resolution')).toContainText('Seguimento atualizado');
    await expect(p.locator('.task-summary')).not.toContainText('Em atraso');
    await shot('adiado');
    await p.locator('.resolution a').tap();
    await expect(p.locator('.buyer')).toContainText('Pedro');
    await button('Concluir').tap();
    await expect(p.locator('.resolution')).toContainText('concluída');
    await shot('concluido');

    await go('/oportunidades?filtro=todas&ordem=recentes');
    await p.locator('.refine-toggle').tap();
    await p.getByLabel('Responsável', { exact: true }).selectOption('local0');
    await p.waitForURL(/responsavel=local0/);
    const search = p.getByRole('searchbox', { name: 'Pesquisar pedidos' });
    await search.fill('Inês');
    await search.press('Enter');
    await p.waitForURL((url) => url.searchParams.get('q') === 'Inês');
    const before = new URL(p.url());
    await expect(first).toContainText('Inês');
    await first.tap();
    await p.locator('.quote').waitFor();
    await p.getByLabel('Lista de pedidos').tap();
    await expect(first).toBeFocused();
    const after = new URL(p.url());
    for (const key of ['ordem', 'responsavel', 'q', 'filtro'])
      expect(after.searchParams.get(key)).toBe(before.searchParams.get(key));
    await shot('regresso');
  },
);

workflow(
  'Venda a partir do pedido, comprador corrigível e tarefa independente',
  320,
  'light',
  async ({ p, go, shot, button }) => {
    const request = '/oportunidades?id=cc940d54-0234-4572-8857-000000000000';
    await go(request);
    await p.locator('.jump').first().tap();
    await p.locator('.sale-link').filter({ hasText: 'Registar venda' }).first().tap();
    const suggested = p.locator('.from-request');
    await expect(suggested).toContainText('Inês Moura');
    await expect(p.locator('[name=customerId]')).toHaveValue('customer000000');
    await expect(p.locator('[name=opportunityId]')).not.toHaveValue('');
    await shot('comprador');
    await suggested.getByRole('button', { name: 'Trocar' }).tap();
    const search = p.locator('.customer-search input');
    await expect(search).toBeVisible();
    await expect(p.locator('[name=customerId]')).toHaveValue('');
    await search.fill('Inês Moura');
    const buyer = p.locator('.customer-option').filter({ hasText: 'Inês Moura' }).first();
    await expect(buyer).toBeVisible();
    await shot('trocar');
    await buyer.tap();
    await expect(suggested).toBeVisible();
    const check = p.locator('[name=reviewedVehicleNotes]');
    if (await check.count()) await check.check();
    const price = p.locator('[name=salePrice]');
    await price.fill('23280,25');
    await price.blur();
    const entered = await price.inputValue();
    expect(entered.replace(/\s/g, '')).toContain('23280,25');
    const beforeTask = p.url();
    await button('Criar').tap();
    await button('Nova tarefa rápida').tap();
    await expect(p.locator('.qt-panel')).toBeFocused();
    await shot('pausa-comercial');
    await p.locator('.qt-panel .qt-close').tap();
    await expect(p.locator('.qt-panel')).not.toBeVisible();
    await expect(p).toHaveURL(beforeTask);
    await expect(price).toHaveValue(entered);
    await expect(p.locator('[name=customerId]')).toHaveValue('customer000000');
    await expect(p.locator('[name=opportunityId]')).toHaveValue(
      new URL(beforeTask).searchParams.get('oportunidade'),
    );
    await price.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const shortcut = p.locator('.pocket-balance');
    await expect(shortcut).toHaveCSS('opacity', '1');
    await shot('preco');
    await shortcut.locator('button').press('Enter');
    await expect(p.locator('#sale-summary-title')).toBeFocused();
    await expect(shortcut).toHaveCSS('opacity', '0');
    await expect(shortcut).toHaveAttribute('inert', '');
    await expect(p.locator('.settlement-total')).toBeInViewport();
    await expect(p.locator('.tool-title').filter({ hasText: 'Anexos' })).toBeInViewport();
    await expect(p.locator('.tool-title').filter({ hasText: 'Imprimir' })).toBeInViewport();
    await price.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(shortcut).toHaveCSS('opacity', '1');
    const save = button('Registar venda');
    await save.scrollIntoViewIfNeeded();
    await expect(shortcut).toHaveCSS('opacity', '0');
    const car = p.locator('.closing-car');
    await expect(car).toContainText('Peugeot 3008');
    await expect(car.locator('.registration')).toHaveText('XX-10-ZZ');
    await expect(car).toBeInViewport();
    await expect(p.locator('.settlement-total')).toContainText(/23\s*280,25/);
    await shot('confirmar');
    await save.tap();
    await p.waitForURL(/\/vendas\//);
    const saved = new URL(p.url()).pathname;
    await expect(p.locator('.balance-link')).toBeVisible();
    await expect(p.locator('.balance-link')).toContainText(/23\s*280,25/);
    const confirmation = p.locator('[data-sonner-toast].sale-registered');
    // A cold navigation may outlast the brief confirmation.
    if (await confirmation.isVisible()) {
      const dismiss = confirmation.locator('[data-close-button]');
      await expect(dismiss).toHaveCSS('width', '44px');
      await expect(dismiss).toHaveCSS('height', '44px');
      await dismiss.tap();
    }
    await expect(confirmation).toBeHidden({ timeout: 3000 });
    await expect(p.locator('select[name=payer]')).toHaveCount(0);
    const addReceipt = button('Registar recebimento');
    await expect(addReceipt).toBeEnabled();
    await shot('registo');
    await addReceipt.tap();
    await expect(p.locator('select[name=payer]')).toBeVisible();
    await expect(p.locator('input[name=amount]:visible')).toBeFocused();
    await go(request);
    await expect(p.locator('.won')).toHaveAttribute('href', saved);
    await expect(p.locator('.closed-context')).toContainText('Tarefa ainda aberta');
    await shot('venda-ligada');
    await go('/tarefas');
    const row = p
      .locator('.task-card')
      .filter({ hasText: 'Ligar para confirmar a retoma' })
      .first();
    await expect(row.locator('.source')).toContainText('Pedido encerrado');
    await expect(row.locator('select')).not.toHaveValue('DONE');
    await row.scrollIntoViewIfNeeded();
    await shot('pendente');
  },
);

for (const [width, theme] of [
  [320, 'dark'],
  [390, 'light'],
  [1440, 'dark'],
])
  workflow('Parcelas · algarismos e teclado ' + width, width, theme, amountEntry);
workflow('Parcelas · recuperação sem repetição e correção', 320, 'dark', lostReceipt);
workflow('Parcelas · fechar e reabrir entre tentativas', 390, 'light', closedReceipt);
workflow('Parcelas · confirmação tardia e outro pagador', 320, 'dark', delayedReceipt);
workflow(
  'Recebimentos e entrega atualizam lista, ficha e Hoje',
  390,
  'dark',
  async ({ p, go, shot, button }) => {
    const record = '/vendas/sale000029';
    await go('/dashboard');
    const upcoming = p.locator('.brief .delivery[href="' + record + '#recebimentos"]');
    const delivery = upcoming.locator('..');
    await expect(upcoming).toContainText(/Por receber\s*21\s*350,00/);
    await expect(upcoming.locator('.finance')).toContainText(
      /Inclui\s+12\s*000,00\s*€\s*da\s+financeira/,
    );
    await expect(delivery.locator('.identity')).toContainText(/Amanhã\s*Mazda CX-30.*Inês Moura/);
    await delivery.scrollIntoViewIfNeeded();
    await shot('risco-entrega');
    await upcoming.tap();
    await expect(p).toHaveURL((url) => url.pathname === record && url.hash === '#recebimentos');
    await expect(p.locator('.balance-link')).toContainText(/21\s*350,00/);
    await expect(p.locator('.payer-balances')).toContainText(/9\s*350,00/);
    await expect(p.locator('.payer-balances')).toContainText(/12\s*000,00/);
    await shot('hoje-para-receber');
    await go('/vendas?deliveryStatus=SCHEDULED');
    await p.locator('.handover .settle').first().tap();
    await p.waitForURL(/#recebimentos/);
    await shot('reparticao');
    for (const [payer, amount] of [
      ['CUSTOMER', '9350'],
      ['LENDER', '12000'],
    ]) {
      await p.locator('.add-receipt').tap();
      await p.locator('select[name=payer]').selectOption(payer);
      await p.locator('[name=amount]:visible').fill(amount);
      await shot(payer + '-previsao');
      const result = p.waitForResponse(
        (r) => r.request().method() === 'POST' && r.url().includes('receipt'),
      );
      await button('Guardar recebimento').tap();
      expect((await result).ok()).toBeTruthy();
      await expect(p.locator('select[name=payer]')).toBeHidden();
      await expect(p.locator('.payer-balances')).toContainText('Nada por receber');
      await shot(payer + '-recebido');
    }
    await expect(p.locator('.balance-link')).toContainText('Liquidado');
    await go('/dashboard');
    await expect(upcoming).toContainText('Saldo liquidado');
    await upcoming.scrollIntoViewIfNeeded();
    await shot('hoje-pago');
    await go('/vendas?deliveryStatus=SCHEDULED');
    await expect(p.locator('.settle').first()).toContainText('Liquidado');
    await p.locator('.appointment').first().tap();
    await p.waitForURL(/#entrega/);
    await p.locator('.adjust').tap();
    await p.locator('[name=deliveryStatus]').selectOption('DELIVERED');
    const today = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Lisbon',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(new Date())
      .replaceAll('/', '');
    await p.locator('[name=deliveryDate]').fill(today);
    await p.locator('[name=deliveryDate]').blur();
    await shot('pronta');
    await button('Atualizar entrega').tap();
    await expect(p.locator('#entrega .current')).toContainText('Entregue');
    await shot('entregue');
    await p.reload();
    await expect(p.locator('#entrega .current')).toContainText('Entregue');
    await go('/vendas?deliveryStatus=SCHEDULED');
    await expect(p.getByText('Sem entregas agendadas')).toBeVisible();
    await shot('sem-entregas');
    await go('/dashboard');
    await expect(p.locator('.brief')).toContainText('Próximas entregas');
    await expect(upcoming).toHaveCount(0);
    await p.locator('.brief .delivery').first().scrollIntoViewIfNeeded();
    await shot('hoje-entregue');
  },
);

for (const width of [320, 1280]) {
  workflow(
    'Criar viatura, recuperar e concluir só no stock · ' + width,
    width,
    width === 320 ? 'light' : 'dark',
    createAndResume,
  );
}

workflow('SemNIF 320 · preservar dados internos ao registar visita', 320, 'dark', customerToLead);
workflow('SemNIF 1440 · nome e telefone seguem para o pedido', 1440, 'light', customerToLead);

workflow('Ciclo 390 · reabrir sem duplicar a próxima marcação', 390, 'light', repeatAppointment);
workflow('Ciclo 1440 · tarefa geral entre perfis', 1440, 'dark', generalShift);

workflow('Painel 320 · abrir detalhes sem sair da venda', 320, 'dark', quickAppointment);
workflow('Painel 1440 · abrir detalhes sem sair da venda', 1440, 'light', quickAppointment);

workflow('Quadro 1440 · arrastar, cancelar, recuperar e confirmar', 1440, 'dark', boardMovement);
workflow('Quadro 390 · mudar de ideias e atividade', 390, 'light', reverseTasks);
