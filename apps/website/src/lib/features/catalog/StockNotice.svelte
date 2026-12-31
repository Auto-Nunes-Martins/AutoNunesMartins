<script lang="ts">
  import { tick } from 'svelte';
  import { ArrowUpRight, ArrowRight, ArrowLeft, Check, ChevronRight, SlidersHorizontal, RotateCcw } from 'lucide-svelte';
  import { fuelLabels, type PublicCatalog } from '$lib/publicVehicles';
  import { ContactRequestError, submitContact } from '$lib/contactRequest';
  import { appliedCriteria, describeNotice, type Criteria } from './stockNotice';
  import { catalogUrl } from './catalog';
  import mirror from '$lib/assets/optimized/curvas-v2/retrovisor.webp?url&no-inline';
  import NoticeMake from './NoticeMake.svelte';
  import Select from '../ui/Select.svelte';

  let { params, brands, models, blocked, empty, priceSuggestion }: {
    params: URLSearchParams;
    brands: PublicCatalog['facets']['brands'];
    models: PublicCatalog['facets']['models'];
    blocked: boolean;
    empty: boolean;
    priceSuggestion?: Promise<{ maximum: number; label: string } | null>;
  } = $props();

  // Keep edits local to the applied search, including on Back. Sorting and paging are not preferences.
  const initial = $derived(appliedCriteria(params));
  // A result changing availability must not accidentally skip the confirmation.
  const key = $derived((empty ? 'empty:' : '') + JSON.stringify(initial));
  type Field = keyof Criteria;
  type Step = Field | 'email' | 'review' | 'start';
  type Draft = {
    criteria: Criteria; step: Step; history: Step[]; answer?: string;
    email?: string; error?: string; sent?: boolean;
  };
  const labels = {
    marca: 'Marca', modelo: 'Modelo', preco_max: 'Preço máximo', ano_min: 'Ano mínimo',
    combustivel: 'Combustível', q: 'Outra preferência',
  };
  const fields = Object.keys(labels) as Field[];
  const questions: Record<Step, string> = {
    start: 'De momento, não temos viaturas com estes critérios.',
    marca: 'Que marca procura?', modelo: 'E o modelo?', preco_max: 'Até quanto quer gastar?',
    ano_min: 'A partir de que ano?', combustivel: 'Que combustível prefere?',
    q: 'Mais algum detalhe?', email: 'Para que email enviamos o aviso?', review: 'O que quer ajustar?',
  };
  let drafts = $state<Record<string, Draft>>({});
  const current: Draft = $derived(drafts[key] ?? {
    criteria: initial, step: empty ? 'start' : Object.values(initial).some(Boolean) ? 'email' : 'marca', history: [],
  });
  const criteria = $derived(current.criteria);
  const notice = $derived(describeNotice(criteria));
  const step = $derived(current.step);
  const editing = $derived(current.history.at(-1) === 'review');
  const answer = $derived(current.answer ?? (step === 'start' || step === 'email' || step === 'review' ? '' : criteria[step]));
  const matchingModels = $derived(models.filter(model => model.brand === criteria.marca));
  let pending = $state(false);
  let receipt = $state<HTMLParagraphElement>();
  let form = $state<HTMLFormElement>();
  let stage = $state<HTMLDivElement>();
  let sizing: Animation | undefined;
  const disabled = $derived(blocked || pending);

  function write(value: string) {
    drafts[key] = { ...current, answer: value, error: '' };
  }
  function display(field: Field) {
    const value = criteria[field];
    if (!value) return '';
    if (field === 'combustivel') return fuelLabels[value as keyof typeof fuelLabels];
    if (field === 'preco_max') return Number(value).toLocaleString('pt-PT') + ' €';
    return value;
  }
  async function move(next: Step, updated = criteria, back = false) {
    if (disabled || !form) return;
    const before = form.getBoundingClientRect().height;
    sizing?.cancel();
    const restart = next === 'marca' && back && !Object.values(updated).some(Boolean);
    const history = restart ? [] : next === step ? current.history : back || current.history.at(-1) === next
      ? current.history.slice(0, -1) : [...current.history, step];
    const search = key;
    drafts[key] = { criteria: updated, step: next, history, email: current.email };
    await tick();
    if (key !== search || step !== next || !stage?.isConnected) return;
    const target = matchMedia('(pointer: fine)').matches
      ? stage.querySelector<HTMLElement>('input, .select-trigger, .choices button') : null;
    (target ?? stage).focus({ preventScroll: true });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const after = form.getBoundingClientRect().height;
    const timing = { duration: 340, easing: 'cubic-bezier(.22,.72,.24,1)' };
    if (Math.abs(after - before) > 1) {
      sizing = form.animate([
        { height: before + 'px', overflow: 'clip' },
        { height: after + 'px', overflow: 'clip' },
      ], timing);
    }
    stage.animate([
      { opacity: .15, transform: 'translateX(' + (back ? -7 : 7) + 'px)' },
      { opacity: 1, transform: 'none' },
    ], timing);
  }
  function confirm(value: string, finish = false) {
    if (step === 'start' || step === 'email' || step === 'review') return;
    const updated = { ...criteria, [step]: value.trim() };
    if (step === 'marca' && updated.marca !== criteria.marca) updated.modelo = '';
    if (editing) return move('review', updated, true);
    if (finish && Object.values(updated).some(Boolean)) return move('email', updated);
    if (step === 'marca') return move(updated.marca ? 'modelo' : 'preco_max', updated);
    if (step === 'modelo') return move('preco_max', updated);
    return move(Object.values(updated).some(Boolean) ? 'email' : 'review', updated);
  }
  function back() {
    const previous = current.history.at(-1);
    if (previous && (previous !== 'email' || notice.details.length)) void move(previous, criteria, true);
    else void move('marca', criteria, true);
  }
  async function send(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    if (disabled || current.sent) return;
    if (step !== 'email') {
      if (step !== 'start' && step !== 'review') void confirm(answer, event.submitter?.id === 'notice-fast');
      return;
    }
    if (!notice.details.length || !current.email?.trim()) return;
    const submitted = key;
    const draft = { ...current, error: '' };
    pending = true;
    drafts[submitted] = draft;
    try {
      await submitContact(event.currentTarget);
      drafts[submitted] = { ...draft, sent: true, email: '' };
      await tick();
      if (key === submitted) receipt?.focus({ preventScroll: true });
    } catch (error) {
      drafts[submitted] = { ...draft, error: error instanceof ContactRequestError
        ? error.message : 'Não foi possível enviar o pedido. Tente novamente mais tarde.' };
    } finally {
      pending = false;
    }
  }
