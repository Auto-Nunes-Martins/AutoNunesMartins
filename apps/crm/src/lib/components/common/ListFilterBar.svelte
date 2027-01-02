<script lang="ts">
  import { ChevronDown, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { tick, untrack, type Snippet } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import Panel from './Panel.svelte';

  let {
    label,
    placeholder,
    shortPlaceholder = 'Procurar',
    resetInside = false,
    value,
    onSearch,
    onCommit,
    onClear,
    compact = false,
    focusSearchOnClear = true,
    onBlur,
    active = [],
    inlineSummary = false,
    children,
    disabled = false,
    searchId,
  }: {
    label: string;
    placeholder: string;
    shortPlaceholder?: string;
    resetInside?: boolean;
    value: string;
    onSearch: (value: string) => void;
    onCommit: () => void;
    onClear?: () => void;
    compact?: boolean;
    focusSearchOnClear?: boolean;
    onBlur?: () => void;
    active?: [string | undefined | false, () => void][];
    inlineSummary?: boolean;
    children?: Snippet;
    disabled?: boolean;
    searchId?: string;
  } = $props();

  const uid = $props.id();
  const wide = new MediaQuery('(min-width: 1024px)', true);
  let expanded = $state<boolean>();
  let inlineOpen = $state(false);
  const open = $derived(inlineSummary ? inlineOpen : (expanded ?? (!compact && wide.current)));
  const applied = $derived(active.filter(([name]) => name));
  const appliedNames = $derived(applied.map(([name]) => name).join(', '));
  let toggle = $state<HTMLButtonElement>();
  let search: HTMLInputElement;
  type Summary = { label: string; count: number };
  const selection = $derived({ label: applied[0]?.[0] || '', count: applied.length });
  let leaving = $state.raw<Summary>();
  const shown = $derived(leaving ?? selection);

  // The caption and chevron stay mounted. Measure once on each side of the
  // update. Flex and a single clipping window do the rest, also in reverse.
  $effect.pre(() => {
    const button = toggle;
    if (!inlineSummary || !button || button.dataset.summary === appliedNames) return;
    const previous = {
      label: button.querySelector('.selection-name')?.textContent ?? '',
      count: Number(button.dataset.count),
    };
    const next = untrack(() => selection);
    const width = button.getBoundingClientRect().width;
    for (const motion of button.getAnimations()) {
      if (motion.id === 'filter-width') motion.cancel();
    }
    leaving = undefined;
    delete button.dataset.reveal;
    if (prefersReducedMotion.current) return;

    let cancelled = false;
    void tick().then(() => {
      if (cancelled || !button.isConnected) return;
      const end = button.getBoundingClientRect().width;
      if (Math.abs(end - width) < 0.5) return;
      if (
        !next.label ||
        (next.count === 1 && previous.count > 1 && previous.label === next.label)
      ) {
        leaving = previous;
      }
      button.dataset.reveal = '';
      const motion = button.animate([{ width: width + 'px' }, { width: end + 'px' }], {
        id: 'filter-width',
        duration: 175,
        easing: 'cubic-bezier(.22,.72,.26,1)',
      });
      motion.onfinish = () => {
        if (cancelled) return;
        leaving = undefined;
        delete button.dataset.reveal;
      };
    });
    return () => {
      cancelled = true;
    };
  });
</script>

<Panel>
  <fieldset
    class="filter-bar"
    class:automatic={!compact && !inlineSummary && expanded === undefined}
    class:inline-summary={inlineSummary}
    {disabled}
    aria-label={label}
  >
    <div class="filter-search">
      <label class="search-field crm-lookup">
        <Search size={18} aria-hidden="true" />
        <input
          bind:this={search}
          id={searchId}
          type="search"
          aria-label={label}
          placeholder={wide.current ? placeholder : shortPlaceholder}
          title={placeholder}
          {value}
          oninput={(event) => onSearch(event.currentTarget.value)}
          onblur={onBlur}
          onkeydown={(event) => {
            if (event.key === 'Enter' && !event.isComposing) onCommit();
          }}
        />
      </label>
      {#if children}
        <button
          type="button"
          bind:this={toggle}
          class="filter-toggle"
          data-summary={inlineSummary ? appliedNames : undefined}
          data-count={inlineSummary ? shown.count : undefined}
          aria-controls={uid}
          aria-expanded={open}
          onclick={() => {
            if (inlineSummary) inlineOpen = !inlineOpen;
            else expanded = !open;
          }}
          title={inlineSummary && appliedNames ? appliedNames : 'Filtros'}
        >
          <SlidersHorizontal size={18} aria-hidden="true" />
          {#if inlineSummary}
            <span class="filter-copy" aria-hidden="true">
              <span class="caption">Filtros</span>
              {#if shown.label}
                <span class="filter-text">
                  <span class="selection-name">{shown.label}</span>
                  {#if shown.count > 1}<span class="extra">+{shown.count - 1}</span>{/if}
                </span>
              {/if}
            </span>
            <span class="sr-only"
              >{appliedNames ? 'Filtros ativos · ' + appliedNames : 'Filtros'}</span
            >
          {:else}
            <span class="toggle-label">Filtros</span>
            <span class="indicator">
              {#key applied.length}<span class="count" class:empty={!applied.length}
                  >{applied.length}</span
                >{/key}
            </span>
          {/if}
          <ChevronDown size={15} class="chevron" aria-hidden="true" />
        </button>
      {/if}
      {#if !resetInside}{@render reset()}{/if}
    </div>
    {#snippet reset()}
      <button
        type="button"
        class="clear-filters"
        aria-label={children ? 'Limpar filtros' : 'Limpar pesquisa'}
        title={children ? 'Limpar filtros' : 'Limpar pesquisa'}
        disabled={!onClear}
        onclick={(event) => {
          if (focusSearchOnClear) search.focus();
          // Clearing the last filter disables this button. Keep keyboard focus nearby.
          else if (event.detail === 0) toggle?.focus({ preventScroll: true });
          else search.blur();
          onClear?.();
        }}
      >
        {#if children}<RotateCcw size={15} aria-hidden="true" />{:else}<X
            size={15}
            aria-hidden="true"
          />{/if}
        <span>{resetInside ? 'Limpar filtros' : 'Limpar'}</span>
      </button>
    {/snippet}
    {#if children}
      <div class="reveal" class:open id={uid} inert={!open} aria-hidden={!open}>
        <div>
          <div class="filter-options">
            {@render children()}
            {#if resetInside}<div class="filter-actions">{@render reset()}</div>{/if}
          </div>
        </div>
      </div>
      {#if !inlineSummary && applied.length}
        <div class="reveal selection" class:open={!open} inert={open} aria-hidden={open}>
          <div>
            <div class="summary">
              {#each applied as [name, remove]}
                <button
                  type="button"
                  aria-label={'Retirar filtro ' + name}
                  onclick={() => {
                    toggle?.focus({ preventScroll: true });
                    remove();
                  }}>{name}<X size={14} aria-hidden="true" /></button
                >
              {/each}
            </div>
          </div>
        </div>
      {/if}
    {/if}
  </fieldset>
</Panel>

<style>
  .filter-bar {
    min-width: 0;
    container: list-controls / inline-size;
    padding: 18px 20px;
    background: linear-gradient(
      110deg,
      color-mix(in srgb, var(--color-text) 3%, transparent),
      transparent 55%
    );
  }
  .filter-actions {
    display: flex;
    justify-content: flex-end;
  }
  .filter-actions .clear-filters {
    font-size: 14px;
    min-width: 0;
    width: auto;
    padding-inline: 12px;
  }
  .filter-actions .clear-filters span {
    display: inline;
    position: static;
    clip-path: none;
    overflow: visible;
    width: auto;
    height: auto;
  }
  .filter-search,
  .search-field,
  button {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .search-field {
    flex: 1;
    min-width: 0;
    padding-inline: 13px;
    border: 1px solid var(--color-border);
    border-radius: var(--crm-field-radius, var(--radius-card));
    color: var(--color-text-muted);
  }
  .search-field :global(svg) {
    flex: none;
    transition: color 180ms;
  }
  .search-field:focus-within {
    color: var(--color-text);
  }
  .search-field input {
    width: 100%;
    color: var(--color-text);
    font-size: 14px;
  }
  .search-field input::placeholder {
    color: var(--color-text-faint);
  }
  button {
    justify-content: center;
    min-height: 44px;
    padding-inline: 12px;
    gap: 8px;
    color: var(--color-text-muted);
    border-radius: var(--radius-btn);
    font: 600 13px/1.3 var(--font-sans);
    transition:
      background-color 180ms,
      border-color 180ms,
      color 180ms;
  }
  .filter-toggle {
    border: 1px solid var(--color-border);
    color: var(--color-text);
  }
  .filter-toggle[aria-expanded='true'] {
    background: var(--color-bg-3);
    border-color: var(--color-border-strong);
  }
  .indicator:has(.empty) {
    display: none;
  }
  .filter-toggle {
    min-width: 139px;
  }
  @container list-controls (max-width:510px) {
    .filter-toggle {
      min-width: 116px;
    }
  }
  .filter-toggle :global(svg:first-child) {
    color: var(--color-text-muted);
  }
  button:focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: 1px;
  }
  .filter-toggle :global(.chevron) {
    color: var(--color-text-muted);
  }
  .filter-toggle[aria-expanded='true'] :global(.chevron) {
    transform: rotate(180deg);
  }
  .indicator,
  .count {
    display: grid;
    width: 21px;
    height: 21px;
    place-items: center;
  }
  .count {
    background: color-mix(in srgb, var(--color-text) 10%, transparent);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    border-radius: 4px;
  }
  button:disabled {
    opacity: 0.48;
    cursor: default;
  }
  @media (hover: hover) {
    button:enabled:hover {
      background: var(--color-interaction-hover);
      border-color: var(--color-border-strong);
      color: var(--color-text);
    }
  }
  button:enabled:active {
    background: var(--color-bg-2);
  }
  .reveal {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .reveal.open {
    grid-template-rows: 1fr;
    opacity: 1;
  }
  .reveal > div {
    min-height: 0;
    min-width: 0;
    overflow: clip;
  }
  /* Match the compact first paint before the media query hydrates. */
  @media (max-width: 1023px) {
    .automatic .reveal:not(.selection) {
      grid-template-rows: 0fr;
      opacity: 0;
    }
    .automatic .selection {
      grid-template-rows: 1fr;
      opacity: 1;
    }
  }
  .summary {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 12px 3px 3px;
  }
  .summary button {
    background: var(--color-bg-2);
    border: 1px solid var(--color-border);
    border-radius: 6px;
    color: var(--color-text);
    font-weight: 500;
    min-height: 32px;
    max-width: 100%;
    overflow-wrap: anywhere;
    padding: 5px 9px;
  }
  .summary :global(svg) {
    flex: none;
    color: var(--color-text-muted);
  }
  @media (pointer: coarse) {
    .summary button {
      min-height: 40px;
    }
  }
  .filter-options {
    display: grid;
    gap: 16px;
    margin-top: 16px;
    padding: 16px 4px 4px;
    border-top: 1px solid var(--color-border);
    min-width: 0;
    grid-template-columns: minmax(0, 1fr);
  }
  .filter-options :global(.list-filter-fields) {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 155px), 1fr));
    gap: 12px 16px;
  }
  .filter-options :global(.list-filter-fields > label) {
    display: grid;
    align-content: end;
    gap: 6px;
    min-width: 0;
  }
  .filter-options :global(.list-filter-fields .crm-field-caption) {
    margin: 0;
    font-size: 13px;
  }
  .filter-options :global(.applied > .crm-field-caption) {
    color: var(--color-text);
  }
  .filter-options :global(.list-filter-control) {
    width: 100%;
    min-width: 0;
  }
  @container list-controls (max-width: 690px) {
    .filter-options :global(.list-filter-fields) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .filter-options :global(.list-filter-fields > label:first-child:nth-last-child(odd)) {
      grid-column: 1 / -1;
    }
    .filter-options :global(.list-filter-fields > label:has(> select)) {
      grid-column: 1 / -1;
    }
  }
  @container list-controls (max-width: 510px) {
    .filter-search {
      gap: 6px;
    }
    .clear-filters span {
      display: none;
    }
    .clear-filters {
      padding-inline: 0;
      width: 44px;
    }
    .filter-toggle {
      padding-inline: 8px;
      gap: 5px;
    }
    .filter-toggle :global(svg:first-child) {
      display: none;
    }
    .filter-options {
      padding-top: 12px;
      gap: 14px;
      margin-top: 12px;
    }
    .filter-options :global(.list-filter-fields) {
      column-gap: 10px;
    }
    .search-field {
      padding-inline: 9px;
      gap: 7px;
    }
  }
  @container list-controls (max-width: 415px) {
    .filter-options :global(.list-filter-fields > label:has(.crm-date-control)) {
      grid-column: 1 / -1;
    }
  }
  @container list-controls (max-width: 305px) {
    .filter-options :global(.list-filter-fields) {
      grid-template-columns: 1fr;
    }
    .filter-toggle {
      min-width: 60px;
    }
    .filter-toggle :global(svg:first-child) {
      display: block;
    }
    .filter-toggle :global(.chevron) {
      display: none;
    }
    .toggle-label {
      position: absolute;
      clip-path: inset(50%);
    }
  }
  @media (max-width: 767px) {
    .filter-bar {
      padding: 12px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .filter-bar:not(.automatic) .reveal {
      transition:
        grid-template-rows 310ms var(--ease-brand),
        opacity 210ms ease;
    }
    .filter-toggle :global(.chevron) {
      transition: transform 280ms var(--ease-brand);
    }
    .filter-toggle:active :global(svg:first-child) {
      scale: 0.9;
    }
    .filter-toggle :global(svg:first-child) {
      transition: scale 160ms var(--ease-brand);
    }
    .count {
      animation: count-in 200ms var(--ease-brand);
    }
    @keyframes count-in {
      from {
        opacity: 0;
        transform: translateY(3px);
      }
    }
  }
  .inline-summary {
    padding: 10px 12px;
  }
  @media (prefers-reduced-motion: reduce) {
    /* Avoid the one-frame transition: all from the CRM duration reset. */
    .inline-summary,
    .inline-summary :global(*) {
      transition-property: none !important;
    }
  }
  .inline-summary .filter-toggle {
    min-width: 0;
    max-width: 48%;
    gap: 9px;
    border-color: var(--crm-field-edge);
    border-radius: var(--crm-field-radius);
  }
  .inline-summary .filter-toggle[aria-expanded='true'] {
    background: var(--color-bg-3);
    border-color: var(--color-border-strong);
  }
  @container list-controls (width > 650px) {
    .inline-summary .selection-name {
      color: color-mix(in srgb, var(--color-text) 55%, var(--color-text-muted));
      border-left-color: var(--color-border);
    }
  }
  .inline-summary .filter-toggle :global(svg) {
    flex: none;
  }
  .filter-copy,
  .filter-text {
    display: flex;
    position: relative;
    align-items: center;
    gap: inherit;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
  }
  .filter-copy {
    flex: 1 1 auto;
    min-height: 1.5em;
  }
  .caption,
  .extra {
    flex: none;
  }
  .filter-text {
    flex: 1 1 auto;
  }
  /* The divider and first letter enter together behind the moving caption. */
  .filter-toggle:global([data-reveal]) .selection-name {
    flex: none;
  }
  .selection-name {
    min-width: 0;
    max-width: 18ch;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    border-left: 1px solid var(--color-border-strong);
    padding-left: 10px;
  }
  .extra {
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
  }
  @container list-controls (max-width: 650px) {
    .inline-summary .filter-toggle {
      padding-inline: 8px;
      gap: 6px;
      font-size: 12px;
    }
    .inline-summary .filter-toggle :global(svg:first-child) {
      display: block;
    }
    .inline-summary .filter-copy:has(.selection-name) .caption,
    .inline-summary .clear-filters span {
      display: none;
    }
    .inline-summary .clear-filters {
      padding: 0;
      width: 44px;
    }
    .selection-name {
      border: 0;
      padding: 0;
    }
  }
  @media (max-width: 767px) {
    .inline-summary {
      padding: 7px;
    }
  }
  @container list-controls (max-width: 370px) {
    .inline-summary .filter-search {
      gap: 4px;
    }
    .inline-summary .filter-toggle {
      gap: 5px;
      padding-inline: 7px;
    }
    .inline-summary .filter-toggle :global(.chevron) {
      display: block;
    }
    .inline-summary .search-field {
      padding-inline: 7px;
    }
    .inline-summary .search-field input {
      font-size: 16px;
    }
  }
  @container list-controls (max-width: 315px) {
    .inline-summary .filter-toggle :global(svg:first-child) {
      display: none;
    }
    .inline-summary .search-field :global(svg) {
      display: none;
    }
    .inline-summary .filter-toggle {
      max-width: 44%;
    }
  }
  @container list-controls (max-width:260px) {
    .filter-search .search-field {
      padding-inline: 7px;
      gap: 4px;
    }
    .filter-search .search-field :global(svg) {
      display: none;
    }
    .filter-search .search-field input {
      padding-inline: 1px;
    }
  }
</style>
