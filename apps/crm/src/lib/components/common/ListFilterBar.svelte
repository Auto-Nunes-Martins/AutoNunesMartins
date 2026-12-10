<script lang="ts">
  import { Search, X } from 'lucide-svelte';
  import type { Snippet } from 'svelte';
  import Panel from './Panel.svelte';

  let {
    label,
    placeholder,
    value,
    onSearch,
    onCommit,
    onClear,
    children,
  }: {
    label: string;
    placeholder: string;
    value: string;
    onSearch: (value: string) => void;
    onCommit: () => void;
    onClear?: () => void;
    children?: Snippet;
  } = $props();
  let search = $state<HTMLInputElement>();
</script>

<Panel>
  <div class="filter-bar">
    <div class="filter-search">
      <label class="search-field">
        <Search size={16} aria-hidden="true" />
        <input
          bind:this={search}
          type="search"
          aria-label={label}
          {placeholder}
          {value}
          oninput={(event) => onSearch(event.currentTarget.value)}
          onkeydown={(event) => {
            if (event.key === 'Enter') onCommit();
          }}
        />
      </label>
      {#if onClear}
        <button
          type="button"
          class="crm-secondary clear-filters"
          onclick={() => {
            search?.focus();
            onClear?.();
          }}
        >
          <X size={14} aria-hidden="true" />
          Limpar
        </button>
      {/if}
    </div>
    {#if children}
      <div class="filter-options">{@render children()}</div>
    {/if}
  </div>
</Panel>

<style>
  .filter-bar {
    display: grid;
    gap: 12px;
    padding: 14px;
  }
  .filter-search {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .search-field {
    display: flex;
    flex: 1 1 10rem;
    align-items: center;
    gap: 10px;
    min-width: 0;
    min-height: 44px;
    padding-inline: 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-elevated);
    color: var(--color-text-muted);
  }
  .search-field :global(svg) {
    flex: none;
  }
  .search-field:focus-within {
    border-color: var(--color-red);
  }
  .search-field input {
    flex: 1;
    width: 100%;
    min-width: 0;
    min-height: 42px;
    padding: 0;
    background: transparent;
    color: var(--color-text);
    font-size: 13px;
    outline: none;
  }
  .search-field input::placeholder {
    color: var(--color-text-faint);
  }
  .clear-filters {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    gap: 6px;
    padding-inline: 12px;
    border-radius: var(--radius-btn);
    color: var(--color-text-muted);
    font-size: 12px;
    font-weight: 550;
    white-space: nowrap;
  }
  .filter-options {
    display: grid;
    gap: 10px;
    min-width: 0;
    padding-block-start: 12px;
    border-block-start: 1px solid var(--color-border);
  }
  .filter-options :global(.list-filter-fields) {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
    gap: 8px 12px;
  }
  .filter-options :global(.list-filter-fields > label) {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .filter-options :global(.list-filter-control) {
    width: 100%;
    min-width: 0;
    min-height: 40px;
    padding-inline: 8px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-elevated);
    color: var(--color-text);
    font-size: 13px;
  }
  .filter-options :global(.list-filter-fields > .applied .list-filter-control) {
    border-color: color-mix(in srgb, var(--color-red) 40%, var(--color-border));
  }
  @media (max-width: 767px) {
    .filter-bar {
      padding: 12px;
    }
    .filter-options :global(.list-filter-fields) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .filter-options :global(.list-filter-fields > label:first-child) {
      grid-column: 1 / -1;
    }
  }
  @media (max-width: 359px) {
    .filter-options :global(.list-filter-fields) {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
