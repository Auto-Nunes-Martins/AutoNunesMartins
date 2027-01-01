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

<div class="contact-number" class:primary>
  {#if /^\+?\d{3,15}$/.test(number)}
    <a href={'tel:' + number}><Phone size={16} /> <span>Ligar</span> {phone}</a>
  {:else}<span>{phone}</span>{/if}
  <button type="button" aria-label="Copiar número" title="Copiar número" onclick={copy}>
    {#if status === 'Número copiado.'}<Check size={18} />{:else}<Copy size={17} />{/if}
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
  a span {
    display: none;
  }
  .primary a {
    background: var(--color-red);
    padding: 0 16px;
    color: white;
  }
  .primary a span {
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
    background: var(--color-red-deep);
    text-decoration: none;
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
