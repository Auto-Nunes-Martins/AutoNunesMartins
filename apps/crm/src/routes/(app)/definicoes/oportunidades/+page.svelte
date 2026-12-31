<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { flip } from 'svelte/animate';
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion } from 'svelte/motion';
  import { ArrowDown, ArrowUp, ArrowUpRight, Check, Plus, Trash2 } from 'lucide-svelte';
  import type { OpportunityRouting } from '@anm/types';
  import Button from '$lib/components/common/Button.svelte';
  import { enhance } from '$lib/auth/enhance';
  import { crmPath } from '$lib/paths';
  import { formFeedback, markFormSaved, refreshFormFeedback } from '$lib/forms/formFeedback';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  const modes = [
    { id: 'manual', label: 'Manual' },
    { id: 'fixed', label: 'Vendedor fixo' },
    { id: 'rotation', label: 'Rodízio' }
  ] as const;
  const motion = $derived({duration: prefersReducedMotion.current ? 0 : 185, easing: cubicOut});
  function draftFor(settings: OpportunityRouting) {
    const ids = settings.users.map(user => user.id);
    const included = settings.sellers.filter(id => ids.includes(id));
    const fixedSeller = settings.mode === 'fixed' ? included[0] ?? '' : '';
    return {
      mode:settings.mode,
      fixedSeller,
      fixedPaused:!!fixedSeller && settings.paused.includes(fixedSeller),
      stages:settings.stages.map(stage => ({...stage, key:stage.id})),
      sellers:[...included,...ids.filter(id => !included.includes(id))],
      enabled:included,
      paused:[...settings.paused]
    };
  }
  let sequence = 0;
  let editor: HTMLFormElement;
  let saving = $state(false);
  let dirty = $state(false);
  let conflict = $state(false);
  let error = $state('');
  let changed = $state(false);
  // Keep the revision paired with the draft, even if a background reload returns newer settings.
  let baseline = $state.raw(untrack(() => data.settings));
  let draft = $state(untrack(() => draftFor(baseline)));
  const users = $derived(new Map(baseline.users.map(user => [user.id,user])));
  const active = $derived(draft.enabled.filter(id => !draft.paused.includes(id)));
  const stale = $derived(baseline.revision !== data.settings.revision);
  const issue = $derived(error || (!changed && form && 'error' in form ? form.error : ''));
  const saved = $derived(!changed && !issue && form && 'saved' in form);

  async function restore() {
    baseline = data.settings;
    draft = draftFor(baseline);
    error = '';
    conflict = false;
    changed = true;
    await tick();
    markFormSaved(editor);
    editor.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.focus();
  }

  async function edited() {
    error = '';
    conflict = false;
    changed = true;
    await tick();
    if (editor) refreshFormFeedback(editor);
  }
  async function move(items: Array<string | (typeof draft.stages)[number]>, index:number, step:number, button:HTMLButtonElement) {
    const to = index + step;
    if (to < 0 || to >= items.length || saving) return;
    const row = button.closest('li');
    const focused = document.activeElement === button;
    const keyboard = button.matches(':focus-visible');
    items.splice(to, 0, ...items.splice(index,1));
    await edited();
    if (focused && row && (!row.contains(document.activeElement) || button.disabled)) {
      (button.disabled ? row.querySelector<HTMLButtonElement>('button:not(:disabled)') : button)?.focus({preventScroll:true});
    }
    if (keyboard) row?.scrollIntoView({block:'nearest'});
  }
  async function addStage() {
    if (draft.stages.length >= 20 || saving) return;
    draft.stages.push({id:'',name:'',key:'new-'+ ++sequence});
    await edited();
    editor.querySelector<HTMLInputElement>('.stages li:last-child input[name="stageName"]')?.focus();
  }
  async function removeStage(index:number) {
    if (draft.stages.length <= 1 || saving) return;
    draft.stages.splice(index,1);
    await edited();
    editor.querySelectorAll<HTMLInputElement>('input[name="stageName"]')[Math.min(index,draft.stages.length-1)]?.focus({preventScroll:true});
  }
  function validate() {
    if (draft.mode === 'rotation' && !draft.enabled.length) {
      error = 'Selecione pelo menos um vendedor para o rodízio.';
      editor.querySelector<HTMLInputElement>('input[name="sellers"]')?.focus();
      return false;
    }
    const seen = new Set<string>();
    for(const [index,stage] of draft.stages.entries()) {
      const name = stage.name.trim().toLocaleLowerCase('pt-PT');
      if(!name || seen.has(name)) {
        error = !name ? 'Indique o nome da etapa '+(index+1)+'.' : 'A etapa '+(index+1)+' tem um nome repetido. Escolha um nome diferente.';
        editor.querySelectorAll<HTMLInputElement>('input[name="stageName"]')[index]?.focus();
        return false;
      }
      seen.add(name);
    }
    return true;
  }
