<script lang="ts">
  import ExpenseEditor from './ExpenseEditor.svelte';
  import { brand } from '$lib/brand/config';
  import '$lib/styles/register.css';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import '$lib/styles/expenseCards.css';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/auth/enhance';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import { navigating, page } from '$app/stores';
  import { ArrowDownWideNarrow, ArrowUpNarrowWide, Pencil, Trash2, Wallet } from 'lucide-svelte';
  import { tick } from 'svelte';
  import { toast } from 'svelte-sonner';
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import ExportMenu from '$lib/components/common/ExportMenu.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import EmptyState from '$lib/components/common/EmptyState.svelte';
  import DatePresets from '$lib/components/common/DatePresets.svelte';
  import ListFilterBar from '$lib/components/common/ListFilterBar.svelte';
  import RowActions from '$lib/components/common/RowActions.svelte';
  import SortHeading from '$lib/components/common/SortHeading.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import { formatDate, formatEUR } from '$lib/utils/format';
  import type { OpExpenseCategory } from '@anm/types';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const navigation = filterNavigation(() => $page.url);
  const sortBy = $derived(data.expensesFilters.sortBy ?? 'date');
  const sortDir = $derived(data.expensesFilters.sortDir ?? 'desc');
  const exp = $derived(data.expenses);
  const filters = $derived(data.expensesFilters);
  const singleDay = $derived(!!filters.dateFrom && filters.dateFrom === filters.dateTo);
  const hasFilters = $derived(
    Boolean(filters.q || filters.category || filters.dateFrom || filters.dateTo),
  );
  const updating = $derived(
    $navigating?.to?.url.pathname === $page.url.pathname &&
      $navigating.to.url.search !== $page.url.search,
  );

  function setSort(by: 'date' | 'amount') {
    navigation.setMany({
      sortBy: by,
      sortDir: sortBy === by && sortDir === 'desc' ? 'asc' : 'desc',
    });
  }

  const choices = [
    { field: 'date', dir: 'desc', label: 'Mais recentes' },
    { field: 'date', dir: 'asc', label: 'Mais antigas' },
    { field: 'amount', dir: 'desc', label: 'Maior valor' },
    { field: 'amount', dir: 'asc', label: 'Menor valor' },
  ] as const;
  const order = $derived(
    choices.find((item) => item.field === sortBy && item.dir === sortDir) ?? choices[0],
  );
  function changeOrder(label: string) {
    const value = choices.find((item) => item.label === label);
    if (value) navigation.setMany({ sortBy: value.field, sortDir: value.dir });
  }

  let editing = $state<(typeof exp.items)[number] | null>();
  let opener: HTMLButtonElement | undefined | null;
  let deleteForm = $state<HTMLFormElement>();
  let deleteTarget = $state<{ id: string; description: string }>();
  let deleteOpen = $state(false);
  let deleting = $state(false);
  let deleteOpener: HTMLButtonElement | null = null;

  const CATEGORIES: { value: OpExpenseCategory; label: string }[] = [
    { value: 'RENT', label: 'Renda' },
    { value: 'BILLS', label: 'Contas' },
    { value: 'SERVICES', label: 'Serviços' },
    { value: 'OTHER', label: 'Outro' },
  ];

  function categoryLabel(c: OpExpenseCategory): string {
    return CATEGORIES.find((x) => x.value === c)?.label ?? c;
  }

  function setParam(name: string, value: string | undefined) {
    navigation.set(name, value, name === 'q');
  }

  function addExpense() {
    editing = null;
  }
  async function restoreList() {
    editing = undefined;
    await tick();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    else
      document
        .querySelector<HTMLElement>('.finance header .new-expense button')
        ?.focus({ preventScroll: true });
    opener = undefined;
  }
</script>

<svelte:head>
  <title>Despesas · {brand.name}</title>
</svelte:head>

