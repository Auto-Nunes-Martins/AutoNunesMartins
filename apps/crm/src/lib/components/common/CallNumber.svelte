<script lang="ts">
  import { Check, Copy, Phone } from 'lucide-svelte';
  import { onDestroy } from 'svelte';
  let { phone, primary = false }: { phone: string; primary?: boolean } = $props();
  const number = $derived(phone.replace(/[^+\d]/g, ''));
  let status = $state('');
  let reset: ReturnType<typeof setTimeout>;
  onDestroy(() => clearTimeout(reset));
  async function copy() {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(phone);
      status = 'Número copiado.';
    } catch {
      status = 'Selecione o número para o copiar.';
    }
    reset = setTimeout(() => (status = ''), 3200);
  }
</script>

<div class="contact-number" class:primary class:international={phone.length > 12}>
  {#if /^\+?\d{3,15}$/.test(number)}
    <a href={'tel:' + number} aria-label={'Ligar ' + phone}
      ><span class="call"><Phone size={16} aria-hidden="true" /><span>Ligar</span></span>
      <bdi>{phone}</bdi></a
    >
  {:else}<span>{phone}</span>{/if}
  <button type="button" aria-label="Copiar número" title="Copiar número" onclick={copy}>
    {#if status === 'Número copiado.'}<Check size={18} aria-hidden="true" />{:else}<Copy
        size={17}
        aria-hidden="true"
      />{/if}
  </button>
  <small role="status">{status}</small>
</div>

<style>
  .contact-number {
    display: flex;
    align-items: center;
    gap: 4px 8px;
    flex-wrap: wrap;
    font-size: 14px;
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
  }
  a,
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    min-width: 44px;
    gap: 8px;
    font-weight: 650;
    border-radius: var(--radius-btn);
  }
  a {
    user-select: text;
    overflow-wrap: anywhere;
  }
  .call {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .call span {
    display: none;
  }
  bdi {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .primary a {
    flex-wrap: wrap;
    row-gap: 2px;
    max-width: 100%;
  }
  .primary a {
    background: var(--action);
    padding: 0 16px;
    color: var(--action-ink);
  }
  .primary .call span {
    display: inline;
  }
  a:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  button:hover {
    background: var(--color-interaction-hover);
  }
  .primary a:hover {
    background: var(--action-hover);
    text-decoration: none;
  }
  .primary a:global([data-crm-press]) {
    background: var(--action-pressed);
  }
  .primary :global(svg) {
    flex: none;
  }
  small {
    color: var(--color-text-muted);
    font-size: 13px;
  }
  small:empty {
    display: none;
  }
  :is(a, button):focus-visible {
    outline: 2px solid var(--color-info);
    outline-offset: 2px;
  }
  @media (prefers-reduced-motion: no-preference) {
    a,
    button,
    :global(svg) {
      transition:
        background 0.16s,
        scale 0.2s var(--ease-brand);
    }
    :is(button, a):global([data-crm-press]) :global(svg) {
      scale: 0.8;
      transition-duration: 0.065s;
    }
  }
</style>
