<script module lang="ts">
  const editions = [
    {
      label: 'Farolim', title: 'O carro certo pode', end: 'chegar amanhã',
      text: 'Receba as novas viaturas e campanhas por email, sem ter de consultar o catálogo todos os dias.',
    },
    {
      label: 'Espelho', title: 'Ainda não encontrou', end: 'o seu carro?',
      text: 'Continue a procurar ao seu ritmo. Enviamos-lhe por email as novas entradas e as campanhas em vigor.',
    },
    {
      label: 'Jornal', title: 'Novas viaturas,', end: 'no seu email',
      text: 'Veja o que chegou ao stand e que campanhas estão em vigor.',
    },
    {
      label: 'Linha', title: 'À espera do', end: 'carro certo?',
      text: 'Receba as novidades e campanhas do stand por email.',
    },
    {
      label: 'Bruma', title: 'As novidades chegam', end: 'até si',
      text: 'Conheça as últimas entradas e as campanhas do stand por email.',
    },
    {
      label: 'Assinatura', title: 'O que há de novo', end: 'no stand?',
      text: 'Enviamos-lhe as novas viaturas e as campanhas que pode aproveitar.',
    },
  ];
  export const newsletterNames = editions.map(item => item.label);

  export function newsletterChoice({ state, url }: { state: App.PageState; url: URL }) {
    const number = (state as { newsletterStyle?: number })?.newsletterStyle
      ?? Number(url.searchParams.get('newsletter'));
    return newsletterNames[number - 1] ? number : 4;
  }
</script>

<script lang="ts">
  import { dev } from '$app/environment';
  import { page } from '$app/stores';
  import tail from '$lib/assets/optimized/curvas-v2/linha.webp?url&no-inline';
  import NewsletterEdition from './NewsletterEdition.svelte';
  import { onMount, tick } from 'svelte';
  import { ArrowUpRight, Check, LoaderCircle, Mail, KeyRound } from 'lucide-svelte';

  let ready = $state(false);
  onMount(() => { ready = true; });

  const layout = $derived(dev ? newsletterChoice($page) : 4);
  const edition = $derived(editions[layout - 1]!);

  let email = $state('');
  let code = $state('');
  let website = $state('');
  let cancel = $state(false);
  let step = $state<'email' | 'code' | 'done'>('email');
  let busy = $state(false);
  let error = $state('');
  let input = $state<HTMLInputElement>();
  let receipt = $state<HTMLParagraphElement>();
  const action = $derived(cancel ? 'unsubscribe' : 'subscribe');

  async function restart(switchAction = false) {
    if (busy) return;
    if (switchAction) cancel = !cancel;
    if (step === 'done') email = '';
    code = error = '';
    step = 'email';
    await tick();
    input?.focus({ preventScroll: true });
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy || step === 'done' || !input) return;
    error = '';
    const confirming = step === 'code';
    email = email.trim();
    if (!input.validity.valid) {
      error = confirming ? 'Introduza os seis dígitos do código.' : 'Introduza um endereço de email válido.';
      input.focus();
      return;
    }
    busy = true;
    try {
      const response = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, action, website, code: confirming ? code : undefined }),
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(17_000),
      });
      if (response.status === (confirming ? 200 : 202) && (await response.json()).ok === true) {
        step = confirming ? 'done' : 'code';
        code = '';
      } else if (response.status === 429) {
        error = 'Demasiadas tentativas. Aguarde alguns minutos e tente novamente.';
      } else if (response.status === 400) {
        error = confirming ? 'Código incorreto ou expirado. Verifique o código ou peça outro.' : 'Verifique o endereço de email.';
      } else if (response.status === 503) {
        error = 'A newsletter está temporariamente indisponível. Tente mais tarde.';
      } else throw new Error();
    } catch {
      error = 'Não foi possível confirmar o pedido. Tente novamente.';
    } finally {
      busy = false;
    }
    await tick();
    (receipt ?? input)?.focus({ preventScroll: true });
  }
