<script
  lang="ts"
  generics="Vehicle extends { id: string; brand: string; model: string; licensePlate?:string|null; year:number }"
>
  import { Check, Plus, Search } from 'lucide-svelte';
  import type { Snippet } from 'svelte';
  import { unitName } from '../site/catalogue';
  import { scrollCues } from '$lib/interactions/scrollCues';

  let {
    vehicles,
    selected,
    canAdd,
    onAdd,
    query = $bindable(),
    searchLabel,
    placeholder,
    empty,
    focusTarget,
    fixedHeight = true,
    limit,
    thumbnail,
    detail,
    intro,
    footer,
  }: {
    vehicles: Vehicle[];
    selected: ReadonlySet<string>;
    canAdd: boolean;
    onAdd: (vehicle: Vehicle) => void;
    query: string;
    searchLabel: string;
    placeholder: string;
    empty: string;
    focusTarget?: string;
    fixedHeight?: boolean;
    limit?: number;
    thumbnail: Snippet<[Vehicle]>;
    detail: Snippet<[Vehicle]>;
    intro?: Snippet;
    footer?: Snippet;
  } = $props();
</script>

<section class="catalogue" class:fixed-height={fixedHeight} aria-label="Catálogo de viaturas">
  <header>
    <h2 id={focusTarget} tabindex="-1">Adicionar viaturas</h2>
    <span aria-live="polite"
      >{vehicles.length} {vehicles.length === 1 ? 'viatura' : 'viaturas'}</span
    >
  </header>
  <div class="catalogue-body">
    <label class="search">
      <Search size={16} aria-hidden="true" />
      <input type="search" aria-label={searchLabel} {placeholder} bind:value={query} />
    </label>
    {#if limit && selected.size >= limit}
      <p class="limit" role="status">
        A seleção está cheia. Retire uma viatura antes de adicionar outra.
      </p>
    {/if}
    {@render intro?.()}
    <!-- Let the keyboard scroll the overflow list even if all rows are disabled. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <ul use:scrollCues class="candidates" aria-label="Viaturas elegíveis" tabindex="0">
      {#each vehicles as vehicle (vehicle.id)}
        {@const chosen = selected.has(vehicle.id)}
        {@const name = vehicle.brand + ' ' + vehicle.model}
        {@const label = chosen
          ? `${name} adicionada · ${vehicle.licensePlate || vehicle.year}`
          : `Adicionar ${unitName(vehicle)}`}
        <li class="candidate" class:chosen>
          <div class="thumbnail">{@render thumbnail(vehicle)}</div>
          <div class="identity">
            <strong>{name}</strong>
            <span class="registration"
              >{#if vehicle.licensePlate}<b>{vehicle.licensePlate}</b>{/if}<span
                >{vehicle.year}</span
              ></span
            >
            <span>{@render detail(vehicle)}</span>
          </div>
          <button
            type="button"
            class="add-button"
            disabled={chosen || !canAdd}
            aria-label={label}
            title={label}
            onclick={() => onAdd(vehicle)}
          >
            {#if chosen}<Check size={17} aria-hidden="true" />
            {:else}<Plus size={17} aria-hidden="true" />{/if}
          </button>
        </li>
      {:else}
        <li class="empty">{empty}</li>
      {/each}
    </ul>
    {@render footer?.()}
  </div>
</section>

<style>
  .catalogue {
    align-self: start;
    min-width: 0;
    container: catalogue / inline-size;
  }
  header,
  .registration,
  .search,
  .add-button {
    display: flex;
    align-items: center;
  }
  header {
    min-height: 44px;
    gap: 14px;
    justify-content: space-between;
    margin-bottom: 12px;
  }
  h2 {
    scroll-margin-block: 110px 180px;
    font: 700 21px/1.26 var(--font-display);
    letter-spacing: -0.02em;
  }
  header span {
    font: 540 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
    white-space: nowrap;
  }
  .catalogue-body {
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    gap: 8px;
    min-height: 0;
  }
  .search {
    gap: 10px;
    padding-inline: 16px;
    border: 1px solid transparent;
    border-radius: 26px;
    color: var(--color-text-muted);
    --color-control: var(--color-bg-1);
    --crm-field-edge: transparent;
    --crm-field-focus: var(--brand-focus);
  }
  input {
    min-width: 0;
    width: 100%;
    font-size: 15px;
    color: var(--color-text);
  }
  input::placeholder {
    color: var(--color-text-muted);
  }
  .candidates {
    scroll-padding-block: 18px;
    scrollbar-width: thin;
    scrollbar-color: var(--color-border-strong) transparent;
    min-height: 0;
  }
  .fixed-height .candidates {
    max-height: max(248px, min(64rem, 100dvh - 286px));
    overflow: auto;
    padding-right: 6px;
  }
  .candidates:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
    border-radius: 10px;
  }
  .candidate {
    position: relative;
    display: grid;
    grid-template-columns: clamp(72px, 24cqw, 123px) minmax(0, 1fr) 44px;
    gap: 14px;
    align-items: center;
    padding: 15px 0;
  }
  .candidate + .candidate {
    border-top: 1px solid var(--color-border);
  }
  .thumbnail {
    display: block;
    min-width: 0;
    overflow: hidden;
    border-radius: 14px;
    aspect-ratio: 4/3;
    background: var(--color-bg-3);
  }
  .identity {
    min-width: 0;
    display: grid;
    gap: 4px;
    line-height: 1.35;
    color: var(--color-text-muted);
    font-size: 13px;
    font-weight: 510;
    overflow-wrap: anywhere;
  }
  strong {
    color: var(--color-text);
    font: 665 16px/1.34 var(--font-sans);
    text-wrap: pretty;
  }
  .registration {
    gap: 4px 11px;
    flex-wrap: wrap;
    font-size: 13px;
  }
  .registration b {
    font-weight: 620;
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
    word-break: normal;
    overflow-wrap: anywhere;
  }
  .identity > span:last-child {
    font-variant-numeric: tabular-nums;
  }
  .add-button {
    place-content: center;
    background: var(--color-text);
    color: var(--color-bg-1);
    width: 44px;
    height: 44px;
    border-radius: 50%;
    transition:
      background 0.16s ease,
      color 0.16s ease;
  }
  .add-button::after {
    content: '';
    position: absolute;
    inset: 2px 0;
    border-radius: 14px;
  }
  .chosen .add-button {
    background: var(--brand-faint);
    color: var(--brand-text);
  }
  .add-button:disabled {
    cursor: default;
  }
  .candidate:not(.chosen) .add-button:disabled {
    background: var(--color-bg-3);
    color: var(--color-text-muted);
  }
  .add-button:focus-visible {
    outline: none;
  }
  .add-button:focus-visible::after {
    outline: 2px solid var(--brand-focus);
    outline-offset: -1px;
  }
  .limit {
    color: var(--color-text-muted);
    font: 550 14px/1.45 var(--font-sans);
    padding-top: 6px;
  }
  .thumbnail:has(:global(button)) {
    z-index: 1;
  }
  .empty {
    color: var(--color-text-muted);
    padding: 24px 4px;
    line-height: 1.5;
  }
  @media (hover: hover) {
    .add-button:enabled:hover {
      background: var(--action);
      color: var(--action-ink);
    }
    .candidate:has(.add-button:enabled:hover) strong {
      color: var(--brand-text);
    }
  }
  .add-button:enabled:global([data-crm-press]) {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  .add-button:enabled:global([data-crm-press])::after {
    background: var(--color-interaction-hover);
  }
  @media (pointer: coarse) {
    input {
      font-size: 16px;
    }
  }
  @container catalogue (max-width:382px) {
    .candidate {
      gap: 10px;
      grid-template-columns: clamp(68px, 23cqw, 84px) minmax(0, 1fr) 44px;
      padding-block: 13px;
    }
    .registration {
      font-size: 12px;
      gap: 6px;
    }
    .registration b {
      letter-spacing: 0.01em;
    }
    .identity {
      font-size: 13px;
    }
    strong {
      font-size: 15px;
    }
    h2 {
      font-size: 19px;
    }
  }
  @media (max-width: 880px) {
    .fixed-height .candidates {
      max-height: none;
      overflow: visible;
      padding-right: 0;
    }
  }
</style>
