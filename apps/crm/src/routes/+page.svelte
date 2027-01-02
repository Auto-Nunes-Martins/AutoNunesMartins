<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { SignIn, ClerkLoading, useClerkContext } from 'svelte-clerk';
  import { dark } from '@clerk/themes';
  import { theme } from '$lib/stores/theme';
  import { page } from '$app/stores';
  import Wordmark from '$lib/components/brand/Wordmark.svelte';
  import CrmBrandHead from '$lib/components/brand/CrmBrandHead.svelte';
  import ThemeToggle from '$lib/components/brand/ThemeToggle.svelte';

  import Arrival from '$lib/components/brand/Arrival.svelte';
  import { brand } from '$lib/brand/config';
  import { credentialViewport } from '$lib/account/credentialViewport';
  import { palette } from '$lib/brand/palette';

  const colours = $derived(palette(brand, $theme));
  const clerk = useClerkContext();
  let entering = $state(false);
  $effect(() => {
    if (!entering && clerk.isLoaded && clerk.session) {
      entering = true;
      // Re-read the new session on the server, even if Clerk shallow-updated the URL
      // or the session guard cancelled its client-side redirect during activation.
      window.location.replace(crmPath('/a-entrar'));
    }
  });

  // Clerk continues to own credential validation and the verification steps.
  const clerkAppearance = $derived({
    baseTheme: $theme === 'dark' ? dark : undefined,
    variables: {
      colorPrimary: colours['--action'],
      colorBackground: 'transparent',
      colorText: colours['--color-text'],
      colorInputBackground: colours['--color-control'],
      colorInputText: colours['--color-text'],
      colorTextSecondary: colours['--color-text-muted'],
      colorTextOnPrimaryBackground: colours['--action-ink'],
      colorNeutral: colours['--color-text'],
      colorDanger: colours['--color-danger'],
      borderRadius: '14px',
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontFamilyButtons: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontSize: '15px',
    },
    elements: {
      rootBox: 'login-auth-root',
      card: 'login-auth-card',
      headerTitle: 'login-step-name',
      headerSubtitle: 'login-step-help',
      socialButtonsBlockButton: 'login-social-button',
      socialButtonsBlockButtonText: 'login-social-text',
      dividerLine: 'login-divider',
      dividerText: 'login-secondary',
      formFieldLabel: 'login-field-label',
      formFieldInput: 'login-field-input',
      formButtonPrimary: 'login-primary-button',
      footerActionLink: 'login-auth-link',
      identityPreviewText: 'login-identity',
      formFieldAction: 'login-auth-link',
    },
  });
</script>

<CrmBrandHead />
<svelte:head>
  <title>Iniciar sessão · {brand.name}</title>
  <meta name="robots" content="noindex, nofollow" />
  <meta name="description" content={'Acesso da equipa · ' + brand.name} />
</svelte:head>