</script>

<section id="newsletter" class:streamlined={layout === 4} aria-labelledby="newsletter-heading">
  <div id="newsletter-view" class:mirror={layout === 2} class:press={layout === 3}
    class:compact={layout >= 4} class:plain={layout === 4} class:mist={layout === 5} class:signature={layout === 6}>
    {#if layout === 4}
      <img class="tail" src={tail} alt="" loading="lazy" decoding="async" />
    {:else}
      <NewsletterEdition {layout} />
    {/if}
    <div class="frame">
      <div class="copy">
        <p class="eyebrow">Newsletter</p>
        <h2 id="newsletter-heading">{edition.title} <span>{edition.end.replace('?', '')}<b>{edition.end.endsWith('?') ? '?' : '.'}</b></span></h2>
        <p class="summary">
          {#if layout === 4}
            <span class="full">{edition.text}</span><span class="short">Novidades e campanhas por email.</span>
          {:else}
            {edition.text}
          {/if}
        </p>
      </div>
      <div class="entry">
        {#if step === 'done'}
          <p class="receipt" bind:this={receipt} tabindex="-1" role="status">
            <Check size={20} aria-hidden="true" />
            {cancel ? 'Subscrição cancelada.' : 'Subscrição confirmada. Obrigado!'}
          </p>
        {:else}
          <form method="post" action="/api/newsletter" novalidate onsubmit={submit} aria-busy={busy}>
            {#if step === 'code'}
              <p id="newsletter-code-hint">Enviámos um código para <strong>{email}</strong>. É válido durante 10 minutos.</p>
            {:else if cancel}
              <p id="newsletter-cancel-hint">Indique o email que pretende retirar da newsletter.</p>
            {/if}
            <input hidden type="text" name="website" autocomplete="off" tabindex="-1" bind:value={website} />
            <div class="bar" class:invalid={!!error}>
              {#if step === 'email'}
                <Mail size={19} strokeWidth={1.6} aria-hidden="true" />
                <input bind:this={input} type="email" inputmode="email" autocomplete="email" required
                  maxlength="254" aria-label="Email para a newsletter" placeholder="O seu email"
                  bind:value={email} oninput={() => error = ''} readonly={!ready || busy}
                  aria-invalid={!!error} aria-describedby={error ? 'newsletter-error' : cancel ? 'newsletter-cancel-hint' : undefined} />
              {:else}
                <KeyRound size={19} aria-hidden="true" />
                <input bind:this={input} type="text" inputmode="numeric" autocomplete="one-time-code"
                  maxlength="6" pattern={'[0-9]{6}'} aria-label="Código de confirmação" placeholder="Código"
                  required bind:value={code} oninput={() => error = ''} readonly={busy}
                  aria-invalid={!!error} aria-describedby={error ? 'newsletter-error' : 'newsletter-code-hint'} />
              {/if}
              <button type="submit" disabled={!ready || busy}>
                {step === 'code' ? 'Confirmar' : cancel ? 'Pedir código' : 'Subscrever'}
                {#if busy}<LoaderCircle class="spinner" size={17} aria-label="A enviar" />
                {:else}<ArrowUpRight size={17} aria-hidden="true" />{/if}
              </button>
            </div>
            <div role="alert" id="newsletter-error">{error}</div>
            {#if !ready}<p class="unavailable">Ative o JavaScript para gerir a newsletter.</p>{/if}
          </form>
        {/if}
        <div class="note">
          <a href="/politica-de-privacidade#newsletter" target="_blank" rel="noopener">Privacidade</a>
          {#if step === 'code'}
            <button type="button" disabled={busy} onclick={() => restart()}>Alterar email ou pedir novo código</button>
          {:else}
            <button type="button" disabled={!ready || busy} onclick={() => restart(true)}>{cancel ? 'Subscrever newsletter' : 'Cancelar subscrição'}</button>
          {/if}
        </div>
      </div>
    </div>
  </div>
</section>

<style>
  @media (scripting: enabled) {
    .unavailable { animation: delayed-note 3s step-end; }
  }
  @keyframes delayed-note {
    from { position: absolute; visibility: hidden; }
    to { position: static; visibility: visible; }
  }
  @media (scripting: none) {
    #newsletter .bar, #newsletter .note button, #newsletter .note a::after { display: none; }
  }

  #newsletter {
    position: relative;
    margin-top: clamp(26px, 2.6vw, 42px);
    scroll-margin-top: 114px;
  }
  .frame {
    width: var(--site-frame);
    max-width: var(--site-frame-max);
    margin-inline: auto;
  }
  #newsletter-view {
    --ink: #fff;
    --quiet: #d7d7d9;
    --accent: var(--red);
    --field: #121214b8;
    --stroke: #ffffff60;
    position: relative;
    isolation: isolate;
    background: #070707;
    color: var(--ink);
  }
  .frame { padding-block: clamp(56px, 5.2vw, 94px); }
  .copy, .entry { width: min(49%, 590px); }
  .entry { max-width: 535px; }
  p { margin: 0; }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 13px;
    text-transform: uppercase;
    font: 660 clamp(11px,.88vw,14px)/1.3 var(--site-font);
    letter-spacing: .14em;
    margin-bottom: clamp(18px,1.55vw,24px);
  }
  .eyebrow::before { content: ''; width: 30px; height: 2px; background: var(--accent); }
  h2 {
    margin: 0;
    font: 550 clamp(38px, 4vw, 70px)/1.02 var(--site-font);
    letter-spacing: -.06em;
    text-wrap: balance;
  }
  h2 span { display: block; font-weight: 400; }
  b { color: var(--accent); font-weight: 600; }
  .summary {
    font: 420 clamp(16px,1.22vw,20px)/1.45 var(--site-font);
    letter-spacing: -.018em;
    color: var(--quiet);
    max-width: 48ch;
    margin: clamp(15px,1.4vw,22px) 0 clamp(22px,2vw,32px);
    text-wrap: balance;
  }
  #newsletter-view.mirror { background: #0c0d09; }
  .mirror .copy, .mirror .entry { margin-left: 55%; width: 45%; }
  .mirror h2 { font-size: clamp(36px,3.8vw,65px); }
  #newsletter-view.press, #newsletter-view.mist {
    --ink: #151518;
    --quiet: #48484e;
    --field: #fff;
    --stroke: #1d1d203b;
    background: #f3f2ee;
    color-scheme: light;
  }
  .press .frame {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0,1.04fr);
    gap: 4%;
    padding: clamp(46px,4.2vw,70px) 0 clamp(46px,4.2vw,70px) 21%;
    align-items: center;
  }
  .press .copy, .press .entry { width: 100%; }
  .press h2 { font-size: clamp(30px, 2.85vw, 50px); }
  .press .summary { margin-bottom: 0; }
  .bar, .receipt {
    display: flex;
    align-items: center;
    min-height: 60px;
    gap: 12px;
    padding: 5px 5px 5px 18px;
    box-sizing: border-box;
    background: var(--field);
    color: var(--quiet);
    border: 1px solid var(--stroke);
    border-radius: 10px;
  }
  .receipt { color: var(--ink); font-weight: 500; }
  .bar:focus-within { border-color: var(--ink); }
  .bar.invalid { border-color: var(--red); }
  input:not([hidden]) {
    background: transparent;
    border: 0;
    outline: none;
    padding: 0;
    height: 44px;
    min-width: 0;
    flex: 1;
    color: var(--ink);
    font: 460 16px/1.3 var(--site-font);
    letter-spacing: -.02em;
  }
  input::placeholder { color: var(--quiet); opacity: 1; }
  button { cursor: pointer; }
  button:disabled { cursor: wait; }
  button[type='submit'] {
    background: var(--red);
    color: white;
    border-radius: 7px;
    display: inline-flex;
    align-items: center;
    gap: clamp(14px, 2vw, 32px);
    border: 0;
    padding: 0 20px;
    min-height: 48px;
    font: 570 15px/1 var(--site-font);
    letter-spacing: -.025em;
  }
  .note {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0 14px;
    color: var(--quiet);
    margin: 8px 0 -7px;
    font: 440 13px/1.35 var(--site-font);
    letter-spacing: -.015em;
  }
  .note a, .note button {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    color: inherit;
    background: none;
    padding: 0;
    border: 0;
    font: inherit;
    letter-spacing: inherit;
    text-decoration: none;
  }
  .note a::after { content: ''; width: 3px; height: 3px; border-radius: 50%; background: currentColor; margin-left: 14px; }
  form p, #newsletter-error:not(:empty) {
    font: 460 14px/1.4 var(--site-font);
    color: var(--ink);
    margin-bottom: 10px;
    overflow-wrap: anywhere;
  }
  #newsletter-error:not(:empty) { margin: 10px 0 0; }
  button:focus-visible, a:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }

  .press .bar { background: transparent; padding-left: 0; padding-right: 0; border-width: 0 0 1px; border-radius: 0; }
  .press button[type='submit'] { background: var(--ink); }
  .note a, .note button { opacity: .95; }
  @media (hover: hover) {
    .note :is(a, button):hover { color: var(--ink); opacity: 1; text-decoration: underline; text-underline-offset: 3px; }
    button[type='submit']:enabled:hover { background: #c00412; }

    button[type='submit']:enabled:hover :global(svg) { transform: translate(2px,-2px); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .bar, button, .note a { transition: border-color 180ms, color 180ms, background-color 220ms; }
    button :global(svg) { transition: transform 230ms cubic-bezier(.22,.7,.25,1); }
    button :global(.spinner) { animation: spin .85s linear infinite; }
    @keyframes spin { to { rotate: 360deg; } }
  }
  /* Compact banners share the frame and baseline of the visit invitation. */
  #newsletter-view:is(.plain, .signature) {
    --ink: var(--text);
    --quiet: color-mix(in srgb, var(--text) 70%, var(--bg));
    --field: var(--bg);
    --stroke: color-mix(in srgb, var(--text) 25%, var(--bg));
    background: var(--surface);
    border-bottom: 1px solid var(--line);
  }
  .compact .frame {
    display: grid;
    grid-template-columns: minmax(0,1.08fr) minmax(0,1fr);
    gap: 6%;
    align-items: center;
    padding-block: clamp(32px,3vw,54px);
  }
  .compact .copy, .compact .entry { width: 100%; max-width: none; }
  .compact .entry { justify-self: end; max-width: 535px; }
  .compact h2 { font-size: clamp(29px, 2.85vw, 48px); line-height: 1.09; }
  .compact h2 span { display: inline; }
  .compact .eyebrow { margin-bottom: 13px; font-size: clamp(10px,.8vw,13px); }
  .compact .summary {
    margin: 11px 0 0;
    max-width: 51ch;
    font-size: clamp(15px,1.1vw,18px);
    text-wrap: pretty;
  }
  .plain .bar { background: transparent; padding-inline: 0; border-radius: 0; border-width: 0 0 1px; }
  .plain button[type=submit] {
    color: var(--ink);
    background: transparent;
    padding-right: 1px;
    gap: 12px;
  }
  .plain button[type=submit] :global(svg:not(.spinner)) { color: var(--red); width: 21px; height: 21px; }
  .plain button[type=submit]:enabled:hover { background: transparent; color: var(--red); }
  .mist .frame { display: block; text-align: center; padding-block: clamp(31px,2.65vw,44px); }
  .mist .eyebrow, .mist .note { justify-content: center; }
  .mist .eyebrow::after { content: ''; width: 30px; height: 2px; background: var(--accent); }
  .mist .summary { max-width: none; }
  .mist .entry { margin: 20px auto 0; }
  .mist .bar { border-radius: 99px; padding-left: 21px; }
  .mist button[type=submit] { border-radius: 99px; background: #171719; }
  #newsletter-view.signature { background: var(--bg); }
  .signature .frame { grid-template-columns: minmax(0,1.14fr) minmax(0,1fr); gap: 5%; }
  .signature .copy {
    padding-left: clamp(110px, 10.5vw, 190px);
    position: relative;
  }
  .signature .copy::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 0;
    width: clamp(90px,8.5vw,148px);
    transform: translateY(-50%);
    aspect-ratio: 720 / 94;
    background: url('../../assets/optimized/logo-dark-360.webp?no-inline') center 18% / 100% auto no-repeat;
  }
  :global(html[data-theme='light']) .signature .copy::before { background-image: url('../../assets/optimized/logo-light-360.webp?no-inline'); }
  .signature .eyebrow::before { display: none; }
  .signature .eyebrow { color: var(--quiet); margin-bottom: 9px; }
  .signature h2 { font-size: clamp(26px,2.25vw,39px); }
  .signature .bar { background: var(--surface); }
  @media (max-width: 1050px) {
    .signature .copy { padding-left: 0; }
    .signature .copy::before { display: none; }
    .press .frame { padding-left: 15%; }
    button[type='submit'] { padding-inline: 14px; gap: 10px; }
    .bar { gap: 8px; padding-left: 12px; }
    .bar > :global(svg) { display: none; }

  }
  @media (max-width: 760px) {
    #newsletter-view { --banner-art: clamp(160px,39vw,220px); }
    #newsletter-view:is(.press,.mirror) { --banner-art: clamp(193px,47vw,238px); }
    .frame { padding-block: var(--banner-art) 34px; }

    .press .frame { display: block; padding: var(--banner-art) 0 36px; }
    #newsletter-view.press h2 { font-size: clamp(27px, 8.2vw, 40px); }
    #newsletter-view .copy, #newsletter-view .entry { width: min(100%, 490px); margin-inline: auto; }
    .eyebrow { margin-bottom: 14px; gap: 10px; font-size: 11px; }
    .eyebrow::before { width: 20px; }
    #newsletter-view h2 { font-size: clamp(31px,9vw,44px); line-height: 1.06; }

    .summary, .press .summary { margin-block: 14px 21px; font-size: 15px; text-wrap: pretty; }
    .bar { min-height: 56px; padding: 4px 4px 4px 13px; gap: 9px; }
    button[type='submit'] { min-height: 46px; gap: 9px; font-size: 14px; }
    .note { margin-top: 5px; }
    .receipt { justify-content: center; padding: 8px; }
  }
  @media (max-width: 760px) {
    .compact .frame { display: block; padding-block: 30px 28px; }
    #newsletter-view.compact h2 { font-size: clamp(26px,7vw,34px); }
    .compact .summary { margin: 10px 0 18px; font-size: 15px; }
    .compact .entry { margin-top: 0; }
    .mist .summary { text-wrap: balance; }
    .mist .eyebrow::after { width: 20px; }
    .mist .bar { padding-left: 14px; }
    .plain .bar { padding-left: 0; }
    .plain .bar > :global(svg) { display: block; }
  }
  @media (max-width: 420px) {
    button[type='submit'] { padding: 0 11px; }
    .note { font-size: 12px; }
  }
  #newsletter.streamlined {
    width: min(var(--site-frame), var(--site-frame-max));
    margin-inline: auto;
    margin-bottom: clamp(24px, 2.4vw, 44px);
  }
  .streamlined #newsletter-view.plain {
    --ink: #fff;
    --quiet: #d3d4d7;
    --accent: #ff2734;
    color-scheme: dark;
    border-radius: 12px;
    background: #141518;
    border: 0;
    box-shadow: inset 0 0 0 1px #ffffff12;
    overflow: hidden;
  }
  .tail {
    position: absolute;
    z-index: -1;
    top: 0;
    left: 3%;
    height: 100%;
    width: 64%;
    object-fit: cover;
    object-position: center 63%;
    mask-image: linear-gradient(90deg, transparent, #0003 29%, #000 65%, #000 82%, transparent);
  }
  .streamlined .frame {
    width: auto;
    margin: 0;
    padding: clamp(26px, 2.45vw, 40px) clamp(24px, 3.1vw, 54px);
    grid-template-columns: minmax(0, 1fr) minmax(330px, 39%);
  }
  .streamlined #newsletter-view h2 { font-size: clamp(26px, 2.42vw, 40px); letter-spacing: -.05em; }
  .streamlined .eyebrow { color: #e6e6e6; margin-bottom: 12px; }
  .streamlined .eyebrow::before { width: 22px; }
  .streamlined .short { display: none; }
  .streamlined .summary { font-size: clamp(14px,1.08vw,17px); line-height: 1.4; margin: 9px 0 0; max-width: 39ch; }
  .streamlined .bar {
    min-height: 54px;
    padding: 4px 4px 4px 15px;
    border: 1px solid #ffffff47;
    border-radius: 9px;
    background: #101114b8;
  }
  .streamlined .bar:focus-within { border-color: #fff; }
  .streamlined .bar.invalid { border-color: var(--accent); }
  .streamlined .bar button[type=submit] {
    min-height: 44px;
    background: #fafaf8;
    color: #17181a;
    padding-inline: clamp(12px,1.15vw,19px);
    gap: 10px;
    border-radius: 5px;
  }
  @media (hover: hover) {
    .streamlined .bar button[type=submit]:enabled:hover { background: #eee; color: #bb0010; }
  }
  .streamlined .note { margin: 4px 0 -7px; }
  @media (max-width: 970px) {
    .tail { opacity: .68; }
    .streamlined .frame { column-gap: 3%; }
    .streamlined .bar > :global(svg) { display: none; }
  }
  @media (max-width: 760px) {
    #newsletter { margin-top: clamp(36px, 10.5vw, 48px); }
    #newsletter.streamlined { margin-bottom: 24px; }
    .streamlined .frame { padding: 32px clamp(16px, 5vw, 30px) 18px; }
    .streamlined .eyebrow, .streamlined .full { display: none; }
    .streamlined .short { display: inline; }
    .streamlined #newsletter-view h2 { font-size: clamp(30px, 8.6vw, 39px); line-height: 1.05; }
    .streamlined #newsletter-view h2 span { display: block; }
    .streamlined .note { justify-content: space-between; gap: 0 8px; margin: 6px 0 -6px; }
    .streamlined .note :is(a, button) { min-height: 40px; }
    .streamlined .note a::after { display: none; }
    .streamlined #newsletter-view :is(.copy,.entry) { max-width: none; width: 100%; }
    .streamlined .entry { margin-top: 24px; }
    .streamlined .summary { font-size: clamp(14px, 3.8vw, 16px); margin-top: 12px; color: #eee; }
    .streamlined .tail {
      width: 100%;
      left: 0;
      height: 188px;
      object-position: 70% 58%;
      mask-image: linear-gradient(180deg, #000 18%, transparent 98%),
        linear-gradient(90deg, #0005, #000 94%);
      mask-composite: intersect;
    }
    .streamlined .copy { text-shadow: 0 1px 5px #000; }
    .streamlined .bar { padding-left: 11px; gap: 5px; }
    .streamlined .bar button[type=submit] { gap: 5px; padding-inline: 10px; }
  }
  @media (max-width: 359px) {
    .streamlined .bar button[type=submit] :global(svg:not(.spinner)) { display: none; }
    .streamlined .bar button[type=submit] { padding-inline: 8px; font-size: 14px; }
  }
</style>