</script>

<svelte:head><title>Definições de oportunidades · Auto Nunes Martins</title></svelte:head>

{#snippet arrows(label:string, items:string[] | typeof draft.stages, index:number)}
  <button type="button" aria-label={'Subir '+label} disabled={index===0} onclick={e=>move(items,index,-1,e.currentTarget)}><ArrowUp size={16} aria-hidden="true"/></button>
  <button type="button" aria-label={'Descer '+label} disabled={index===items.length-1} onclick={e=>move(items,index,1,e.currentTarget)}><ArrowDown size={16} aria-hidden="true"/></button>
{/snippet}

<form class="routing" aria-label="Definições de oportunidades" method="POST" bind:this={editor}
  use:formFeedback={{onstatechange:state => dirty=state.dirty}}
  oninput={edited}
  aria-busy={saving}
  use:enhance={({cancel,formData}) => {
    if (saving || !dirty || !validate()) {cancel();return}
    const current = new FormData(editor);
    if(JSON.stringify([...formData])!==JSON.stringify([...current])){cancel();error='As opções mudaram. Reveja-as antes de guardar.';return}
    saving = true;
    changed = true;
    error = '';
    conflict = false;
    return async ({result,update})=>{
      try {
        if(result.type==='error') {
          error='Não foi possível confirmar a gravação. Verifique a ligação e tente novamente.';
          return;
        }
        await update({reset:false});
        if(result.type==='success') {
          baseline=data.settings;
          draft=draftFor(baseline);
        }
        if(result.type==='failure' && result.status===409) conflict=true;
        changed=false;
      } finally {
        saving=false;
        await tick();
        if (result.type==='success' && editor) markFormSaved(editor);
      }
    };
  }}
>
  <input type="hidden" name="revision" value={baseline.revision} />
  <fieldset class="configuration" data-save-lock disabled={saving}>
    <section aria-labelledby="allocation">
      <h2 id="allocation">Atribuição de novos pedidos</h2>
      <div class="surface assign">
        <fieldset class="modes" style:--position={modes.findIndex(option => option.id === draft.mode)}>
          <legend class="sr-only">Modo de atribuição</legend>
          {#each modes as option (option.id)}
            <label>
              <input type="radio" name="mode" class="sr-only" value={option.id} bind:group={draft.mode} />
              {option.label}
            </label>
          {/each}
        </fieldset>
        <div class="mode-detail" class:expanded={draft.mode==='manual'} inert={draft.mode !== 'manual'}>
          <div><p>Os novos pedidos ficam sem responsável até alguém os assumir ou atribuir.</p></div>
        </div>
        <div class="mode-detail" class:expanded={draft.mode==='fixed'} inert={draft.mode !== 'fixed'}>
          <fieldset disabled={draft.mode!=='fixed'}>
            <div class="fixed">
              <label for="seller">Vendedor</label>
              <select id="seller" name="fixedSeller" required bind:value={draft.fixedSeller} onchange={()=>draft.fixedPaused=false}>
                <option value="">Escolher vendedor</option>
                {#each baseline.users as user (user.id)}<option value={user.id}>{user.name}</option>{/each}
              </select>
              <label class="pause">
                <input type="checkbox" name="paused" value={draft.fixedSeller} bind:checked={draft.fixedPaused} disabled={!draft.fixedSeller}/>
                <span aria-hidden="true"></span>Pausar atribuição automática
              </label>
              <p>{!baseline.users.length ? 'Não há vendedores disponíveis.' : draft.fixedPaused ? 'Os novos pedidos ficam sem responsável até a atribuição ser retomada.' : 'Os novos pedidos são atribuídos ao vendedor escolhido.'}</p>
            </div>
          </fieldset>
        </div>
        <div class="mode-detail" class:expanded={draft.mode==='rotation'} inert={draft.mode !== 'rotation'}>
          <fieldset disabled={draft.mode !== 'rotation'}>
            <p id="rotation-info">Defina a ordem. O rodízio salta os vendedores em pausa.</p>
            <ol>
              {#each draft.sellers as id, i (id)}
                {@const seller = users.get(id)?.name ?? ''}
                <li class="seller" animate:flip={motion}>
                  <input type="hidden" name="sellerOrder" value={id} />
                  <label class="include">
                    <input type="checkbox" name="sellers" value={id} bind:group={draft.enabled} aria-describedby="rotation-info"/>
                    <span>{seller}</span>
                  </label>
                  <label class="pause">
                    <input type="checkbox" name="paused" value={id} bind:group={draft.paused} disabled={!draft.enabled.includes(id)} aria-label={'Em pausa · '+seller} />
                    <span aria-hidden="true"></span>Em pausa
                  </label>
                  <div class="row-buttons">{@render arrows(seller,draft.sellers,i)}</div>
                </li>
              {:else}<li class="no-sellers">Não há vendedores disponíveis.</li>{/each}
            </ol>
            <p class="rotation-status" class:warning={!active.length} aria-live="polite">
              {#if !draft.enabled.length}Selecione pelo menos um vendedor.
              {:else if !active.length}Todos em pausa. Os novos pedidos ficam sem responsável.
              {:else}{active.length === 1 ? '1 vendedor a receber pedidos' : active.length+' vendedores a receber pedidos'}{/if}
            </p>
          </fieldset>
        </div>
        <p class="existing">As oportunidades já atribuídas mantêm o responsável.</p>
      </div>
    </section>
    <section aria-labelledby="stages">
      <h2 id="stages">Etapas comerciais</h2>
      <div class="surface stages">
        <p>A primeira etapa recebe os novos pedidos.</p>
        <ol>
          {#each draft.stages as stage,i (stage.key)}
            <li class="stage" animate:flip={motion}>
              <input type="hidden" name="stageId" value={stage.id} />
              <span class="index" aria-hidden="true">{i+1}</span>
              <label>
                <span class="sr-only">Nome da etapa {i+1}</span>
                <input name="stageName" bind:value={stage.name} required maxlength="60" placeholder="Nome da etapa" />
              </label>
              <div class="row-buttons">
                {@render arrows('etapa '+(i+1),draft.stages,i)}
                <button class="remove" type="button" aria-label={'Remover etapa '+(i+1)} disabled={draft.stages.length===1} onclick={()=>removeStage(i)}><Trash2 size={16} aria-hidden="true"/></button>
              </div>
            </li>
          {/each}
        </ol>
        <button type="button" class="add" disabled={draft.stages.length>=20} onclick={addStage}><Plus size={16} aria-hidden="true" />Adicionar etapa</button>
      </div>
    </section>
  </fieldset>
  <section class="mail" aria-labelledby="commercial-email">
    <div class="mail-source">
      <h2 id="commercial-email">Email comercial</h2>
      {#if data.email.standMailbox}<p>{data.email.standMailbox}</p>{/if}
      {#if data.email.inbox}
        <p>As novas conversas do Resend Inboxes entram em <a href={crmPath('/oportunidades?caixa=entrada')}>Por associar</a>. As respostas conhecidas ficam no pedido.</p>
      {:else}
        <p>Para receber emails diretos, ligue uma caixa comercial do Resend Inboxes na configuração do servidor.</p>
      {/if}
    </div>
    <dl>
      <div><dt>Envio pelo CRM</dt><dd class:ready={data.email.outgoing}>{data.email.outgoing ? 'Configurado' : 'Por configurar'}</dd></div>
      <div><dt>Receção de respostas</dt><dd class:ready={data.email.inboundConfigured}>{data.email.inboundConfigured ? 'Credenciais configuradas' : 'Por configurar'}</dd></div>
    </dl>
  </section>
  <div class="save" class:pinned={dirty || !!issue} class:has-issue={!!issue || stale}>
    <div class="feedback">
      {#if issue}<p role="alert">{issue} {#if conflict && !stale}<a data-sveltekit-reload href={crmPath('/definicoes/oportunidades')}>Recarregar</a>{/if}</p>
      {:else if stale}<p role="alert">Há alterações mais recentes. Reponha os dados para as consultar.</p>
      {:else if saved && !dirty}<p role="status"><Check aria-hidden="true" size={16}/>Definições guardadas.</p>
      {:else if dirty}<p class="dirty">Alterações por guardar</p>
      {:else}<a href={crmPath('/oportunidades')}>Ver oportunidades <ArrowUpRight size={15} aria-hidden="true"/></a>{/if}
    </div>
    <div class="actions">
      {#if dirty || stale}
        <button class="cancel" type="button" disabled={saving} onclick={restore}>{stale ? 'Repor dados' : 'Cancelar'}</button>
      {/if}
      <Button type="submit" class="save-routing" loading={saving} disabled={!dirty || stale}>Guardar definições</Button>
    </div>
  </div>
</form>

<style>
  .routing {
    --pad:clamp(16px,2.1cqi,26px);
    display:grid;
    gap:22px;
    min-width:0;
  }
  fieldset,ol,li,section,.stage label, .include span, .mail div, .feedback {min-width:0}
  fieldset {border:0; margin:0;padding:0}
  .configuration {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
  h2{font:750 22px/1.2 var(--font-display);letter-spacing:-.018em}
  p,dt,.dirty {font:450 13px/1.5 var(--font-sans);color:var(--color-text-muted);overflow-wrap:anywhere}
  .surface{margin-top:12px;padding:20px var(--pad);background:var(--color-bg-1);border-radius:var(--radius-card)}
  .modes {
    position:relative;
    isolation:isolate;
    display:grid;
    grid-template-columns:repeat(3,minmax(0,1fr));
    background:var(--color-bg-0);
    border-radius:var(--radius-btn);
    padding:3px;
  }
  .modes::before {
    content:'';
    position:absolute;
    inset:3px auto 3px 3px;
    width:calc((100% - 6px)/3);
    transform:translateX(calc(var(--position)*100%));
    transition:transform 205ms var(--ease-brand);
    background:var(--color-bg-3);
    border-radius:calc(var(--radius-btn) - 2px);
    box-shadow:inset 0 0 0 1px var(--color-border);
    z-index:-1;
  }
  .modes label {
    display:flex;
    align-items:center;
    justify-content:center;
    min-height:38px;
    font:600 13px/1.2 var(--font-sans);
    text-align:center;
    color:var(--color-text-muted);
    border-radius:var(--radius-btn);
    transition:color .14s var(--ease-brand);
  }
  .modes label:has(:checked),.modes label:has(:focus-visible){color:var(--color-text)}
  .modes label:has(:focus-visible),.pause:has(:focus-visible) span {outline:2px solid var(--color-text);outline-offset:1px}
  label:not(:has(:disabled)),button:not(:disabled), select {cursor:pointer}
  .mode-detail {display:grid; grid-template-rows:0fr;visibility:hidden;transition:grid-template-rows 210ms var(--ease-brand),visibility 0s linear 210ms}
  .mode-detail.expanded {grid-template-rows:1fr;visibility:visible;transition-delay:0s}
  .mode-detail>* {min-height:0;overflow:hidden;padding-inline:5px;margin-inline:-5px}
  .mode-detail > * > p:first-child,.fixed {padding-top:16px}
  .fixed {display:grid;gap:8px;font-size:13px;font-weight:600}
  .fixed p {margin-top:-6px}
  select,.stage input {
    width:100%;
    font:500 14px/1.4 var(--font-sans);
    border:1px solid var(--color-border);
    border-radius:var(--radius-btn);
    color:var(--color-text);
    background-color:var(--color-bg-0);
    height:44px;
    padding-inline:12px;
  }
  select{padding-right:34px}
  .existing {padding-top:12px;margin-top:14px;border-top:1px solid var(--color-border)}
  ol {display:grid;margin-top:14px}
  .stage,.seller {display:grid; align-items:center;gap:8px;scroll-margin-block:150px}
  .seller {grid-template-columns: minmax(0,1fr) auto auto;gap:12px;padding-block:4px}
  .seller+.seller {border-top:1px solid var(--color-border)}
  .include,.pause {display:flex;align-items:center;font:550 14px/1.35 var(--font-sans);min-height:44px;gap:9px;overflow-wrap:anywhere}
  .include input {width:17px;height:17px;flex:none;accent-color:var(--color-red)}
  .include:has(input:not(:checked)) span {color:var(--color-text-muted)}
  .no-sellers,.rotation-status {font-size:13px;padding-block:10px 0}
  .rotation-status {font-weight:550;color:var(--color-text);min-height:30px}
  @container personal (max-width:435px){.rotation-status{min-height:50px}}
  .rotation-status.warning {color:var(--color-warning)}
  .pause {position:relative;font-size:12px;gap:7px;color:var(--color-text-muted);transition:color .14s ease}
  .pause input {position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:inherit}
  .pause span {position:relative;pointer-events:none;width:30px;height:18px;background:var(--color-bg-3);border:1px solid var(--color-border-strong);border-radius:99px;transition:background .16s ease}
  .pause span::before {content:'';position:absolute;inset:2px auto auto 2px;width:12px;height:12px;background:var(--color-text-muted);border-radius:50%;transition:transform .18s var(--ease-brand),background .18s ease}
  .pause:has(:checked:not(:disabled)){color:var(--color-text)}
  .pause :checked+span {background:var(--color-text);border-color:transparent}
  .pause :checked+span::before {background:var(--color-bg-0);transform:translateX(12px)}
  .pause:has(:disabled){opacity:.46}
  .stages ol {gap:10px}
  .stage {grid-template-columns:20px minmax(0,1fr) auto}
  .index {color:var(--color-text-muted);font:500 12px/1 var(--font-mono);text-align:left}
  .row-buttons,.actions,.feedback a,.add,.feedback p[role=status],.save,.mail {display:flex;align-items:center}
  .row-buttons button,.add,.cancel,.feedback a{
    display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;
    color:var(--color-text-muted);background:none;border:0;border-radius:var(--radius-btn);
    transition:color .15s ease,background .15s ease;
    font:600 13px/1.3 var(--font-sans);
  }
  .row-buttons button{width:38px}
  .row-buttons button:disabled,.add:disabled {opacity:.33}
  .add {margin-top:10px; margin-bottom:-5px;color:var(--color-text)}
  .mail {gap:20px;justify-content:space-between;flex-wrap:wrap}
  .mail-source {flex:1 1 270px;overflow-wrap:anywhere}
  .mail-source a {text-decoration:underline;text-underline-offset:3px}
  .mail h2 {font-size:19px}
  .mail p,.mail dd {margin-top:5px}
  dl {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;width:calc(50% - 9px);min-width:min(100%,345px)}
  dd {font:550 13px/1.4 var(--font-sans)}
  dd::before {content:'';display:inline-block;width:6px;height:6px;background:var(--color-text-muted);border-radius:50%;margin:0 7px 2px 0}
  dd.ready::before {background:var(--color-success)}
  .save {
    justify-content:space-between;
    padding-top:16px;gap:10px;align-items:center;border-top:1px solid var(--color-border)
  }
  .save.pinned {position:sticky;bottom:0;z-index:2;background:var(--color-bg-0);padding-block:14px;margin-bottom:-14px}
  .feedback p[role=status]{gap:6px;color:var(--color-success)}
  .feedback p[role=alert]{color:var(--color-danger)}
  .feedback p a{text-decoration:underline;text-underline-offset:3px;min-height:28px}
  .actions{gap:16px;flex:none}
  .actions .cancel{padding-inline:6px}
  .actions :global(.save-routing:disabled:not([aria-busy=true])){background:var(--color-bg-2);color:var(--color-text-muted);opacity:1}
  @media(hover:hover) {
    .modes label:hover, .pause:hover,.row-buttons button:enabled:hover,.add:enabled:hover,.cancel:hover,.feedback a:hover{color:var(--color-text)}
    .add:enabled:hover{text-decoration:underline;text-underline-offset:4px}
    .row-buttons button:enabled:hover{background:var(--color-bg-2)}
    .row-buttons button.remove:enabled:hover{color:var(--color-danger)}
  }
  @container personal (max-width:835px) {
    .configuration {grid-template-columns:minmax(0,1fr);gap:22px}
    .mail {align-items:start;gap:14px}
    dl {width:100%}
  }
  @media (max-width:767px){
    .save.pinned {bottom:calc(58px + env(safe-area-inset-bottom))}
  }
  @media (pointer:coarse){
    .row-buttons button {width:44px}
    .modes label {min-height:44px}
    .stage input,select{font-size:16px}
  }
  @container personal (max-width:520px) {
    .routing{gap:20px}
    h2 {font-size:20px}
    .surface{padding-block:16px}
    .modes label {font-size:12px;min-height:44px}
    .seller{gap:6px}
    .include {font-size:13px;gap:7px}
    .pause{gap:5px}
    .stage{grid-template-columns:16px minmax(0,1fr) auto;gap:4px}
    .row-buttons{margin-right:-6px}
    .save,.save.pinned {flex-wrap:wrap;gap:6px;padding-block:10px;}
    .save.pinned{margin-bottom:-10px}
    .dirty {display:none}
    .actions{gap:8px;flex:0 1 auto;margin-left:auto}
    .actions :global(.save-routing){padding-inline:14px}
    .feedback p[role='alert']{font-size:13px}
  }
  @container personal (max-width:355px) {
    .seller {grid-template-columns:minmax(0,1fr) auto;column-gap:4px;row-gap:0}
    .seller .pause {grid-column:1;grid-row:2}
    .seller .row-buttons{grid-column:2;grid-row:1/3}
    .modes label{padding-inline:0;letter-spacing:-.02em}
    .seller{padding-block:2px}
    .seller .pause {margin-block:-3px 0}
    .feedback a {font-size:12px;gap:2px}
    .actions :global(.save-routing) {padding-inline:10px;font-size:12px}
    .save {gap:4px}
    .stage {grid-template-columns:21px minmax(0,1fr);gap:0}
    .stage .row-buttons{grid-column:2;grid-row:2;justify-self:end}
    .stages ol {gap:8px}
    .stage+.stage{border-top:1px solid var(--color-border);padding-top:12px}
    .stages .add{margin-top:0}
    .actions{min-width:0}
    .actions :global(.save-routing){max-width:100%;height:auto;min-height:44px}
    dl {grid-template-columns:1fr}
  }
  @media(max-height:460px){.save.pinned {position:static}}
  @media(prefers-reduced-motion:reduce){.routing *,.routing ::before {transition:none!important}}
</style>
