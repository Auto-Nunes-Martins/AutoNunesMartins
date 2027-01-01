<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/auth/enhance';
  import { formFeedback, markFormSaved, showFormErrors } from '$lib/forms/formFeedback';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import { linkedSuccessToast } from '$lib/components/common/linkedSuccessToast';
  import type { Snippet } from 'svelte';
  import type { CustomerListItem } from '$lib/server/customers';
  import { isValidNIF } from '@anm/types';
  import Button from '$lib/components/common/Button.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import { NotebookPen, UserRound } from 'lucide-svelte';

  type Initial = {
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
    nif?: string;
    notes?: string;
  };

  interface Props {
    initial?: Initial;
    editing?: boolean;
    inDialog?: boolean;
    submitLabel?: string;
    /** Independent actions rendered outside the edit form. */
    extraActions?: Snippet;
    redirectOnSuccess?: boolean;
    action?: string;
    onsaved?: (id: string, customer?: CustomerListItem) => void | Promise<void>;
    oncancel?: () => void;
  }

  let {
    initial = {},
    editing = false,
    inDialog = false,
    submitLabel = 'Guardar',
    extraActions,
    redirectOnSuccess = true,
    action = '?/submit',
    onsaved,
    oncancel,
  }: Props = $props();

  let submitting = $state(false);
  let dirty = $state(false),
    saveFailed = $state(false);
  const saveState = $derived(
    submitting ? 'saving' : saveFailed ? 'error' : dirty ? 'dirty' : 'saved',
  );
  const formId = $props.id();
  let nifValue = $state(untrack(() => initial.nif ?? ''));
  const nifValid = $derived(nifValue.length === 0 || isValidNIF(nifValue));

  function fieldLabel() {
    return 'crm-field-caption mb-1.5';
  }

  function inputClass(extra = '') {
    return `h-11 px-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors ${extra}`;
  }
</script>