<main class="login-page">
  <div class="login-grid">
    <aside class="login-art" aria-label={brand.name}>
      <Wordmark size="md" surface="dark" />
      <div class="car"><Arrival ready={entering} /></div>
      <div class="signature">
        <strong>{brand.name}</strong>
        {#if brand.caption}<span>{brand.caption}</span>{/if}
      </div>
    </aside>
    <div class="workspace">
      <header class="login-header">
        <div class="compact"><Wordmark size="sm" /></div>
        <ThemeToggle size={44} round />
      </header>
      <section class="login-form-side" aria-labelledby="login-heading">
        {#if $page.url.searchParams.get('conta') === 'eliminada'}
          <p class="account-deleted-note" role="status">
            A sua conta de acesso foi eliminada. Os dados e o histórico da empresa foram
            preservados.
          </p>
        {/if}
        <p class="eyebrow">Área da equipa</p>
        <h1 id="login-heading">Iniciar sessão</h1>
        <div class="auth-container" use:credentialViewport>
          {#if entering}
            <p class="intro" role="status" aria-live="polite">A entrar no CRM…</p>
          {:else}
            <ClerkLoading
              ><p class="intro" role="status">A carregar o acesso seguro…</p></ClerkLoading
            >
            <SignIn
              forceRedirectUrl={crmPath('/a-entrar')}
              signUpForceRedirectUrl={crmPath('/a-entrar')}
              appearance={clerkAppearance}
            />
          {/if}
        </div>
      </section>
      <footer>
        <span>© {new Date().getFullYear()} {brand.name}</span>
        <a href={crmPath('/privacidade')}>Privacidade do CRM</a>
      </footer>
    </div>
  </div>
</main>

<style>
  .login-page {
    box-sizing: border-box;
    min-height: 100svh;
    background: var(--color-bg-0);
    color: var(--color-text);
    font-family: var(--font-sans);
  }
  .login-grid {
    --inset: clamp(16px, 1.8vw, 36px);
    max-width: 1850px;
    margin: auto;
    padding: var(--inset);
    min-height: 100svh;
    display: grid;
    grid-template-columns: minmax(0, 1.04fr) minmax(442px, 1fr);
  }
  .login-art {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: clamp(30px, 4.2vw, 88px);
    position: relative;
    isolation: isolate;
    overflow: clip;
    min-height: 470px;
    border-radius: clamp(22px, 2.4vw, 36px);
    background:
      radial-gradient(ellipse at 30% 50%, var(--night-plate), transparent 80%), var(--night);
    color: var(--night-text);
  }
  .login-art :global(.wordmark) {
    width: clamp(115px, 11vw, 168px);
  }
  .car {
    position: absolute;
    inset: 20% 0;
    z-index: -1;
    display: grid;
    align-content: center;
    justify-items: end;
  }
  .car :global(svg) {
    width: 122%;
    max-width: none;
    transform-origin: right;
    max-height: 58svh;
  }
  .signature {
    display: grid;
    gap: 6px;
    max-width: 100%;
    overflow-wrap: anywhere;
  }
  .signature strong {
    font: 700 clamp(19px, 1.8vw, 30px)/1.2 var(--font-sans);
    letter-spacing: -0.02em;
  }
  .signature span {
    font-size: 14px;
    color: var(--night-muted);
  }
  .workspace {
    min-width: 0;
    display: grid;
    grid-template-rows: auto 1fr auto;
    align-items: center;
    gap: 30px;
  }
  .login-header {
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }
  .compact {
    display: none;
  }
  .login-form-side,
  footer {
    margin: auto;
    width: min(78%, 400px);
    min-width: 0;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--color-text-muted);
    font: 615 14px/1.3 var(--font-sans);
  }
  .eyebrow::before {
    content: '';
    background: var(--action-edge);
    width: 18px;
    height: 3px;
    border-radius: 4px;
  }
  h1 {
    font: 760 clamp(32px, 3.2vw, 48px)/1.16 var(--font-sans);
    letter-spacing: -0.036em;
    padding-top: 8px;
  }
  .intro {
    color: var(--color-text-muted);
    font: 540 15px/1.45 var(--font-sans);
  }
  .auth-container {
    min-width: 0;
    margin-top: clamp(24px, 4vh, 39px);
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0 12px;
    flex-wrap: wrap;
    font: 525 12px/1.5 var(--font-sans);
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
  }
  footer a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    font-weight: 625;
  }
  footer a:hover {
    color: var(--brand-text);
  }
  .account-deleted-note {
    padding: 14px;
    margin-bottom: 20px;
    border: 1px solid var(--color-border-strong);
    border-left: 3px solid var(--color-success);
    border-radius: var(--radius-btn);
    font-size: 13px;
    line-height: 1.6;
    color: var(--color-text);
  }
  /* Do not hide instructions for the second factor or account recovery. */
  .login-page :global(.login-step-name) {
    font: 680 18px/1.3 var(--font-sans);
    color: var(--color-text);
    text-align: left;
  }
  .login-page :global(.login-step-help) {
    font: 510 14px/1.5 var(--font-sans);
    color: var(--color-text-muted);
    text-align: left;
    overflow-wrap: anywhere;
  }
  .login-page
    :global(
      .cl-card:has(input[autocomplete='username'], input#identifier):not(
          :has(input[type='password'], input[data-input-otp])
        )
        .cl-header
    ) {
    display: none;
  }
  .login-page :global(.cl-identityPreviewText) {
    overflow-wrap: anywhere;
  }
  .login-page :global(.cl-formFieldRow),
  .login-page :global(.cl-otpCodeFieldInputContainer),
  .login-page :global(input) {
    scroll-margin-block: 58px 98px;
  }
  .login-page :global(.cl-footer) {
    background: transparent !important;
    border-top: 0;
  }
  .login-page :global(.cl-footerActionText),
  .login-page :global(.cl-footerItem),
  .login-page :global(.cl-footerItem p) {
    color: var(--color-text-muted) !important;
  }
  .login-page :global(.login-auth-root) {
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }
  .login-page :global(.login-auth-card) {
    width: 100%;
    max-width: 100%;
    background: transparent;
    box-shadow: none;
    border: 0;
    padding: 0;
    /* With the card padding removed, keep control borders and focus rings visible. */
    overflow: visible;
  }
  .login-page :global(.cl-cardBox) {
    width: 100%;
    max-width: 100%;
    box-shadow: none;
    border: 0;
    background: transparent;
    overflow: visible;
  }
  .login-page :global(.cl-main) {
    min-width: 0;
    overflow: visible;
  }
  .login-page :global(.cl-formFieldLabelRow) {
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 9px;
    gap: 4px 8px;
  }
  .login-page :global(.cl-badge) {
    flex-shrink: 0;
    height: auto;
    line-height: 1.5;
    overflow: visible;
  }
  .login-page :global(.cl-otpCodeFieldInputs) {
    min-width: 0;
    max-width: 100%;
  }
  .login-page :global(.cl-otpCodeFieldInput) {
    box-sizing: border-box;
    min-width: 0;
    flex-shrink: 1;
  }
  .login-page :global(.login-social-button),
  .login-page :global(.login-field-input:not([type='checkbox']):not([data-input-otp])),
  .login-page :global(.login-primary-button) {
    box-sizing: border-box;
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }
  .login-page :global(.login-social-button) {
    min-height: 46px;
    border: 1px solid var(--color-border);
    box-shadow: none;
    transition: background-color 0.15s;
  }
  .login-page :global(.login-social-text) {
    font-size: 13px;
    font-weight: 500;
    letter-spacing: 0;
  }
  .login-page :global(.login-divider) {
    background: var(--color-border);
  }
  .login-page :global(.login-secondary) {
    color: var(--color-text-muted);
    font-size: 11px;
  }
  .login-page :global(.login-field-label) {
    font-size: 14px;
    font-weight: 600;
    letter-spacing: 0;
    margin-bottom: 7px;
    color: var(--color-text);
  }
  .login-page :global(.cl-formFieldLabelRow .login-field-label) {
    margin-bottom: 0;
  }
  .login-page :global(.login-field-input:not([type='checkbox']):not([data-input-otp])) {
    min-height: 50px;
    background: var(--color-control);
    border-radius: 14px;
    border: 1px solid var(--color-border-strong);
    color: var(--color-text);
    font-size: 16px;
    box-shadow: none;
    transition: border-color 0.15s;
  }
  .login-page :global(.login-field-input:focus) {
    border-color: var(--color-text-muted);
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .login-page :global(.login-primary-button) {
    min-height: 46px;
    background: var(--action);
    color: var(--action-ink);
    box-shadow: none;
    font-size: 15px;
    font-weight: 650;
    letter-spacing: 0;
    text-transform: none;
    transition: opacity 0.15s;
  }

  .login-page :global(.login-auth-link) {
    color: var(--color-red);
    font-size: 12px;
  }
  .login-page :global(.login-identity) {
    color: var(--color-text);
  }
  .login-page :global(button:focus-visible),
  .login-page :global(a:focus-visible) {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  .login-page :global(.cl-formFieldErrorText) {
    display: block;
    margin-top: 10px;
    font-size: 14px;
    color: var(--color-danger);
    line-height: 1.5;
  }
  .login-page :global(.cl-alert) {
    border: 1px solid var(--color-border);
    border-radius: 13px;
  }
  .auth-container :global(.cl-main > .cl-alternativeMethodsBlockButton),
  .auth-container :global(.login-primary-button) {
    min-height: 46px;
    background: var(--action);
    color: var(--action-ink) !important;
  }
  .auth-container :global(.cl-alternativeMethods) {
    gap: 12px;
  }
  .auth-container :global(.cl-alternativeMethods .cl-alternativeMethodsBlockButton) {
    min-height: 46px;
    color: var(--color-text) !important;
    padding: 10px 14px;
    border: 1px solid var(--color-border-strong);
    border-radius: 13px;
    box-shadow: none;
  }
  .auth-container :global(.cl-lastAuthenticationStrategyBadge) {
    background: var(--color-bg-1);
    line-height: 1.4;
    padding: 1px 6px;
  }
  .auth-container :global(input[data-input-otp]) {
    /* Clerk captures typing on this overlay and paints the digits in separate slots. */
    opacity: 0 !important;
    font-size: 16px;
  }
  .auth-container :global(.cl-otpCodeFieldInputContainer) {
    margin-block: 14px 6px;
    width: fit-content;
    max-width: 100%;
    margin-inline: auto;
  }
  .auth-container :global(.cl-otpCodeFieldInputs) {
    display: flex;
    gap: clamp(4px, 1vw, 8px);
    justify-content: center;
  }
  .auth-container :global(.cl-otpCodeFieldInput) {
    display: grid;
    place-items: center;
    width: clamp(36px, 10.8vw, 52px);
    height: 50px;
    padding: 0;
    border: 1px solid var(--color-border-strong);
    border-radius: 13px;
    background: var(--color-bg-1);
    color: var(--color-text);
    font: 600 20px/1.2 var(--font-numeric);
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .auth-container :global(.cl-otpCodeFieldInputContainer:focus-within .cl-otpCodeFieldInputs) {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
    border-radius: 13px;
  }
  .auth-container :global(:is(input[type='checkbox'], .cl-formFieldCheckboxInput)) {
    width: 18px !important;
    min-width: 18px;
    max-width: 18px;
    height: 18px;
    min-height: 18px;
    padding: 0;
    flex: none;
    accent-color: var(--action);
  }
  .auth-container :global(.cl-formFieldRow:has(input[type='checkbox'])) {
    display: flex;
    align-items: flex-start;
    justify-content: flex-start;
    gap: 10px;
  }
  .auth-container :global(.cl-formFieldCheckboxLabel) {
    flex: 1 1 auto;
    text-align: start;
    line-height: 1.5;
    margin: 0;
  }
  @media (max-width: 850px) {
    .login-grid {
      display: block;
      padding: 0;
    }
    .login-art {
      display: none;
    }
    .workspace {
      gap: clamp(24px, 5svh, 64px);
      width: min(100%, 520px);
      margin: auto;
      min-height: 100svh;
      padding: 22px clamp(21px, 6.1vw, 48px) max(env(safe-area-inset-bottom), 16px);
    }
    .login-header {
      justify-content: space-between;
    }
    .compact {
      display: block;
      width: 122px;
    }
    .login-form-side,
    footer {
      width: 100%;
    }
    .login-form-side {
      margin-block: clamp(16px, 5.4svh, 65px) auto;
    }
    .auth-container {
      margin-top: 24px;
    }
    h1 {
      font-size: clamp(30px, 8.5vw, 39px);
    }
  }
  @media (max-height: 660px) and (max-width: 850px) {
    .workspace {
      padding-top: 10px;
      gap: 20px;
    }
    .login-form-side {
      margin-block: 0 auto;
    }
    .eyebrow {
      display: none;
    }
    .compact {
      width: 99px;
    }
    .auth-container {
      margin-top: 16px;
    }
    h1 {
      padding-top: 0;
      font-size: 28px;
    }
    .auth-container :global(.cl-main) {
      gap: 16px;
    }
    .login-page :global(.cl-footer) {
      padding-block: 8px;
    }
  }
  @media (max-height: 400px) and (max-width: 850px) {
    .auth-container :global(.cl-header) {
      margin-bottom: 12px;
    }
    .auth-container :global(.login-primary-button) {
      margin-top: 16px;
    }
    .auth-container :global(.login-step-help) {
      font-size: 13px;
    }
  }
  .auth-container :global(.login-social-button),
  .auth-container :global(.login-primary-button),
  .auth-container :global(.cl-main > .cl-alternativeMethodsBlockButton) {
    border-radius: 24px;
    transition:
      background 0.16s ease,
      color 0.16s ease,
      box-shadow 0.16s ease;
  }
  .auth-container :global(.login-primary-button:hover),
  .auth-container :global(.cl-main > .cl-alternativeMethodsBlockButton:hover) {
    background: var(--action-hover);
  }
  .auth-container :global(.login-primary-button:active),
  .auth-container :global(.cl-main > .cl-alternativeMethodsBlockButton:active) {
    background: var(--action-pressed);
  }
  .auth-container :global(.login-social-button:hover) {
    border-color: var(--color-control-border);
    background: var(--color-bg-2);
  }
  .auth-container :global(.login-social-button:active) {
    background: var(--color-bg-3);
  }
  @media (prefers-reduced-motion: reduce) {
    .login-page :global(*) {
      transition: none !important;
    }
  }
</style>
