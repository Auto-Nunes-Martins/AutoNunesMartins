import { after, before, test } from 'node:test';
import { mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium, expect } from '@playwright/test';

const crm = fileURLToPath(new URL('../', import.meta.url));
let vite, browser;
before(async () => {
  const root = await mkdtemp(path.join(crm, '.svelte-kit/receipts-'));
  const put = (name, value) => writeFile(path.join(root, name), value);
  await Promise.all([
    put('package.json', '{"type":"module"}'),
    put(
      'index.html',
      '<meta name="viewport" content="width=device-width,initial-scale=1"><main id="root" style="max-width:860px;margin:auto;padding:14px"></main><script type="module" src="/client.js"></script>',
    ),
    put('style.css', "@import '../../src/app.css'; @source '../../src';"),
    put(
      'client.js',
      "import {mount} from 'svelte';import App from './App.svelte';import './style.css';import '../../test/fixtures/brand.ts';mount(App,{target:document.querySelector('main')});",
    ),
    put(
      'stubs.js',
      `export const base='', browser=true, sessionFetch=fetch, invalidateAll=async()=>{};
      export function enhance(form,submit){form.onsubmit=async e=>{
        e.preventDefault(); const data=Object.fromEntries(new FormData(form));
        let cancelled=false;const done=await submit({formElement:form,formData:new FormData(form),cancel(){cancelled=true}}); if(cancelled)return; if(done)await done({result:{type:'success'},update:async()=>{
          window.dispatchEvent(new CustomEvent('payment',{detail:data}));}});
      };}`,
    ),
    put(
      'App.svelte',
      `<script>
      import Receipts from '$lib/components/sale/SaleReceipts.svelte';
      import {saleBalance} from '$lib/components/sale/saleBalance';
      import Invoice from '$lib/components/sale/SaleInvoice.svelte';
      import Reservation from '$lib/components/vehicle/ReservationPanel.svelte';
      let reservation=$state(null);
      let open=$state(false);
      function saved(e) {
        if(e.detail.reservationId) reservation={id:e.detail.reservationId,customer:{name:'Cliente de teste'},deposit:e.detail.amount || '0'};
        else sale.receipts.unshift({...e.detail,recordedByName:'Equipa',voidReason:null});
      }
      let sale=$state({id:'s',salePrice:'20000',tradeIn:{allowanceValue:'5000'},receiptsReviewed:true,receipts:[],financeExpected:null,invoice:null});
    </script><svelte:window onpayment={saved}/>
    {#if location.search==='?reserva'}<button onclick={()=>open=true}>{reservation?'Ver reserva':'Reservar'}</button>
      <Reservation {reservation} bind:open vehicleLabel="BMW Série 3 · AA-00-AA"/>{:else}<Receipts {sale} balance={saleBalance(sale)}/><Invoice {sale}/>{/if}`,
    ),
  ]);
  vite = await createServer({
    root,
    configFile: false,
    plugins: [tailwindcss(), svelte({ configFile: false })],
    resolve: {
      alias: [
        ...['$lib/auth/enhance', '$lib/auth/session', '$app/paths', '$app/environment', '$app/navigation'].map((find) => ({
          find,
          replacement: path.join(root, 'stubs.js'),
        })),
        { find: '$lib', replacement: path.join(crm, 'src/lib') },
      ],
    },
    server: { host: '127.0.0.1', port: 0, fs: { allow: [path.resolve(crm, '../..')] } },
    logLevel: 'error',
  });
  await vite.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
});
after(async () => {
  await browser?.close();
  await vite?.close();
});

