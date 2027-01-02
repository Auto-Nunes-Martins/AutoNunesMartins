<script lang="ts">
  import { page } from '$app/state';
  import { untrack } from 'svelte';
  import { Archive, Search, SlidersHorizontal, X } from 'lucide-svelte';
  import { saleOriginLabels, saleOriginSchema } from '@anm/types/sale';
  import type { BalanceFilter, SaleListParams } from '$lib/server/sales';
  import { crmPath } from '$lib/paths';
  import type { filterNavigation } from '$lib/lists/filterNavigation';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import { formatDate } from '$lib/utils/format';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import DatePresets from '$lib/components/common/DatePresets.svelte';
  import ExportMenu from '$lib/components/common/ExportMenu.svelte';
  import Reveal from '../oportunidades/Reveal.svelte';

  let {
    filters,
    navigation,
    onclear,
    active,
    updating,
  }: {
    filters: SaleListParams;
    navigation: ReturnType<typeof filterNavigation>;
    onclear: () => void;
    active: boolean;
    updating: boolean;
  } = $props();
  const tabs = [
    { value: undefined, label: 'Todas' },
    { value: 'PENDING', label: 'Por marcar' },
    { value: 'SCHEDULED', label: 'Agendadas' },
    { value: 'DELIVERED', label: 'Entregues' },
  ] as const;
  const balanceLabels: Record<BalanceFilter, string> = {
    DUE: 'Por receber',
    UNVERIFIED: 'Saldo por confirmar',
    CREDIT: 'Crédito a rever',
    SETTLED: 'Saldo liquidado',
  };
  const uid = $props.id();
  let toggle: HTMLButtonElement;
  let open = $state(false);
  let input: HTMLInputElement;
  let query = $state(untrack(() => filters.q ?? ''));
  let sent = $state<string[]>([]);
  $effect(() => {
    const value = filters.q ?? '';
    untrack(() => {
      const at = sent.indexOf(value);
      if (at >= 0) {
        sent = sent.slice(at + 1);
        return;
      }
      query = value;
      sent = [];
    });
  });
  const tags = $derived(
    [
      { field: 'dateFrom', label: filters.dateFrom && 'Desde ' + formatDate(filters.dateFrom) },
      { field: 'dateTo', label: filters.dateTo && 'Até ' + formatDate(filters.dateTo) },
      { field: 'origin', label: filters.origin && saleOriginLabels[filters.origin] },
      { field: 'websiteContact', label: filters.websiteContact && 'Com pedido do site' },
      {
        field: 'balance',
        label: filters.followUp !== '1' && filters.balance && balanceLabels[filters.balance],
      },
    ].filter((tag) => tag.label),
  );
  function find(value: string) {
    query = value;
    sent = [...sent.slice(-30), value];
    navigation.set('q', value || undefined, true);
  }
  let searchForm: HTMLFormElement;
  function close() {
    open = false;
    toggle.focus({ preventScroll: true });
  }
  function clear() {
    sent = [];
    query = '';
    onclear();
    input.focus({ preventScroll: true });
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (
      e.key === 'Escape' &&
      open &&
      !e.defaultPrevented &&
      e.target instanceof Element &&
      (searchForm.contains(e.target) || toggle === e.target)
    ) {
      e.preventDefault();
      close();
    }
  }}
