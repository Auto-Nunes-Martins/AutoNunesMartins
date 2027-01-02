import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, realpath } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium } from '@playwright/test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
let directory, vite, server, browser, origin;
const initial = {
  brand: 'Dacia',
  model: 'Jogger',
  licensePlate: 'AA-12-BB',
  year: 2023,
  fuel: 'GASOLINE',
  mileage: 11000,
  vin: 'VF100000000000002',
  purchasePrice: '10000',
  salePrice: '15000',
  status: 'AVAILABLE',
  acquisitionDate: '2026-10-20',
  description: 'Notas iniciais',
  pendingDocFlags: { financing: false, imt: false, registration: false, docs: false },
};

before(async () => {
  const cache = path.join(appRoot, '.svelte-kit');
  await mkdir(cache, { recursive: true });
  directory = await mkdtemp(path.join(cache, 'vehicle-form-browser-'));
  const write = (name, value) => writeFile(path.join(directory, name), value);
  await write('package.json', '{"type":"module"}');
  await write(
    'App.svelte',
    `<script>
    import VehicleForm from '$review/VehicleForm.svelte';
    let initial = $state(${JSON.stringify(initial)});
    let locked = $state(false), payload = $state('');
    function capture() { payload = JSON.stringify(Object.fromEntries(new FormData(document.querySelector('form[data-edit-vehicle]')))); }
  </script>
  <VehicleForm {initial} disabled={locked} unified onsaveall={capture}/>
  <button type="button" onclick={() => document.querySelector('form[data-edit-vehicle]').requestSubmit()}>Guardar teste</button><button type="button" onclick={() => locked = !locked}>Alternar bloqueio</button>
  <button type="button" onclick={() => initial = {...initial, brand: 'Recuperada', model: 'Rascunho', licensePlate: 'EF-56-GH'}}>Recuperar rascunho</button>
  <output id="payload" style="display:none">{payload}</output>`,
  );
  await write('review.css', "@import '../../src/app.css';\n@source '../../src';");
  await write(
    'client.js',
    `import './review.css';import '../../test/fixtures/brand.ts';import {installSimpleSelects} from '$lib/forms/simpleSelect';import {hydrate} from 'svelte';import App from './App.svelte';hydrate(App,{target:document.querySelector('#app')});installSimpleSelects();window.reviewReady=true;`,
  );
  await write(
    'ssr.js',
    `import {render} from 'svelte/server';import App from './App.svelte';export function html(){return render(App).body;}`,
  );
  await write('navigation.js', 'export const goto=async()=>{};');
  await write('paths.js', "export const base='';");
  await write('toast.js', 'export const toast={success(){},error(){}};');
  await write(
    'enhance.js',
    `export function enhance(form,callback){const submit=event=>{event.preventDefault();callback({formElement:form,cancel(){}});};form.addEventListener('submit',submit);return {destroy(){form.removeEventListener('submit',submit);}};}`,
  );
  vite = await createServer({
    configFile: false,
    root: directory,
    plugins: [tailwindcss(), svelte({ configFile: false })],
    resolve: {
      alias: [
        { find: '$review', replacement: path.join(appRoot, 'src/lib/components/vehicle') },
        { find: '$lib/auth/enhance', replacement: path.join(directory, 'enhance.js') },
        { find: '$app/navigation', replacement: path.join(directory, 'navigation.js') },
        { find: '$app/paths', replacement: path.join(directory, 'paths.js') },
        { find: 'svelte-sonner', replacement: path.join(directory, 'toast.js') },
        { find: '$lib', replacement: path.join(appRoot, 'src/lib') },
      ],
    },
    ssr: { noExternal: ['lucide-svelte'] },
    server: { middlewareMode: true, fs: { allow: [path.resolve(appRoot, '../..'), await realpath(path.resolve(appRoot, '../../node_modules'))] } },
    optimizeDeps: { entries: ['client.js'] },
    logLevel: 'error',
  });
  server = createHttpServer(async (request, response) => {
    if (request.url === '/') {
      try {
        const module = await vite.ssrLoadModule('/ssr.js');
        const html = await vite.transformIndexHtml(
          '/',
          `<html data-theme="dark"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/></head><body style="padding:24px;background:#0a0a0b;color:#eee;max-width:1100px;margin:auto"><div id="app">${module.html()}</div><script type="module" src="/client.js"></script></body></html>`,
        );
        response.writeHead(200, { 'Content-Type': 'text/html' });
        response.end(html);
      } catch (error) {
        response.writeHead(500);
        response.end(String(error));
      }
    } else vite.middlewares(request, response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL }
      : {}),
  });
});
after(async () => {
  await browser?.close();
  await vite?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  // Retain the isolated fixture for inspection.
});

