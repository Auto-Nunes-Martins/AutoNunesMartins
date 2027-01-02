<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { enhance } from '$lib/auth/enhance';
  import { formFeedback, isFormDirty, markFormSaved } from '$lib/forms/formFeedback';
  import { crmPath } from '$lib/paths';
  import Button from '$lib/components/common/Button.svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import type { PageData } from './$types';

  let {
    expense,
    categories,
    category,
    onclosed,
  }: {
    expense: PageData['expenses']['items'][number] | null;
    categories: { value: string; label: string }[];
    category?: string;
    onclosed: () => void;
  } = $props();

  const initialCategory = $derived(
    expense?.category ?? categories.find((c) => c.value === category)?.value ?? '',
  );
  // Preserve the server's decimal precision, including a zero entered deliberately.
  function amountForEdit(raw: string) {
    const [units, cents = ''] = raw.split('.');
    return units + '.' + cents.padEnd(2, '0');
  }
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(new Date());
  let sheet: HTMLDialogElement;
  let form: HTMLFormElement;
  let description: HTMLInputElement;
  let keep = $state<HTMLButtonElement>();
  let pending = $state(false);
  let discarding = $state(false);
  let failure = $state('');
  let focus: HTMLElement | null = null;

  onMount(() => {
    sheet.showModal();
    description.focus({ preventScroll: true });
  });
  async function dismiss() {
    if (pending) return;
    if (discarding) {
      discarding = false;
      await tick();
      (focus?.isConnected ? focus : description).focus();
      return;
    }
    if (!isFormDirty(form)) {
      sheet.close();
      return;
    }
    focus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    discarding = true;
    await tick();
    keep?.focus();
  }
</script>

<dialog
  class="expense-editor crm-dialog-motion"
  bind:this={sheet}
  onclose={onclosed}
  oncancel={(event) => {
    event.preventDefault();
    void dismiss();
  }}
  aria-labelledby="expense-title"
>
  <header>
    <h2 id="expense-title">{expense ? 'Editar despesa' : 'Nova despesa'}</h2>
    <DialogDismiss ondismiss={dismiss} disabled={pending} />
  </header>
  <form
    class="crm-entry"
    bind:this={form}
    method="POST"
    use:formFeedback
    action={crmPath('/financeiro') + (expense ? '?/updateExpense' : '?/addExpense')}
    use:enhance={({ cancel, formElement }) => {
      if (pending || discarding || !sheet.open) {
        cancel();
        return;
      }
      pending = true;
      failure = '';
      return async ({ result, update }) => {
        try {
          if (result.type === 'success') {
            markFormSaved(formElement);
            toast.success(expense ? 'Despesa atualizada.' : 'Despesa adicionada.');
            sheet.close();
            await update({ reset: false });
          } else if (result.type === 'redirect') {
            markFormSaved(formElement);
            await update();
          } else {
            failure =
              result.type === 'failure'
                ? String(result.data?.error || 'Não foi possível guardar a despesa.')
                : 'Sem confirmação. Consulte a lista antes de voltar a registar a despesa.';
          }
        } finally {
          pending = false;
        }
      };
    }}
  >
    <fieldset disabled={pending || discarding} inert={discarding}>
      {#if expense}<input type="hidden" name="expenseId" value={expense.id} />{/if}
      <label class="description"
        ><span>Descrição</span>
        <input
          bind:this={description}
          maxlength="240"
          name="description"
          value={expense?.description ?? ''}
          required
          type="text"
        />
      </label>
      <label class="category"
        ><span>Categoria</span>
        <select name="category" required>
          <option value="" disabled selected={!initialCategory}>Escolher categoria</option>
          {#each categories as option (option.value)}
            <option value={option.value} selected={option.value === initialCategory}
              >{option.label}</option
            >
          {/each}
        </select>
      </label>
      <label class="amount"
        ><span>Valor</span>
        <NumericInput
          name="amount"
          unit="€"
          required
          min={0}
          value={expense ? amountForEdit(expense.amount) : ''}
        />
      </label>
      <label
        ><span>Data</span>
        <DateInput name="date" required value={expense?.date.slice(0, 10) ?? today} />
      </label>
    </fieldset>
    <footer>
      {#if discarding}
        <p role="alert">Descartar as alterações a esta despesa?</p>
        <button type="button" class="leave" onclick={() => sheet.close()}>Descartar</button>
        <button type="button" class="keep" bind:this={keep} onclick={dismiss}
          >Continuar a editar</button
        >
      {:else}
        {#if failure}<p role="alert">{failure}</p>{/if}
        <Button type="button" variant="ghost" disabled={pending} onclick={dismiss}>Cancelar</Button>
        <Button type="submit" loading={pending}>{expense ? 'Guardar' : 'Adicionar'}</Button>
      {/if}
    </footer>
  </form>
</dialog>

<style>
  dialog {
    width: min(530px, 100%);
    max-width: 100%;
    border: 0;
    border-radius: 24px;
    margin: auto;
    padding: 0;
    max-height: calc(100dvh - 32px);
    overscroll-behavior: contain;
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  dialog::backdrop {
    background: rgb(8 10 14/0.48);
  }
  :global(html:has(.expense-editor:modal)) {
    overflow: hidden;
  }
  header :global(.dialog-dismiss) {
    width: 44px;
    height: 44px;
    border-radius: 50%;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 14px 14px 0 22px;
  }
  h2 {
    font: 715 23px/1.26 var(--font-display);
    letter-spacing: -0.02em;
  }
  form {
    padding: 18px 22px max(22px, env(safe-area-inset-bottom));
  }
  fieldset {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    border: 0;
    padding: 0;
    min-width: 0;
  }
  label {
    display: grid;
    gap: 6px;
    min-width: 0;
    font: var(--crm-field-label-font);
  }
  .description,
  .category {
    grid-column: 1/-1;
  }
  .amount :global(input) {
    font: 545 18px/1.25 var(--font-numeric);
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 22px;
  }
  footer p {
    width: 100%;
    font: 600 14px/1.5 var(--font-sans);
    color: var(--color-danger);
    text-wrap: pretty;
  }
  .leave,
  .keep {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    border-radius: 22px;
    font: 655 14px/1.4 var(--font-sans);
    padding-inline: 13px;
  }
  .keep {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  .leave {
    color: var(--color-danger);
  }
  button:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .leave:hover,
  .leave:global([data-crm-press]) {
    background: var(--color-bg-2);
  }
  .keep:hover,
  .keep:global([data-crm-press]) {
    background: var(--action);
    color: var(--action-ink);
  }
  @media (max-width: 550px) {
    dialog {
      margin: auto 0 0;
      border-radius: 24px 24px 0 0;
      max-height: calc(100dvh - 12px);
    }
    header {
      padding: 12px 12px 0 18px;
    }
    form {
      padding: 13px 18px max(20px, env(safe-area-inset-bottom));
    }
    fieldset {
      gap: 14px 12px;
    }
  }
  @media (max-width: 410px) {
    fieldset {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
