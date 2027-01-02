import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { chromium, expect } from '@playwright/test';

test(
  'opportunity queue, conversation and routing settings on desktop and mobile',
  { timeout: 150000 },
  async () => {
    const crm = fileURLToPath(new URL('../', import.meta.url));
    const root = await mkdtemp(path.join(crm, '.svelte-kit/opportunities-'));
    const captures = process.env.ANM_OPPORTUNITY_PREVIEWS;
    const taskCaptures = process.env.ANM_OPPORTUNITY_TASK_PREVIEWS;
    const journeyCaptures = process.env.ANM_OPPORTUNITY_JOURNEY_PREVIEWS;
    const threadCaptures = process.env.ANM_OPPORTUNITY_THREAD_PREVIEWS;
    const detailCaptures = process.env.ANM_OPPORTUNITY_DETAIL_PREVIEWS;
    if (captures) await mkdir(captures, { recursive: true });
    if (taskCaptures) await mkdir(taskCaptures, { recursive: true });
    if (journeyCaptures) await mkdir(journeyCaptures, { recursive: true });
    if (threadCaptures) await mkdir(threadCaptures, { recursive: true });
    if (detailCaptures) await mkdir(detailCaptures, { recursive: true });
    const put = (name, data) => writeFile(path.join(root, name), data);
    await Promise.all([
      put('package.json', '{"type":"module"}'),
      put(
        'index.html',
        '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div><script type="module" src="/client.js"></script>',
      ),
      put(
        'fixture.css',
        `
        @import '../../src/app.css';
        @source '../../src';
        #fixture-main { padding-inline: 24px; }
    #crm-drawer-trigger { min-height: 44px; }
        @media (max-width:767px) {
          #fixture-main { margin-left: 0; padding-inline: 16px; }
          #crm-drawer-trigger { display: block; min-height: 44px; }
        }`,
      ),
      put(
        'client.js',
        "import './fixture.css';import '../../test/fixtures/brand.ts';import {mount} from 'svelte';import App from './App.svelte';mount(App,{target:document.querySelector('#app')});",
      ),
      put(
        'stubs.js',
        `
      import { readable } from 'svelte/store';
      export const base = '/crm';
      export const browser = true;
      const current = {url:new URL(location.href), data:{currentUser:{id:'alice', role:'ADMIN'}}};
      export const navigating = { to: null };
      export const page = Object.assign(readable(current), current);
      export const invalidateAll = async () => {};
      export const onNavigate = () => {};
      export const afterNavigate = () => {};
      export const goto = async (href) => location.assign(href);
      export const sessionFetch = async (input) => {
        const url = new URL(input, location.href);
        const client = url.searchParams.get('cliente');
        if (client === 'indisponivel') return new Response(null, {status:503});
        if (client !== 'cliente-fixture') return Response.json({items:[],total:0});
        const shared = {stage:{id:'proposta',name:'Proposta / visita'},lastActivity:'2026-12-10T12:15:00Z'};
        return Response.json({items:[
          {...shared,id:'fixture-a',subject:'Disponibilidade para visita'},
          {...shared,id:'fixture-alternativa',subject:'Pedido anterior'}
        ]});
      };
      export const enhance = (form, submit) => {
        form.onsubmit = async (e) => {
          e.preventDefault();
          const formData = new FormData(form);
          window.saved = Object.fromEntries(formData);
          window.savedStages = formData.getAll('stageName');
          if (location.pathname.startsWith('/crm/definicoes/')) {
            const data = new URL(location.href).searchParams.has('falha') ? {error:'Conflito de teste. Atualize as definições.'} : {saved:true};
            const complete = await submit?.({formData, formElement:form, cancel(){}});
            await complete?.({
              result:{type:data.saved ? 'success':'failure', status:data.saved ? 200:409, data},
              update:async () => window.dispatchEvent(new CustomEvent('fixture-settings-result', {detail:data}))
            });
            return;
          }
          const complete = await submit?.({cancel:()=>{}, formData, formElement:form});
          window.saved = Object.fromEntries(formData);
          if (location.pathname.endsWith('/vender')) {
            if (window.failFixtureSale) {
              window.failFixtureSale = false;
              await complete?.({result:{type:'failure',data:{error:'A ligação já não está disponível.',field:'opportunityId'}},update:async()=>{}});
              return;
            }
            sessionStorage.setItem('venda-fixture', JSON.stringify(window.saved));
            await complete?.({result:{type:'success',data:{id:'venda-fixture',opportunityId:window.saved.opportunityId}},update:async()=>{}});
            return;
          }
          if (window.saved.action === 'task' && window.failNextOpportunityTask) {
            window.failNextOpportunityTask = false;
            await complete?.({result:{type:'failure',data:{error:'Conflito de teste. Reveja o título.',field:'title'}},update:async()=>{}});
            return;
          }
          if (window.holdNextOpportunity) {
            window.holdNextOpportunity = false;
            await new Promise(resolve => window.releaseOpportunity = resolve);
          }
          if (complete) await complete({result:{type:'success'},update:async()=>{
            window.dispatchEvent(new CustomEvent('fixture-opportunity-result', {detail:window.saved}));
          }});
        };
      };`,
      ),
      put(
        'SignOut.svelte',
        '<script>let {children} = $props();</script><button type="button">{@render children?.()}</button>',
      ),
      put(
        'clerk.js',
        "export {default as SignOutButton} from './SignOut.svelte'; export const useClerkContext=()=>({user:{username:'Equipa de teste'}});",
      ),
      put(
        'App.svelte',
        String.raw`
      <script>
        import Inbox from '../../src/routes/(app)/oportunidades/+page.svelte';
        import SaleForm from '../../src/routes/(app)/viaturas/[id]/vender/+page.svelte';
        import Settings from '../../src/routes/(app)/definicoes/oportunidades/+page.svelte';
        import SettingsLayout from '../../src/routes/(app)/definicoes/+layout.svelte';
        import Sidebar from '$lib/components/shell/Sidebar.svelte';
        import { mobileDrawer } from '$lib/stores/sidebar';
        import { page } from '$app/state';

        const url = new URL(location.href);
        document.documentElement.dataset.theme = url.searchParams.get('tema') === 'claro' ? 'light' : 'dark';
        const users = [{ id: 'alice', name: 'Alice Almeida',
          imageUrl: url.searchParams.has('avatar-partido') ? '/avatar-invalid.png' : '/avatar-fixture.svg' },
          { id: 'bruno', name: 'Bruno Silva', imageUrl: null }];
        const stages = [{ id:'novo', name:'Novo pedido' }, { id:'contacto', name:'Em contacto' }, { id:'proposta', name:'Proposta / visita' }];
        if (url.searchParams.has('etapas-longas')) stages.splice(1, 0,
          {id:'etapa-1',name:'Recolha de informação sobre a viatura'},
          {id:'etapa-2',name:'Confirmação da disponibilidade para visita'},
          {id:'etapa-3',name:'Acompanhamento de pedido de avaliação de retoma'},
          {id:'etapa-4',name:'Agendamento da visita e esclarecimentos sobre financiamento'},
          {id:'etapa-5',name:'Confirmação da proposta comercial com o comprador'});
        const vehicleForSale = { id:'car-01', brand:'BMW', model:'Série 1', year:2020, status:'AVAILABLE',
          licensePlate:'AA-00-AA', vin:null, salePrice:'15000', purchasePrice:'10000', expensesTotal:'0', expensesVat:'0' };
        const saleCustomers = [
          { id:'cliente-fixture', name:'Inês Fictícia', nif:'111111111', phone:'900000000', email:'comprador@example.test', _count:{sales:0} },
          { id:'sem-pedido', name:'Cliente Sem Pedido', nif:'222222222', phone:'900000001', email:null, _count:{sales:0} },
          { id:'indisponivel', name:'Cliente Pesquisa Indisponível', nif:'333333333', phone:'900000002', email:null, _count:{sales:0} },
        ];
        const fromOpportunity = url.searchParams.get('oportunidade') === 'fixture-a';
        const saleOrigin = fromOpportunity ? { id:'fixture-a', subject:'Disponibilidade para visita', stage:stages[0], lastActivity:'2026-12-10T12:15:00Z' } : null;
        const email = { outgoing: !url.searchParams.has('sem-email'), inboundConfigured: false, standMailbox: 'stand@example.test' };
        const history = { vista: url.searchParams.get('vista') || 'conversa',
          antes: url.searchParams.get('antes') || undefined, mensagem: url.searchParams.get('mensagem') || undefined };
        const items = [
          { id: 'fixture-a', buyerName: 'Inês Fictícia', subject: 'Disponibilidade para visita', vehicleLabel: 'BMW Série 1', owner: null, stage: stages[0], needsReply: true, overdue: false, state: 'OPEN', lastActivity: '2026-12-10T12:15:00Z' },
          { id: 'fixture-b', buyerName: 'Rui de Teste', subject: 'Pedir proposta', vehicleLabel: 'Renault Clio', owner: users[0], stage: stages[2], needsReply: false, overdue: true, state: 'OPEN', lastActivity: '2026-12-09T15:15:00Z' },
          { id: 'fixture-c', buyerName: 'Mariana Exemplo', hasEmail: false, subject: 'Compra com retoma', vehicleLabel: null, owner: users[1], stage: stages[1], needsReply: false, overdue: false, state: 'OPEN', lastActivity: '2026-12-08T11:00:00Z' },
        ];
        if (url.searchParams.has('cheia')) {
          for (let i=4; i<=25; i++) items.push({
            ...items[1], id:'fixture-' + i, buyerName:'Pedido fictício ' + i,
            subject:i===24?'Uma pergunta muito longa sobre a disponibilidade e fundo de retoma da viatura':'Pedido de informações',
            owner:users[i%2], lastActivity:'2026-12-07T10:00:00Z',
          });
        }
        if (url.searchParams.get('id') === 'fixture-thread') {
          items[0] = {...items[0], buyerName:'Sofia Exemplo'};
          items.unshift({
            ...items[0], id:'fixture-thread', buyerName:'Inês Fictícia', subject:'Visita para ver o BMW', owner:users[0],
            stage:stages.find(({id}) => id === 'etapa-4') ?? stages.at(-1),
          });
        }
        const outcome = url.searchParams.get('desenlace');
        const outcomeState = {ganha:'WON', perdida:'LOST', anulada:'VOID', removida:'VOID'}[outcome];
        const outcomeRow = items.find(({id}) => id === url.searchParams.get('id'));
        if (outcomeState && outcomeRow) Object.assign(outcomeRow, {state:outcomeState, needsReply:false, overdue:false});
        const reference = (entry) => ({ id: entry.id, name: entry.actor?.name || entry.senderName,
          subject:entry.subject, createdAt:entry.createdAt });
        const fixtureEmail = (id, kind, subject, body, day, parent) => ({
          id, kind, subject, body, createdAt:'2026-12-' + day + 'T09:30:00Z',
          actor:kind === 'OUTBOUND_EMAIL' ? users[0] : null, senderName:'Inês Fictícia',
          emailStatus:kind === 'OUTBOUND_EMAIL' ? 'DELIVERED' : null,
          replyTo:parent && reference(parent), source:null, attachments:[],
        });
        const visit = fixtureEmail('visita', 'WEB', 'Visita para ver o BMW',
          'Boa tarde. Gostava de ver o BMW. Têm disponibilidade no sábado? Também posso levar a minha viatura para avaliar a retoma.', '01');
        const docs = fixtureEmail('docs', 'INBOUND_EMAIL', 'Documentos para financiamento',
          'Que documentos são necessários para avançar com o financiamento?', '02');
        const visitReply = fixtureEmail('visita-hora', 'OUTBOUND_EMAIL', 'Re: Visita no sábado',
          'Podemos recebê-la no sábado às 10h30. O BMW fica disponível para experimentar.', '03', visit);
        visitReply.attachments = [{ filename: 'Horário anterior.txt', size: 24 }];
        const tradeReply = fixtureEmail('retoma', 'OUTBOUND_EMAIL', 'Re: Avaliação da retoma',
          'Pode trazer a viatura. Precisamos do documento único e da quilometragem atual.', '04', visit);
        const docsReply = fixtureEmail('docs-resposta', 'OUTBOUND_EMAIL', 'Re: Documentos para financiamento',
          'Posso enviar uma lista dos documentos necessários.', '05', docs);
        const confirmation = fixtureEmail('visita-confirmada', 'INBOUND_EMAIL', 'Confirmo a visita',
          'Obrigada, confirmo sábado às 10h30. Vou levar os documentos.\n\n' +
          (url.searchParams.has('longo') ? 'Linha de teste sem formatação.\n'.repeat(800) + '<img src="https://example.test/never"> Última linha.' : 'Atentamente,\nInês'), '06', visitReply);
        const thread = [visit, docs, visitReply, tradeReply, docsReply, confirmation];
        const note = fixtureEmail('nota-telefone', 'CONTACT', null, 'Telefone. A cliente confirmou a visita.', '07');
        const detail = (row) => {
          if (!row) return null;
          const web = { id: 'ev-01', kind: 'WEB', subject: row.subject, senderName: row.buyerName, body: row.hasEmail === false ? null : 'Boa tarde. Ainda têm o carro disponível? Posso passar no sábado de manhã.', source: row.hasEmail === false ? null : '/viaturas/bmw-serie-1', actor: null, createdAt: row.lastActivity, emailStatus: null };
          const isThread = row.id === 'fixture-thread';
          const messages = isThread
            ? url.searchParams.has('parcial') ? [visitReply, tradeReply, confirmation] : thread
            : [web];
          const focusIndex = history.mensagem ? messages.findIndex(({id}) => id === history.mensagem) : -1;
          const sale = ['ganha', 'anulada'].includes(outcome) ? {id:'venda-fixture',cancelledAt:outcome === 'anulada' ? '2026-12-10' : null} : null;
          return { ...row, buyerEmail: row.hasEmail === false ? null : 'comprador@example.test', revision: 3, vehicle: row.hasEmail === false ? null : { id: 'car-01', status: 'AVAILABLE' }, suggestedCustomerId: null, nextTask: row.overdue ? {id:'task-fixture',title:'Confirmar a proposta com o comprador',status:'TODO',dueDate:'2026-12-09',assignee:row.owner,editable:true} : null, sale,
            stageProgress: {reachedIds:[...new Set(['novo', row.stage.id])], earlierNames:[]},
            historyBefore: null, latestReceived: reference(isThread ? confirmation : web),
            events: history.vista === 'atividade' ? (isThread ? [note] : []) :
              focusIndex < 0 ? messages : messages.slice(0, focusIndex + 1),
          };
        };
        let selected = $state(detail(items.find((item) => item.id === url.searchParams.get('id'))));
        const filter = url.searchParams.get('filtro') || 'abertas';
        const filtered = filter === 'minhas' ? items.filter((item) => item.owner?.id === 'alice')
          : filter === 'atrasadas' ? items.filter((item) => item.overdue)
          : filter === 'sem-responsavel' ? items.filter((item) => !item.owner)
          : filter === 'encerradas' ? items.filter((item) => item.state !== 'OPEN') : items.filter((item) => item.state === 'OPEN');
        let form = $state(null);
        function saveFixture(event) {
          const {action, stageId, ownerId} = event.detail;
          if (action === 'stage') selected = {...selected,stage:stages.find(stage=>stage.id===stageId)};
          if (action === 'owner') selected = {...selected,owner:users.find(user=>user.id===ownerId)};
          if (action === 'task') {
            const data = event.detail;
            selected = {...selected, nextTask:{id:'nova-tarefa-fixture', title:data.title, status:data.status,
              assignee:users.find(user=>user.id===data.assigneeId), dueDate:data.dueDate || null,
              editable:!data.assigneeId || data.assigneeId==='alice'}};
          }
          if (action === 'email' && selected?.id === 'fixture-thread') {
            const parent = selected.events.find(({id}) => id === event.detail.replyToEventId);
            selected = { ...selected, events: [...selected.events, {
              ...fixtureEmail(event.detail.draftId, 'OUTBOUND_EMAIL', event.detail.subject, event.detail.body, '08', parent),
              emailStatus:'ACCEPTED',
            }] };
          }
          form = {action,saved:true,...(action==='email' && {emailStatus:'ACCEPTED'})};
        }
      </script>
      <svelte:window onfixture-settings-result={(event) => form = event.detail}
        onfixture-opportunity-result={saveFixture}
        onfixture-opportunity-select={(event) => {
          form = null;
          selected = detail(items.find((item) => item.id === event.detail));
        }} />
      <Sidebar />
      <main id="fixture-main">
        <button id="crm-drawer-trigger" type="button" onclick={() => mobileDrawer.open()}>Abrir navegação</button>
        {#if url.pathname.startsWith('/crm/definicoes')}
          <SettingsLayout data={page.data}>
            {#if url.pathname.endsWith('/oportunidades')}
              <Settings data={{settings:{revision:1,mode:'rotation',users,stages,sellers:['alice','bruno'],paused:['bruno']},email}} {form} />
            {:else}
              <h2>Preferências e perfil</h2>
            {/if}
          </SettingsLayout>
        {:else if url.pathname.endsWith('/vender')}
          <SaleForm data={{vehicle:vehicleForSale, customers:saleCustomers, opportunityContext:saleOrigin,
            suggestedCustomerId:fromOpportunity ? 'cliente-fixture' : ''}} />
        {:else}
          <Inbox data={{...page.data,selected,filter,history,startReply:url.searchParams.has('responder'),options:{viewerId:'alice',users,stages,email},list:{items:filtered,total:url.searchParams.has('paginada') ? filtered.length * 2 : filtered.length,page:1,pageSize:25}, draftId:'fixture-draft',vehicles:[],vehicleQuery:''}} {form} />
        {/if}
      </main>`,
      ),
      put(
        'avatar-fixture.svg',
        '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><rect width="48" height="48" fill="#466883"/><circle cx="24" cy="17" r="8" fill="#e1c4a4"/><path d="M7 46c1-11 7-17 17-17s16 6 17 17" fill="#acced5"/></svg>',
      ),
    ]);

    const aliases = [
      '$lib/auth/enhance',
      '$lib/auth/session',
      '$app/paths',
      '$app/navigation',
      '$app/state',
      '$app/stores',
      '$app/environment',
    ].map((find) => ({
      find,
      replacement: path.join(root, 'stubs.js'),
    }));
    const server = await createServer({
      root,
      configFile: false,
      plugins: [tailwindcss(), svelte({ configFile: false })],
      resolve: {
        alias: [
          ...aliases,
          { find: 'svelte-clerk', replacement: path.join(root, 'clerk.js') },
          { find: '$lib', replacement: path.join(crm, 'src/lib') },
        ],
      },
      server: { host: '127.0.0.1', port: 0, fs: { allow: [path.resolve(crm, '../..')] } },
      logLevel: 'error',
    });

    let browser;
    try {
      await server.listen();
      const origin = server.resolvedUrls.local[0] + 'crm/oportunidades';
      browser = await chromium.launch({ channel: 'chrome', headless: true });
      for (const width of [1920, 1120, 390, 320]) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
          ...(width < 768 && { hasTouch: true, isMobile: true }),
        });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        const noOverflow = async () =>
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
        try {
          await page.goto(origin);
          const queue = page.getByRole('region', { name: 'Caixa de oportunidades' });
          await expect(queue).toBeVisible();
          const choose = async (value) => {
            const toggle = page.getByRole('button', { name: 'Pesquisar e filtrar oportunidades' });
            if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
            await queue.getByRole('combobox', { name: 'Ver fila' }).selectOption(value);
            await page.waitForURL((url) => url.searchParams.get('filtro') === value);
          };
          await queue
            .getByRole('link', { name: width < 1280 ? 'Meus' : 'A meu cargo', exact: true })
            .click();
          await expect(queue.getByText('Rui de Teste')).toBeVisible();
          await expect(queue.getByText('Inês Fictícia')).toHaveCount(0);
          await choose('atrasadas');
          await expect(queue.getByText('Rui de Teste')).toBeVisible();
          await choose('sem-responsavel');
          await expect(queue.getByText('Inês Fictícia')).toBeVisible();
          await choose('encerradas');
          await expect(queue.getByText('Ainda não há oportunidades encerradas')).toBeVisible();
          await noOverflow();
          await page.getByRole('link', { name: 'Prioridade', exact: true }).click();
          const layoutWidth = await queue.evaluate(
            (element) => element.getBoundingClientRect().width,
          );
          if (width >= 1120) {
            const preview = page.locator('.reader.preview');
            await expect(preview).toBeVisible();
            const q = await queue.boundingBox();
            const pane = await preview.boundingBox();
            assert.ok(layoutWidth >= 335 && layoutWidth <= 439);
            assert.ok(pane.width >= layoutWidth && q.x + layoutWidth <= pane.x);
            assert.ok(pane.x + pane.width <= width);
            assert.equal(
              await page.evaluate(() => new URL(location.href).searchParams.has('id')),
              false,
            );
          }
          if (captures && (width === 390 || width === 1920))
            await page.screenshot({
              path: path.join(
                captures,
                width === 390
                  ? 'oportunidades-trabalho-lista-movel.png'
                  : 'oportunidades-trabalho-lista-desktop.png',
              ),
            });
          const card = queue.getByRole('link', { name: /Inês Fictícia/ });
          await card.focus();
          await page.keyboard.press('Enter');
          const conversation = page.getByRole('region', { name: 'Ficha da oportunidade' });
          await expect(
            conversation.getByRole('heading', { name: 'Inês Fictícia', exact: true }),
          ).toBeVisible();
          if (width >= 1120) await expect(queue).toBeVisible();
          else await expect(queue).toBeHidden();
          await expect(conversation.locator('.quote')).toContainText('Ainda têm o carro');
          await conversation.locator('.quote').click();
          await expect(
            conversation.locator('.history').getByText(/Ainda têm o carro/),
          ).toBeVisible();
          await expect(conversation.getByRole('link', { name: 'Registar venda' })).toHaveAttribute(
            'href',
            '/crm/viaturas/car-01/vender?oportunidade=fixture-a',
          );
          await noOverflow();
          if (captures && width !== 320)
            await page.screenshot({
              path: path.join(captures, 'oportunidades-trabalho-conversa-' + width + '.png'),
            });

          await page.getByRole('button', { name: 'Assumir oportunidade' }).click();
          assert.equal(await page.evaluate(() => window.saved.action), 'claim');
          await page.getByRole('button', { name: 'Gerir oportunidade', exact: true }).click();
          await page.getByLabel('Etapa', { exact: true }).selectOption('proposta');
          const stageButton = page.getByRole('button', { name: 'Mudar etapa' });
          const buttonWidth = (await stageButton.boundingBox()).width;
          await page.evaluate(() => (window.holdNextOpportunity = true));
          await stageButton.click();
          await expect(stageButton).toBeDisabled();
          await expect(stageButton.locator('xpath=ancestor::form')).toHaveAttribute(
            'aria-busy',
            'true',
          );
          assert.equal((await stageButton.boundingBox()).width, buttonWidth);
          await page.evaluate(() => window.releaseOpportunity());
          await expect(conversation.locator('[aria-current="step"]')).toContainText(
            'Proposta / visita',
          );
          await expect(stageButton).toBeEnabled();
          assert.equal(await page.evaluate(() => window.saved.stageId), 'proposta');
          await page
            .getByRole('combobox', { name: 'Responsável pela oportunidade', exact: true })
            .selectOption('bruno');
          await page.getByRole('button', { name: 'Atribuir', exact: true }).click();
          await expect(
            conversation.getByRole('group', { name: 'Responsável pela oportunidade' }),
          ).toContainText('Bruno Silva');
          await expect(conversation.getByText('Próximo passo', { exact: true })).toHaveCount(0);
          const createTask = conversation.getByRole('button', {
            name: 'Criar tarefa',
            exact: true,
          });
          await createTask.focus();
          await page.keyboard.press('Enter');
          const taskDialog = page.getByRole('dialog', { name: 'Criar tarefa' });
          const taskTitle = taskDialog.getByRole('textbox', { name: /^Título/ });
          await expect(taskTitle).toBeFocused();
          await expect(taskTitle).toHaveValue('Seguimento · BMW Série 1');
          await expect(taskDialog.getByText('Viatura associada · BMW Série 1')).toBeVisible();
          await expect(taskDialog.locator('[name=assigneeId]')).toHaveValue('bruno');
          await taskTitle.fill('Cancelar este rascunho');
          await page.keyboard.press('Escape');
          const discardTask = page.getByRole('dialog', {
            name: 'Descartar as alterações desta tarefa?',
          });
          await expect(
            discardTask.getByRole('button', { name: 'Continuar a editar' }),
          ).toBeFocused();
          await page.keyboard.press('Escape');
          await expect(taskTitle).toHaveValue('Cancelar este rascunho');
          await page.keyboard.press('Escape');
          await discardTask.getByRole('button', { name: 'Descartar', exact: true }).click();
          await expect(taskDialog).toHaveCount(0);
          await expect(createTask).toBeFocused();
          assert.equal(await page.evaluate(() => window.saved.action), 'owner');
          await createTask.click();
          await taskDialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
          await expect(taskDialog).toHaveCount(0);
          await createTask.click();
          await expect(taskTitle).toHaveValue('Seguimento · BMW Série 1');
          await taskTitle.fill('Confirmar visita');
          await taskDialog.getByRole('button', { name: 'Descrição, lembrete e repetição' }).click();
          await taskDialog.getByRole('textbox', { name: 'Descrição' }).fill('Verificar horário.');
          await taskDialog.locator('[name=assigneeId]').selectOption('');
          await taskDialog.locator('[name=priority]').selectOption('HIGH');
          await expect(taskDialog.getByRole('group', { name: 'Marcar prazo' })).toBeVisible();
          const due = taskDialog.locator('[name=dueDate]');
          await due.focus();
          await page.keyboard.press('Alt+ArrowDown');
          await expect(taskDialog.locator('.crm-date-popover:popover-open')).toBeVisible();
          await expect
            .poll(() => page.evaluate(() => !!document.activeElement?.closest('.crm-date-popover')))
            .toBe(true);
          await page.keyboard.press('Escape');
          await expect(taskDialog.locator('.crm-date-popover:popover-open')).toHaveCount(0);
          await expect(taskDialog).toBeVisible();
          await due.fill('2026-12-19');
          const saveTask = taskDialog.getByRole('button', { name: 'Criar tarefa', exact: true });
          await page.evaluate(() => (window.failNextOpportunityTask = true));
          await saveTask.click();
          await expect(taskTitle).toHaveAttribute('aria-invalid', 'true');
          await expect(taskTitle).toHaveValue('Confirmar visita');
          await taskTitle.fill('Confirmar visita no sábado');
          if (taskCaptures && [1920, 390].includes(width)) {
            await taskDialog.getByText('Agendamento e lembretes', { exact: true }).click();
            await taskDialog.screenshot({
              path: path.join(
                taskCaptures,
                width === 390
                  ? 'oportunidade-criar-tarefa-movel.png'
                  : 'oportunidade-criar-tarefa-desktop.png',
              ),
            });
          }
          await page.evaluate(() => (window.holdNextOpportunity = true));
          await saveTask.click();
          await expect(saveTask).toBeDisabled();
          await page.keyboard.press('Escape');
          await expect(taskDialog).toBeVisible();
          await page.evaluate(() => window.releaseOpportunity());
          await expect(taskDialog).toHaveCount(0);
          assert.equal(await page.evaluate(() => window.saved.dueDate), '2026-12-19');
          assert.equal(await page.evaluate(() => window.saved.priority), 'HIGH');
          assert.equal(await page.evaluate(() => window.saved.description), 'Verificar horário.');
          await expect(
            conversation.getByText('Confirmar visita no sábado', { exact: true }),
          ).toBeVisible();
          await expect(conversation.getByRole('link', { name: 'Abrir tarefa' })).toBeFocused();
          await expect(createTask).toHaveCount(0);
          await expect(page).toHaveURL(/id=fixture-a/);
          await conversation.getByRole('link', { name: 'Responder', exact: true }).click();
          await expect(page.getByLabel('Assunto', { exact: true })).toHaveValue(
            'Re: Disponibilidade para visita',
          );
          await page.getByLabel('Mensagem', { exact: true }).fill('Sábado temos disponibilidade.');
          await page.getByRole('button', { name: 'Enviar email', exact: true }).click();
          assert.equal(
            await page.evaluate(() => window.saved.body),
            'Sábado temos disponibilidade.',
          );
          await expect(page.getByText('Aceite pelo Resend.', { exact: true })).toBeVisible();
          await page.getByRole('button', { name: 'Atualizar histórico' }).click();
          await expect(page.getByText('Histórico atualizado.', { exact: true })).toBeVisible();
          await noOverflow();
          await page.getByRole('link', { name: 'Lista de oportunidades' }).click();
          await expect(queue).toBeVisible();

          await page.goto(origin + '?sem-email&id=fixture-a');
          await expect(page.getByText(/Envio pelo CRM por configurar/)).toBeVisible();
          await expect(page.getByRole('button', { name: 'Enviar email' })).toHaveCount(0);

          await page.goto(origin + '?id=fixture-c');
          await expect(
            page.getByText('Pedido recuperado do aviso do CRM.', { exact: false }),
          ).toBeVisible();
          await expect(page.getByRole('button', { name: 'Enviar email' })).toHaveCount(0);
          await noOverflow();
          const recoveredOwner = conversation.getByRole('group', {
            name: 'Responsável pela oportunidade',
          });
          await expect(recoveredOwner).toContainText('Bruno Silva');
          await expect(recoveredOwner.getByText('BS', { exact: true })).toBeVisible();
          await expect(conversation.getByRole('link', { name: 'Registar contacto' })).toHaveCount(
            0,
          );
          await expect(conversation.getByRole('heading', { name: 'Conversa' })).toBeVisible();

          await page.goto(origin + '?id=fixture-b');
          const owner = conversation.getByRole('group', { name: 'Responsável pela oportunidade' });
          await expect(owner).toContainText('Alice Almeida');
          await expect
            .poll(() => owner.locator('img').evaluate((image) => image.naturalWidth))
            .toBeGreaterThan(0);
          await expect(
            conversation.locator('.headline-actions').getByRole('link', { name: 'Abrir tarefa' }),
          ).toHaveAttribute('href', '/crm/tarefas/task-fixture/editar');
          await expect(conversation.getByText('Em atraso', { exact: true })).toBeVisible();
          if (width >= 1120)
            await expect(
              queue.getByRole('link', { name: /Rui de Teste/ }).locator('.who'),
            ).toContainText('Alice Almeida');
          if (captures && width !== 320)
            await page.screenshot({
              path: path.join(captures, 'oportunidades-trabalho-prazo-' + width + '.png'),
            });
          await page.goto(origin + '?id=fixture-b&avatar-partido');
          await expect(owner.getByText('AA', { exact: true })).toBeVisible();

          await page.goto(origin);
          if (width < 768)
            await page.getByRole('button', { name: 'Pesquisar e filtrar oportunidades' }).click();
          await page
            .getByRole('main')
            .getByRole('link', { name: 'Definições', exact: true })
            .click();
          await expect(
            page.getByRole('heading', { name: 'Definições', exact: true }),
          ).toBeVisible();
          await expect(
            page
              .getByRole('navigation', { name: 'Secções de definições' })
              .getByRole('link', { name: 'Pedidos' }),
          ).toHaveAttribute('aria-current', 'page');
          await expect(page.getByRole('checkbox', { name: 'Em pausa' }).last()).toBeChecked();
          await page.getByRole('button', { name: 'Adicionar etapa' }).click();
          await page.getByLabel('Nome da etapa 4').fill('Visita marcada');
          await page.getByRole('button', { name: 'Subir etapa 4' }).click();
          await page.getByRole('button', { name: /^Guardar(?: definições)?$/ }).click();
          assert.deepEqual(await page.evaluate(() => window.savedStages), [
            'Novo pedido',
            'Em contacto',
            'Visita marcada',
            'Proposta / visita',
          ]);
          await expect(page.getByRole('status')).toHaveText('Definições guardadas.');
          await page.goto(server.resolvedUrls.local[0] + 'crm/definicoes/oportunidades?falha');
          const submitRouting = page.getByRole('button', { name: /^Guardar(?: definições)?$/ });
          await expect(submitRouting).toBeDisabled();
          await page.getByLabel('Nome da etapa 1').fill('Novo contacto');
          await submitRouting.click();
          await expect(page.getByRole('alert')).toContainText(
            'Conflito de teste. Atualize as definições.',
          );
          await expect(page.getByLabel('Nome da etapa 1')).toHaveValue('Novo contacto');
          await expect(
            page.getByRole('alert').getByRole('link', { name: 'Recarregar' }),
          ).toBeVisible();
          await page.goto(origin);
          await page.getByRole('button', { name: 'Abrir navegação' }).click();
          await page
            .locator('.sidebar')
            .getByRole('link', { name: /^Definições de / })
            .click();
          await expect(page.getByRole('heading', { name: 'Preferências e perfil' })).toBeVisible();
          await page
            .getByRole('navigation', { name: 'Secções de definições' })
            .getByRole('link', { name: 'Pedidos' })
            .click();
          await expect(
            page.getByRole('heading', { name: 'Atribuição de novos pedidos' }),
          ).toBeVisible();
          if (captures && width === 390)
            await page.screenshot({
              path: path.join(captures, 'oportunidades-v2-definicoes-movel.png'),
            });
          await noOverflow();
          assert.deepEqual(errors, []);
        } finally {
          await page.close();
        }
      }
      const disclosures = ['Gerir oportunidade', 'Encerrar como perdida', 'Associar viatura'];
      for (const theme of ['escuro', 'claro']) {
        const page = await browser.newPage({
          viewport: { width: theme === 'escuro' ? 1600 : 1120, height: 900 },
          reducedMotion: 'reduce',
        });
        const visual = (control) =>
          control.evaluate((node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            const css = getComputedStyle(node);
            return {
              box: { x, y, width, height },
              surface: css.backgroundColor,
              shadow: css.boxShadow,
              outline: css.outlineStyle,
              radius: parseFloat(css.borderRadius),
              padding: parseFloat(css.paddingInlineStart),
              available:
                node.parentElement.clientWidth || node.parentElement.parentElement.clientWidth,
              indicator: getComputedStyle(node.querySelector('.indicator')).transform,
            };
          });
        try {
          await page.goto(origin + '?id=fixture-a&tema=' + theme);
          const conversation = page.getByRole('region', { name: 'Ficha da oportunidade' });
          const currentRow = page.locator('.queue-item[aria-current="page"]');
          const nextRow = page.locator('.queue-item:not([aria-current])').first();
          const rowStyle = (row) =>
            row.evaluate((node) => {
              const css = getComputedStyle(node);
              const edge = getComputedStyle(node, '::before');
              const layer = getComputedStyle(node, '::after');
              return {
                color: css.backgroundColor,
                overlay: layer.backgroundColor,
                radius: parseFloat(css.borderRadius),
                marker:
                  edge.width === '4px' &&
                  parseFloat(edge.height) >= 44 &&
                  edge.backgroundColor !== 'rgba(0, 0, 0, 0)',
                height: node.getBoundingClientRect().height,
              };
            });
          const normalRow = await rowStyle(nextRow);
          await nextRow.hover();
          assert.ok(normalRow.height >= 44);
          assert.equal((await rowStyle(nextRow)).height, normalRow.height);
          assert.equal((await rowStyle(currentRow)).marker, true);
          assert.equal(normalRow.marker, false);
          await expect
            .poll(async () => (await rowStyle(nextRow)).overlay)
            .not.toEqual(normalRow.overlay);
          assert.equal((await rowStyle(nextRow)).radius, normalRow.radius);
          assert.equal((await rowStyle(currentRow)).radius, normalRow.radius);
          assert.notEqual((await rowStyle(currentRow)).color, normalRow.color);
          assert.ok(
            await conversation.evaluate((node) => {
              const color = (selector) =>
                getComputedStyle(node.querySelector(selector)).backgroundColor;
              const panel = 'rgba(0, 0, 0, 0)';
              return (
                ['.history', '.owner'].every(
                  (name) =>
                    color(name) === 'rgba(0, 0, 0, 0)' &&
                    getComputedStyle(node.querySelector(name)).backgroundImage === 'none',
                ) &&
                color('.case-file') === panel &&
                color('.messages article') === 'rgba(0, 0, 0, 0)' &&
                node.querySelector('.case-file').contains(node.querySelector('.journey'))
              );
            }),
          );
          for (const name of disclosures) {
            if (name === 'Encerrar como perdida') {
              await page.goto(origin + '?id=fixture-a&tema=' + theme);
              await conversation.getByRole('button', { name: 'Gerir oportunidade' }).click();
            }
            if (name === 'Associar viatura') {
              await page.goto(origin + '?id=fixture-c&tema=' + theme);
              await conversation.getByRole('button', { name: 'Gerir oportunidade' }).click();
            }
            const control = conversation.getByRole('button', { name, exact: true });
            await page.evaluate(() => document.activeElement?.blur());
            await control.scrollIntoViewIfNeeded();
            await page.mouse.move(0, 0);
            const before = await visual(control);
            assert.ok(before.box.width < before.available && before.box.height >= 44, name);
            assert.ok(before.padding >= 10 && before.radius >= 4);
            await control.hover();
            const hover = await visual(control);
            assert.deepEqual(hover.box, before.box);
            assert.notEqual(hover.surface, before.surface);
            assert.equal(hover.shadow, 'none');
            await page.mouse.down();
            assert.notEqual((await visual(control)).surface, hover.surface);
            await page.mouse.up();
            await expect(control).toHaveAttribute('aria-expanded', 'true');
            const expanded = await visual(control);
            assert.deepEqual(expanded.box, before.box);
            assert.notEqual(expanded.surface, hover.surface);
            assert.notEqual(expanded.indicator, before.indicator);
            await page.keyboard.press('Tab');
            await page.keyboard.press('Shift+Tab');
            await expect(control).toBeFocused();
            assert.equal((await visual(control)).outline, 'solid');
            await page.keyboard.press('Space');
            await expect(control).toHaveAttribute('aria-expanded', 'false');
            await page.keyboard.press('Enter');
            await expect(control).toHaveAttribute('aria-expanded', 'true');
            await page.keyboard.press('Enter');
            await expect(control).toHaveAttribute('aria-expanded', 'false');
          }
        } finally {
          await page.close();
        }
      }

      const motion = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      try {
        await motion.goto(origin + '?id=fixture-a');
        const conversation = motion.getByRole('region', { name: 'Ficha da oportunidade' });
        for (const name of disclosures.slice(0, -1)) {
          if (name === 'Encerrar como perdida') {
            await motion.goto(origin + '?id=fixture-a');
            await conversation.getByRole('button', { name: 'Gerir oportunidade' }).click();
          }
          const control = conversation.getByRole('button', { name, exact: true });
          assert.deepEqual(
            await control.evaluate(async (button) => {
              const body = document.getElementById(button.getAttribute('aria-controls'));
              const height = () => body.getBoundingClientRect().height;
              const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
              const closed = height();
              button.click();
              await Promise.resolve();
              const interactive = !body.inert;
              await wait(95);
              const opening = height();
              await wait(250);
              const open = height();
              button.click();
              await Promise.resolve();
              const inert = body.inert;
              await wait(90);
              const closing = height();
              button.click();
              await wait(55);
              button.click();
              await wait(300);
              return {
                closed,
                interactive,
                inert,
                expands: opening > closed && opening < open,
                retracts: closing > closed && closing < open,
                final: height(),
              };
            }),
            { closed: 0, interactive: true, inert: true, expands: true, retracts: true, final: 0 },
            name,
          );
        }
        await conversation.getByRole('link', { name: 'Responder', exact: true }).click();
        await expect(conversation.locator('#corpo-ev-01 textarea')).toBeFocused();
        await motion.evaluate(() =>
          window.dispatchEvent(
            new CustomEvent('fixture-opportunity-select', { detail: 'fixture-b' }),
          ),
        );
        await expect(
          conversation.getByRole('heading', { name: 'Rui de Teste', exact: true }),
        ).toBeVisible();
        await expect(conversation.locator('.composer')).toHaveCount(0);
      } finally {
        await motion.close();
      }

      for (const [width, height, theme] of [
        [1440, 1000, 'escuro'],
        [1280, 570, 'claro'],
        [390, 844, 'claro'],
        [320, 720, 'escuro'],
      ]) {
        const mobile = width < 768;
        const page = await browser.newPage({
          viewport: { width, height },
          reducedMotion: 'reduce',
          ...(mobile && { hasTouch: true, isMobile: true }),
        });
        const noPageOverflow = async () =>
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
        try {
          await page.goto(origin + '?id=fixture-thread&tema=' + theme);
          const journey = page.getByRole('region', { name: 'Percurso comercial' });
          const heading = page.locator('.conversation .dialogue > header');
          await expect(journey).toBeVisible();
          assert.ok(
            await journey.evaluate((node) => {
              const dialogue = document
                .querySelector('.conversation .dialogue')
                .getBoundingClientRect();
              const rail = node.getBoundingClientRect();
              return rail.left >= dialogue.right || rail.top >= dialogue.bottom;
            }),
          );
          await noPageOverflow();
          if (detailCaptures && width === 1440) {
            await page.screenshot({
              path: path.join(detailCaptures, 'oportunidade-detalhe-desktop.png'),
              fullPage: true,
            });
          }
          if (detailCaptures && width === 390)
            await page.locator('.conversation').screenshot({
              path: path.join(detailCaptures, 'oportunidade-detalhe-movel.png'),
            });
          const createTask = heading.getByRole('button', { name: 'Criar tarefa' });
          await createTask.focus();
          await page.keyboard.press('Enter');
          await expect(
            page.getByRole('dialog', { name: 'Criar tarefa' }).locator('[name=title]'),
          ).toBeFocused();
          await page.keyboard.press('Escape');
          await expect(createTask).toBeFocused();
          await expect(heading.getByRole('link', { name: 'Registar contacto' })).toHaveCount(0);
          await expect(
            page.locator('.conversation').getByRole('link', { name: 'Atividade' }),
          ).toHaveCount(0);
          await noPageOverflow();
          await page.goto(origin + '?id=fixture-thread&etapas-longas&tema=' + theme);
          await expect(
            journey.getByRole('heading', {
              name: 'Agendamento da visita e esclarecimentos sobre financiamento',
            }),
          ).toBeVisible();
          const reveal = journey.getByRole('button', { name: 'Ver percurso' });
          await expect(reveal).toHaveAttribute('aria-expanded', 'false');
          await reveal.focus();
          await page.keyboard.press('Space');
          const rail = journey.getByRole('group', { name: 'Etapas comerciais' });
          const current = rail.locator('[aria-current=step]');
          await expect(current).toContainText(
            'Agendamento da visita e esclarecimentos sobre financiamento',
          );
          assert.ok(
            await rail.evaluate((node) => {
              const active = node.querySelector('[aria-current=step]').getBoundingClientRect();
              const bounds = node.getBoundingClientRect();
              return (
                active.right <= bounds.right + 1 &&
                active.left >= bounds.left - 1 &&
                [...node.querySelectorAll('li button > span:nth-child(2)')].every(
                  (label) => label.scrollWidth <= label.clientWidth + 1,
                )
              );
            }),
          );
          await page.keyboard.press('Enter');
          await expect(journey.getByRole('button', { name: 'Ver percurso' })).toBeFocused();
          await expect(rail).toHaveCount(0);
          await noPageOverflow();

          await page.goto(
            origin + '?id=fixture-thread&desenlace=ganha&filtro=encerradas&tema=' + theme,
          );
          if (await journey.getByRole('button', { name: 'Ver percurso' }).isVisible())
            await journey.getByRole('button', { name: 'Ver percurso' }).click();
          await expect(journey.getByRole('listitem').last()).toContainText('Venda registada');
          await expect(
            page.locator('.case-file').getByRole('link', { name: 'Ver registo de venda' }),
          ).toBeVisible();
          await noPageOverflow();
          if (detailCaptures && width === 1280)
            await page.screenshot({
              path: path.join(detailCaptures, 'oportunidade-detalhe-venda-janela-baixa.png'),
            });
        } finally {
          await page.close();
        }
      }

      for (const width of [1440, 390]) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
          ...(width === 390 && { hasTouch: true, isMobile: true }),
        });
        try {
          await page.goto(origin + '?id=fixture-b' + (width === 390 ? '&tema=claro' : ''));
          const journey = page.getByRole('region', { name: 'Percurso comercial' });
          if (await journey.getByRole('button', { name: 'Ver percurso' }).isVisible())
            await journey.getByRole('button', { name: 'Ver percurso' }).click();
          const stage = journey.getByRole('button', { name: /Em contacto/ });
          const hit = await stage.boundingBox();
          assert.ok(hit.width >= 44 && hit.height >= 44);
          assert.ok((await stage.locator('.marker').boundingBox()).width >= 32);
          await stage.focus();
          await page.keyboard.press('Enter');
          await expect(journey.locator('#opportunity-stage-detail')).toContainText(
            'não regista passagem',
          );
          await expect(journey.getByRole('heading')).toHaveText('Proposta / visita');
          assert.equal(await page.evaluate(() => window.saved?.action), undefined);
          await page.keyboard.press('Escape');
          await expect(stage).toHaveAttribute('aria-expanded', 'false');
          await expect(
            journey.getByRole('listitem').filter({ hasText: 'Em contacto' }),
          ).toContainText('Sem passagem registada');
          await expect(
            journey.getByRole('listitem').filter({ hasText: 'Proposta / visita' }),
          ).toHaveAttribute('aria-current', 'step');
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          if (journeyCaptures)
            await page.locator('.conversation').screenshot({
              path: path.join(
                journeyCaptures,
                width === 390
                  ? 'oportunidade-percurso-movel.png'
                  : 'oportunidade-percurso-desktop.png',
              ),
            });
          for (const [result, label] of [
            ['ganha', 'Venda registada'],
            ['anulada', 'Venda anulada'],
            ['removida', 'Venda removida'],
            ['perdida', 'Perdida'],
          ]) {
            await page.goto(origin + '?id=fixture-b&desenlace=' + result);
            if (await journey.getByRole('button', { name: 'Ver percurso' }).isVisible())
              await journey.getByRole('button', { name: 'Ver percurso' }).click();
            await expect(journey.getByRole('listitem').last()).toContainText(label);
            await expect(journey.getByRole('listitem').last()).toHaveAttribute(
              'aria-current',
              'step',
            );
            await expect(
              journey.getByRole('button', { name: /Última etapa atingida/ }),
            ).toHaveCount(1);
            if (['ganha', 'anulada'].includes(result))
              await expect(
                page.getByRole('link', { name: 'Ver registo de venda' }),
              ).toHaveAttribute('href', '/crm/vendas/venda-fixture');
            if (journeyCaptures && result === 'ganha' && width === 1440)
              await page.locator('.conversation').screenshot({
                path: path.join(journeyCaptures, 'oportunidade-venda-registada.png'),
              });
          }
          await page.goto(origin + '?id=fixture-a');
          await page.getByRole('link', { name: 'Registar venda' }).click();
          await expect(page).toHaveURL(/vender\?oportunidade=fixture-a/);
          const picker = page.getByRole('combobox', { name: 'Pedido associado' });
          await expect(picker.locator('option')).toHaveCount(3);
          await expect(picker).toHaveValue('fixture-a');
          await page.getByRole('button', { name: 'Registar venda', exact: true }).click();
          await expect(page).toHaveURL(/\/vendas\/venda-fixture$/);
          assert.equal(
            await page.evaluate(
              () => JSON.parse(sessionStorage.getItem('venda-fixture')).opportunityId,
            ),
            'fixture-a',
          );

          const saleOrigin = server.resolvedUrls.local[0] + 'crm/viaturas/car-01/vender';
          await page.goto(saleOrigin);
          await page.getByRole('button', { name: /Cliente Sem Pedido/ }).click();
          await expect(picker).toHaveCount(0);
          await page.getByRole('button', { name: 'Trocar', exact: true }).click();
          await page.getByRole('button', { name: /Cliente Pesquisa Indisponível/ }).click();
          await expect(page.getByText('Não foi possível consultar os pedidos.')).toBeVisible();
          await page.getByRole('button', { name: 'Trocar', exact: true }).click();
          await page.getByRole('button', { name: /Inês Fictícia/ }).click();
          await expect(picker.locator('option')).toHaveCount(3);
          await expect(picker).toHaveValue('');
          await picker.selectOption('fixture-alternativa');
          if (journeyCaptures && width === 1440)
            await picker.locator('xpath=ancestor::section[1]').screenshot({
              path: path.join(journeyCaptures, 'venda-associar-oportunidade.png'),
            });
          await page.evaluate(() => (window.failFixtureSale = true));
          await page.getByRole('button', { name: 'Registar venda', exact: true }).click();
          await expect(picker).toHaveAttribute('aria-invalid', 'true');
          await expect(page.locator('[name=salePrice]')).toHaveValue(/^15[\u00A0\u202F ]?000$/);
          await picker.selectOption('fixture-a');
          await page.getByRole('button', { name: 'Registar venda', exact: true }).click();
          await expect(page).toHaveURL(/\/vendas\/venda-fixture$/);
          assert.equal(
            await page.evaluate(
              () => JSON.parse(sessionStorage.getItem('venda-fixture')).opportunityId,
            ),
            'fixture-a',
          );
        } finally {
          await page.close();
        }
      }

      for (const width of [1440, 390]) {
        const mobile = width === 390;
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
          ...(mobile && { hasTouch: true, isMobile: true }),
        });
        try {
          await page.goto(origin + '?id=fixture-thread' + (mobile ? '&tema=claro' : ''));
          const history = page.locator('.history');
          const headers = history.locator('.message-toggle');
          await expect(headers).toHaveCount(3);
          const showHeaders = page.locator('#corpo-visita-confirmada .metadata');
          await expect(showHeaders).toHaveAttribute('aria-expanded', 'false');
          await showHeaders.focus();
          await page.keyboard.press('Space');
          await expect(showHeaders).toHaveAttribute('aria-expanded', 'true');
          await expect(page.locator('#corpo-visita-confirmada .envelope')).toContainText(
            'Para Equipa do stand',
          );
          await history
            .getByRole('link', { name: /Em resposta a Alice Almeida.*Visita no sábado/ })
            .click();
          await expect(page.locator('#email-visita-hora')).toBeFocused();
          assert.deepEqual(await headers.evaluateAll((nodes) => nodes.map((el) => el.id)), [
            'email-visita',
            'email-docs',
            'email-visita-hora',
            'email-retoma',
            'email-docs-resposta',
            'email-visita-confirmada',
          ]);
          await expect(page.locator('#corpo-visita-hora .letter > .envelope')).toContainText(
            'Para Inês Fictícia',
          );
          await expect(page.locator('#corpo-visita-hora .letter > .envelope')).toContainText(
            'Entregue ao servidor destinatário',
          );
          await page.locator('#email-retoma').click();
          await expect(page.locator('#corpo-retoma .reference')).toHaveAttribute(
            'href',
            /mensagem=visita#/,
          );
          await expect(page.locator('#corpo-visita-hora .reference')).toHaveAttribute(
            'href',
            /mensagem=visita#/,
          );
          await expect(
            page.locator('#corpo-visita-hora').getByText('Horário anterior.txt'),
          ).toBeVisible();
          await expect(
            page.locator('#corpo-visita-hora').getByText(/Podemos recebê-la/),
          ).toBeVisible();
          if (threadCaptures)
            await history.screenshot({
              path: path.join(
                threadCaptures,
                mobile ? 'oportunidades-ramos-movel.png' : 'oportunidades-ramos-desktop.png',
              ),
            });
          const original = page.locator('#email-visita');
          await original.focus();
          await page.keyboard.press('Space');
          await expect(page.locator('#corpo-visita')).toBeVisible();
          await page
            .locator('#corpo-visita')
            .getByRole('button', { name: 'Responder a esta mensagem' })
            .click();
          await expect(page.locator('.compose-recipient')).toContainText(
            'Em resposta a Inês Fictícia · Visita para ver o BMW',
          );
          await expect(page.getByLabel('Mensagem', { exact: true })).toBeFocused();
          await expect(page.getByLabel('Assunto', { exact: true })).toHaveValue(
            'Re: Visita para ver o BMW',
          );
          await expect(history.locator('input[type=file]')).toHaveCount(0);
          await expect(history.getByRole('button', { name: /Anexar/ })).toHaveCount(0);
          await expect(history.locator('.composer')).not.toContainText(/anexo|ficheiros|2 MB/i);
          await page
            .getByLabel('Mensagem', { exact: true })
            .fill('Podemos confirmar a visita para sábado.');
          const targetDraft = await history.locator('.composer [name=draftId]').inputValue();
          await expect(page.locator('#corpo-visita .composer')).toBeVisible();
          await history.getByRole('button', { name: 'Fechar resposta' }).click();
          await expect(page.locator('#reply-visita')).toBeFocused();
          await page.locator('#reply-retoma').click();
          await expect(page.getByLabel('Mensagem', { exact: true })).toHaveValue('');
          await page.locator('#reply-visita').click();
          await expect(page.getByLabel('Mensagem', { exact: true })).toHaveValue(
            'Podemos confirmar a visita para sábado.',
          );
          await expect(history.locator('.composer [name=draftId]')).toHaveValue(targetDraft);
          if (!mobile && threadCaptures)
            await history
              .locator('article')
              .filter({ has: page.locator('.composer') })
              .screenshot({
                path: path.join(threadCaptures, 'oportunidades-resposta-texto.png'),
              });
          await history.getByRole('button', { name: 'Enviar email' }).click();
          assert.equal(await page.evaluate(() => window.saved.replyToEventId), 'visita');
          assert.equal(
            await page.evaluate(() => Object.hasOwn(window.saved, 'attachments')),
            false,
          );
          await expect(history.getByText('Aceite pelo Resend.', { exact: true })).toBeVisible();
          await expect(page.locator('#email-' + targetDraft)).toHaveAttribute(
            'aria-expanded',
            'true',
          );
          await expect(page.locator('#email-' + targetDraft)).toBeFocused();
          await page.locator('#corpo-' + targetDraft + ' .metadata').click();
          await expect(
            page
              .locator('#corpo-' + targetDraft)
              .getByRole('link', { name: /Em resposta a Inês Fictícia/ }),
          ).toBeVisible();
          await expect(
            page
              .locator('#corpo-' + targetDraft)
              .getByText('Podemos confirmar a visita para sábado.'),
          ).toBeVisible();
          await expect(history.getByRole('link', { name: 'Atividade' })).toHaveCount(0);
          await page.goto(origin + '?id=fixture-thread&longo');
          await expect(history.getByText(/Última linha\.$/)).toHaveCount(0);
          await history.getByRole('button', { name: 'Ler mensagem completa' }).click();
          await expect(history.getByText(/Última linha\.$/)).toBeVisible();
          assert.equal(await history.locator('#corpo-visita-confirmada img').count(), 0);
          await history.getByRole('button', { name: 'Reduzir mensagem' }).click();
          await expect(history.getByText(/Última linha\.$/)).toHaveCount(0);
          await page.goto(origin + '?id=fixture-thread&parcial');
          await expect(headers).toHaveCount(3);
          await page.locator('#email-visita-hora').click();
          await page.locator('#corpo-visita-hora .metadata').click();
          await page
            .locator('#corpo-visita-hora')
            .getByRole('link', { name: /Em resposta a Inês Fictícia/ })
            .click();
          await expect(page).toHaveURL(/mensagem=visita/);
          await expect(page.locator('#email-visita')).toBeFocused();
          await expect(page.locator('#corpo-visita')).toBeVisible();
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
        } finally {
          await page.close();
        }
      }

      for (const [width, height] of [
        [1440, 900],
        [1600, 960],
        [1920, 1100],
        [1280, 520],
        [390, 720],
      ]) {
        const mobile = width < 768;
        const page = await browser.newPage({
          viewport: { width, height },
          reducedMotion: mobile ? 'reduce' : 'no-preference',
          ...(mobile && { hasTouch: true, isMobile: true }),
        });
        try {
          await page.goto(origin + '?cheia');
          const pane = page.locator('.queue-scroll');
          await expect(pane.getByRole('listitem')).toHaveCount(25);
          const metrics = () =>
            pane.evaluate((node) => ({
              scrollHeight: node.scrollHeight,
              height: node.clientHeight,
              top: node.scrollTop,
              overflow: getComputedStyle(node).overflowY,
            }));
          const initial = await metrics();
          if (mobile) {
            assert.equal(initial.overflow, 'visible');
            assert.equal(initial.height, initial.scrollHeight);
            await pane.getByRole('link', { name: /Pedido fictício 25/ }).scrollIntoViewIfNeeded();
            assert.ok((await page.evaluate(() => window.scrollY)) > 0);
            assert.equal((await metrics()).top, 0);
            await page.goto(origin + '?id=fixture-a');
            for (const name of disclosures.slice(0, -1)) {
              if (name === 'Encerrar como perdida') {
                await page.goto(origin + '?id=fixture-a');
                await page.getByRole('button', { name: 'Gerir oportunidade' }).tap();
              }
              const control = page.getByRole('button', { name, exact: true });
              const resting = () =>
                control.evaluate((node) => {
                  const css = getComputedStyle(node);
                  return [css.backgroundColor, css.boxShadow, css.transitionDuration];
                });
              const before = await resting();
              await control.tap();
              await expect(control).toHaveAttribute('aria-expanded', 'true');
              assert.ok(
                await control.evaluate((node) => {
                  const panel = node.nextElementSibling;
                  return (
                    getComputedStyle(panel).transitionProperty === 'none' &&
                    !panel.inert &&
                    panel.clientHeight > 0
                  );
                }),
              );
              await control.tap();
              await expect(control).toHaveAttribute('aria-expanded', 'false');
              await control.evaluate(
                () =>
                  new Promise((resolve) =>
                    requestAnimationFrame(() => requestAnimationFrame(resolve)),
                  ),
              );
              assert.deepEqual(await resting(), before, name);
            }
          } else {
            // Both the preview and an opened record have a dedicated rail. The
            // keyboard should scroll that rail without losing the reading pane.
            assert.equal(initial.overflow, 'auto');
            assert.ok(initial.scrollHeight > height && initial.scrollHeight > initial.height);
            assert.ok(initial.height >= 210 && initial.height <= height - 200);
            await pane.getByRole('link', { name: /Inês Fictícia/ }).focus();
            const positions = () =>
              page.evaluate(() => [window.scrollY, document.querySelector('.reader')?.scrollTop]);
            const beforeScroll = await positions();
            await page.keyboard.press('PageDown');
            await expect.poll(async () => (await metrics()).top).toBeGreaterThan(0);
            assert.deepEqual(await positions(), beforeScroll);
            await page.keyboard.press('Home');
            await expect.poll(async () => (await metrics()).top).toBe(0);
            await expect(
              page.getByRole('navigation', { name: 'Filtrar oportunidades' }),
            ).toBeInViewport();
            const total = page.locator('.queue .collection-title .amount');
            await expect(total).toBeInViewport();
            await expect(total).toHaveText('25');
            if (height === 900) {
              await page.goto(origin + '?cheia&paginada');
              const pagination = page.getByRole('navigation', { name: 'Páginas de oportunidades' });
              await expect(pagination.getByText('Página 1 de 2')).toBeVisible();
              await expect(
                pagination.getByRole('link', { name: 'Página seguinte' }),
              ).toHaveAttribute('href', '/crm/oportunidades?filtro=abertas&pagina=2');
              assert.equal(
                await pane.evaluate((node) =>
                  node.contains(node.parentElement.querySelector('.pagination')),
                ),
                false,
              );
            }
            await page.goto(origin + '?cheia&id=fixture-24');
            await expect(
              page.getByRole('heading', { name: 'Pedido fictício 24', exact: true }),
            ).toBeVisible();
            const selected = pane.getByRole('link', { name: /Pedido fictício 24/ });
            await expect(selected).toBeInViewport();
            const railMetrics = await metrics();
            assert.equal(railMetrics.overflow, 'auto');
            assert.ok(railMetrics.height >= 210 && railMetrics.height <= height - 200);
            assert.ok(railMetrics.top > 0);
            await expect(selected).toHaveAttribute('aria-current', 'page');
            assert.ok(
              await selected.evaluate(
                (node) => parseFloat(getComputedStyle(node).transitionDuration) > 0,
              ),
            );
            if (captures && height === 520)
              await page.screenshot({
                path: path.join(captures, 'oportunidades-trabalho-janela-baixa.png'),
              });
          }
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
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
