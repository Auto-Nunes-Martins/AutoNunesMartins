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
      "import {mount} from 'svelte';import App from './App.svelte';import './style.css';mount(App,{target:document.querySelector('main')});",
    ),
    put(
      'stubs.js',
      `export const base='', browser=true, sessionFetch=fetch;
      export function enhance(form,submit){form.onsubmit=async e=>{
        e.preventDefault(); const data=Object.fromEntries(new FormData(form));
        const done=await submit({cancel(){}}); if(done)await done({result:{type:'success'},update:async()=>{
          window.dispatchEvent(new CustomEvent('payment',{detail:data}));}});
      };}`,
    ),
    put(
      'App.svelte',
      `<script>
      import Receipts from '$lib/components/sale/SaleReceipts.svelte';
      import Invoice from '$lib/components/sale/SaleInvoice.svelte';
      import Reservation from '$lib/components/vehicle/ReservationPanel.svelte';
      let reservation=$state(null);
      let open=$state(false);
      function saved(e) {
        if(e.detail.reservationId) reservation={id:e.detail.reservationId,customer:{name:'Cliente de teste'},deposit:e.detail.amount || '0'};
        else sale.receipts.unshift({...e.detail,recordedByName:'Equipa',voidReason:null});
      }
      let sale=$state({id:'s',salePrice:'20000',tradeIn:{allowanceValue:'5000'},receipts:[],financeExpected:null,invoice:null});
    </script><svelte:window onpayment={saved}/>
    {#if location.search==='?reserva'}<button onclick={()=>open=true}>{reservation?'Ver reserva':'Reservar'}</button>
      <Reservation {reservation} bind:open vehicleLabel="BMW Série 3 · AA-00-AA"/>{:else}<Receipts {sale}/><Invoice {sale}/>{/if}`,
    ),
  ]);
  vite = await createServer({
    root,
    configFile: false,
    plugins: [tailwindcss(), svelte({ configFile: false })],
    resolve: {
      alias: [
        ...['$lib/auth/enhance', '$lib/auth/session', '$app/paths', '$app/environment'].map((find) => ({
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
      await expect(page.getByPlaceholder('Pesquisar por nome, NIF ou telefone')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
      await trigger.click();
      await page.getByPlaceholder('Pesquisar por nome, NIF ou telefone').fill('cl');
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
  test(`preview and save a deposit at ${width}px, motion ${motion}`, async () => {
    const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: motion });
    page.setDefaultTimeout(6000);
    try {
      await page.goto(vite.resolvedUrls.local[0]);
      const add = page.getByRole('button', { name: 'Registar recebimento' });
      await add.click();
      const amount = page.getByRole('textbox', { name: 'Montante', exact: true });
      await expect(amount).toBeFocused();
      await amount.fill('1000');
      await page.getByRole('combobox', { name: 'Tipo', exact: true }).selectOption('DEPOSIT');
      await expect(page.getByText('Depois deste registo')).toContainText(/14\s?000,00/);
      await expect(page.locator('.summary')).toContainText(/15\s?000,00/);
      await page.getByRole('button', { name: 'Guardar recebimento' }).click();
      await expect(page.getByRole('list', { name: 'Histórico de recebimentos' })).toContainText(
        'Sinal · Cliente',
      );
      await expect(page.locator('.summary')).toContainText(/14\s?000,00/);
      await expect(page.getByRole('status')).toContainText('Recebimento registado');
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
