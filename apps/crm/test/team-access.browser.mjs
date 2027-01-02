import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer, build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwind from '@tailwindcss/vite';
import { chromium } from '@playwright/test';

test('diretório, permissões e edição de perfis em computador e telemóvel', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const output = path.join(root, '.svelte-kit', 'equipa-preview');
  await mkdir(output, { recursive: true });
  const fixture = await mkdtemp(path.join(root, '.svelte-kit', 'team-test-'));
  const write = (name, body) => writeFile(path.join(fixture, name), body);
  await write(
    'index.html',
    '<!doctype html><html lang="pt" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="padding:0 16px"><main id="root"></main><script type="module" src="/client.js"></script></body></html>',
  );
  await write('package.json', '{"type":"module"}');
  await write('paths.js', "export const base='',invalidateAll=async()=>{};");
  await write(
    'form.js',
    `export function enhance(form,submit){const send=async event=>{event.preventDefault();const body=new FormData(form);let cancelled=false;const done=submit({formElement:form,formData:body,cancel(){cancelled=true}});if(cancelled)return;await done({result:{type:'success'},update:()=>window.saved(body.get('id'),body.get('role'))});};form.addEventListener('submit',send);return{destroy:()=>form.removeEventListener('submit',send)};}`,
  );
  await write(
    'client.js',
    "import './review.css';import '../../test/fixtures/brand.ts';import {mount} from 'svelte';import App from './App.svelte';mount(App,{target:document.getElementById('root')});",
  );
  await write('review.css', "@import '../../src/app.css';\n@source '../../src';");
  await write(
    'App.svelte',
    `<script>
    import AddMember from '$addMember';
    import Team from '$team';
    import Policies from '$policies';
    const policies={items:[{role:'MANAGER',label:'Gerente',access:{dashboard:'personal',editCatalog:true,socialPublishing:true,createVehicle:true},revision:null}]};
    const rows=[['1','Leonor Costa','ADMIN',5,4,12],['2','Tomás Almeida','MANAGER',7,2,18],['3','Clara Matos','MANAGER',3,1,9],['4','Eduardo Pires','MANAGER',0,0,0]];
    let data=$state({currentUser:{id:'1',role:'ADMIN'},items:rows.map(([id,name,role,sales,vehicles,completions])=>({id,name,role,sales,vehicles,completions,email:name.split(' ')[0].normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase()+'@exemplo.test',imageUrl:null,createdAt:'2026-02-20',deactivatedAt:id==='4'?'2026-03-15':null}))});
    let form=$state(null);
    window.saved=(id,role)=>{if(!id){form={role,message:'Permissões guardadas.'};return;}data.items.find(x=>x.id===id).role=role;form={id,message:'Perfil atualizado.'};};
  </script>{#if location.pathname === '/equipa/adicionar'}<AddMember data={{page:1,pending:{items:[],total:0}}} {form}/>{:else if location.pathname === '/equipa/permissoes'}<Policies data={policies} {form}/>{:else}<Team {data} {form}/>{/if}`,
  );
  const config = {
    configFile: false,
    root: fixture,
    publicDir: path.join(root, 'static'),
    plugins: [tailwind(), svelte({ configFile: false })],
    resolve: {
      alias: [
        { find: '$addMember', replacement: path.join(root, 'src/routes/(app)/equipa/adicionar/+page.svelte') },
        { find: '$policies', replacement: path.join(root, 'src/routes/(app)/equipa/permissoes/+page.svelte') },
        { find: '$team', replacement: path.join(root, 'src/routes/(app)/equipa/+page.svelte') },
        { find: '$lib/auth/enhance', replacement: path.join(fixture, 'form.js') },
        { find: '$app/navigation', replacement:path.join(fixture,'paths.js') },
        { find: '$app/paths', replacement: path.join(fixture, 'paths.js') },
        { find: '$lib', replacement: path.join(root, 'src/lib') },
      ],
    },
  };
  const vite = await createServer({
    ...config,
    server: { host: '127.0.0.1', port: 0, fs: { allow: [path.resolve(root, '../..')] } },
  });
  let browser;
  try {
    await vite.listen();
    browser = await chromium.launch({ channel: 'chrome' });
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(vite.resolvedUrls.local[0]);
    await page.getByRole('button', { name: /Tomás Almeida/ }).click();
    await page.getByText('Vendas registadas', { exact: true }).waitFor();
    assert.equal(await page.locator('.person[aria-expanded=true]').count(), 1);
    await page.getByText('Últimos 30 dias',{exact:true}).filter({visible:true}).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(
      () =>
        document.querySelector('.inside')?.getBoundingClientRect().height >=
        (document.querySelector('.details')?.getBoundingClientRect().height ?? Infinity) - 1,
    );
    await page.mouse.move(2, 2);
    await page.screenshot({
      path: path.join(output, 'equipa-desktop.png'),
      animations: 'disabled',
    });
    await page.getByLabel('Perfil de Tomás Almeida').selectOption('ADMIN');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await page.getByText('Perfil atualizado.').waitFor();
    await page.getByRole('button', { name: 'Comparar perfis' }).click();
    await page.getByRole('table').waitFor();
    await page.getByLabel('Pesquisar na equipa').fill('tomas');
    assert.equal(await page.locator('.person').count(), 1);
    await page.getByLabel('Pesquisar na equipa').fill('');
    await page.getByRole('button', { name: 'Desativados', exact: true }).click();
    await page.getByRole('button', { name: /Eduardo Pires/ }).click();
    assert.equal(await page.getByRole('combobox').count(), 0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: /Clara Matos/ }).click();
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
    await page.screenshot({
      path: path.join(output, 'equipa-movel.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await page.setViewportSize({ width: 320, height: 680 });
    await page.getByRole('button', { name: 'Comparar perfis' }).click();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.getByRole('link', {name:'Configurar permissões'}).click();
    const create = page.getByRole('switch', {name:/Adicionar viaturas/});
    assert.equal(await create.isChecked(),true);
    await create.uncheck();
    await page.getByRole('combobox').selectOption('off');
    await page.getByRole('button', {name:'Guardar permissões'}).click();
    await page.getByText('Permissões guardadas.').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), true);
    await page.goto(vite.resolvedUrls.local[0]);
    await page.getByRole('link',{name:'Adicionar pessoa'}).click();
    await page.getByRole('button',{name:'Gerar ligação'}).waitFor();
    await page.getByRole('button',{name:'Criar conta',exact:true}).click();
    await page.getByLabel('Nome completo').fill('Pessoa de teste');
    await page.getByLabel('Email da pessoa').fill('demo@example.test');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    if (process.env.ANM_TEAM_DEMO === '1') {
      await write(
        'index.html',
        '<!doctype html><html lang="pt" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Equipa e acessos · Demonstração</title></head><body style="padding:0 16px"><main id="root"></main><footer style="text-align:center;padding:20px">Demonstração local com dados fictícios. As alterações duram até recarregar a página.</footer><script type="module" src="/client.js"></script></body></html>',
      );
      await build({
        ...config,
        publicDir: false,
        build: { outDir: path.join(output, 'demo'), emptyOutDir: false },
      });
      const { copyFile } = await import('node:fs/promises');
      await copyFile(
        path.join(root, 'static', 'equipa-stand.jpg'),
        path.join(output, 'demo', 'equipa-stand.jpg'),
      );
    }
  } finally {
    await browser?.close();
    await vite.close();
  }
});