<section class="list-frame work-register finance">
  <header>
    <CollectionTitle title="Despesas"
      >{#if !('_error' in exp)}{exp.total}{/if}</CollectionTitle
    >
    <div class="new-expense">
      <Button onclick={addExpense}><span class="expense-label">Nova despesa</span></Button>
    </div>
  </header>

  <ListFilterBar
    compact
    label="Pesquisar despesas por descrição"
    placeholder="Pesquisar despesas…"
    shortPlaceholder="Pesquisar"
    value={filters.q ?? ''}
    onSearch={(value) => setParam('q', value || undefined)}
    onCommit={navigation.flush}
    active={[
      [
        CATEGORIES.find((option) => option.value === filters.category)?.label,
        () => navigation.set('category', undefined),
      ],
      [
        filters.dateFrom &&
          (singleDay ? formatDate(filters.dateFrom) : 'Desde ' + formatDate(filters.dateFrom)),
        () =>
          singleDay
            ? navigation.setMany({ dateFrom: undefined, dateTo: undefined })
            : navigation.set('dateFrom', undefined),
      ],
      [
        !singleDay && filters.dateTo && 'Até ' + formatDate(filters.dateTo),
        () => navigation.set('dateTo', undefined),
      ],
    ]}
    onClear={hasFilters ? () => navigation.clear() : undefined}
  >
    <DatePresets
      from={filters.dateFrom}
      to={filters.dateTo}
      onChange={(dateFrom, dateTo) => navigation.setMany({ dateFrom, dateTo })}
    />
    <div class="list-filter-fields">
      <label class:applied={Boolean(filters.category)}>
        <span class="crm-field-caption mb-1"> Categoria </span>
        <select
          value={filters.category ?? ''}
          onchange={(e) => setParam('category', e.currentTarget.value || undefined)}
          class="crm-filter-select list-filter-control"
        >
          <option value="">Todas as categorias</option>
          {#each CATEGORIES as c (c.value)}
            <option value={c.value}>{c.label}</option>
          {/each}
        </select>
      </label>
      <label class:applied={Boolean(filters.dateFrom)}>
        <span class="crm-field-caption mb-1"> Despesa desde </span>
        <DateInput
          value={filters.dateFrom ?? ''}
          oncommit={(date) => setParam('dateFrom', date || undefined)}
          class="list-filter-control"
        />
      </label>
      <label class:applied={Boolean(filters.dateTo)}>
        <span class="crm-field-caption mb-1"> Despesa até </span>
        <DateInput
          value={filters.dateTo ?? ''}
          oncommit={(date) => setParam('dateTo', date || undefined)}
          class="list-filter-control"
        />
      </label>
    </div>
  </ListFilterBar>

  {#if !('_error' in exp)}
    <div class="expense-overview" aria-busy={updating} inert={updating}>
      <div>
        <p>{hasFilters ? 'Total da seleção' : 'Despesas operacionais'}</p>
        <small
          >{singleDay && filters.dateFrom
            ? formatDate(filters.dateFrom)
            : filters.dateFrom && filters.dateTo
              ? formatDate(filters.dateFrom) + ' a ' + formatDate(filters.dateTo)
              : filters.dateFrom
                ? 'Desde ' + formatDate(filters.dateFrom)
                : filters.dateTo
                  ? 'Até ' + formatDate(filters.dateTo)
                  : 'Todo o histórico'}</small
        >
        <strong>{formatEUR(exp.totalSum)}</strong>
      </div>
      <div class="actions crm-composed">
        <label class="sorting" title={'Ordenar · ' + order.label}>
          {#if sortDir === 'asc'}<ArrowUpNarrowWide
              size={19}
              aria-hidden="true"
            />{:else}<ArrowDownWideNarrow size={19} aria-hidden="true" />{/if}
          <span>{order.field === 'amount' ? 'Valor' : 'Data'}</span>
          <select
            aria-label="Ordenar despesas"
            value={order.label}
            onchange={(e) => changeOrder(e.currentTarget.value)}
          >
            {#each choices as item}
              <option value={item.label}>{item.label}</option>
            {/each}
          </select>
        </label>
        <ExportMenu
          baseHref={crmPath('/financeiro/despesas/export')}
          extraQuery={$page.url.search}
          class="expense-export"
          label={hasFilters ? 'Exportar seleção' : 'Exportar lista'}
        />
      </div>
    </div>
  {/if}

  <Panel
    id="despesas"
    class="expense-layout scroll-mt-20"
    results
    busy={updating}
    switching={updating}
  >
    {#snippet header()}{/snippet}
    {#if '_error' in exp && exp._error}
      <div class="p-4"><InlineNotice title={exp._error} /></div>
    {:else if exp.items.length === 0}
      <EmptyState
        icon={Wallet}
        title={hasFilters ? 'Nenhuma despesa encontrada' : 'Sem despesas registadas'}
        description={hasFilters
          ? 'Ajuste a pesquisa, a categoria ou o período.'
          : 'Adicione uma despesa para começar.'}
      >
        {#snippet actions()}
          {#if hasFilters}
            <Button variant="outline" onclick={() => navigation.clear()}>Limpar filtros</Button>
          {/if}
        {/snippet}
      </EmptyState>
    {:else}
      <!-- Keyboard access to native horizontal scrolling. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div
        class="crm-list-scroll expense-table-wrap overflow-x-auto"
        tabindex="0"
        role="region"
        aria-label="Despesas operacionais"
      >
        <!-- Preserve table semantics when mobile rows use CSS grid. -->
        <!-- svelte-ignore a11y_no_redundant_roles -->
        <table
          role="table"
          class="crm-table crm-list-table expense-table operational-expense-table w-full text-[13px] min-w-[640px]"
        >
          <thead>
            <tr>
              <th class="text-left px-4 py-2.5"> Categoria </th>
              <th class="text-left px-4 py-2.5"> Descrição </th>
              <SortHeading
                label="Data"
                accessibleLabel="Ordenar despesas por data"
                direction={sortBy === 'date' ? sortDir : undefined}
                onclick={() => setSort('date')}
              />
              <SortHeading
                label="Valor"
                accessibleLabel="Ordenar despesas por valor"
                direction={sortBy === 'amount' ? sortDir : undefined}
                onclick={() => setSort('amount')}
              />
              <th class="w-20 text-right" scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {#each exp.items as e (e.id)}
              <tr class:long={e.description.length > 45}>
                <td data-column="category" class="px-4 py-2.5">
                  <span class="crm-field-caption">
                    {categoryLabel(e.category as OpExpenseCategory)}
                  </span>
                </td>
                <td data-column="description" class="crm-list-title px-4 py-2.5">{e.description}</td
                >
                <td
                  data-column="date"
                  class="px-4 py-2.5 tabular-nums text-[12px] text-right text-[var(--color-text-muted)]"
                >
                  {formatDate(e.date)}
                </td>
                <td data-column="amount" class="px-4 py-2.5 num-value text-[13.5px] text-right">
                  {formatEUR(e.amount)}
                </td>
                <td data-column="actions" class="px-4 py-2.5">
                  <RowActions
                    label={e.description}
                    compact
                    actions={[
                      {
                        label: 'Editar despesa',
                        icon: Pencil,
                        onselect: (trigger) => {
                          opener = trigger;
                          editing = e;
                        },
                      },
                      {
                        label: 'Eliminar despesa',
                        icon: Trash2,
                        danger: true,
                        onselect: (trigger) => {
                          deleteTarget = { id: e.id, description: e.description };
                          deleteOpener = trigger;
                          deleteOpen = true;
                        },
                      },
                    ]}
                  />
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <Pagination
        currentPage={exp.page}
        totalPages={exp.totalPages}
        total={exp.total}
        pageSize={exp.pageSize}
        anchor="despesas"
        label="Paginação das despesas"
      />
    {/if}
  </Panel>
</section>

{#if editing !== undefined}
  <ExpenseEditor
    expense={editing}
    category={filters.category}
    categories={CATEGORIES}
    onclosed={restoreList}
  />
{/if}
<form
  bind:this={deleteForm}
  method="POST"
  action={crmPath('/financeiro') + '?/deleteExpense'}
  hidden
  use:enhance={({ cancel, formData }) => {
    if (!deleteOpen || !deleteTarget || formData.get('expenseId') !== deleteTarget.id || deleting) {
      cancel();
      return;
    }
    deleting = true;
    return async ({ result, update }) => {
      try {
        await update({ reset: false });
        if (result.type === 'success') {
          deleteOpen = false;
          toast.success('Despesa eliminada.');
        } else if (result.type !== 'redirect') {
          toast.error(
            result.type === 'failure'
              ? ((result.data as { error?: string } | undefined)?.error ??
                  'Não foi possível eliminar a despesa.')
              : 'Não foi possível confirmar a eliminação da despesa.',
          );
        }
      } finally {
        deleting = false;
      }
    };
  }}
>
  <input type="hidden" name="expenseId" value={deleteTarget?.id ?? ''} />
</form>
<ConfirmDialog
  bind:open={deleteOpen}
  title="Eliminar despesa?"
  message={deleteTarget ? `A despesa «${deleteTarget.description}» será eliminada.` : undefined}
  confirmLabel="Eliminar despesa"
  tone="danger"
  busy={deleting}
  oncancel={async () => {
    await tick();
    deleteOpener?.focus();
  }}
  onconfirm={() => deleteForm?.requestSubmit()}
/>

<style>
  .expense-overview {
    display: flex;
    justify-content: space-between;
    align-items: center;
    position: relative;
    gap: 10px;
    flex-wrap: wrap;
    padding: 9px 0 16px;
    border-bottom: 1px solid var(--color-border);
  }
  .expense-overview > div:first-child {
    display: grid;
    grid-template-columns: max-content auto;
    align-items: baseline;
    gap: 3px 14px;
  }
  .expense-overview strong {
    grid-column: 1;
    grid-row: 1/3;
    align-self: center;
    font: 580 clamp(26px, 3vw, 34px)/1.2 var(--font-numeric);
    white-space: nowrap;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }
  .expense-overview p {
    font: 645 14px/1.4 var(--font-sans);
  }
  .expense-overview small {
    color: var(--color-text-muted);
    font: 510 13px/1.38 var(--font-sans);
  }
  .expense-overview :global(.expense-export) {
    border-radius: 24px !important;
    border: none;
    background: var(--color-bg-1);
  }
  .expense-overview[aria-busy='true'] :is(strong, p, small) {
    visibility: hidden;
  }
  .expense-overview[aria-busy='true']::before {
    content: 'A atualizar o total…';
    position: absolute;
    inset: auto 0 auto 0;
    color: var(--color-text-muted);
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .finance .sorting {
    display: none;
    flex-flow: row nowrap;
    align-items: center;
    justify-content: center;
    position: relative;
    gap: 6px;
    min-width: 44px;
    height: 44px;
    border-radius: 22px;
    background: var(--color-bg-1);
    font: 625 13px/1.35 var(--font-sans);
  }
  .finance .sorting select {
    position: absolute;
    inset: 0;
    cursor: pointer;
    width: 100%;
    height: 100%;
    opacity: 0;
  }
  .sorting:focus-within {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .sorting:has(select:active) {
    color: var(--brand-text);
    background: var(--brand-faint);
  }
  .expense-overview[aria-busy='true'] :global(button) {
    pointer-events: none;
  }
  .finance .expense-table-wrap.crm-list-scroll {
    border: 0;
    padding: 0;
    background: transparent;
  }
  .finance .expense-table td[data-column] {
    border-inline: 0;
    border-radius: 0;
  }
  .finance .expense-table :global(.sort-button) {
    min-height: 44px;
  }
  .finance .expense-table :global(.sort-button:not(:focus-visible):hover) {
    background: var(--color-bg-1);
  }
  .finance .expense-table td[data-column='actions'] :global(button[aria-haspopup]) {
    border-radius: 50%;
    min-height: 44px;
    min-width: 44px;
    background: var(--color-bg-1);
    border: 0;
  }
  .finance
    .expense-table
    td[data-column='actions']
    :global(button[aria-haspopup]:is(:focus-visible, :hover)) {
    background: var(--color-bg-3);
  }
  .expense-label {
    white-space: nowrap;
  }
  .finance .expense-table {
    background: none;
    border-spacing: 0;
    border-collapse: collapse;
  }
  .finance .expense-table td {
    background: transparent;
  }
  .expense-table td[data-column='category'] span {
    font: 510 13px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  .expense-table td[data-column='description'] {
    font: 635 15px/1.45 var(--font-sans);
    white-space: normal;
    overflow-wrap: anywhere;
    letter-spacing: 0;
  }
  .expense-table td[data-column='amount'] {
    font: 570 17px/1.3 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .expense-table td[data-column='date'] {
    font: 500 14px/1.4 var(--font-numeric);
    font-variant-numeric: tabular-nums;
  }
  .expense-table tr {
    border-bottom: 1px solid var(--color-border);
  }
  .expense-table tbody tr:focus-within {
    background: var(--color-interaction-hover);
  }
  @media (hover: hover) {
    .expense-table tbody tr:hover {
      background: var(--color-interaction-hover);
    }
    .expense-overview :global(button.expense-export:hover) {
      background: var(--color-bg-3);
    }
  }
  @media (max-width: 767px) {
    .finance .sorting {
      display: inline-flex;
      flex-flow: row nowrap;
      align-items: center;
      min-width: 82px;
      padding-inline: 12px;
    }
  }
  @media (max-width: 374px) {
    .finance .sorting {
      padding: 0;
      min-width: 44px;
    }
    .sorting span {
      display: none;
    }
  }
  @container (width < 680px) {
    .finance .expense-table tbody tr {
      grid-template-columns: minmax(0, 1fr) max-content 44px;
      gap: 3px 12px;
      align-items: baseline;
    }
    .finance .expense-table tbody tr td[data-column='description'] {
      grid-area: 1/1;
    }
    .finance .expense-table tbody tr td[data-column='category'] {
      grid-area: 2/1;
    }
    .finance .expense-table tbody tr td[data-column='amount'] {
      grid-area: 1/2;
    }
    .finance .expense-table tbody tr td[data-column='date'] {
      grid-area: 2/2;
    }
    .finance .expense-table tbody tr td[data-column='actions'] {
      grid-area: 1/3/3;
      align-self: center;
    }
    .finance .expense-table tbody tr {
      border: 0;
      border-bottom: 1px solid var(--color-border);
      border-radius: 0;
      background: transparent;
      padding: 10px 0;
    }
    .finance .expense-table tbody tr + tr {
      margin-top: 0;
    }
    .finance .expense-table td[data-column='date'] {
      font-size: 13px;
    }
    .finance .expense-table td[data-column='actions'] :global(button) {
      justify-self: end;
    }
  }
  @container (width < 475px) {
    .finance .expense-table tbody tr.long td[data-column='description'] {
      grid-area: 1/1/2/-1;
    }
    .finance .expense-table tbody tr.long td[data-column='amount'] {
      grid-area: 2/2/4;
      align-self: center;
    }
    .finance .expense-table tbody tr.long td[data-column='category'] {
      grid-area: 2/1;
    }
    .finance .expense-table tbody tr.long td[data-column='date'] {
      grid-area: 3/1;
      text-align: left;
    }
    .finance .expense-table tbody tr.long td[data-column='actions'] {
      grid-area: 2/3/4;
    }
    .finance .expense-table tbody tr.long {
      row-gap: 6px;
    }
  }
  @media (max-width: 767px) {
    .expense-overview > div:first-child {
      grid-template-columns: 1fr;
    }
    .expense-overview strong {
      grid-row: 2;
      font-size: clamp(23px, 6.6vw, 27px);
    }
    .expense-overview small {
      grid-row: 3;
    }
    .expense-overview :global(button.expense-export) {
      width: 44px;
      min-height: 44px;
      font-size: 0;
      gap: 0;
      padding: 0;
    }
    .expense-overview :global(button.expense-export svg:first-child) {
      width: 19px;
      height: 19px;
    }
    .expense-overview :global(button.expense-export svg:last-child) {
      display: none;
    }
    .expense-table td[data-column='description'] {
      font-size: 14px;
    }
    .expense-table td[data-column='amount'] {
      font-size: 16px;
    }
    .expense-overview p {
      font-size: 13px;
    }
  }
</style>
