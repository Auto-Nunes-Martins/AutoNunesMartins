<script lang="ts">
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import '$lib/styles/expenseCards.css';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/auth/enhance';
  import { filterNavigation } from '$lib/lists/filterNavigation';
  import { navigating, page } from '$app/stores';
  import { Check, Pencil, Trash2, Wallet, X } from 'lucide-svelte';
  import { tick } from 'svelte';
  import { toast } from 'svelte-sonner';
  import ListHeading from '$lib/components/common/ListHeading.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import InlineNotice from '$lib/components/common/InlineNotice.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import EmptyState from '$lib/components/common/EmptyState.svelte';
  import ListCount from '$lib/components/common/ListCount.svelte';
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
  const today = new Date();
  const sortBy = $derived(data.expensesFilters.sortBy ?? 'date');
  const sortDir = $derived(data.expensesFilters.sortDir ?? 'desc');
  const exp = $derived(data.expenses);
  const filters = $derived(data.expensesFilters);
  const hasFilters = $derived(Boolean(filters.q || filters.category || filters.dateFrom || filters.dateTo));
  const updating = $derived(
    $navigating?.to?.url.pathname === $page.url.pathname &&
      $navigating.to.url.search !== $page.url.search,
  );

  function setSort(by: 'date' | 'amount') {
    navigation.setMany({ sortBy: by, sortDir: sortBy === by && sortDir === 'desc' ? 'asc' : 'desc' });
  }

  let showAdd = $state(false);
  let editingId = $state<string | null>(null);
  let submitting = $state(false);
  let savingId = $state<string | null>(null);
  let newExpenseInput = $state<HTMLInputElement>();
  let editingInput = $state<HTMLInputElement>();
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

  async function addExpense() {
    showAdd = true;
    editingId = null;
    await tick();
    newExpenseInput?.focus();
  }

  async function startEdit(id: string) {
    editingId = id;
    showAdd = false;
    await tick();
    editingInput?.focus();
  }

  function cancelEdit() {
    editingId = null;
  }

  const todayISO = today.toISOString().slice(0, 10);
</script>

<svelte:head>
  <title>Financeiro · Auto Nunes Martins</title>
</svelte:head>

