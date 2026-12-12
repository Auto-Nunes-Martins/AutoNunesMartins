import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium, expect } from '@playwright/test';

test(
  'contact task composer and quick panel on desktop and mobile',
  { timeout: 120000 },
  async () => {
    const crm = fileURLToPath(new URL('../', import.meta.url));
    const root = await mkdtemp(path.join(crm, '.svelte-kit/contact-task-'));
    const write = (file, contents) => writeFile(path.join(root, file), contents);
    await write('package.json', '{"type":"module"}');
    await write(
      'index.html',
      '<meta name="viewport" content="width=device-width,initial-scale=1"><main id="app"></main><script type="module" src="/client.js"></script>',
    );
    await write('fixture.css', "@import '../../src/app.css';\n@source '../../src';");
    await write(
      'client.js',
      "import './fixture.css';import {mount} from 'svelte';import App from './App.svelte';mount(App,{target:document.querySelector('main')});",
    );
    await write(
      'stubs.js',
      `import {readable} from 'svelte/store';
    export const base='/crm', browser=true, page=readable({url:new URL(location.href),data:{currentUser:{id:'staff'}}});
    export const invalidateAll=async()=>{}, goto=async()=>{}, sessionFetch=async()=>Response.json({items:[]});
    export const enhance=(form)=>{form.onsubmit=(e)=>{e.preventDefault();window.saved=Object.fromEntries(new FormData(form));};};`,
    );
    await write(
      'App.svelte',
      `<script>
    import Form from '$lib/components/task/TaskForm.svelte';
    import CustomerForm from '$lib/components/customer/CustomerForm.svelte';
    import DocumentTaskCard from '$lib/components/sale/DocumentTaskCard.svelte';
    import Quick from '$lib/components/shell/QuickTaskBubble.svelte';
    import {quickTask} from '$lib/stores/quickTask';
    let widget=location.search.includes('widget');
  </script>
  {#if location.search.includes('documents')}
    <DocumentTaskCard documents={['IMT','Registo']} vehicle="BMW 320d" deliveryDate={location.search.includes('undated')?null:'2090-01-01'} taskId={location.search.includes('created')?'task-one':null} created={location.search.includes('created')}/>
  {:else if widget}<button onclick={(e)=>{e.stopPropagation();quickTask.open()}}>Abrir widget</button><Quick/>
  {:else if location.search.includes('edit-customer')}
    <div style="max-width:48rem;margin:auto;padding:1rem">
      <CustomerForm editing initial={{name:'Ana de Teste',phone:'+351 900 000 000',nif:'123456789'}} submitLabel="Guardar alterações" />
    </div>
  {:else if location.search.includes('edit-task')}
    <div style="max-width:48rem;margin:auto;padding:1rem">
      <Form users={[]} initial={{title:'Combinar visita'}} submitLabel="Guardar alterações" />
    </div>
  {:else}<div style="max-width:48rem;margin:auto;padding:1rem">
    <Form creating currentUserId="staff" submitLabel="Criar tarefa" users={[{id:'staff',name:'Equipa'}]} contactKey={'a'.repeat(64)} initial={{title:'Combinar visita · Ana',description:'Mensagem de exemplo'}} vehicle={{id:'vehicle-one',brand:'BMW',model:'320d'}}/>
  </div>{/if}`,
    );
    const aliases = [
      '$lib/auth/enhance',
      '$lib/auth/session',
      '$app/environment',
      '$app/paths',
      '$app/navigation',
      '$app/stores',
    ].map((find) => ({ find, replacement: path.join(root, 'stubs.js') }));
    const server = await createServer({
      root,
      configFile: false,
      plugins: [tailwindcss(), svelte({ configFile: false })],
      resolve: { alias: [...aliases, { find: '$lib', replacement: path.join(crm, 'src/lib') }] },
      server: { host: '127.0.0.1', port: 0, fs: { allow: [path.resolve(crm, '../..')] } },
      logLevel: 'error',
    });
    let browser;
    try {
      await server.listen();
      const origin = server.resolvedUrls.local[0];
      browser = await chromium.launch({ channel: 'chrome', headless: true });
      for (const [width, reducedMotion] of [
        [1280, 'no-preference'],
        [390, 'no-preference'],
        [320, 'reduce'],
      ]) {
        const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion });
        try {
          await page.goto(origin);
          await expect(page.getByLabel('Título', { exact: true })).toHaveValue(
            'Combinar visita · Ana',
          );
          await expect(page.getByRole('link', { name: 'Ver viatura · BMW 320d' })).toHaveAttribute(
            'href',
            '/crm/viaturas/vehicle-one',
          );
          assert.equal(await page.evaluate(() => window.saved), undefined);
          await page.getByText('Agendamento e lembretes').focus();
          await page.keyboard.press('Enter');
          await expect(page.locator('[name=dueDate]')).toBeVisible();
          await page.getByLabel('Título', { exact: true }).fill('Ligar à Ana');
          await page.getByRole('button', { name: 'Criar tarefa', exact: true }).click();
          assert.equal(await page.evaluate(() => window.saved.title), 'Ligar à Ana');
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          for (const [view, title, field, newText] of [
            ['edit-task', 'Detalhes da tarefa', 'Título', 'Nova tarefa de teste'],
            ['edit-customer', 'Dados do cliente', 'Nome completo', 'Cliente de teste atualizado'],
          ]) {
            await page.goto(origin + '?' + view);
            await expect(page.getByRole('heading', { name: title })).toBeVisible();
            const strip = page.locator('.editor-action-strip');
            await expect(strip.getByRole('status')).toHaveText('Sem alterações por guardar');
            await page.getByLabel(field, { exact: true }).fill(newText);
            await expect(strip.getByRole('status')).toHaveText('Alterações por guardar');
            await expect(strip).toHaveAttribute('data-state', 'dirty');
            if (process.env.EDIT_LAYOUT_PREVIEW === '1')
              await page.locator('main').screenshot({ path: path.join(crm, '.svelte-kit', `${view}-${width}.png`) });
            await strip.getByRole('button', { name: 'Guardar alterações' }).click();
            await expect.poll(() => page.evaluate(() => window.saved?.title ?? window.saved?.name)).toBe(newText);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
          }
          await page.goto(origin + '?documents');
          await expect(page.locator('[name=dueDate]')).toHaveValue(/^01\s*\/\s*01\s*\/\s*2090$/);
          await expect(page.locator('[name=reminderDate]')).toHaveValue('2089-12-31');
          await page.locator('form[action="?/documentTask"] select').selectOption('custom');
          const reminder = page.locator('[name=reminderDate]');
          await reminder.fill('02/01/2090');
          assert.equal(await reminder.evaluate(el=>el.checkValidity()),false);
          await page.locator('[name=dueDate]').fill('03/01/2090');
          assert.equal(await reminder.evaluate(el=>el.checkValidity()),true);
          await page.locator('[name=dueDate]').fill('01/01/2090');
          await page.locator('form[action="?/documentTask"] select').selectOption('previous');
          await page.getByRole('button',{name:'Criar tarefa',exact:true}).click();
          assert.deepEqual(await page.evaluate(()=>window.saved),{dueDate:'2090-01-01',reminderDate:'2089-12-31'});
          await page.goto(origin + '?documents-undated');
          await expect(page.locator('[name=dueDate]')).toHaveValue('');
          await page.getByRole('button',{name:'Criar tarefa',exact:true}).click();
          assert.equal(await page.evaluate(()=>window.saved),undefined);
          await page.goto(origin + '?documents-created');
          await expect(page.getByRole('link',{name:'Ver tarefa'})).toHaveAttribute('href','/crm/tarefas/task-one/editar');
          await expect(page.getByRole('button',{name:'Criar tarefa'})).toHaveCount(0);
          await page.goto(origin + '?widget');
          const trigger =
            width < 768
              ? page.getByRole('button', { name: 'Abrir widget' })
              : page.getByRole('button', { name: 'Tarefas rápidas', exact: true });
          await trigger.click();
          const dialog = page.getByRole('dialog', { name: 'Tarefas rápidas' });
          await expect(dialog).toBeVisible();
          const customDate = dialog.getByRole('textbox',{name:'Data personalizada'});
          await customDate.pressSequentially('1501');
          await dialog.getByRole('button',{name:'Amanhã',exact:true}).click();
          assert.equal(await customDate.inputValue(),'');
          await customDate.pressSequentially('15012027');
          assert.equal((await customDate.inputValue()).replace(/\s/g,''),'15/01/2027');
          assert.ok(await customDate.evaluate(el=>el.closest('.qt-date-wrap').classList.contains('is-active')));
          if (width < 768) {
            const duration = await dialog.evaluate((el) => getComputedStyle(el).transitionDuration);
            assert.ok(duration.includes(reducedMotion === 'reduce' ? '0s' : '0.195s'), duration);
          }
          await dialog.getByRole('button', { name: 'Fechar', exact: true }).click();
          await expect(dialog).toHaveCount(0);
        } finally {
          await page.close();
        }
      }
    } finally {
      await browser?.close();
      await server.close();
    }
  },
);
