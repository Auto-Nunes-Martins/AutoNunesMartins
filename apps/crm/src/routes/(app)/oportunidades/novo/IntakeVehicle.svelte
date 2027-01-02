<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { Check, Plus, Search, X } from 'lucide-svelte';
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import type { VehicleListItem } from '$lib/server/vehicles';
  import Reveal from '../Reveal.svelte';

  type Choice = Pick<
    VehicleListItem,
    'id' | 'brand' | 'model' | 'status' | 'licensePlate' | 'year' | 'thumbnailUrl'
  >;
  let {
    changed,
    disabled = false,
    initial = null,
  }: { changed: () => void; initial?: Choice | null; disabled?: boolean } = $props();
  let expanded = $state(false),
    loading = $state(false),
    error = $state(false);
  let value = $state(''),
    items = $state<Choice[]>([]),
    selected = $state<Choice | null>(untrack(() => initial));
  let index = $state(-1),
    repeat = $state(0);
  let toggle: HTMLButtonElement, field: HTMLInputElement;
  async function expand(open: boolean) {
    expanded = open;
    await tick();
    if (open) field?.focus({ preventScroll: true });
    else toggle?.focus({ preventScroll: true });
  }
  function pick(car: Choice | null) {
    selected = car;
    if (car) {
      expanded = false;
      value = '';
    }
    tick().then(() => {
      changed();
      toggle?.focus({ preventScroll: true });
    });
  }
  $effect(() => {
    const q = value.trim();
    repeat;
    items = [];
    index = -1;
    error = false;
    const searching = expanded && q.length > 0;
    loading = searching;
    if (!searching) return;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await sessionFetch(
          crmPath('/oportunidades/novo/verificar') + '?q=' + encodeURIComponent(q),
          { signal: ctl.signal },
        );
        if (!r.ok) throw Error();
        const rows: Choice[] = await r.json();
        if (!ctl.signal.aborted) items = rows;
      } catch {
        if (!ctl.signal.aborted) error = true;
      } finally {
        if (!ctl.signal.aborted) loading = false;
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  });
  async function keys(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      void expand(false);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (items[index]) pick(items[index]!);
      return;
    }
    if (!items.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    index =
      (e.key === 'ArrowDown' ? index + 1 : index > 0 ? index - 1 : items.length - 1) % items.length;
    await tick();
    document.getElementById('intake-car-' + index)?.scrollIntoView({ block: 'nearest' });
  }
</script>

