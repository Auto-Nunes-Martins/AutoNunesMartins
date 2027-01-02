<script lang="ts">
  import { tick, untrack, onMount } from 'svelte';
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
  import { ArrowRight } from 'lucide-svelte';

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
    back?: string;
    inDialog?: boolean;
    submitLabel?: string;
    /** Independent actions rendered outside the edit form. */
    extraActions?: Snippet;
    redirectOnSuccess?: boolean;
    action?: string;
    onsaved?: (id: string, customer?: CustomerListItem) => void | Promise<void>;
    oncancel?: () => void;
    submitting?: boolean;
  }

  let {
    initial = {},
    editing = false,
    back = crmPath('/clientes'),
    inDialog = false,
    submitLabel = 'Guardar',
    extraActions,
    redirectOnSuccess = true,
    action = '?/submit',
    onsaved,
    oncancel,
    submitting = $bindable(false),
  }: Props = $props();

  let ready = $state(false);
  onMount(() => {
    ready = true;
  });
  let editor = $state<HTMLFormElement>();

  // Only expose the two fields shared with reception. Private information
  // remains in the original form, including when the request succeeds.
  export function contact() {
    const values = editor ? new FormData(editor) : undefined;
    return { name: String(values?.get('name') ?? ''), phone: String(values?.get('phone') ?? '') };
  }
  export function transferred(next: { name: string; phone: string }) {
    if (!editor) return false;
    const values = new FormData(editor);
    const same = (field: 'name' | 'phone') =>
      !String(values.get(field) ?? '').trim() ||
      String(values.get(field)).trim() === next[field].trim();
    if (
      !same('name') ||
      !same('phone') ||
      ['nif', 'email', 'address', 'notes'].some((key) => String(values.get(key) ?? '').trim())
    )
      return false;
    markFormSaved(editor);
    return true;
  }
  let dirty = $state(false),
    saveFailed = $state(false);
  const saveState = $derived(
    submitting ? 'saving' : saveFailed ? 'error' : dirty ? 'dirty' : 'saved',
  );
  const formId = $props.id();
  const optionalFields = ['address', 'email', 'notes'] as const;
  let nifTouched = $state(false);
  let nifValue = $state(untrack(() => initial.nif ?? ''));
  const nifValid = $derived(nifValue.length === 0 || isValidNIF(nifValue));

  function fieldLabel() {
    return 'crm-field-caption mb-1.5';
  }

  function inputClass(extra = '') {
    return `h-11 px-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors ${extra}`;
  }
</script>

<div
  inert={!ready}
  aria-busy={!ready}
  class={inDialog ? 'dialog-fields' : 'standalone crm-composed'}