</script>

<section class="stock-notice" id="aviso" class:empty aria-labelledby="notice-title">
  {#if current.sent}
    <h3 id="notice-title"><Check size={22} aria-hidden="true" /> Pedido enviado<span>.</span></h3>
    <p role="status" tabindex="-1" bind:this={receipt}>O pedido foi enviado à equipa. Se chegar uma viatura compatível, o contacto será por email.</p>
    <p class="selection">{notice.details.join(' · ')}</p>
  {:else}
    <form bind:this={form} method="post" action="/api/contact" onsubmit={send} aria-busy={pending}>
      <input type="hidden" name="name" value="Visitante do catálogo" />
      <input type="hidden" name="subject" value="Aviso de entrada de viatura" />
      <input type="hidden" name="message" value={notice.message} />
      <input type="text" name="website" hidden autocomplete="off" tabindex="-1" maxlength="200" />
      <div class="intro">
        <img src={mirror} alt="" loading="lazy" decoding="async" />
        <p class="kicker">Aviso de novas entradas</p>
        <h3 id="notice-title">{notice.title}<span>.</span></h3>
        {#if notice.extra.length}<p class="selection">{notice.extra.join(' · ')}</p>{/if}

      </div>
      <div class="preferences">
        {#key key + ':' + step}
          <div class="question" bind:this={stage} role="group" aria-labelledby="notice-question" tabindex="-1">
            <h4 id="notice-question" class:opening={step === 'start'}>
              {step === 'start' && JSON.stringify(criteria) !== JSON.stringify(initial)
                ? 'O aviso seguirá as preferências que escolheu.' : questions[step]}
            </h4>
            {#if step === 'start'}
              <div class="next">
                {#if notice.details.length}
                  <button type="button" class="continue" {disabled} onclick={() => move('email')}>
                    Continuar com esta procura <ArrowRight size={17} aria-hidden="true" />
                  </button>
                {/if}
                <button type="button" class="adjust" {disabled} onclick={() => move('review')}>
                  <SlidersHorizontal size={16} aria-hidden="true" /> Afinar preferências
                </button>
              </div>
            {:else if step === 'review'}
              <div class="choices">
                {#each fields as field}
                  <button type="button" disabled={disabled} onclick={() => move(field)}>
                    <span>{labels[field]}{#if criteria[field]}<strong>{display(field)}</strong>{/if}</span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                {/each}
              </div>
            {:else if step === 'email'}
              <div class="send-row">
                <input type="email" name="email" aria-labelledby="notice-question" inputmode="email"
                  placeholder="O seu email" value={current.email ?? ''} required maxlength="254"
                  oninput={event => drafts[key] = { ...current, email: event.currentTarget.value, error: '' }}
                  readonly={pending} autocomplete="email" aria-describedby="notice-purpose" />
                <button type="submit" class="request" disabled={disabled || !notice.details.length}>
                  {pending ? 'A enviar…' : 'Pedir aviso'} <ArrowUpRight size={17} aria-hidden="true" />
                </button>
              </div>
              <p id="notice-purpose">Autoriza a equipa a contactá-lo por email apenas para esta procura.
                <a href="/politica-de-privacidade#pedidos" target="_blank" rel="noopener noreferrer">Privacidade</a>
              </p>
              {#if current.error}<p role="alert">{current.error} <a href="#contactos">Contactos do stand</a></p>{/if}
            {:else if step === 'marca'}
              <NoticeMake choices={brands} value={answer} {disabled} unconfirmed={answer !== criteria.marca}
                {write} commit={value => confirm(value)} />
            {:else}
              <div class="send-row">
                {#if step === 'modelo'}
                  <NoticeMake choices={matchingModels} model value={answer} {disabled}
                    unconfirmed={answer !== criteria.modelo} {write} commit={value => confirm(value)} />
                {:else if step === 'preco_max'}
                  <input aria-labelledby="notice-question" type="number" inputmode="decimal" min="1"
                    max="9999999999.99" step="0.01" placeholder="Preço máximo (€)" value={answer} disabled={disabled}
                    oninput={event => write(event.currentTarget.value)} />
                {:else if step === 'ano_min'}
                  <input aria-labelledby="notice-question" type="number" inputmode="numeric" min="1950"
                    max="2200" step="1" placeholder="Ano mínimo" value={answer} disabled={disabled}
                    oninput={event => write(event.currentTarget.value)} />
                {:else if step === 'combustivel'}
                  <Select id="notice-fuel" menuStyle="list" label="Combustível" hideLabel={empty} value={answer} {disabled}
                    options={[{ value: '', label: 'Todos' }, ...Object.entries(fuelLabels).map(([value,label]) => ({ value, label }))]}
                    onChange={write} />
                {:else}
                  <input aria-labelledby="notice-question" type="text" maxlength="120" placeholder="Ex. caixa automática"
                    value={answer} disabled={disabled} oninput={event => write(event.currentTarget.value)} />
                {/if}
                <button type="submit" class="request" disabled={disabled || (!editing && !answer.trim())}>
                  {editing ? 'Guardar' : 'Continuar'} <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            {/if}
            {#if step !== 'start'}<div class="steps">
              {#if current.history.length && !(step === 'review' && current.history.at(-1) === 'email' && notice.details.length)}
                <button type="button" class="back" {disabled} onclick={back}>
                  <ArrowLeft size={15} aria-hidden="true" /> Voltar
                </button>
              {/if}
              {#if step === 'marca'}
                <button type="button" {disabled} onclick={() => confirm('')}>Qualquer marca</button>
              {:else if step === 'email'}
                <button type="button" class="adjust" {disabled} onclick={() => move('review')}>
                  <SlidersHorizontal size={15} strokeWidth={1.6} aria-hidden="true" /> Afinar preferências
                </button>
              {:else if step === 'review'}
                {#if JSON.stringify(criteria) !== JSON.stringify(initial)}
                  <button type="button" class="restore" {disabled} onclick={() => move(Object.values(initial).some(Boolean) ? 'review' : 'marca', initial, true)}>
                    <RotateCcw size={14} aria-hidden="true" /> Repor
                  </button>
                {/if}
                {#if notice.details.length}
                  <button type="button" class="fast" {disabled} onclick={() => move('email')}>Ir para o email</button>
                {/if}
              {:else if !editing}
                {#if step === 'modelo'}
                  <button type="button" {disabled} onclick={() => confirm('')}>Saltar</button>
                {:else if step === 'preco_max'}
                  <button type="button" {disabled} onclick={() => move('review')}>Outro detalhe</button>
                {/if}
                {#if notice.details.length && (step === 'modelo' || !answer)}
                  <button type="submit" id="notice-fast" class="fast" {disabled}>Ir para o email</button>
                {/if}
              {/if}
            </div>{/if}
          </div>
        {/key}
        {#if empty}
          <p class="no-script">De momento, não temos viaturas com estes critérios. Para pedir o aviso, <a href="#contactos">fale com a nossa equipa</a> e indique o que procura.</p>
        {/if}
      </div>
    </form>
  {/if}
  {#if empty}
    <div class="stock-links" aria-live="polite">
      {#if priceSuggestion && !disabled && step === 'start'}
        {#await priceSuggestion}
          <span class="checking" aria-hidden="true"></span>
        {:then suggestion}
          {#if suggestion}
            <a class="price-suggestion" href={catalogUrl(params, 'preco_max', String(suggestion.maximum))}>
              {suggestion.label} <ArrowRight size={17} aria-hidden="true" />
            </a>
          {/if}
        {:catch}
          <!-- An interrupted stream must leave the original notice usable. -->
        {/await}
      {/if}
      <a class="all-stock" href="/viaturas"><ArrowLeft size={15} aria-hidden="true" /> Ver todas as viaturas</a>
    </div>
  {/if}
</section>

<style>
  .stock-notice {
    margin-top: clamp(24px, 3vw, 40px);
    border-radius: 12px;
    background: color-mix(in srgb, var(--text) 3%, var(--bg));
    border: 1px solid var(--line);
    scroll-margin-top: calc(var(--nav-visible-height, 76px) + 22px);
    container-type: inline-size;
    overflow-anchor: none;
  }
  .stock-notice.empty { margin-top: 0; background: transparent; border: 0; }
  .no-script { display: none; }
  /* The empty result is a single, centred invitation within the results column. */
  .empty form {
    position: relative;
    isolation: isolate;
    display: block;
    padding: clamp(32px, 5.3cqi, 62px) clamp(16px, 5cqi, 55px);
    border-radius: 12px;
    background: #101113;
    color: #fff;
    text-align: center;
    box-shadow: inset 0 0 0 1px #ffffff18;
  }
  .empty .intro {
    position: static;
    isolation: auto;
    overflow: visible;
    background: none;
    padding: 0;
  }
  .empty form:has(.question:not(:has(.opening))) .intro img { opacity: .63; }
  @media (prefers-reduced-motion: no-preference) {
    .empty .intro img { transition: opacity 300ms ease; }
  }
  .empty .intro img {
    height: 100%;
    max-height: 480px;
    object-position: 72% 54%;
    border-radius: 12px;
    mask-image: linear-gradient(90deg, #000a, #0004 35%, #0004 65%, #000a),
      linear-gradient(#000 12%,#000b 58%,transparent 100%);
    mask-composite: intersect;
  }
  .empty .kicker { justify-content: center; margin-bottom: clamp(16px, 2cqi, 22px); }
  .empty .intro h3 {
    font-size: clamp(25px, 5.1cqi, 47px);
    line-height: 1.09;
    letter-spacing: -.05em;
    min-height: 0;
    max-width: 24ch;
    margin-inline: auto;
  }
  .empty .selection { margin-inline: auto; max-width: 54ch; text-wrap: balance; }
  .empty .preferences {
    max-width: 540px;
    margin: clamp(16px, 2.4cqi, 27px) auto 0;
    padding: 0;
    --line: #ffffff40;
    --muted: #d3d4d8;
    --text: #fff;
    --bg: #16171a;
    --site-panel-bg: #17181be8;
    --site-gray-surface: #17181b;
    --control-paper: #1a1b1e;
    --control-edge: #ffffffad;
    --control-line: #ffffff54;
    --control-hover: #ffffff18;
    color-scheme: dark;
  }
  .empty .preferences h4 { font-size: clamp(18px, 2.3cqi, 23px); text-wrap: balance; }
  .empty .preferences .opening, .empty .no-script {
    font: 430 clamp(14px, 2cqi, 17px)/1.45 var(--site-font);
    letter-spacing: -.01em;
    color: #ededf0;
    margin: 0;
    text-wrap: balance;
  }
  .next {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    margin-top: clamp(22px, 3cqi, 32px);
    gap: 8px 13px;
  }
  .next button { min-height: 46px; padding: 0 16px; }
  .continue {
    background: #fafafa;
    color: #131416;
    border-radius: 8px;
    font-weight: 580;
    gap: 12px;
  }
  .empty .adjust { background: #14151850; }
  .empty .steps { justify-content: space-between; }
  .empty .choices { gap: 0 18px; }
  .empty .choices button { min-height: 52px; }
  #aviso.empty:has(:global([aria-expanded='true'])) { position: relative; z-index: 5; }
  .empty .preferences :global(.select-list) { text-align: left; }
  .empty .preferences :global(#notice-brands img) { filter: brightness(0) invert(1); }
  .empty .preferences :global(.select-trigger) { text-align: left; }
  .empty #notice-purpose { font-size: 13px; margin: 12px 0 8px; text-wrap: balance; }
  .empty [role=alert] { color: #ffb7bb; }
  @media (hover: hover) {
    .continue:not(:disabled):hover { background: var(--red); color: #fff; }
    .empty .adjust:hover { border-color: #ffffff99; background: #ffffff18; }
  }
  @container (max-width: 515px) {
    .next { display: grid; grid-template-columns: minmax(0,1fr); margin-inline: auto; max-width: 300px; }
    .next button { padding: 0 10px; font-size: 13px; }
    .next .adjust { background: none; border-color: transparent; }
    .empty .intro img { object-position: 68% 50%; }
  }
  .stock-links {
    display: flex;
    flex-direction: row-reverse;
    align-items: center;
    gap: 0 20px;
    margin-top: 9px;
  }
  .stock-links a {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 44px;
    text-decoration: none;
  }
  .stock-links .all-stock { margin-right: auto; flex-shrink: 0; color: var(--muted); }
  .all-stock:hover { color: var(--text); }
  .stock-links .price-suggestion {
    color: var(--text);
    font-weight: 590;
    font-size: 15px;
    letter-spacing: -.015em;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }
  .price-suggestion :global(svg) { flex-shrink: 0; color: var(--red); }
  .price-suggestion:hover { text-decoration: underline; }
  @container (max-width: 515px) {
    .stock-links { flex-direction: column; text-align: center; }
    .stock-links .checking { height: 44px; }
    .stock-links .all-stock:not(:first-child) { margin-inline: auto; }
  }
  .stock-notice > :is(h3,p) { margin: 20px; }
  /* Keep the photograph and the question anchored while the bottom edge moves. */
  form { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: max-content minmax(0, 1fr); }
  .intro {
    position: relative; isolation: isolate; overflow: hidden;
    background: #101113; color: #fff;
    border-radius: 11px 11px 0 0;
    padding: 24px 20px;
  }
  .intro img {
    position: absolute; z-index: -1; inset: 0;
    width: 100%; height: 100%; object-fit: cover; object-position: 76% 50%;
    mask-image: linear-gradient(90deg, transparent, #0002 46%, #000a 100%);
  }
  h3, p { margin: 0; overflow-wrap: anywhere; }
  h3 {
    font: 520 clamp(23px, 2.25vw, 34px)/1.13 var(--site-font);
    letter-spacing: -.047em;
    text-wrap: balance;
  }
  .intro h3 { min-height: 2lh; max-width: 22ch; text-shadow: 0 1px 5px #0006; }
  h3 span { color: #f21424; }
  h3 :global(svg) { display: inline-block; vertical-align: middle; }
  p { color: var(--muted); font: 440 14px/1.48 var(--site-font); }
  .kicker {
    display: flex; align-items: center; gap: 10px;
    margin-bottom: 14px; color: #e8e8e8;
    font: 620 10px/1.35 var(--site-font); letter-spacing: .12em; text-transform: uppercase;
  }
  .kicker::before { content: ''; width: 20px; height: 2px; background: var(--red); }
  .intro .selection { margin-top: 10px; color: #eee; }
  .preferences { min-width: 0; padding: 21px 18px 14px; align-self: start; }
  form:has(:global([aria-expanded='true'])) { overflow: visible !important; }
  .question { outline: none; }
  h4 { margin: 0 0 14px; font: 520 clamp(18px,1.42vw,23px)/1.2 var(--site-font); letter-spacing: -.032em; }
  .send-row { display: grid; align-items: end; gap: 10px; grid-template-columns: minmax(0,1fr); }
  button, a { color: inherit; font: 510 14px/1.35 var(--site-font); }
  button {
    display: flex; align-items: center; justify-content: center;
    gap: 7px; cursor: pointer; min-height: 44px;
    padding: 0; background: transparent; border: 0;
  }
  .steps { display: flex; align-items: center; flex-wrap: wrap; gap: 0 16px; margin-top: 6px; }
  .steps button { font-size: 13px; }
  .steps :is(.back,.restore) { color: var(--muted); }
  .fast { margin-left: auto; }
  .adjust { border-radius: 8px; padding-inline: 12px; border: 1px solid var(--line); }
  .choices { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 0 20px; }
  .choices button {
    justify-content: space-between; padding: 8px 0;
    border-bottom: 1px solid var(--line); text-align: left;
  }
  .choices button span { overflow-wrap: anywhere; }
  .choices button :global(svg) { flex-shrink: 0; }
  .choices strong { display: block; color: var(--muted); font-weight: 450; font-size: 13px; }
  .request { background: var(--text); color: var(--bg); border-radius: 8px; padding: 0 16px; }
  #notice-purpose, #notice-purpose a { font-size: 12px; }
  #notice-purpose { margin: 9px 0 12px; }
  #notice-purpose a { text-decoration: underline; }
  :is(input, button) { scroll-margin-block: calc(var(--nav-visible-height, 76px) + 10px) 20px; }
  a { text-underline-offset: 3px; }
  button:disabled { opacity: .56; cursor: default; }
  :is(a,button):focus-visible { outline: 2px solid var(--red); outline-offset: 3px; }
  @media (hover: hover) {
    .request:not(:disabled):hover { background: var(--red); color: #fff; }
    .adjust:hover { background: color-mix(in srgb,var(--text) 6%,transparent); border-color: var(--muted); }
    .steps button:not(.adjust):hover { color: var(--text); text-decoration: underline; text-underline-offset: .22em; }
    .choices button:hover { border-color: var(--red); }
  }
  @media (prefers-reduced-motion: no-preference) {
    button { transition: color 190ms, background-color 190ms, border-color 190ms; }
  }
  @container (max-width: 315px) {
    .intro h3 { font-size: 21px; }
    .intro { padding-inline: 16px; }
    .steps { gap: 0 10px; }
    .steps button { font-size: 12px; }
  }
  @container (min-width: 425px) { .send-row { grid-template-columns: minmax(0,1fr) auto; } }
  @container (min-width: 670px) {
    form { grid-template-columns: 44% minmax(0,1fr); grid-template-rows: minmax(0,1fr); }
    .intro { border-radius: 11px 0 0 11px; padding: clamp(26px,2.4vw,40px); }
    .intro img {
      height: 282px;
      object-position: 70% 56%;
      mask-image: linear-gradient(130deg, transparent 12%, #0003 53%, #000b 88%),
        linear-gradient(black 62%,transparent);
      mask-composite: intersect;
    }
    .preferences { padding: 26px clamp(21px,2.3vw,36px) 22px; }
    .send-row { grid-template-columns: minmax(0, 1fr) auto; }
  }
  @media (scripting: none) {
    .stock-notice:not(.empty), .empty .question, .stock-links .checking { display: none; }
    .empty .no-script { display: block; }
    .no-script a { font: inherit; text-decoration: underline; }
  }
</style>
