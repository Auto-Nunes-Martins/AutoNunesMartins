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
      "import './fixture.css';import '../../test/fixtures/brand.ts';import {mount} from 'svelte';import App from './App.svelte';mount(App,{target:document.querySelector('main')});",
    );
    await write(
      'stubs.js',
      `import {readable} from 'svelte/store';
    export const base='/crm', browser=true, page=readable({url:new URL(location.href),data:{currentUser:{id:'staff'}}});
    export const invalidateAll=async()=>{}, goto=async()=>{}, sessionFetch=async(path,init={})=>{
      const url = new URL(path,location.href);
      const tasks = window.tasks ??= [
        {id:'first',title:'Confirmar entrega do BMW 320d',assigneeId:'staff',priority:'HIGH',status:'TODO',dueDate:'2025-01-03'},
        {id:'second',title:'Enviar proposta de financiamento',assigneeId:null,priority:'MEDIUM',status:'IN_PROGRESS'},
        {id:'third',title:'Preparar contrato de compra e venda',assigneeId:'staff',priority:'MEDIUM',status:'TODO'},
        {id:'fourth',title:'Rever fotografias',assigneeId:'staff',priority:'LOW',status:'TODO'},
        {id:'last',title:'Fechada',status:'DONE'},
].map(item=>({...item,boardVersion:0}));
      if(url.pathname.endsWith('/users')) return Response.json({items:[{id:'other',name:'Maria Santos'}]});
      if(init.method==='POST') {
        const created = window.created = JSON.parse(init.body);
        tasks.unshift({...created,boardVersion:0,id:'new'+tasks.length});
        return Response.json(created,{status:201});
      }
      if(init.method==='PATCH') {
        if (window.rejectNext) {
          window.rejectNext=false;
          return Response.json({error:'Recusada'},{status:409});
        }
        const task=tasks.find(t=>t.id===url.pathname.split('/').at(-2));
        const patch=JSON.parse(init.body);
 if(patch.expectedVersion!==task.boardVersion)return Response.json({error:'Versão desatualizada'},{status:409});
 task.status=patch.status;
 return Response.json({boardVersion:++task.boardVersion});
      }
      const scope=url.searchParams.get('scope');
      const visible = tasks.filter(t=>!t.assigneeId || t.assigneeId==='staff');
      return Response.json({items:visible.filter(t=>scope==='mine'?t.assigneeId==='staff':scope==='general'?!t.assigneeId:true)});
    };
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
    <DocumentTaskCard documents={['IMT','Registo']} vehicleId="vehicle-one" mayEditCar={true} deliveryDate={location.search.includes('undated')?null:'2090-01-01'} taskId={location.search.includes('created')?'task-one':null} created={location.search.includes('created')}/>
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
    await write(
      'state.js',
      `export const page={url:new URL(location.href),data:{currentUser:{id:'staff'},taskStats:{appointments:true}}};`,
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
      resolve: {
        alias: [
          ...aliases,
          { find: '$app/state', replacement: path.join(root, 'state.js') },
          { find: '$lib', replacement: path.join(crm, 'src/lib') },
        ],
      },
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
          await expect(page.getByRole('textbox', { name: /^Título/ })).toHaveValue(
            'Combinar visita · Ana',
          );
          await expect(page.getByRole('link', { name: 'Ver viatura · BMW 320d' })).toHaveAttribute(
            'href',
            '/crm/viaturas/vehicle-one',
          );
          assert.equal(await page.evaluate(() => window.saved), undefined);
          const extra = page.getByRole('button', { name: 'Descrição, lembrete e repetição' });
          await expect(extra).toHaveAttribute('aria-expanded', 'true');
          await expect(page.locator('[name=description]')).toHaveValue(/^Mensagem de exemplo/);
          await extra.focus();
          await page.keyboard.press('Enter');
          await expect(page.locator('[name=reminderDate]')).toBeHidden();
          await page.keyboard.press('Enter');
          await expect(page.locator('[name=dueDate]')).toBeVisible();
          await expect(page.locator('[name=reminderDate]')).toBeVisible();
          await page.getByRole('textbox', { name: /^Título/ }).fill('Ligar à Ana');
          await page.getByRole('button', { name: 'Criar tarefa', exact: true }).click();
          assert.equal(await page.evaluate(() => window.saved.title), 'Ligar à Ana');
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          for (const [view, title, field, newText] of [
            ['edit-task', 'Quando', 'Título', 'Nova tarefa de teste'],
            ['edit-customer', 'Identificação', 'Nome completo', 'Cliente de teste atualizado'],
          ]) {
            await page.goto(origin + '?' + view);
            await expect(page.getByRole('heading', { name: title })).toBeVisible();
            const strip = page.locator('.editor-action-strip');
            await expect(strip.getByRole('status')).toHaveText('Sem alterações');
            await page.getByRole('textbox', { name: new RegExp('^' + field) }).fill(newText);
            await expect(strip.getByRole('status')).toHaveText('Alterações por guardar');
            await expect(strip).toHaveAttribute('data-state', 'dirty');
            if (process.env.EDIT_LAYOUT_PREVIEW === '1')
              await page
                .locator('main')
                .screenshot({ path: path.join(crm, '.svelte-kit', `${view}-${width}.png`) });
            await strip.getByRole('button', { name: 'Guardar alterações' }).click();
            await expect
              .poll(() => page.evaluate(() => window.saved?.title ?? window.saved?.name))
              .toBe(newText);
            assert.equal(
              await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
              false,
            );
          }
          await page.goto(origin + '?documents');
          await expect(page.getByRole('link', { name: 'Gerir documentos' })).toHaveAttribute(
            'href',
            '/crm/viaturas/vehicle-one/editar#documentos',
          );
          await expect(page.locator('form[action="?/documentTask"]')).toHaveCount(0);
          await page.getByRole('button', { name: 'Criar tarefa', exact: true }).click();
          await expect(page.locator('[name=dueDate]')).toHaveValue(/^01\s*\/\s*01\s*\/\s*2090$/);
          await expect(page.locator('[name=reminderDate]')).toHaveValue('2089-12-31');
          await page.locator('form[action="?/documentTask"] select').selectOption('custom');
          const reminder = page.locator('[name=reminderDate]');
          await reminder.fill('02/01/2090');
          assert.equal(await reminder.evaluate((el) => el.checkValidity()), false);
          await page.locator('[name=dueDate]').fill('03/01/2090');
          assert.equal(await reminder.evaluate((el) => el.checkValidity()), true);
          await page.locator('[name=dueDate]').fill('01/01/2090');
          await page.locator('form[action="?/documentTask"] select').selectOption('previous');
          await page.getByRole('button', { name: 'Guardar tarefa', exact: true }).click();
          assert.deepEqual(await page.evaluate(() => window.saved), {
            dueDate: '2090-01-01',
            reminderDate: '2089-12-31',
          });
          await page.goto(origin + '?documents-undated');
          await page.getByRole('button', { name: 'Criar tarefa', exact: true }).click();
          await expect(page.locator('[name=dueDate]')).toHaveValue('');
          await page.getByRole('button', { name: 'Guardar tarefa', exact: true }).click();
          assert.equal(await page.evaluate(() => window.saved), undefined);
          await page.goto(origin + '?documents-created');
          await expect(page.getByRole('link', { name: 'Ver tarefa' })).toHaveAttribute(
            'href',
            '/crm/tarefas/task-one/editar',
          );
          await expect(page.getByRole('button', { name: 'Criar tarefa' })).toHaveCount(0);
          await page.goto(origin + '?widget');
          const trigger = page.getByRole('button', { name: 'Abrir widget' });
          await trigger.click();
          const dialog = page.getByRole('dialog', { name: 'Tarefas rápidas' });
          await expect(dialog).toBeVisible();
          const button = (name) =>
            dialog.getByRole('button', { name, exact: typeof name === 'string' });
          const title = dialog.getByRole('textbox', { name: 'Título da nova tarefa' });
          await expect(dialog.getByRole('listitem')).toHaveCount(4);
          if (width >= 768) await expect(title).toBeFocused();
          const capture = async (suffix) => {
            if (!process.env.SALE_RECEIPTS_PREVIEW_DIR) return;
            await dialog.evaluate((el) =>
              Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
            );
            await dialog.screenshot({
              path: path.join(
                process.env.SALE_RECEIPTS_PREVIEW_DIR,
                'tarefas-' + width + '-' + suffix + '.png',
              ),
            });
          };
          await capture('lista');
          const firstRow = dialog.getByRole('listitem').first();
          const height = await firstRow.evaluate((el) => el.offsetHeight);
          const slideRow = async (delta) => {
            const box = await firstRow.boundingBox();
            const x = box.x + (delta < 0 ? box.width * 0.55 : 35);
            const y = box.y + 23;
            if (width >= 768) {
              await page.mouse.move(x, y);
              await page.mouse.down();
              await page.mouse.move(x + delta, y + 3, { steps: 8 });
              await page.mouse.up();
            } else {
              const session = await page.context().newCDPSession(page);
              for (let i = 0; i <= 8; i++) {
                await session.send('Input.dispatchTouchEvent', {
                  type: i ? 'touchMove' : 'touchStart',
                  touchPoints: [{ x: x + (delta * i) / 8, y }],
                });
              }
              await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
              await session.detach();
            }
            await firstRow.evaluate((el) =>
              Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
            );
          };
          const edit = firstRow.getByRole('link', { name: /^Editar: Confirmar/ });
          await expect(edit).toHaveCount(0);
          await slideRow(-100);
          await expect(edit).toHaveAttribute('href', '/crm/tarefas/first/editar');
          await expect(edit).toBeInViewport({ ratio: 1 });
          await capture('acoes');
          assert.equal(await firstRow.evaluate((el) => el.offsetHeight), height);
          await slideRow(100);
          await expect(edit).toHaveCount(0);
          assert.equal(await page.evaluate(() => window.tasks[0].status), 'TODO');
          await slideRow(-110);
          await expect(edit).toBeInViewport();
          await page.keyboard.press('Escape');
          await expect(firstRow.getByRole('link', { name: /Confirmar entrega/ })).toBeFocused();
          await expect(dialog).toBeVisible();
          await page.mouse.move(1, 1);
          await firstRow.evaluate((el) =>
            Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
          );
          if (width >= 768) {
            const resting = await firstRow.evaluate((el) => getComputedStyle(el).backgroundColor);
            await button(/^Iniciar: Confirmar/).hover();
            await firstRow.evaluate((el) =>
              Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
            );
            assert.notEqual(
              await firstRow.evaluate((el) => getComputedStyle(el).backgroundColor),
              resting,
            );
            await capture('hover');
            await page.mouse.move(1, 1);
          }
          assert.equal(await firstRow.evaluate((el) => el.offsetHeight), height);
          await button('Gerais').click();
          await expect(dialog.getByRole('listitem')).toHaveCount(1);
          await button(/^Voltar a fazer: Enviar/).click();
          await expect(button(/^Iniciar: Enviar/)).toBeEnabled();
          await button('Minhas').click();
          await expect(dialog.getByRole('listitem')).toHaveCount(3);
          await page.evaluate(() => (window.rejectNext = true));
          await button(/^Concluir: Confirmar/).click();
          await expect(button(/^Concluir: Confirmar/)).toBeEnabled();
          await button(/^Iniciar: Confirmar/).click();
          await expect(button(/^Voltar a fazer: Confirmar/)).toBeEnabled();
          await firstRow.evaluate((el) =>
            Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)),
          );
          await expect(firstRow.getByText('Em curso', { exact: true })).toBeVisible();
          await expect(firstRow.getByText('Para mim', { exact: true })).toBeVisible();
          assert.ok(
            await firstRow.evaluate((el) =>
              [...el.querySelectorAll('.qt-meta, .qt-person, .qt-progress')].every(
                (item) => item.scrollWidth <= item.clientWidth + 1,
              ),
            ),
            'the status should fit alongside the assignee and due date',
          );
          assert.equal(await firstRow.evaluate((el) => el.offsetHeight), height);
          await capture('em-curso');
          await slideRow(-100);
          await expect(edit).toBeInViewport();
          await button(/^Concluir: Confirmar/).click();
          await expect(dialog.getByRole('listitem')).toHaveCount(2);
          await expect(button(/^Concluir: Preparar/)).toBeFocused();
          await button('Todas').click();
          await expect(dialog.getByRole('listitem')).toHaveCount(3);
          await title.fill('Confirmar inspeção');
          await button(/^Prioridade:/).click();
          await button('Alta').click();
          await button(/^Responsável:/).click();
          await dialog.getByRole('combobox', { name: 'Atribuir a' }).selectOption('other');
          await button(/^Prazo:/).click();
          const customDate = dialog.getByRole('textbox', { name: 'Data personalizada' });
          await customDate.pressSequentially('1501');
          await button(/^Prioridade:/).click();
          await button('Criar tarefa').click();
          await expect(customDate).toBeFocused();
          assert.equal(await page.evaluate(() => window.created), undefined);
          await dialog.getByRole('button', { name: 'Amanhã', exact: true }).click();
          const tomorrow = await page.evaluate(() => {
            const date = new Date();
            date.setDate(date.getDate() + 1);
            return date.toLocaleDateString('pt-PT');
          });
          assert.equal((await customDate.inputValue()).replace(/\s/g, ''), tomorrow);
          await customDate.selectText();
          await customDate.pressSequentially('15012027');
          assert.equal((await customDate.inputValue()).replace(/\s/g, ''), '15/01/2027');
          assert.ok(
            await customDate.evaluate((el) =>
              el.closest('.qt-date-wrap').classList.contains('is-active'),
            ),
          );
          await capture('form');
          assert.ok(
            await dialog.evaluate((el) =>
              Array.from(el.querySelectorAll('.qt-queue,.qt-workspace,.qt-add')).every(
                (n) => n.scrollWidth <= n.clientWidth,
              ),
            ),
          );
          await title.press('Enter');
          await expect(button('Responsável: Para mim')).toBeVisible();
          await expect(dialog.getByRole('link', { name: /Confirmar inspeção/ })).toHaveCount(0);
          assert.deepEqual(await page.evaluate(() => window.created), {
            title: 'Confirmar inspeção',
            assigneeId: 'other',
            priority: 'HIGH',
            status: 'TODO',
            dueDate: '2027-01-15',
          });
          await expect(title).toHaveValue('');
          await title.fill('Contactar cliente');
          await button('Criar tarefa').click();
          await expect(title).toHaveValue('');
          await expect(dialog.getByRole('link', { name: /Contactar cliente/ })).toBeVisible();
          assert.deepEqual(await page.evaluate(() => window.created), {
            title: 'Contactar cliente',
            assigneeId: 'staff',
            priority: 'MEDIUM',
            status: 'TODO',
          });
          if (width < 768) {
            const duration = await dialog.evaluate((el) => getComputedStyle(el).transitionDuration);
            assert.ok(
              duration
                .split(',')
                .every((t) =>
                  reducedMotion === 'reduce' ? parseFloat(t) < 0.001 : parseFloat(t) === 0.195,
                ),
              duration,
            );
          }
          await button(/^Prazo:/).click();
          await page.keyboard.press('Escape');
          await expect(button(/^Prazo:/)).toBeFocused();
          await expect(button(/^Prazo:/)).toHaveAttribute('aria-expanded', 'false');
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