>
  <form
    id={formId}
    bind:this={editor}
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
    {#if editing}
      {#each optionalFields as key}
        {#if initial[key]}<input type="hidden" name={'had-' + key} value="1" />{/if}
      {/each}
    {/if}
    <fieldset class="crm-form-sections" data-save-lock disabled={submitting}>
      {#if !inDialog}<h2>Identificação</h2>{/if}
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
            placeholder="Nome do cliente"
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
            placeholder="9 dígitos"
            onblur={() => (nifTouched = true)}
            class="{inputClass('font-mono tabular-nums')} {nifValid ||
            (!nifTouched && nifValue.length < 9)
              ? ''
              : '!border-[var(--color-red)] !ring-[color-mix(in_oklab,var(--color-red)_25%,transparent)] !ring-2'}"
            style="border-radius: var(--radius-btn);"
          />
          {#if !nifValid && (nifTouched || nifValue.length === 9)}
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
            placeholder="Número de contacto"
            class={inputClass('font-mono tabular-nums')}
            style="border-radius: var(--radius-btn);"
          />
          <span
            id={`${formId}-phone-hint`}
            class="mt-1.5 text-[11px] text-[var(--color-text-muted)]"
          >
            Com indicativo se for estrangeiro.
          </span>
        </label>
        <label class="flex flex-col crm-field-5">
          <span class={fieldLabel()}
            >Email{#if !inDialog}<small> (opcional)</small>{/if}</span
          >
          <input
            name="email"
            autocomplete="email"
            type="email"
            value={initial.email ?? ''}
            placeholder="Email de contacto"
            class={inputClass()}
            style="border-radius: var(--radius-btn);"
          />
        </label>
        <label class="flex flex-col crm-field-7">
          <span class={fieldLabel()}
            >Morada{#if !inDialog}<small> (opcional)</small>{/if}</span
          >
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

      <label class="flex flex-col">
        <span class={fieldLabel()}
          >Notas{#if !inDialog}<small> (opcional)</small>{/if}</span
        >
        <textarea
          name="notes"
          rows={inDialog ? 2 : 3}
          maxlength="4000"
          placeholder="Preferências e informações úteis para a equipa"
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
    class:person-actions={!inDialog}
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
              : 'Sem alterações'}
      </p>{/if}
    <div class="editor-action-buttons">
      {#if oncancel}<Button variant={editing ? 'outline' : 'ghost'} onclick={oncancel}
          >Cancelar</Button
        >{:else}<Button variant={editing ? 'outline' : 'ghost'} href={back}>Cancelar</Button>{/if}
      <Button
        variant="primary"
        type="submit"
        form={formId}
        loading={submitting}
        disabled={!ready || submitting || !nifValid}
      >
        {submitLabel}{#if !editing && !inDialog}<ArrowRight size={17} aria-hidden="true" />{/if}
      </Button>
    </div>
  </div>
  {#if extraActions}<div class="separate-action">{@render extraActions()}</div>{/if}
</div>

<style>
  .standalone {
    container: contact-form/inline-size;
    --crm-field-label-color: var(--color-text);
    --crm-field-label-font: 650 13px/1.35 var(--font-sans);
    --crm-field-text-size: 16px;
    --radius-btn: 15px;
    display: grid;
    gap: 14px;
    min-width: 0;
  }
  .standalone form {
    padding: clamp(16px, 3cqi, 31px);
    border-radius: 24px;
    background: var(--color-bg-1);
    min-width: 0;
  }
  .standalone h2 {
    font: 740 21px/1.16 var(--font-display);
    letter-spacing: -0.02em;
  }
  .standalone .crm-form-sections {
    display: grid;
    min-width: 0;
    gap: 18px;
  }
  .standalone .crm-field-grid {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 15px;
    align-items: start;
  }
  .standalone label {
    grid-column: span 6;
    min-width: 0;
    display: grid;
    gap: 7px;
    line-height: 1.35;
  }
  .standalone .crm-form-sections > label {
    grid-column: 1/-1;
  }
  .standalone .crm-field-grid label:nth-child(2) {
    grid-column: span 2;
  }
  .standalone .crm-field-grid label:nth-child(3) {
    grid-column: span 4;
  }
  .standalone :global(.crm-field-caption) {
    font: var(--crm-field-label-font);
    text-transform: none;
    color: var(--color-text);
    letter-spacing: normal;
    margin: 0;
  }
  .standalone small {
    margin-inline-start: 0.34em;
    font-size: 12px;
    color: var(--color-text-muted);
    font-weight: 500;
    letter-spacing: 0;
  }
  .standalone label > span:not(.crm-field-caption) {
    margin-top: 0;
    font: 530 12px/1.35 var(--font-sans);
  }
  .standalone :is(textarea, input) {
    outline: none;
    border: 1px solid transparent;
    min-width: 0;
    width: 100%;
    padding: 10px 12px;
    min-height: 48px;
    color: var(--color-text);
    background: var(--color-bg-2);
    font: 500 16px/1.36 var(--font-sans);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
  }
  .standalone textarea {
    resize: vertical;
    min-height: 82px;
  }
  .standalone :is(textarea, input):focus {
    outline: none;
    border-color: var(--brand-focus);
    box-shadow: 0 0 0 3px var(--brand-faint);
  }
  .standalone :is(textarea, input):global([aria-invalid='true']) {
    border-color: var(--color-danger);
  }
  .standalone .person-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 0;
    padding: 0 4px 3px;
    gap: 8px;
    position: static;
    background: none;
    border: 0;
    box-shadow: none;
  }
  .standalone .person-actions .editor-action-status {
    margin: 0;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .standalone .person-actions[data-state='dirty'] .editor-action-status {
    color: var(--color-warning);
  }
  .standalone .person-actions .editor-action-buttons {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 9px;
    margin-left: auto;
  }
  .standalone .editor-action-buttons :global(.crm-action) {
    min-height: 46px;
    padding: 8px 18px;
    font: 660 14px/1.32 var(--font-sans);
    border-radius: 24px;
  }
  .separate-action {
    padding: 8px 6px 0;
    display: flex;
    justify-content: flex-start;
    border-top: 1px solid var(--color-border);
  }
  @media (hover: hover) and (pointer: fine) {
    .standalone :is(textarea, input):hover:not(:focus) {
      border-color: var(--crm-field-hover);
    }
  }
  @container contact-form (width < 790px) {
    .standalone form {
      padding: 20px;
    }
    .standalone .crm-field-grid {
      gap: 14px;
      grid-template-columns: repeat(12, minmax(0, 1fr));
    }
    .standalone .crm-field-grid label:nth-child(n) {
      grid-column: span 6;
    }
    .standalone .crm-field-grid label:nth-child(1) {
      grid-column: 1/-1;
    }
    .standalone .crm-field-grid label:nth-child(2) {
      grid-column: span 5;
    }
    .standalone .crm-field-grid label:nth-child(3) {
      grid-column: span 7;
    }
  }
  @container contact-form (width < 530px) {
    .standalone form {
      padding: 16px;
    }
    .standalone h2 {
      font-size: 18px;
    }
    .standalone .crm-form-sections {
      gap: 14px;
    }
    .standalone .crm-field-grid {
      gap: 12px 9px;
    }
    .standalone .crm-field-grid label:nth-child(n + 4) {
      grid-column: 1/-1;
    }
    .standalone label {
      gap: 6px;
    }
    .standalone :is(textarea, input) {
      min-height: 46px;
      padding-inline: 10px;
    }
    .standalone .person-actions {
      padding: 0 1px 5px;
    }
    .standalone .person-actions .editor-action-buttons {
      display: grid;
      width: 100%;
      grid-template-columns: auto minmax(0, 1fr);
    }
    .standalone .editor-action-buttons :global(.crm-action) {
      padding: 8px 13px;
    }
    .standalone .person-actions .editor-action-status {
      flex: 1 0 100%;
    }
  }
  @container contact-form (width < 368px) {
    .standalone .crm-field-grid label:nth-child(n) {
      grid-column: 1/-1;
    }
  }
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