test('brand field transforms in both directions and accepts typing during a reversal', async () => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 }, reducedMotion: 'no-preference' });
  try {
    await page.goto(origin, { timeout: 60000 });
    await page.waitForFunction(() => window.reviewReady);
    const combo = page.getByRole('combobox', { name: 'Marca', exact: true });
    await combo.focus();
    const frames = await combo.evaluate(async input => {
      const field = input.closest('.brand-control');
      const icon = field.querySelector('.search-icon');
      const brand = field.querySelector('.brand-display');
      const prompt = field.querySelector('.search-prompt');
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const sample = () => ({
        lens: Number(getComputedStyle(icon).opacity),
        label: Number(getComputedStyle(brand).opacity),
        height: field.offsetHeight,
        fits: prompt.scrollWidth <= prompt.clientWidth,
      });
      const trace = async () => {
        const values = [];
        const start = performance.now();
        do {
          await frame();
          values.push(sample());
        } while (performance.now() - start < 300);
        return values;
      };
      await document.fonts.ready;
      await Promise.all(field.getAnimations({ subtree: true }).map(animation => animation.finished));
      const initial = sample();
      input.click();
      const opening = await trace();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const closing = await trace();
      return { initial, opening, closing };
    });
    for (const sequence of [frames.opening, frames.closing]) {
      assert.ok(sequence.some(f => f.lens > 0 && f.lens < 1));
      assert.ok(sequence.some(f => f.label > 0 && f.label < 1));
      assert.ok(sequence.every(f => f.height === frames.initial.height && f.fits));
    }
    assert.equal(frames.opening.at(-1).lens, 1);
    assert.equal(frames.closing.at(-1).label, 1);
    assert.equal(await combo.inputValue(), 'Dacia');
    await combo.press('ArrowDown');
    await combo.press('Escape');
    await combo.press('ArrowDown');
    await combo.pressSequentially('bmw');
    assert.equal(await page.locator('.search-prompt').evaluate(el => getComputedStyle(el).opacity), '0');
    await combo.press('Enter');
    assert.equal(await combo.inputValue(), 'BMW');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await combo.press('ArrowDown');
    assert.equal(await page.locator('.search-icon').evaluate(el => getComputedStyle(el).opacity), '1');
    await combo.press('Escape');
    assert.equal(await page.locator('.brand-display').evaluate(el => getComputedStyle(el).opacity), '1');
    await combo.fill('Aixam');
    await combo.press('Enter');
    assert.equal(await combo.inputValue(), 'Aixam');
    assert.equal(await combo.evaluate(el => el.spellcheck), false);
    assert.equal(await combo.evaluate(el => getComputedStyle(el).opacity), '0');
    assert.equal(await page.locator('.brand-display').innerText(), 'Aixam');
  } finally { await page.close(); }
});

for (const width of [390, 1366]) test('only the brand and fuel controls open their menus at ' + width + 'px', async () => {
  const mobile = width === 390;
  const page = await browser.newPage({ viewport: { width, height: 900 }, hasTouch: mobile, reducedMotion: 'reduce' });
  try {
    await page.goto(origin, { timeout: 75000 });
    await page.waitForFunction(() => window.reviewReady);
    await page.evaluate(() => document.fonts.ready);
    const click = (x, y) => mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    for (const selector of ['.brand-query', 'select[name="fuel"]']) {
      const field = page.locator(selector);
      const area = selector === '.brand-query' ? page.locator('.brand-control') : field;
      await field.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const caption = await field.evaluate(el => el.labels[0].querySelector('span').getBoundingClientRect().toJSON());
      const title = () => click(caption.left + 18, caption.top + caption.height / 2);
      const box = await area.boundingBox();
      const closed = async () => assert.notEqual(await field.getAttribute('aria-expanded'), 'true', selector);
      await title();
      await closed();
      await click(box.x + 20, box.y - 4);
      await closed();
      await click(box.x + 20, box.y + box.height / 2);
      assert.equal(await field.getAttribute('aria-expanded'), 'true', selector);
      await title();
      await closed();
      await click(box.x + box.width - 18, box.y + box.height / 2);
      assert.equal(await field.getAttribute('aria-expanded'), 'true', selector);
      await field.press('Escape');
      await closed();
      await field.press('ArrowDown');
      assert.equal(await field.getAttribute('aria-expanded'), 'true', selector);
      await field.press('Escape');
    }
    const model = page.locator('input[name="model"]');
    await model.evaluate(el => el.labels[0].click());
    assert.ok(await model.evaluate(el => el === document.activeElement));
  } finally { await page.close(); }
});

for (const width of [390,1366]) test('catalogue selection, keyboard and retained edit at '+width+'px', {timeout:60000}, async()=>{
 const page=await browser.newPage({viewport:{width,height:900}});
 try{await page.goto(origin);await page.waitForFunction(()=>window.reviewReady);
 const combo=page.getByRole('combobox',{name:'Marca',exact:true}); await assert.equal(await combo.inputValue(),'Dacia');
 await combo.click(); await assert.ok(await page.getByRole('option',{name:'Renault',exact:true}).isVisible().catch(()=>false) || await page.locator('.brand-list').getByRole('option').count()>180);
 await combo.fill('CITROEN');await page.waitForFunction(()=>document.querySelectorAll('.brand-list [role=option]').length===1); await combo.press('ArrowDown');await combo.press('Enter');
 await assert.equal(await page.locator('input[type=hidden][name=brand]').inputValue(),'Citroën');
 await page.getByRole('button',{name:'Guardar teste',exact:true}).click(); await page.waitForFunction(()=>document.querySelector('#payload').textContent.includes('Citroën'));
 assert.equal(JSON.parse(await page.locator('#payload').textContent()).brand,'Citroën');
 await combo.click();await combo.fill('Brand invented');assert.equal(await page.locator('input[type=hidden][name=brand]').inputValue(),'');
 assert.ok((await page.locator('.brand-list').textContent()).includes('Sem resultados. Escolhe uma marca registada.'));assert.equal(await combo.evaluate(el=>el.validity.valid),false);
 await combo.fill('SKODA'); await page.getByRole('option',{name:'Škoda',exact:true}).click();assert.equal(await combo.inputValue(),'Škoda');
 await combo.click();await combo.fill('RENAULT');await page.getByRole('option',{name:'Renault',exact:true}).click();
 await combo.click();await combo.fill('vol');
 await combo.press('Escape');assert.equal(await combo.getAttribute('aria-expanded'),'false');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }finally{await page.close();}
});