/>
{#snippet utilities(inFlow = false)}
  <a class="cancelled" href={crmPath('/vendas/anuladas')} aria-label="Vendas anuladas">
    <Archive size={16} aria-hidden="true" />Anuladas
  </a>
  <div inert={updating} class="exports">
    <ExportMenu
      {inFlow}
      baseHref={crmPath('/vendas/export')}
      label="Exportar lista"
      extraQuery={page.url.search}
    />
  </div>
{/snippet}
<div class="tools">
  <div class="lookup">
    <div class="search crm-lookup">
      <Search size={18} aria-hidden="true" />
      <input
        bind:this={input}
        type="search"
        aria-label="Pesquisar vendas"
        placeholder="Viatura, cliente ou fatura"
        autocomplete="off"
        title="Matrícula, viatura, cliente, NIF ou fatura"
        value={query}
        oninput={(e) => find(e.currentTarget.value)}
        onkeydown={(e) => {
          if (e.key === 'Enter' && !e.isComposing) navigation.flush();
        }}
      />
      {#if query}<button
          type="button"
          class="erase"
          aria-label="Limpar pesquisa"
          title="Limpar pesquisa"
          onclick={() => {
            find('');
            input.focus();
          }}><X size={17} aria-hidden="true" /></button
        >{/if}
    </div>
    <button
      type="button"
      class="filter-toggle"
      bind:this={toggle}
      aria-expanded={open}
      aria-controls={uid}
      title="Filtros e opções de vendas"
      aria-label="Filtros de vendas"
      class:applied={tags.length > 0}
      onclick={() => (open = !open)}
    >
      <SlidersHorizontal size={18} aria-hidden="true" /><span>Filtros</span>
      {#if tags.length}<b>{tags.length}</b>{/if}
    </button>
  </div>
  <div class="actions">{@render utilities()}</div>
  <nav class="crm-filter-line deliveries" aria-label="Entregas" use:selectionTrack>
    {#each tabs as tab}
      <button
        type="button"
        aria-pressed={filters.deliveryStatus === tab.value}
        onclick={() => navigation.set('deliveryStatus', tab.value)}>{tab.label}</button
      >
    {/each}
  </nav>
</div>
<Reveal {open} id={uid}>
  <form
    bind:this={searchForm}
    role="search"
    aria-label="Filtros da lista de vendas"
    onsubmit={(e) => {
      e.preventDefault();
      navigation.flush();
      close();
    }}
  >
    <DatePresets
      from={filters.dateFrom}
      to={filters.dateTo}
      onChange={(dateFrom, dateTo) => navigation.setMany({ dateFrom, dateTo })}
    />
    <div class="fields">
      <label
        >Origem do negócio
        <select
          value={filters.origin ?? ''}
          onchange={(e) => navigation.set('origin', e.currentTarget.value || undefined)}
        >
          <option value="">Todas as origens</option>
          {#each saleOriginSchema.options as value (value)}
            <option {value}>{saleOriginLabels[value]}</option>
          {/each}
        </select>
      </label>
      <label
        >Venda desde<DateInput
          value={filters.dateFrom ?? ''}
          oncommit={(date) => navigation.set('dateFrom', date || undefined)}
        /></label
      >
      <label
        >Venda até<DateInput
          value={filters.dateTo ?? ''}
          oncommit={(date) => navigation.set('dateTo', date || undefined)}
        /></label
      >
      <label class="contact"
        ><input
          type="checkbox"
          checked={filters.websiteContact === '1'}
          onchange={(e) =>
            navigation.set('websiteContact', e.currentTarget.checked ? '1' : undefined)}
        />Com pedido do site</label
      >
    </div>
    <div class="foot">
      <button type="button" class="clear-filters" disabled={!active && !query} onclick={clear}
        >Limpar filtros</button
      >
      <button type="submit" class="apply">Ver lista</button>
    </div>
    <div class="mobile-actions">{@render utilities(true)}</div>
  </form>
</Reveal>
{#if tags.length && !open}
  <div class="tags">
    {#each tags as tag (tag.field)}
      <button
        type="button"
        title={'Retirar filtro · ' + tag.label}
        aria-label={'Retirar filtro · ' + tag.label}
        onclick={() => {
          navigation.set(tag.field, undefined);
          toggle.focus({ preventScroll: true });
        }}>{tag.label}<X size={15} aria-hidden="true" /></button
      >
    {/each}
  </div>
{/if}

<style>
  .tools,
  .lookup,
  .search,
  .actions,
  .deliveries,
  .foot,
  .tags,
  .mobile-actions,
  .cancelled,
  .contact,
  button {
    display: flex;
    align-items: center;
  }
  .tools {
    gap: 16px;
    flex-wrap: wrap;
  }
  .lookup {
    gap: 8px;
    flex: 0 1 415px;
    min-width: 0;
  }
  .search {
    gap: 10px;
    font-size: 15px;
    flex: 1;
    min-width: 0;
    padding: 0 0 0 15px;
    background: var(--color-bg-1);
    border-radius: 24px;
    color: var(--color-text-muted);
  }
  .search input {
    padding: 0 6px 0 0;
    flex: 1;
    min-width: 0;
    outline: none;
    color: var(--color-text);
    font: 500 15px/1.3 var(--font-sans);
    height: 44px;
  }
  .search input::-webkit-search-cancel-button {
    appearance: none;
  }
  .search input::placeholder {
    color: var(--color-text-muted);
    opacity: 1;
  }
  .search:focus-within,
  .filter-toggle:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  button,
  .cancelled,
  .exports :global(button) {
    min-height: 44px;
    min-width: 44px;
    cursor: pointer;
    justify-content: center;
    gap: 8px;
    font: 660 14px/1.3 var(--font-sans);
    color: var(--color-text);
    border-radius: 26px;
  }
  .filter-toggle {
    padding: 0 16px;
    min-height: 44px;
    background: var(--color-bg-1);
  }
  .filter-toggle.applied {
    color: var(--brand-text);
    background: var(--brand-faint);
  }
  .filter-toggle[aria-expanded='true'],
  .apply {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  .filter-toggle b {
    font: 600 14px/1 var(--font-numeric);
  }
  .actions,
  .mobile-actions {
    justify-content: flex-end;
    gap: 5px;
  }
  .exports :global(button),
  .cancelled {
    padding-inline: 13px;
    border: 0 !important;
    font-size: 13px;
    color: var(--color-text-muted);
    border-radius: 28px !important;
  }
  .exports[inert] {
    opacity: 0.48;
  }
  .mobile-actions {
    display: none;
  }
  .deliveries {
    margin-right: auto;
    order: -1;
  }
  .deliveries button {
    padding: 0;
    min-width: 44px;
    border-radius: 5px;
  }
  .deliveries button:not([aria-pressed='true']) {
    font-weight: 600;
    color: var(--color-text-muted);
  }
  form {
    margin: 10px 0 0;
    padding: 16px 3px 4px;
    container: list-controls/inline-size;
  }
  form :global(.choices) {
    background: var(--color-bg-1);
    box-shadow: none;
    border-radius: 26px;
  }
  form :global(.filter-choice-group .choices .filter-choice) {
    min-height: 42px;
    border-radius: 22px;
  }
  .fields {
    display: grid;
    grid-template-columns: 1.35fr 1fr 1fr auto;
    align-items: end;
    gap: 16px;
    margin-block: 16px;
  }
  .fields label {
    font: 600 14px/1.35 var(--font-sans);
    min-width: 0;
  }
  .fields label:not(.contact) {
    display: grid;
    gap: 7px;
  }
  .contact {
    cursor: pointer;
    gap: 8px;
    min-height: 46px;
  }
  .contact input {
    accent-color: var(--action);
    width: 18px;
    height: 18px;
  }
  .fields select,
  .fields :global(input:not([type='checkbox'])) {
    background-color: var(--color-bg-1);
    color: var(--color-text);
    min-height: 46px;
    padding-left: 13px;
    min-width: 0;
    border-radius: 14px;
    width: 100%;
    font-size: 16px;
  }
  .fields select {
    padding-right: 29px;
  }
  .foot {
    justify-content: flex-end;
  }
  .foot button,
  .tags button {
    padding-inline: 16px;
  }
  .clear-filters:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .tags {
    flex-wrap: wrap;
    gap: 0 6px;
    margin-top: 8px;
  }
  .tags button {
    font-size: 13px;
    background: var(--brand-faint);
    color: var(--brand-text);
    margin: 2px 0;
  }
  .tags button :global(svg) {
    flex: none;
  }
  @container sales (max-width:1160px) {
    .actions {
      display: none;
    }
    .mobile-actions {
      display: flex;
      justify-content: flex-start;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 0;
      margin-inline: auto 0;
      padding-top: 8px;
    }
    .mobile-actions .exports :global(button) {
      display: flex;
      line-height: 1.25;
    }
    .mobile-actions .exports:has(:global([aria-expanded='true'])) {
      flex-basis: 100%;
    }
    .mobile-actions .exports :global(.inline-block:has([aria-expanded='true'])) {
      width: 100%;
    }
    .mobile-actions .exports :global([aria-expanded='true']) {
      margin-left: auto;
    }
    .fields {
      grid-template-columns: 1.15fr 1fr 1fr;
    }
    .contact {
      grid-column: 1/-1;
    }
  }
  @container sales (max-width:835px) {
    .tools {
      gap: 6px;
    }
    .lookup {
      flex: 1 0 100%;
    }
    .deliveries {
      width: 100%;
      max-width: 540px;
      gap: 4px;
      order: 2;
      justify-content: space-between;
    }
    .deliveries button {
      font-size: clamp(12px, 3.8cqi, 14px);
    }
    .fields {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .fields label:first-child {
      grid-column: 1/-1;
    }
  }
  @container sales (max-width:510px) {
    .filter-toggle {
      padding: 0 13px;
    }
    .filter-toggle span {
      display: none;
    }
    .fields {
      grid-template-columns: 1fr;
    }
    form {
      padding: 8px 3px;
    }
    form :global(.choices) {
      display: grid;
      grid-template-columns: 1fr 1fr;
      width: 100%;
      border-radius: 18px;
      gap: 4px;
    }
    form :global(.choice-category) {
      font-weight: 600;
      color: var(--color-text);
    }
    .fields {
      margin-block: 12px 4px;
    }
    .mobile-actions {
      justify-content: space-between;
      border-top: 1px solid var(--color-border);
      margin-top: 7px;
    }
    .exports :global(button),
    .cancelled {
      padding-inline: 7px;
    }
    .tags button {
      padding-inline: 11px;
      font-size: 12px;
    }
    .foot {
      justify-content: space-between;
    }
  }
  @container sales (max-width:330px) {
    .lookup {
      gap: 6px;
    }
    .search {
      gap: 7px;
      padding-left: 11px;
    }
    .search input {
      font-size: 16px;
    }
    .filter-toggle {
      padding: 0 11px;
    }
    .deliveries {
      gap: 0;
    }
    .deliveries button {
      font-size: 12.5px;
      letter-spacing: 0;
    }
  }
  @media (hover: hover) and (pointer: fine) {
    .filter-toggle:not([aria-expanded='true']):hover,
    .erase:hover,
    .clear-filters:enabled:hover,
    .tags button:hover,
    .cancelled:hover,
    .exports :global(button:hover) {
      background: var(--color-bg-3);
    }
    .deliveries button:hover {
      color: var(--brand-text);
    }
    .apply:hover {
      background: var(--action);
      color: var(--action-ink);
    }
  }
  button:global([data-crm-press]),
  .cancelled:global([data-crm-press]) {
    background: var(--color-interaction-active);
    color: var(--color-text);
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    .cancelled {
      transition:
        background 0.17s,
        color 0.17s;
    }
    button :global(svg) {
      transition: scale 0.18s var(--ease-brand);
    }
    button:global([data-crm-press]) :global(svg) {
      scale: 0.86;
      transition-duration: 0.065s;
    }
  }
</style>
