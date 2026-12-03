<script lang="ts">
  import { numericField } from '$lib/forms/numericField';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import '$lib/styles/expenseCards.css';
  import { enhance } from '$lib/auth/enhance';
  import { invalidateAll } from '$app/navigation';
  import { Pencil, Plus, Trash2, Wallet } from 'lucide-svelte';
  import { toast } from 'svelte-sonner';
  import { formatDate, formatEUR } from '$lib/utils/format';
  import { calculateInvoiceVat, invoiceVatRate } from '$lib/vehicles/invoiceVat';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import type { VehicleExpenseDto } from '$lib/server/vehicles';
  import type { VehicleStatus, VehicleExpenseCategory } from '@anm/types';

  interface Props {
    expenses: VehicleExpenseDto[];
    vehicleStatus: VehicleStatus;
  }

  let { expenses, vehicleStatus }: Props = $props();

  let showForm = $state(false);
  let submitting = $state(false);
  let editingId = $state<string | null>(null);
  let savingId = $state<string | null>(null);
  let newAmount = $state('');
  let editedAmount = $state('');

  const CATEGORIES: { value: VehicleExpenseCategory; label: string }[] = [
    { value: 'ACQUISITION', label: 'Aquisição' },
    { value: 'REPAIR', label: 'Reparação' },
    { value: 'INSPECTION', label: 'Inspeção' },
    { value: 'TRANSPORT', label: 'Transporte' },
    { value: 'CLEANING', label: 'Limpeza' },
    { value: 'DOCS', label: 'Documentos' },
    { value: 'OTHER', label: 'Outro' },
  ];

  const isSoldLike = $derived(vehicleStatus === 'SOLD' || vehicleStatus === 'DELIVERED');

  function categoryLabel(c: string): string {
    return CATEGORIES.find((x) => x.value === c)?.label ?? c;
  }

  function startEdit(expense: VehicleExpenseDto) {
    editedAmount = expense.amount;
    editingId = expense.id;
  }

  function cancelEdit() {
    editingId = null;
  }

  const today = new Date().toISOString().slice(0, 10);
  const addFormId = $props.id();
</script>

