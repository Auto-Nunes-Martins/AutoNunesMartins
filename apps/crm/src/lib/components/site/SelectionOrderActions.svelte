<script lang="ts">
  import { tick } from 'svelte';
  import { ArrowUp, ArrowDown, CircleMinus } from 'lucide-svelte';
  import { focusUnit } from './catalogue';
  let {
    index,
    count,
    kind,
    disabled = false,
    removeLabel,
    onmove,
    onremove,
  }: {
    index: number;
    count: number;
    kind: 'campanha' | 'destaque';
    disabled?: boolean;
    removeLabel?: string;
    onmove: (direction: -1 | 1) => void;
    onremove: () => void;
  } = $props();
  let tools: HTMLDivElement;
  async function move(where: -1 | 1, control: HTMLButtonElement) {
    const keyboard = control.matches(':focus-visible');
    onmove(where);
    if (!keyboard) return;
    await tick();
    const target = control.disabled
      ? tools.querySelector<HTMLButtonElement>('.order:enabled')
      : control;
    focusUnit(target);
  }
</script>

<div class="row-actions" bind:this={tools}>
  {#if count > 1}
    <button
      type="button"
      class="order"
      aria-label={`Subir ${kind} ${index + 1}`}
      title="Subir"
      disabled={disabled || index === 0}
      onclick={(e) => move(-1, e.currentTarget)}
    >
      <ArrowUp size={18} aria-hidden="true" />
    </button>
    <button
      type="button"
      class="order"
      aria-label={`Descer ${kind} ${index + 1}`}
      title="Descer"
      disabled={disabled || index === count - 1}
      onclick={(e) => move(1, e.currentTarget)}
    >
      <ArrowDown size={18} aria-hidden="true" />
    </button>
  {/if}
  <button
    type="button"
    class="retire"
    aria-label={removeLabel ?? `Retirar ${kind} ${index + 1}`}
    title={kind === 'destaque' ? 'Retirar dos destaques' : 'Retirar das campanhas'}
    {disabled}
    onclick={onremove}
  >
    <CircleMinus size={16} aria-hidden="true" /><span>Retirar</span>
  </button>
</div>

<style>
  .row-actions {
    display: flex;
    align-items: center;
    flex: none;
    gap: 1px;
  }
  button {
    display: grid;
    place-items: center;
    position: relative;
    width: 44px;
    height: 44px;
    isolation: isolate;
    color: var(--color-text);
    border-radius: 50%;
    scroll-margin-block: 110px 196px;
  }
  button::before {
    content: '';
    position: absolute;
    inset: 2px;
    z-index: -1;
    background: var(--color-bg-1);
    border-radius: 50%;
    transition:
      background 0.16s ease,
      transform 0.15s var(--ease-brand);
  }
  button:disabled {
    color: var(--color-text-muted);
    opacity: 0.45;
  }
  button:disabled::before {
    background: none;
  }
  .retire {
    color: var(--color-text-muted);
    width: auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 76px;
    padding: 0 6px;
    border-radius: 22px;
    font: 610 13px/1.35 var(--font-sans);
  }
  .retire::before {
    background: none;
    border-radius: 22px;
  }
  @container curation (max-width:324px) {
    .retire {
      min-width: 68px;
      font-size: 12px;
      padding-inline: 3px;
      gap: 4px;
    }
  }
  @media (hover: hover) {
    button:enabled:hover::before {
      background: var(--color-bg-3);
    }
    .retire:enabled:hover {
      color: var(--color-danger);
    }
  }
  button:enabled:global([data-crm-press])::before {
    transform: scale(0.88);
    background: var(--color-interaction-active);
  }
  button:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: -2px;
  }
</style>
