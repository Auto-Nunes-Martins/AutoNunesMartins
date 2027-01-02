<script lang="ts">
  import '../app.css';
  import { brand } from '$lib/brand/config';
  import { palette, themeSheet } from '$lib/brand/palette';
  const themeCSS = themeSheet(brand);

  import NavigationProgress from '../../../../shared/ui/NavigationProgress.svelte';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { theme } from '$lib/stores/theme';
  import { ptPT } from '$lib/account/ptPT';
  import { ClerkProvider } from 'svelte-clerk';
  import SessionRecovery from '$lib/components/shell/SessionRecovery.svelte';
  import { Toaster } from 'svelte-sonner';
  import { toastSwipe } from '$lib/components/common/toastSwipe';
  import { installSimpleSelects } from '$lib/forms/simpleSelect';

  interface Props {
    children?: import('svelte').Snippet;
  }

  let { children }: Props = $props();

  onMount(() => {
    theme.hydrate();
    return installSimpleSelects();
  });
</script>

<svelte:head>
  <!-- All values in this sheet are validated hex colours or code constants. -->
  <svelte:element this={'style'} id="brand-colours">{themeCSS}</svelte:element>
  <meta name="theme-color" content={palette(brand, $theme)['--color-bg-0']} />
</svelte:head>
{#if $page.route.id === '/privacidade'}
  {@render children?.()}
{:else}
  <ClerkProvider localization={ptPT}>
    <NavigationProgress />
    <SessionRecovery />
    {@render children?.()}
  </ClerkProvider>
{/if}

<div class="crm-toasts" use:toastSwipe>
  <Toaster
    position="bottom-right"
    theme={$theme}
    richColors
    closeButton
    duration={4500}
    expand
    visibleToasts={5}
  />
</div>

<style>
  /* NavigationProgress is shared with the public site. These overrides
     apply only while the CRM root layout is mounted. */
  :global(html[data-theme] .navigation-progress) {
    background: color-mix(in srgb, var(--action-edge) 16%, transparent);
  }
  :global(html[data-theme] .navigation-progress > span) {
    background: var(--action-edge);
  }
  .crm-toasts :global([data-sonner-toast]) {
    transition:
      transform 240ms var(--ease-brand),
      translate 220ms var(--ease-brand),
      opacity 180ms ease,
      height 240ms var(--ease-brand),
      box-shadow 200ms ease;
  }

  .crm-toasts :global([data-sonner-toast][data-mounted='false']) {
    --y: translateY(18px);
  }

  .crm-toasts :global([data-sonner-toast]:is([data-crm-toast-drag], [data-crm-toast-exit])) {
    translate: var(--crm-toast-x, 0px) var(--crm-toast-y, 0px);
    opacity: var(--crm-toast-opacity, 1);
    user-select: none;
  }

  .crm-toasts :global([data-sonner-toast][data-crm-toast-drag]) {
    transition: none;
    cursor: grabbing;
  }

  .crm-toasts :global([data-sonner-toast][data-crm-toast-drag] a) {
    cursor: grabbing;
  }

  .crm-toasts
    :global([data-sonner-toast]:is([data-crm-toast-drag='right'], [data-crm-toast-exit='right'])) {
    --crm-toast-x: var(--crm-toast-distance);
    --crm-toast-exit-x: calc(var(--crm-toast-x) + 72px);
  }

  .crm-toasts
    :global([data-sonner-toast]:is([data-crm-toast-drag='down'], [data-crm-toast-exit='down'])) {
    --crm-toast-y: var(--crm-toast-distance);
    --crm-toast-exit-y: calc(var(--crm-toast-y) + 48px);
  }

  .crm-toasts :global([data-sonner-toast][data-swipe-out='true'][data-crm-toast-exit]) {
    /* Keep Sonner's stack offset while the card exits in the drag direction. */
    transform: var(--y);
    animation: toast-swipe-away 190ms var(--ease-brand) both;
    pointer-events: none;
  }

  @keyframes toast-swipe-away {
    to {
      translate: var(--crm-toast-exit-x, 0px) var(--crm-toast-exit-y, 0px);
      opacity: 0;
    }
  }

  :global([data-sonner-toast][data-styled='false']) {
    padding: 0 !important;
    min-height: 0 !important;
    background: transparent !important;
    border: 0 !important;
    box-shadow: none !important;
  }
  @media (max-width: 767px) {
    :global(
      html:not([data-keyboard])
        body:has(.bottom-nav)
        [data-sonner-toaster][data-y-position='bottom']
    ) {
      /* Island = 50px controls, 10px padding and 10px inset. Keep the receipt clear. */
      bottom: calc(82px + env(safe-area-inset-bottom, 0px)) !important;
    }
  }
  /* Wider toast with room to breathe; clamped to viewport so it never
     overflows. */
  :global([data-sonner-toaster]) {
    --width: min(440px, calc(100vw - 40px)) !important;
  }

  :global([data-sonner-toast][data-styled='true']) {
    --toast-accent: var(--status-fade-accent, var(--color-text-muted));
    align-items: flex-start;
    gap: 12px !important;
    padding: 14px 46px 14px 14px !important;
    min-height: 62px !important;
    border-color: color-mix(in srgb, var(--toast-accent) 25%, var(--color-border)) !important;
    border-radius: var(--radius-card) !important;
    box-shadow: var(--shadow-floating, 0 18px 38px -14px #0009) !important;
    color: var(--color-text) !important;
    font: 14px/1.5 var(--font-sans) !important;
    overflow-wrap: anywhere;
  }
  :global([data-sonner-toast][data-styled='true'] [data-title]) {
    font-weight: 650 !important;
  }
  :global([data-sonner-toast][data-styled='true'] [data-description]) {
    color: var(--color-text-muted) !important;
    font-size: 13px !important;
    margin-top: 3px !important;
  }
  :global([data-sonner-toast][data-styled='true'] [data-icon]) {
    --toast-svg-margin-start: 0px;
    --toast-svg-margin-end: 0px;
    display: grid !important;
    place-content: center;
    place-items: center;
    flex: 0 0 30px;
    width: 30px !important;
    height: 30px !important;
    margin: 0 !important;
    border-radius: var(--radius-btn);
    background: color-mix(in srgb, var(--toast-accent) 11%, transparent);
    color: var(--toast-accent);
  }
  :global([data-sonner-toast][data-styled='true'] [data-content]) {
    min-width: 0;
    padding-block: 4px;
  }
  :global([data-sonner-toast][data-styled='true'].task-move-toast) {
    --width: min(520px, calc(100vw - 40px));
    align-items: center;
    min-height: 84px !important;
    padding: 18px 48px 18px 18px !important;
    font-size: 16px !important;
  }
  :global([data-sonner-toast][data-styled='true'].task-move-toast [data-icon]) {
    flex-basis: 40px;
    width: 40px !important;
    height: 40px !important;
  }
  :global([data-sonner-toast][data-styled='true'].task-move-toast [data-icon] > svg) {
    width: 24px;
    height: 24px;
  }
  @media (width > 600px) {
    :global([data-sonner-toast][data-x-position='right'].task-move-toast) {
      right: 0;
    }
  }
  @media (max-width: 600px) {
    :global([data-sonner-toast][data-styled='true'].task-move-toast) {
      width: calc(100vw - 32px);
    }
  }
  :global([data-sonner-toast][data-styled='true'] [data-close-button]) {
    left: auto !important;
    right: 7px !important;
    top: 7px !important;
    transform: none !important;
    width: 32px !important;
    height: 32px !important;
    border: 0 !important;
    border-radius: var(--radius-btn) !important;
    background: transparent !important;
    color: var(--color-text-muted) !important;
  }
  :global([data-sonner-toast][data-styled='true'] [data-close-button]:hover) {
    background: var(--color-interaction-hover) !important;
    color: var(--color-text) !important;
  }
  :global([data-sonner-toast][data-styled='true'] [data-close-button]:focus-visible) {
    outline: 2px solid var(--toast-accent);
    outline-offset: -2px;
  }
  :global(
    [data-sonner-toast][data-styled='true']:is(.sale-registered, .brief-notice) [data-close-button]
  ) {
    width: 44px !important;
    height: 44px !important;
    top: calc(50% - 22px) !important;
  }
  :global([data-sonner-toast].linked-toast [data-close-button]) {
    z-index: 2;
  }
</style>