for (const [width, motion] of [
  [1280, 'no-preference'],
  [375, 'no-preference'],
  [375, 'reduce'],
]) {
  test(`select a reservation buyer and enter a deposit at ${width}px, motion ${motion}`, async () => {
    const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: motion });
    try {
      await page.route('**/clientes/pesquisar?*', route => route.fulfill({ json: { items: [{ id:'test', name:'Cliente de teste', nif:'123456789' }] } }));
      await page.goto(vite.resolvedUrls.local[0] + '?reserva');
      const trigger = page.getByRole('button', { name: 'Reservar', exact:true });
      await trigger.click();
      const dialog = page.getByRole('dialog', { name:'Reservar viatura' });
      await expect(dialog).toBeVisible();
      await expect(page.getByPlaceholder('Nome, NIF ou telefone')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
      await trigger.click();
      await page.getByPlaceholder('Nome, NIF ou telefone').fill('cl');
      await page.getByRole('button', { name: /Cliente de teste/ }).click();
      await dialog.getByText('Recebi um sinal').click();
      await page.getByRole('textbox', { name: 'Valor do sinal' }).fill('1000');
      await page.getByLabel('Meio de pagamento').selectOption('CARD');
      await page.getByRole('button', { name: 'Confirmar reserva' }).click();
      await expect(dialog).toHaveCount(0);
      await page.getByRole('button', {name:'Ver reserva'}).click();
      await expect(page.getByRole('dialog', {name:'Reserva da viatura'})).toContainText(/1\s?000,00/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally { await page.close(); }
  });
  test(`cancel and collapse a long receipt history at ${width}px, motion ${motion}`, async () => {
    const mobile = width < 768;
    const page = await browser.newPage({
      viewport: { width, height: 740 },
      reducedMotion: motion,
      hasTouch: mobile,
      isMobile: mobile,
    });
    try {
      await page.goto(vite.resolvedUrls.local[0]);
      const add = page.getByRole('button', { name: 'Registar recebimento' });
      await expect(add).toBeVisible();
      await page.evaluate(() => {
        for (let i = 0; i < 15; i++) {
          const detail = {
            id: 'demo-' + i, amount: '10', payer: 'CUSTOMER', kind: 'PAYMENT',
            receivedOn: '2026-01-03', method: 'CASH',
          };
          window.dispatchEvent(new CustomEvent('payment', { detail }));
        }
      });
      const entries = page.getByRole('list', { name: 'Histórico de recebimentos' }).getByRole('listitem');
      await expect(entries).toHaveCount(3);
      const activate = (button) => mobile ? button.tap() : button.press('Enter');
      await activate(add);
      await activate(page.getByRole('button', { name: 'Cancelar', exact: true }));
      await expect(add).toBeFocused();
      const more = page.getByRole('button', { name: 'Ver os 15 recebimentos' });
      await activate(more);
      await expect(entries).toHaveCount(15);
      const less = page.getByRole('button', { name: 'Mostrar menos' });
      await less.scrollIntoViewIfNeeded();
      await activate(less);
      await expect(entries).toHaveCount(3);
      await expect(more).toBeFocused();
      await expect(more).toBeInViewport({ ratio: 1 });
    } finally {
      await page.close();
    }
  });

  test(`preview and save a deposit at ${width}px, motion ${motion}`, async () => {
    const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: motion });
    page.setDefaultTimeout(6000);
    try {
      await page.goto(vite.resolvedUrls.local[0]);
      const add = page.getByRole('button', { name: 'Registar recebimento' });
      await add.click();
      const amount = page.getByRole('textbox', { name: 'Montante', exact: true });
      await expect(amount).toBeFocused();
      await page.getByRole('button', { name: /Usar saldo total/ }).click();
      expect((await amount.inputValue()).replace(/\s/g, '')).toMatch(/^15000(?:,00)?$/);
      await amount.fill('1000');
      await page.getByRole('combobox', { name: 'Tipo', exact: true }).selectOption('DEPOSIT');
      await expect(page.locator('.projection').filter({hasText:'Após este registo'})).toContainText(/14\s?000,00/);
      await expect(page.locator('.summary')).toContainText(/15\s?000,00/);
      await page.getByRole('button', { name: 'Guardar recebimento' }).click();
      await expect(page.getByRole('list', { name: 'Histórico de recebimentos' })).toContainText(
        'Sinal · Cliente',
      );
      await expect(page.locator('.summary')).toContainText(/14\s?000,00/);
      await expect(page.locator('.ledger .saved')).toContainText(/Cliente.*1\s?000,00.*registados/);
      await page.getByRole('button', { name: 'Associar fatura' }).click();
      await expect(page.getByLabel('Número oficial')).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    } finally {
      await page.close();
    }
  });
}