<section class="list-frame registry finance pb-12">
  <ListHeading title="Financeiro" exportUrl={crmPath('/financeiro/despesas/export')} query={$page.url.search} >
    <Button onclick={addExpense}>
      <span class="expense-label">Nova despesa</span>
    </Button>
  </ListHeading>

  <ListFilterBar compact
    label="Pesquisar despesas por descrição"
    placeholder="Pesquisar despesas…"
    value={filters.q ?? ''}
    onSearch={(value) => setParam('q', value || undefined)}
    onCommit={navigation.flush}
    active={[
      [CATEGORIES.find((option) => option.value === filters.category)?.label, () => navigation.set('category', undefined)],
      [filters.dateFrom && 'Desde ' + formatDate(filters.dateFrom), () => navigation.set('dateFrom', undefined)],
      [filters.dateTo && 'Até ' + formatDate(filters.dateTo), () => navigation.set('dateTo', undefined)],
    ]}
    onClear={hasFilters ? () => navigation.clear() : undefined}
  >
    <DatePresets from={filters.dateFrom} to={filters.dateTo}
      onChange={(dateFrom, dateTo) => navigation.setMany({dateFrom,dateTo})} />
    <div class="list-filter-fields">
      <label class:applied={Boolean(filters.category)}>
        <span
          class="crm-field-caption mb-1"
        >
          Categoria
        </span>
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
        <span
          class="crm-field-caption mb-1"
        >
          Despesa desde
        </span>
        <DateInput
          value={filters.dateFrom ?? ''}
          oncommit={date => setParam('dateFrom', date || undefined)}
          class="list-filter-control"
        />
      </label>
      <label class:applied={Boolean(filters.dateTo)}>
        <span
          class="crm-field-caption mb-1"
        >
          Despesa até
        </span>
        <DateInput
          value={filters.dateTo ?? ''}
          oncommit={date => setParam('dateTo', date || undefined)}
          class="list-filter-control"
        />
      </label>
    </div>
  </ListFilterBar>

  {#if !('_error' in exp)}
    <div class="expense-overview">
      <div>
        <p>{hasFilters?'Despesas selecionadas':'Despesas operacionais'}</p>
        <small>{filters.dateFrom&&filters.dateTo?formatDate(filters.dateFrom)+' a '+formatDate(filters.dateTo):filters.dateFrom?'Desde '+formatDate(filters.dateFrom):filters.dateTo?'Até '+formatDate(filters.dateTo):'Todo o histórico'}</small>
        <strong>{formatEUR(exp.totalSum)}</strong>
      </div>
      <span>{exp.total}{exp.total===1?' registo':' registos'}</span>
    </div>
  {/if}

  <Panel id="despesas" class="expense-layout scroll-mt-20" busy={updating}>
    {#snippet header()}
      {#if updating}<ListCount title="Despesas" {updating}/>{/if}
    {/snippet}

    {#if showAdd}
      <form
        method="POST"
        action="?/addExpense"
        use:enhance={() => {
          submitting = true;
          return async ({ result, update }) => {
            try {
              if (result.type === 'success') {
                toast.success('Despesa adicionada.');
                showAdd = false;
              } else if (result.type === 'failure') {
                toast.error((result.data as { error?: string } | undefined)?.error ?? 'Falha.');
              }
              await update({ reset: false });
            } finally {
              submitting = false;
            }
          };
        }}
        class="border-b border-[var(--color-border)] p-4 expense-fields"
      >
        <label class="flex flex-col">
          <span
            class="crm-field-caption mb-1"
          >
            Categoria
          </span>
          <select
            name="category"
            required
            class="h-10 px-2 bg-[var(--color-bg-2)] border border-[var(--color-border)] text-[13px] outline-none focus:border-[var(--color-red)]"
            style="border-radius: var(--radius-btn);"
          >
            {#each CATEGORIES as c (c.value)}
              <option value={c.value}>{c.label}</option>
            {/each}
          </select>
        </label>
        <label class="expense-description flex flex-col">
          <span
            class="crm-field-caption mb-1"
          >
            Descrição
          </span>
          <input
            bind:this={newExpenseInput}
            name="description"
            type="text"
            required
            placeholder="Renda do stand · Abril"
            class="h-10 px-2 bg-[var(--color-bg-2)] border border-[var(--color-border)] text-[13px] outline-none focus:border-[var(--color-red)]"
            style="border-radius: var(--radius-btn);"
          />
        </label>
        <label class="flex flex-col">
          <span
            class="crm-field-caption mb-1"
          >
            Valor
          </span>
          <NumericInput
            name="amount"
            unit="€"
            min={0}
            required
            placeholder="650,00"
            class="h-10 px-2 bg-[var(--color-bg-2)] border border-[var(--color-border)] text-[13px] tabular-nums outline-none focus:border-[var(--color-red)]"
            style="border-radius: var(--radius-btn);"
          />
        </label>
        <label class="flex flex-col">
          <span
            class="crm-field-caption mb-1"
          >
            Data
          </span>
          <DateInput
            name="date"
            required
            value={todayISO}
            class="h-10 px-2 bg-[var(--color-bg-2)] border border-[var(--color-border)] text-[13px] outline-none focus:border-[var(--color-red)]"
            style="border-radius: var(--radius-btn);"
          />
        </label>
        <div class="expense-form-actions flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onclick={() => (showAdd = false)}>Cancelar</Button>
          <Button variant="primary" size="sm" type="submit" loading={submitting}>Adicionar</Button>
        </div>
      </form>
    {/if}

      {#if '_error' in exp && exp._error}
        <div class="p-4"><InlineNotice title={exp._error} /></div>
      {:else if exp.items.length === 0}
        <EmptyState
          icon={Wallet}
          title={hasFilters ? 'Nenhuma despesa encontrada' : 'Sem despesas registadas'}
          description={hasFilters ? 'Ajuste a pesquisa, a categoria ou o período.' : 'Adicione uma despesa para começar.'}
        >
          {#snippet actions()}
            {#if hasFilters}
              <Button variant="outline" onclick={() => navigation.clear()}>Limpar filtros</Button>
            {:else if !showAdd}
              <Button variant="primary" onclick={addExpense}>Nova despesa</Button>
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
          <table role="table" class="crm-table crm-list-table expense-table operational-expense-table w-full text-[13px] min-w-[640px]">
            <thead>
              <tr>
                <th
                  class="text-left px-4 py-2.5"
                >
                  Categoria
                </th>
                <th
                  class="text-left px-4 py-2.5"
                >
                  Descrição
                </th>
                <SortHeading label="Data" accessibleLabel="Ordenar despesas por data" direction={sortBy === 'date' ? sortDir : undefined} onclick={() => setSort('date')} />
                <SortHeading label="Valor" accessibleLabel="Ordenar despesas por valor" direction={sortBy === 'amount' ? sortDir : undefined} onclick={() => setSort('amount')} />
                <th class="w-20 text-right" scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {#each exp.items as e (e.id)}
                {@const isEditing = editingId === e.id}
                {@const isSaving = savingId === e.id}
                <tr>
                  {#if isEditing}
                    <td data-column="edit" colspan="5" class="p-3 bg-[var(--color-bg-2)]">
                      <form
                        method="POST"
                        action="?/updateExpense"
                        use:enhance={() => {
                          savingId = e.id;
                          return async ({ result, update }) => {
                            try {
                              if (result.type === 'success') {
                                toast.success('Despesa actualizada.');
                                editingId = null;
                              } else if (result.type === 'failure') {
                                toast.error(
                                  (result.data as { error?: string } | undefined)?.error ??
                                    'Falha.',
                                );
                              }
                              await update({ reset: false });
                            } finally {
                              savingId = null;
                            }
                          };
                        }}
                        class="expense-fields"
                      >
                        <input type="hidden" name="expenseId" value={e.id} />
                        <label class="flex flex-col">
                          <span
                            class="crm-field-caption mb-1"
                          >
                            Categoria
                          </span>
                          <select
                            name="category"
                            required
                            value={e.category}
                            class="h-10 px-2 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[13px] outline-none focus:border-[var(--color-red)]"
                            style="border-radius: var(--radius-btn);"
                          >
                            {#each CATEGORIES as c (c.value)}
                              <option value={c.value}>{c.label}</option>
                            {/each}
                          </select>
                        </label>
                        <label class="expense-description flex flex-col">
                          <span
                            class="crm-field-caption mb-1"
                          >
                            Descrição
                          </span>
                          <input
                            bind:this={editingInput}
                            name="description"
                            type="text"
                            required
                            value={e.description}
                            class="h-10 px-2 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[13px] outline-none focus:border-[var(--color-red)]"
                            style="border-radius: var(--radius-btn);"
                          />
                        </label>
                        <label class="flex flex-col">
                          <span
                            class="crm-field-caption mb-1"
                          >
                            Valor
                          </span>
                          <NumericInput
                            name="amount"
                            unit="€"
                            min={0}
                            required
                            value={e.amount}
                            class="h-10 px-2 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[13px] tabular-nums outline-none focus:border-[var(--color-red)]"
                            style="border-radius: var(--radius-btn);"
                          />
                        </label>
                        <label class="flex flex-col">
                          <span
                            class="crm-field-caption mb-1"
                          >
                            Data
                          </span>
                          <DateInput
                            name="date"
                            required
                            value={e.date.slice(0, 10)}
                            class="h-10 px-2 bg-[var(--color-bg-1)] border border-[var(--color-border)] text-[13px] outline-none focus:border-[var(--color-red)]"
                            style="border-radius: var(--radius-btn);"
                          />
                        </label>
                        <div class="expense-form-actions flex justify-end gap-2">
                          <button
                            type="button"
                            onclick={cancelEdit}
                            class="crm-secondary inline-flex items-center justify-center h-10 w-10 border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-strong)] transition-colors"
                            style="border-radius: var(--radius-btn);"
                            aria-label="Cancelar"
                          >
                            <X class="h-4 w-4" />
                          </button>
                          <button
                            type="submit"
                            disabled={isSaving}
                            class="inline-flex items-center justify-center h-10 w-10 bg-[var(--color-red)] hover:bg-[var(--color-red-soft)] text-white transition-colors disabled:opacity-50"
                            style="border-radius: var(--radius-btn);"
                            aria-label="Guardar"
                          >
                            {#if isSaving}
                              <span
                                class="inline-block h-3 w-3 rounded-full border-2 border-current border-r-transparent animate-spin"
                              ></span>
                            {:else}
                              <Check class="h-4 w-4" />
                            {/if}
                          </button>
                        </div>
                      </form>
                    </td>
                  {:else}
                    <td data-column="category" class="px-4 py-2.5">
                      <span
                        class="crm-field-caption"
                      >
                        {categoryLabel(e.category as OpExpenseCategory)}
                      </span>
                    </td>
                    <td data-column="description" class="crm-list-title px-4 py-2.5">{e.description}</td>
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
                          { label: 'Editar despesa', icon: Pencil, onselect: () => void startEdit(e.id) },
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
                  {/if}
                </tr>
              {/each}
            </tbody>
            <tfoot>
              <tr class="border-t border-[var(--color-border)] bg-[var(--color-bg-2)]">
                <td
                  colspan="3"
                  class="px-4 py-3 crm-field-caption text-right"
                >
                  Total das despesas
                </td>
                <td class="px-4 py-3 num-value text-[16px] text-right">
                  {formatEUR(exp.totalSum)}
                </td>
                <td></td>
              </tr>
            </tfoot>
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

<form
  bind:this={deleteForm}
  method="POST"
  action="?/deleteExpense"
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
              ? (result.data as { error?: string } | undefined)?.error ?? 'Não foi possível eliminar a despesa.'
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
  @container (width < 680px) {
    .expense-table thead {
      position: static;
      display: block;
      width: auto;
      height: auto;
      margin-block-end: 4px;
      overflow: visible;
      clip-path: none;
    }
    .expense-table thead tr {
      display: flex;
      justify-content: flex-end;
    }
    .expense-table thead th {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .expense-table thead :global(.sortable-heading[scope='col']) {
      position: static;
      width: auto;
      height: auto;
      padding: 0;
      clip-path: none;
    }
  }
  .expense-overview{display:flex;align-items:end;justify-content:space-between;padding:18px 0 14px;border-bottom:1px solid var(--color-border)}
 .expense-label{font-size:13px;white-space:nowrap}.expense-overview small{color:var(--color-text-muted);font:500 13px/1.45 var(--font-sans)}
 .expense-overview p,.expense-overview span{color:var(--color-text-muted);font:500 14px/1.45 var(--font-sans)}
 .expense-overview strong{display:block;font:690 clamp(27px,4vw,36px)/1.3 var(--font-display);font-variant-numeric:tabular-nums;letter-spacing:-.03em}
 .expense-overview span{padding-bottom:4px;white-space:nowrap;font-size:13px}
 @media(max-width:767px){
 .finance .expense-table tbody tr:not(:has(form)){border:0;border-bottom:1px solid var(--color-border);border-radius:0;background:transparent;padding-inline:0}
 }
  @media(max-width:540px){
    .finance.registry :global(.list-heading){grid-area:2/1/3/-1;justify-self:end}
    .finance.registry :global(.panel-surface:has(.filter-bar)){grid-column:1/-1}
    .finance .expense-overview{grid-area:2/1/3/-1;padding-right:118px;display:grid;align-content:start;gap:4px;padding-top:6px;min-height:84px;pointer-events:none}
    .expense-overview small{display:block;margin:4px 0}
    .expense-overview strong{font-size:clamp(23px,6.6vw,27px);overflow-wrap:anywhere;white-space:nowrap;width:max-content;max-width:calc(100vw - 45px)}
    .expense-overview span{padding:0}
  }
</style>