{#snippet thumbnail(car: Choice)}
  <span class="mini"
    >{#if car.thumbnailUrl}<img src={car.thumbnailUrl} alt="" />{:else}<ModuleIcon
        type="viaturas"
        size={20}
      />{/if}</span
  >
  <span class="name"
    ><b>{car.brand} {car.model}</b>
    <small
      >{car.licensePlate ?? car.year} · {car.status === 'RESERVED'
        ? 'Reservada'
        : car.status === 'DOCS_PENDING'
          ? 'Documentação em falta'
          : 'Disponível'}</small
    ></span
  >
{/snippet}
<div class="vehicle-link">
  <input type="hidden" name="vehicleId" value={selected?.id ?? ''} />
  <div class="picked">
    <button
      type="button"
      class="choose"
      aria-expanded={expanded}
      aria-controls="stock-options"
      bind:this={toggle}
      onclick={() => expand(!expanded)}
    >
      {#if selected}{@render thumbnail(selected)}<span class="edit">Alterar</span>
      {:else}<ModuleIcon type="viaturas" size={19} />Associar viatura <Plus
          class={expanded ? 'turn' : ''}
          size={17}
          aria-hidden="true"
        />{/if}
    </button>
    {#if selected}<button
        type="button"
        title="Retirar seleção"
        class="remove"
        aria-label="Retirar viatura do pedido"
        onclick={() => pick(null)}><X size={17} aria-hidden="true" /></button
      >{/if}
  </div>
  <Reveal open={expanded} id="stock-options">
    <div class="search">
      <Search size={17} aria-hidden="true" />
      <input
        bind:this={field}
        bind:value
        type="search"
        aria-label="Procurar no stock"
        placeholder="Modelo ou matrícula"
        role="combobox"
        aria-expanded={!!value}
        aria-autocomplete="list"
        aria-controls="stock-results"
        aria-activedescendant={index >= 0 ? 'intake-car-' + index : undefined}
        onkeydown={keys}
        autocomplete="off"
      />
    </div>
    {#if value.trim()}
      <div
        class="choices"
        id="stock-results"
        role="listbox"
        aria-label="Viaturas encontradas"
        aria-busy={loading}
      >
        {#each items as item, i (item.id)}
          <button
            id={'intake-car-' + i}
            type="button"
            role="option"
            aria-selected={item.id === selected?.id}
            class:active={index === i}
            onclick={() => pick(item)}
            {disabled}
          >
            {@render thumbnail(item)}
            {#if item.id === selected?.id}<Check size={18} aria-hidden="true" />{/if}
          </button>
        {/each}
      </div>
      <div class="message" role="status">
        {#if loading}A consultar o stock…{:else if error}Consulta indisponível. <button
            type="button"
            onclick={() => repeat++}>Tentar novamente</button
          >{:else if !items.length}Sem resultados. É possível associar a viatura depois.{:else if items.length === 12}Uma
          pesquisa mais específica permite ver outras viaturas.{/if}
      </div>
    {/if}
  </Reveal>
</div>

<style>
  .vehicle-link {
    min-width: 0;
  }
  .picked,
  .choose,
  .remove,
  .choices button,
  .search {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .picked {
    gap: 4px;
  }
  button {
    cursor: pointer;
    min-height: 44px;
    border-radius: 14px;
    text-align: left;
  }
  button:focus-visible,
  .search:focus-within {
    outline: 2px solid var(--brand-focus);
    outline-offset: -2px;
  }
  .choose {
    flex: 1;
    font: 690 14px/1.35 var(--font-sans);
    padding: 4px 10px 4px 0;
  }
  .choose :global(svg:last-child),
  .edit {
    margin-left: auto;
    color: var(--brand-text);
  }
  .choose :global(.turn) {
    rotate: 45deg;
  }
  .remove {
    justify-content: center;
    flex: none;
    width: 44px;
    background: var(--color-bg-2);
  }
  .mini {
    display: grid;
    place-items: center;
    flex: none;
    width: 50px;
    height: 42px;
    border-radius: 10px;
    overflow: hidden;
    background: var(--color-bg-2);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .name {
    display: grid;
    gap: 3px;
    white-space: normal;
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .name b {
    font-size: 14px;
    font-weight: 690;
  }
  .name small,
  .edit {
    font-size: 12px;
    font-weight: 560;
  }
  .name small,
  .message {
    color: var(--color-text-muted);
  }
  .search {
    margin: 6px 0;
    min-height: 46px;
    border-radius: 14px;
    background: var(--color-bg-2);
    padding-inline: 13px;
  }
  input[type='search'] {
    width: 100%;
    min-width: 0;
    font: 500 16px/1.5 var(--font-sans);
    outline: 0;
    background: transparent;
    border: 0;
  }
  .choices {
    max-height: min(251px, 32dvh);
    overflow: auto;
    overscroll-behavior: contain;
  }
  .choices button {
    padding: 9px;
    width: 100%;
  }
  .choices .active,
  .choices button[aria-selected='true'] {
    background: var(--brand-faint);
  }
  .message {
    font-size: 13px;
  }
  .message button {
    font-weight: 690;
    color: var(--brand-text);
  }
  @media (hover: hover) and (pointer: fine) {
    button:hover {
      background: var(--color-interaction-hover);
    }
  }
  button:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    button :global(svg) {
      transition:
        background 0.16s,
        rotate 0.22s var(--ease-brand);
    }
  }
  @media (max-width: 365px) {
    .mini {
      width: 38px;
      height: 38px;
    }
    .choose {
      gap: 6px;
      padding-right: 2px;
    }
    .edit {
      font-size: 11.5px;
    }
  }
</style>