{#snippet expenseFields(expense?: VehicleExpenseDto)}
  {@const date = expense?.date.slice(0, 10)}
  {@const invoiceDate = expense?.vatDate?.slice(0, 10)}
  {@const total = expense ? editedAmount : newAmount}
  {@const vat = calculateInvoiceVat(total)}
  {#if date && invoiceDate && date !== invoiceDate}
    <input type="hidden" name="recordedDate" value={date} />
  {/if}
  <label class="expense-description">
    <span class="crm-field-caption">Descrição</span>
    <input
      name="description"
      required
      type="text"
      value={expense?.description ?? ''}
      placeholder="Troca de pneus"
      class="expense-control"
    />
  </label>
  <label>
    <span class="crm-field-caption">Categoria</span>
    <select name="category" required value={expense?.category ?? 'ACQUISITION'} class="expense-control">
      {#each CATEGORIES as c (c.value)}
        <option value={c.value}>{c.label}</option>
      {/each}
    </select>
  </label>
  <label>
    <span class="crm-field-caption">Total da fatura (€)</span>
    <input
      name="amount"
      required
      type="text"
      use:numericField={{ min: 0 }}
      inputmode="decimal"
      value={total}
      oninput={(event) => {
        if (expense) editedAmount = event.currentTarget.value;
        else newAmount = event.currentTarget.value;
      }}
      placeholder="120,00"
      class="expense-control tabular-nums"
    />
  </label>
  <label>
    <span class="crm-field-caption">Data</span>
    <DateInput name="date" required value={invoiceDate ?? date ?? today} class="expense-control" />
  </label>
  <div class="expense-invoice-vat">
    <span>IVA incluído ({invoiceVatRate}%)</span>
    <output>{vat === null ? '—' : formatEUR(vat)}</output>
  </div>
  {#if isSoldLike}
    <label class="expense-confirm inline-flex items-center gap-2 text-xs text-[var(--color-warning)]">
      <input type="checkbox" name="confirmedOnSold" value="true" class="h-4 w-4 accent-[var(--color-red)]" />
      Confirmo esta alteração e o recálculo do lucro da viatura vendida.
    </label>
  {/if}
{/snippet}

<section
  class="expense-layout overflow-hidden border border-[var(--color-border)] bg-[var(--color-bg-1)]"
  style="border-radius: var(--radius-card);"
>
  <div class="expense-heading">
    <PanelHeader
      icon={Wallet}
      title="Despesas"
      meta={`${expenses.length} ${expenses.length === 1 ? 'registo' : 'registos'}`}
    >
      {#snippet actions()}
        <button
          type="button"
          aria-expanded={showForm}
          aria-controls={showForm ? addFormId : undefined}
          onclick={() => {
            if (!showForm) newAmount = '';
            showForm = !showForm;
          }}
          class="expense-toggle"
          class:crm-secondary={!showForm}
        >
          <Plus class="h-3.5 w-3.5" aria-hidden="true" />
          {showForm ? 'Fechar' : 'Adicionar'}
        </button>
      {/snippet}
    </PanelHeader>
  </div>

  {#if showForm}
    <form
      id={addFormId}
      method="POST"
      action="?/addExpense"
      use:enhance={() => {
        submitting = true;
        return async ({ result, update }) => {
          submitting = false;
          if (result.type === 'success') {
            toast.success('Despesa adicionada.');
            showForm = false;
            await invalidateAll();
            return;
          } else if (result.type === 'failure') {
            const err = result.data as
              | { error?: string; soldConfirmRequired?: boolean }
              | undefined;
            if (err?.soldConfirmRequired) {
              toast.message('Marca a checkbox "viatura já vendida" e tenta novamente.');
            } else {
              toast.error(err?.error ?? 'Falha.');
            }
          }
          await update({ reset: false });
        };
      }}
      class="border-b border-[var(--color-border)] p-4 expense-fields"
    >
      {@render expenseFields()}
      <div class="expense-form-actions flex justify-end gap-2">
        <Button variant="ghost" size="sm" onclick={() => (showForm = false)}>Cancelar</Button>
        <Button variant="primary" size="sm" type="submit" loading={submitting}>Adicionar</Button>
      </div>
    </form>
  {/if}

  {#if expenses.length === 0}
    <div
      class="px-4 py-5 text-sm text-[var(--color-text-muted)]"
    >
      Sem despesas registadas
    </div>
  {:else}
    <!-- Keyboard access to native horizontal scrolling. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="crm-list-scroll expense-table-wrap overflow-x-auto"
      tabindex="0"
      role="region"
      aria-label="Despesas da viatura"
    >
      <!-- Preserve table semantics when mobile rows use CSS grid. -->
      <!-- svelte-ignore a11y_no_redundant_roles -->
      <table role="table" class="crm-table crm-list-table expense-table w-full text-[13px] min-w-[560px]">
        <thead>
          <tr>
            <th
              class="text-left px-4 py-2.5 text-xs font-medium text-[var(--color-text-muted)]"
            >
              Categoria
            </th>
            <th
              class="text-left px-4 py-2.5 text-xs font-medium text-[var(--color-text-muted)]"
            >
              Descrição
            </th>
            <th
              class="text-right px-4 py-2.5 text-xs font-medium text-[var(--color-text-muted)]"
            >
              Data
            </th>
            <th
              class="text-right px-4 py-2.5 text-xs font-medium text-[var(--color-text-muted)]"
            >
              Valor
            </th>
            <th class="w-20"></th>
          </tr>
        </thead>
        <tbody>
          {#each expenses as e (e.id)}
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
                        savingId = null;
                        if (result.type === 'success') {
                          toast.success('Despesa atualizada.');
                          editingId = null;
                          await invalidateAll();
                          return;
                        }
                        if (result.type === 'failure') {
                          const err = result.data as
                            | { error?: string; soldConfirmRequired?: boolean }
                            | undefined;
                          if (err?.soldConfirmRequired) {
                            toast.message(
                              'Marca a checkbox "viatura já vendida" e tenta novamente.',
                            );
                          } else {
                            toast.error(err?.error ?? 'Falha.');
                          }
                        }
                        await update({ reset: false });
                      };
                    }}
                    class="expense-fields"
                  >
                    <input type="hidden" name="expenseId" value={e.id} />
                    {@render expenseFields(e)}
                    <div class="expense-form-actions flex justify-end gap-2">
                      <Button variant="ghost" size="sm" onclick={cancelEdit}>Cancelar</Button>
                      <Button variant="primary" size="sm" type="submit" loading={isSaving}>Guardar</Button>
                    </div>
                  </form>
                </td>
              {:else}
                <td data-column="category" class="px-4 py-2.5 text-[var(--color-text-muted)]">
                  {categoryLabel(e.category)}
                </td>
                <td data-column="description" class="px-4 py-2.5">{e.description}</td>
                <td data-column="date" class="px-4 py-2.5 text-right text-[var(--color-text-muted)]">
                  <time datetime={(e.vatDate ?? e.date).slice(0, 10)}>{formatDate(e.vatDate ?? e.date)}</time>
                </td>
                <td data-column="amount" class="px-4 py-2.5 num-value text-right">
                  {formatEUR(e.amount)}
                  {#if e.vatAmount != null}
                    <span class="expense-saved-vat">IVA {formatEUR(e.vatAmount)}</span>
                  {/if}
                </td>
                <td data-column="actions" class="px-4 py-2.5">
                  <div class="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onclick={() => startEdit(e)}
                      class="text-[var(--color-text-faint)] hover:text-[var(--color-text)] p-1.5 transition-colors"
                      aria-label={`Editar despesa: ${e.description}`}
                    >
                      <Pencil class="h-3.5 w-3.5" /><span class="expense-action-label">Editar</span>
                    </button>
                    <form
                      method="POST"
                      action="?/deleteExpense"
                      use:enhance={({ cancel }) => {
                        if (
                          !window.confirm(
                            isSoldLike
                              ? 'Eliminar esta despesa da viatura vendida e recalcular o lucro da venda?'
                              : 'Eliminar despesa?',
                          )
                        ) {
                          cancel();
                          return;
                        }
                        return async ({ result, update }) => {
                          if (result.type === 'success') {
                            toast.success('Despesa eliminada.');
                            await invalidateAll();
                            return;
                          }
                          if (result.type === 'failure')
                            toast.error(
                              (result.data as { error?: string } | undefined)?.error ?? 'Falha.',
                            );
                          await update({ reset: false });
                        };
                      }}
                    >
                      <input type="hidden" name="expenseId" value={e.id} />

                      {#if isSoldLike}
                        <input type="hidden" name="confirmedOnSold" value="true" />
                      {/if}
                      <button
                        type="submit"
                        class="text-[var(--color-text-faint)] hover:text-[var(--color-red)] p-1.5 transition-colors"
                        aria-label={`Eliminar despesa: ${e.description}`}
                      >
                        <Trash2 class="h-3.5 w-3.5" /><span class="expense-action-label"
                          >Eliminar</span
                        >
                      </button>
                    </form>
                  </div>
                </td>
              {/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

<style>
  .expense-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding-inline: 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    color: var(--color-text);
    font: 550 12px/1.3 var(--font-sans);
    transition: background-color 180ms ease, border-color 180ms ease;
  }
  .expense-toggle:hover,
  .expense-toggle[aria-expanded='true'] {
    border-color: var(--color-border-strong);
    background: var(--color-bg-2);
  }
  .expense-fields > label:not(.expense-confirm) {
    display: grid;
    gap: 5px;
  }
  .expense-fields :global(.expense-control) {
    min-height: 42px;
    padding-inline: 10px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn);
    background: var(--color-bg-1);
    color: var(--color-text);
    font-size: 13px;
  }
  .expense-fields :global(.expense-control:focus-visible) {
    outline: 1px solid var(--color-red);
    outline-offset: 1px;
  }
  .expense-invoice-vat {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 10px;
    padding-block-start: 10px;
    border-top: 1px solid var(--color-border);
    color: var(--color-text-muted);
    font: 500 12px/1.4 var(--font-sans);
  }
  .expense-invoice-vat output {
    color: var(--color-text);
    font-size: 13px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  .expense-saved-vat {
    display: block;
    margin-top: 2px;
    color: var(--color-text-muted);
    font: 500 11px/1.4 var(--font-sans);
  }
  .expense-table [data-column='date'] {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .expense-table [data-column='amount'] {
    font-weight: 650;
  }
  @media (pointer: coarse) {
    .expense-toggle {
      min-height: 44px;
    }
  }
  @container (width < 680px) {
    .expense-table tbody tr {
      grid-template-columns: auto minmax(0, 1fr) auto;
    }
    .expense-table :is([data-column='category'], [data-column='date']) {
      font-size: 12px;
    }
    .expense-table [data-column='date'] {
      text-align: left;
    }
    .expense-table [data-column='amount'] {
      align-self: start;
      overflow-wrap: anywhere;
    }
  }
  @container (width < 480px) {
    .expense-heading > :global(div) > :global(div:first-child) {
      display: grid;
      grid-template-columns: 30px minmax(0, 1fr);
      column-gap: 8px;
      row-gap: 3px;
    }
    .expense-heading :global(.panel-icon) {
      grid-row: 1 / 3;
    }
    .expense-heading :global(h3) {
      grid-column: 2;
      grid-row: 1;
    }
    .expense-heading :global(h3 + span) {
      grid-column: 2;
      grid-row: 2;
      margin-left: 0;
    }
  }
</style>