<div class={inDialog ? 'dialog-fields' : 'space-y-6'}>
  <form
    id={formId}
    method="POST"
    {action}
    use:formFeedback={{ onstatechange: (state) => (dirty = state.dirty) }}
    use:enhance={({ formElement, cancel }) => {
      if (submitting || !nifValid) {
        cancel();
        if (!nifValid)
          showFormErrors(formElement, {
            field: 'nif',
            error: 'NIF inválido. Verifique os nove dígitos.',
          });
        return;
      }
      saveFailed = false;
      submitting = true;
      return async ({ result, update }) => {
        submitting = false;
        if (result.type === 'success') {
          // Read the saved fields after the submission lock has been removed.
          await tick();
          markFormSaved(formElement);
          const id = typeof result.data?.id === 'string' ? result.data.id : undefined;
          if (id) {
            linkedSuccessToast(
              'Cliente guardado.',
              crmPath(`/clientes/${encodeURIComponent(id)}`),
              'Abrir ficha do cliente',
            );
          } else {
            toast.success('Cliente guardado.');
          }
          if (onsaved && result.data && 'id' in result.data) {
            await onsaved(
              result.data.id as string,
              result.data.customer as CustomerListItem | undefined,
            );
            return;
          }
          if (redirectOnSuccess) {
            if (id) {
              await goto(crmPath(`/clientes/${encodeURIComponent(id)}`));
              return;
            }
          }
        } else if (result.type === 'failure') {
          saveFailed = true;
          showFormErrors(formElement, result.data);

          toast.error(
            (result.data as { error?: string } | undefined)?.error ?? 'Falha ao guardar.',
          );
        }
        if (result.type === 'redirect') markFormSaved(formElement);
        await update({ reset: false, invalidateAll: result.type === 'success' });
      };
    }}
    class="crm-form-layout space-y-6"
  >
    <fieldset class="crm-form-sections" data-save-lock disabled={submitting}>
      {#if editing}<PanelHeader icon={UserRound} title="Dados do cliente" level={2} />{/if}
      <div class="crm-field-grid">
        <label class="flex flex-col crm-field-7">
          <span class={fieldLabel()}>Nome completo</span>
          <input
            name="name"
            autocomplete="name"
            type="text"
            required
            minlength="2"
            maxlength="120"
            value={initial.name ?? ''}
            placeholder="João Silva"
            class={inputClass()}
            style="border-radius: var(--radius-btn);"
          />
        </label>
        <label class="flex flex-col crm-field-2">
          <span class={fieldLabel()}>NIF</span>
          <input
            name="nif"
            type="text"
            inputmode="numeric"
            maxlength="9"
            required
            bind:value={nifValue}
            placeholder="923123827"
            class="{inputClass('font-mono tabular-nums')} {nifValid
              ? ''
              : '!border-[var(--color-red)] !ring-[color-mix(in_oklab,var(--color-red)_25%,transparent)] !ring-2'}"
            style="border-radius: var(--radius-btn);"
          />
          {#if !nifValid}
            <span class="mt-1 text-[12px] leading-snug text-[var(--color-danger)]">
              NIF inválido. Verifique os nove dígitos.
            </span>
          {/if}
        </label>
        <label class="flex flex-col crm-field-3">
          <span class={fieldLabel()}>Telefone</span>
          <input
            name="phone"
            autocomplete="tel"
            type="tel"
            inputmode="tel"
            required
            maxlength="40"
            aria-describedby={`${formId}-phone-hint`}
            value={initial.phone ?? ''}
            placeholder="+351 938 272 382"
            class={inputClass('font-mono tabular-nums')}
            style="border-radius: var(--radius-btn);"
          />
          <span
            id={`${formId}-phone-hint`}
            class="mt-1.5 text-[11px] text-[var(--color-text-muted)]"
          >
            {inDialog
              ? 'Inclua o indicativo se for estrangeiro.'
              : 'Para números estrangeiros, inclua o indicativo (ex.: +33 ou +34).'}
          </span>
        </label>
        <label class="flex flex-col crm-field-5">
          <span class={fieldLabel()}>Email</span>
          <input
            name="email"
            autocomplete="email"
            type="email"
            value={initial.email ?? ''}
            placeholder="joao@exemplo.pt"
            class={inputClass()}
            style="border-radius: var(--radius-btn);"
          />
        </label>
        <label class="flex flex-col crm-field-7">
          <span class={fieldLabel()}>Morada</span>
          <input
            name="address"
            autocomplete="street-address"
            type="text"
            maxlength="240"
            value={initial.address ?? ''}
            placeholder="Rua, número e localidade"
            class={inputClass()}
            style="border-radius: var(--radius-btn);"
          />
        </label>
      </div>

      {#if editing}<PanelHeader icon={NotebookPen} title="Notas" level={2} />{/if}
      <label class="flex flex-col">
        <span class={fieldLabel()} class:sr-only={editing}>Notas</span>
        <textarea
          name="notes"
          rows={inDialog ? 2 : 3}
          maxlength="4000"
          placeholder="Histórico de contactos, preferências, observações…"
          class="px-3 py-2 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
          style="border-radius: var(--radius-btn);"
          value={initial.notes ?? ''}
        ></textarea>
      </label>
    </fieldset>
  </form>

  <div
    class="flex flex-wrap items-center justify-between gap-3"
    class:editor-action-strip={editing}
    class:pt-2={!editing && !inDialog}
    class:dialog-footer={inDialog}
    data-state={editing ? saveState : undefined}
  >
    {#if editing}<p class="editor-action-status" role="status">
        {submitting
          ? 'A guardar…'
          : saveFailed
            ? 'Rever alterações'
            : dirty
              ? 'Alterações por guardar'
              : 'Sem alterações por guardar'}
      </p>{/if}
    {#if extraActions}<div>{@render extraActions()}</div>{/if}
    <div class="editor-action-buttons">
      {#if oncancel}<Button variant={editing ? 'outline' : 'ghost'} onclick={oncancel}
          >Cancelar</Button
        >{:else}<Button variant={editing ? 'outline' : 'ghost'} href={crmPath('/clientes')}
          >Cancelar</Button
        >{/if}
      <Button
        variant="primary"
        type="submit"
        form={formId}
        loading={submitting}
        disabled={submitting || !nifValid}
      >
        {submitLabel}
      </Button>
    </div>
  </div>
</div>

<style>
  .dialog-fields {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .dialog-fields form {
    --crm-field-label-font: 500 13px/1.5 var(--font-sans);
    --crm-field-label-color: color-mix(in srgb, var(--color-text) 32%, var(--color-text-muted));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 20px var(--sheet-gutter);
    scroll-padding-block: 16px;
  }
  .dialog-fields .crm-form-sections {
    gap: 16px;
  }
  .dialog-fields .crm-field-grid {
    gap: 16px 14px;
  }
  .dialog-fields textarea {
    resize: vertical;
  }
  .dialog-footer {
    padding: 14px var(--sheet-gutter);
    border-block-start: 1px solid var(--color-border);
    background: color-mix(in srgb, var(--color-bg-2) 45%, transparent);
  }
  @container (min-width: 480px) {
    .dialog-fields .crm-field-grid label:has(input[name='name'], input[name='email']) {
      grid-column: span 7;
    }
    .dialog-fields .crm-field-grid label:has(input[name='nif'], input[name='phone']) {
      grid-column: span 5;
    }
    .dialog-fields .crm-field-grid label:has(input[name='address']) {
      grid-column: span 12;
    }
  }
  @media (max-height: 460px) {
    .dialog-footer {
      padding-block: 8px;
    }
  }
  @container (max-width:620px) {
    .crm-field-grid label:has(input[name='email'], input[name='address']) {
      grid-column: 1/-1;
    }
  }
</style>
