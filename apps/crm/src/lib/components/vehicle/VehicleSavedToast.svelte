<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ArrowUpRight, Check, Car, X } from 'lucide-svelte';
  let {
    title,
    label,
    detail,
    imageUrl,
    ownedUrl = false,
    crmUrl,
    onlineUrl,
    onclose,
  }: {
    title: string;
    label: string;
    detail: string;
    imageUrl?: string;
    ownedUrl?: boolean;
    crmUrl: string;
    onlineUrl?: string;
    onclose: () => void;
  } = $props();
  let failed = $state(false);
  onDestroy(() => {
    if (ownedUrl && imageUrl) URL.revokeObjectURL(imageUrl);
  });
</script>

<div class="vehicle-success saved-toast status-surface" data-tone="success">
  <strong class="saved-title">
    <a class="vehicle-link" href={crmUrl} onclick={onclose}>
      <span>{title}<span class="sr-only">. Abrir ficha da viatura no CRM</span></span>
      <span class="status-surface-icon" aria-hidden="true"><Check size={14} strokeWidth={2.5} /></span>
    </a>
  </strong>
  <button type="button" class="dismiss" aria-label="Fechar notificação" onclick={onclose}><X size={16} aria-hidden="true" /></button>
  <div class="vehicle-image saved-toast-media" aria-hidden="true">
    {#if imageUrl && !failed}<img src={imageUrl} alt="" onerror={() => failed = true} />{:else}<Car size={29} />{/if}
  </div>
  <div class="copy saved-toast-copy">
    <p>{label}</p>
    <small>{detail}</small>
    {#if onlineUrl}
      <a class="online-link" href={onlineUrl} target="_blank" rel="noopener noreferrer"><span>Ver online</span><ArrowUpRight size={16} aria-hidden="true" /></a>
    {/if}
  </div>
</div>

<style>
  @media (width > 600px) {
    :global([data-sonner-toast][data-x-position='right']:has(> .vehicle-success)) {
      right: 0;
      width: 488px;
    }
  }
  :global(body:has(.qt-bubble) [data-sonner-toaster][data-y-position='bottom']:has(.vehicle-success)) {
    bottom: max(90px, env(safe-area-inset-bottom));
  }
  @media (max-width: 767px) {
    :global(body:has(.bottom-nav) [data-sonner-toaster][data-y-position='bottom']:has(.vehicle-success)) {
      bottom: calc(68px + env(safe-area-inset-bottom));
    }
  }
  .vehicle-success {
    --saved-preview-size: clamp(72px, 22vw, 112px);
    --status-fade-strength: 4%;
    --status-fade-base: var(--color-bg-1);
    --inset: clamp(14px, 3vw, 18px);
    position: relative;
    width: 100%;
    row-gap: 14px;
    padding: var(--inset);
    border-color: var(--color-border-strong);
    box-shadow: 0 16px 46px #0003, 0 2px 6px #0002;
  }
  .dismiss {
    position: absolute;
    top: calc(var(--inset) - 7px);
    right: calc(var(--inset) - 7px);
    z-index: 2;
    width: 38px;
    height: 38px;
    border-radius: var(--radius-btn);
    display: grid;
    place-items: center;
    color: var(--color-text-muted);
  }
  .dismiss:is(:hover, :focus-visible) {
    background: var(--color-interaction-hover);
    color: var(--color-text);
  }
  .dismiss:focus-visible { outline: 2px solid currentColor; }
  .vehicle-image { color: var(--color-text-muted); }
  .saved-title {
    grid-column: 1 / -1;
    padding: 0 36px 12px 0;
    border-bottom: 1px solid var(--color-border);
    font: 650 16px/1.35 var(--font-sans);
    letter-spacing: -.02em;
    color: var(--color-text);
    overflow-wrap: anywhere;
  }
  .vehicle-link {
    display: flex;
    align-items: center;
    gap: 8px;
    color: inherit;
    text-decoration: none;
    cursor: pointer;
  }
  .vehicle-link::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    border-radius: var(--radius-card);
  }
  .vehicle-success:has(.vehicle-link:hover) {
    border-color: color-mix(in oklab, var(--status-accent) 42%, var(--color-border));
  }
  .status-surface .vehicle-link:focus-visible { outline: none; }
  .vehicle-link:focus-visible::after { outline: 2px solid currentColor; outline-offset: 3px; }
  .vehicle-link .status-surface-icon {
    display: grid;
    place-items: center;
    order: -1;
    color: var(--color-success);
    flex: 0 0 24px;
    height: 24px;
    border: 1px solid color-mix(in oklab, var(--status-accent) 28%, var(--color-border));
    border-radius: 50%;
  }
  p {
    margin: 0 0 4px;
    letter-spacing: -.01em;
    color: var(--color-text);
    font-size: 15px;
    font-weight: 700;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  small {
    color: var(--color-text-muted);
    display: block;
    font-size: 13px;
    line-height: 1.45;
  }
  .copy:has(.online-link) {
    display: grid;
    grid-template-rows: auto 1fr auto;
    align-self: stretch;
  }
  .online-link {
    position: relative;
    z-index: 2;
    display: inline-flex;
    align-items: center;
    justify-self: end;
    min-height: 28px;
    margin-top: 10px;
    padding-inline-end: 4px;
    gap: 5px;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-muted);
    text-decoration: none;
    cursor: pointer;
  }
  .online-link > span { position: relative; }
  .online-link > span::after {
    content: '';
    position: absolute;
    inset-inline-start: 0;
    inset-block-end: -2px;
    block-size: 1px;
    inline-size: 0;
    background: currentColor;
  }
  .online-link:hover > span::after { inline-size: 100%; }
  @media (prefers-reduced-motion: no-preference) {
    .vehicle-success { transition: border-color 180ms ease; }
    .dismiss { transition: background-color 160ms, color 160ms; }
    .status-surface-icon :global(svg) { animation: confirm 340ms 90ms var(--ease-brand) both; }
    @keyframes confirm {
      from { transform: scale(.72); opacity: 0; }
      to { transform: scale(1); opacity: 1; }
    }
    .online-link > span::after { transition: inline-size 340ms var(--ease-brand); }
    .online-link :global(svg) { transition: transform 220ms ease; }
    .online-link:is(:hover,:focus-visible) :global(svg) { transform: translateX(4px); }
  }
</style>
