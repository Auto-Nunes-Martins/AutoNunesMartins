<script lang="ts">
  import { formatEUR } from '$lib/utils/format';
  import SaleSummaryAmount from '$lib/components/sale/SaleSummaryAmount.svelte';
  import PendingDocuments from './PendingDocuments.svelte';
  import { CarFront, ClipboardList, Wallet } from 'lucide-svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import BrandCombobox from './BrandCombobox.svelte';
  import VehicleSpecGlyph from '../../../../../../shared/ui/VehicleSpecGlyph.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/auth/enhance';
  import {
    formFeedback,
    markFormSaved,
    showFormErrors,
    showInvalidFormFields,
  } from '$lib/forms/formFeedback';
  import { onMount, tick, untrack, type Snippet } from 'svelte';
  import { sessionFetch } from '$lib/auth/session';
  import OperationRecovery from '$lib/components/common/OperationRecovery.svelte';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import Button from '$lib/components/common/Button.svelte';
  import type { Fuel, VehicleStatus } from '@anm/types';

  type Initial = {
    brand?: string;
    model?: string;
    year?: number | string | null;
    fuel?: Fuel | '';
    mileage?: number | string | null;
    vin?: string | null;
    licensePlate?: string | null;
    purchasePrice?: string;
    salePrice?: string;
    status?: VehicleStatus;
    acquisitionDate?: string;
    description?: string;
    pendingDocFlags?: {
      financing: boolean;
      imt: boolean;
      registration: boolean;
      docs: boolean;
    };
  };

  interface Props {
    initial?: Initial;
    submitLabel?: string;
    /** Independent actions rendered outside the edit form (e.g. delete on edit). */
    extraActions?: Snippet;
    characteristics?: Snippet;
    photosBeforeValues?: Snippet;
    /** Defaults to `?/submit` form action on the same page. */
    action?: string;
    /** If true, after success goto vehicle detail using returned id. */
    redirectOnSuccess?: boolean;
    /** Sale prices remain editable; status changes belong to the sale workflow. */
    saleRecorded?: boolean;
    requireChanges?: boolean;
    disabled?: boolean;
    submitting?: boolean;
    unified?: boolean;
    singlePanel?: boolean;
    editing?: boolean;
    onsaveall?: () => void;
    onstatechange?: (state: { dirty: boolean; valid: boolean }) => void;
    onsaved?: (location?: string) => void | Promise<void>;
    oncancel?: () => void;
    cancelLabel?: string;
    creationRequestKey?: string;
    creationAttempted?: boolean;
    creationConflict?: boolean;
    oncreationattempt?: () => Promise<void>;
  }

  let {
    initial = {},
    submitLabel = 'Guardar',
    extraActions,
    characteristics,
    photosBeforeValues,
    action,
    redirectOnSuccess = true,
    saleRecorded = false,
    requireChanges = false,
    disabled = false,
    submitting = $bindable(false),
    unified = false,
    singlePanel = false,
    editing = false,
    onsaveall,
    onstatechange,
    onsaved,
    oncancel,
    cancelLabel = 'Cancelar',
    creationRequestKey = $bindable(),
    creationAttempted = $bindable(false),
    creationConflict = $bindable(false),
    oncreationattempt,
  }: Props = $props();

  let dirty = $state(false);
  let preparing = $state(false),
    verifying = $state(false);
  let uncertain = $state(untrack(() => creationAttempted)),
    checkedEmpty = $state(false);
  let unavailable = $state(false);
  let confirmed = $state<{ id: string; status: string } | null>(null);
  let recoveryMessage = $state(
    'A criação anterior precisa de ser verificada. Os dados foram mantidos.',
  );
  let extrasVisible = $state(
    untrack(
      () => !!initial.description || Object.values(initial.pendingDocFlags ?? {}).some(Boolean),
    ),
  );
  function revealErrors(node: HTMLElement) {
    if (!singlePanel || editing) return;
    const reveal = () => {
      if (node.querySelector('.other-data :is([aria-invalid="true"],:invalid)'))
        extrasVisible = true;
    };
    const observer = new MutationObserver(reveal);
    observer.observe(node, { subtree: true, attributes: true, attributeFilter: ['aria-invalid'] });
    return { destroy: () => observer.disconnect() };
  }
  const creating = $derived(Boolean(creationRequestKey));
  async function verifyCreation() {
    if (!creationRequestKey || verifying || submitting) return;
    verifying = true;
    checkedEmpty = false;
    try {
      const form = document.getElementById(formId) as HTMLFormElement;
      const response = await sessionFetch(
        crmPath(`/viaturas/nova/creation-status?key=${encodeURIComponent(creationRequestKey)}`),
        { method: 'POST', body: new FormData(form), cache: 'no-store' },
      );
      if (!response.ok)
        throw Error(
          response.status === 401
            ? 'Entre novamente antes de verificar a criação.'
            : response.status === 403
              ? 'A sua conta não pode consultar este pedido.'
              : 'Ainda não foi possível verificar. Verifique a ligação e tente novamente.',
        );
      const result = await response.json();
      if (result.state === 'applied') {
        creationConflict = result.matches !== true;
        confirmed = { id: result.id, status: result.status };
        recoveryMessage = creationConflict
          ? 'Este pedido já criou uma viatura com outra versão dos dados. Os valores actuais foram mantidos; consulte a ficha antes de preparar outro pedido.'
          : 'A criação foi confirmada. Abra a viatura já registada para continuar; não é necessário repetir o pedido.';
      } else if (result.state === 'not-found') {
        checkedEmpty = true;
        recoveryMessage =
          'Ainda não foi encontrada uma criação confirmada. Pode repetir este mesmo pedido em segurança, sem alterar os dados.';
      } else {
        unavailable = true;
        recoveryMessage =
          'O pedido foi registado, mas a viatura já não está disponível. Para criar outra, prepare explicitamente um novo pedido.';
      }
    } catch (error) {
      recoveryMessage =
        error instanceof Error ? error.message : 'Ainda não foi possível verificar a criação.';
    } finally {
      verifying = false;
    }
  }
  async function recoverCreation() {
    if (confirmed && !creationConflict) {
      const status = (document.getElementById(formId) as HTMLFormElement)?.elements.namedItem(
        'status',
      ) as HTMLInputElement | null;
      const location =
        confirmed.status === 'DRAFT'
          ? crmPath(`/viaturas/nova?viatura=${confirmed.id}&estado=${status?.value || 'AVAILABLE'}`)
          : crmPath(`/viaturas/${confirmed.id}`);
      await onsaved?.(location);
      uncertain = false;
      creationAttempted = false;
      await tick();
      const form = document.getElementById(formId) as HTMLFormElement;
      markFormSaved(form);
      await goto(location);
    } else if (unavailable || (confirmed && creationConflict)) {
      // This is a new, explicit operation; never reuse an old/deleted receipt.
      creationRequestKey = crypto.randomUUID();
      creationAttempted = false;
      creationConflict = false;
      uncertain = false;
      confirmed = null;
      unavailable = false;
      await tick();
      await oncreationattempt?.();
    } else await verifyCreation();
  }
  onMount(() => {
    if (creating && creationAttempted) void verifyCreation();
  });
  const formId = $props.id();
  const moreId = formId + '-optional';
  function submitNumberOnEnter(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (!unified || event.key !== 'Enter' || event.isComposing || event.defaultPrevented) return;
    event.preventDefault();
    if (!submitting && !disabled) event.currentTarget.form?.requestSubmit();
  }

  const FUELS: { value: Fuel; label: string }[] = [
    { value: 'GASOLINE', label: 'Gasolina' },
    { value: 'DIESEL', label: 'Gasóleo' },
    { value: 'HYBRID', label: 'Híbrido' },
    { value: 'PLUGIN_HYBRID', label: 'Híbrido Plug-in' },
    { value: 'ELECTRIC', label: 'Elétrico' },
    { value: 'LPG', label: 'GPL' },
  ];

  const STATUSES: { value: VehicleStatus; label: string }[] = [
    { value: 'AVAILABLE', label: 'Disponível' },
    { value: 'RESERVED', label: 'Reservado' },
    { value: 'DOCS_PENDING', label: 'Documentos Pendentes' },
  ];

  function fieldLabelClass() {
    return 'crm-field-caption mb-1.5';
  }

  function inputClass() {
    return 'h-11 px-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors';
  }

  const today = new Date().toISOString().slice(0, 10);
  function draftFromInitial(value: Initial) {
    return {
      brand: value.brand ?? '',
      model: value.model ?? '',
      year: value.year ?? undefined,
      fuel: value.fuel ?? '',
      mileage: value.mileage ?? undefined,
      vin: value.vin ?? '',
      licensePlate: value.licensePlate ?? '',
      purchasePrice: value.purchasePrice ?? '',
      salePrice: value.salePrice ?? '',
      status: value.status ?? 'AVAILABLE',
      acquisitionDate: value.acquisitionDate ?? today,
      description: value.description ?? '',
      pendingDocFlags: {
        financing: false,
        imt: false,
        registration: false,
        docs: false,
        ...value.pendingDocFlags,
      },
    };
  }
  // Keep the working values separate from the saved props through reactive updates.
  let draft = $state(untrack(() => draftFromInitial(initial)));
  const priceDifference = $derived.by(() => {
    const { purchasePrice, salePrice } = draft;
    if (!purchasePrice || !salePrice) return null;
    const purchase = Math.round(Number(purchasePrice.replace(',', '.')) * 100);
    const sale = Math.round(Number(salePrice.replace(',', '.')) * 100);
    if (!Number.isSafeInteger(purchase) || !Number.isSafeInteger(sale)) return null;
    return (sale - purchase) / 100;
  });
  $effect(() => {
    draft = draftFromInitial(initial);
  });
  // Format only on blur: editing the middle must preserve the caret.
  function onPlateBlur(e: FocusEvent) {
    const compact = draft.licensePlate.replace(/[\s-]/g, '').toUpperCase();
    draft.licensePlate =
      compact.length === 6
        ? `${compact.slice(0, 2)}-${compact.slice(2, 4)}-${compact.slice(4)}`
        : draft.licensePlate.toUpperCase();
    (e.currentTarget as HTMLInputElement).value = draft.licensePlate;
  }
</script>

<div class="space-y-6">
  <form
    id={formId}
    data-edit-vehicle
    use:revealErrors
    novalidate
    method="POST"
    action={action ?? '?/submit'}
    use:formFeedback={{
      onstatechange: (state) => {
        dirty = state.dirty;
        onstatechange?.(state);
      },
    }}
    use:enhance={async ({ formElement, cancel }) => {
      if (unified) {
        cancel();
        onsaveall?.();
        return;
      }
      if (submitting || verifying || disabled || (requireChanges && !dirty)) {
        cancel();
        return;
      }
      if (uncertain && !checkedEmpty) {
        cancel();
        void verifyCreation();
        return;
      }
      if (showInvalidFormFields(formElement)) {
        cancel();
        return;
      }
      preparing = true;
      submitting = true;
      if (creating) {
        creationAttempted = true;
        try {
          await tick();
          await oncreationattempt?.();
        } catch {
          cancel();
          creationAttempted = false;
          preparing = false;
          submitting = false;
          await tick();
          showFormErrors(formElement, {
            error:
              'Não foi possível proteger o rascunho neste dispositivo. Os dados continuam aqui; tente novamente.',
          });
          return;
        }
      }
      preparing = false;
      uncertain = false;
      checkedEmpty = false;
      return async ({ result, update }) => {
        let guardCleared = false;
        try {
          const failure =
            result.type === 'failure'
              ? (result.data as { outcomeUnknown?: boolean; creationConflict?: boolean })
              : undefined;
          if (
            result.type === 'error' ||
            (creating &&
              (failure?.outcomeUnknown || (result.type === 'failure' && result.status >= 500)))
          ) {
            if (creating) {
              uncertain = true;
              creationConflict = Boolean(failure?.creationConflict);
              recoveryMessage =
                'Não foi possível confirmar a criação. Os dados foram mantidos; verifique o pedido antes de o repetir.';
              submitting = false;
              await tick();
              await oncreationattempt?.().catch(() => {});
            } else {
              submitting = false;
              await tick();
              showFormErrors(formElement, {
                error:
                  'Não foi possível confirmar a gravação. Os dados continuam neste ecrã; verifique a ficha antes de repetir.',
              });
            }
            return; // Do not apply SvelteKit's error-page result or replay the POST.
          }
          if (result.type === 'success' || result.type === 'redirect')
            await onsaved?.(result.type === 'redirect' ? result.location : undefined);
          if (result.type === 'success') {
            toast.success('Dados da viatura guardados. A publicação no site é independente.');
            if (redirectOnSuccess) {
              const id =
                result.data && typeof result.data === 'object' && 'id' in result.data
                  ? (result.data as { id: string }).id
                  : undefined;
              if (id) {
                submitting = false;
                await tick();
                markFormSaved(formElement);
                guardCleared = true;
                await goto(crmPath(`/viaturas/${id}`));
                return;
              }
            }
          } else if (result.type === 'failure') {
            creationAttempted = false;
            submitting = false;
            await tick();
            await oncreationattempt?.();
            showFormErrors(formElement, result.data);
          }
          if (result.type === 'redirect') {
            submitting = false;
            await tick();
            markFormSaved(formElement);
            guardCleared = true;
          }
          await update({ reset: false, invalidateAll: result.type === 'success' });
        } finally {
          submitting = false;
          await tick();
          if (!guardCleared && (result.type === 'success' || result.type === 'redirect'))
            markFormSaved(formElement);
        }
      };
    }}
    class="crm-form-layout space-y-6"
  >
    {#if creating}
      <input type="hidden" name="creationRequestKey" value={creationRequestKey} />
      <input type="hidden" name="creationAttempted" value={creationAttempted ? 'true' : 'false'} />
      <input type="hidden" name="creationConflict" value={creationConflict ? 'true' : 'false'} />
    {/if}
    {#if editing}
      <nav class="sections" aria-label="Ir para a secção da viatura">
        <a href="#preco">Preço</a><a href="#identificacao">Dados</a>
        {#if photosBeforeValues}<a href="#fotografias">Fotos</a>{/if}
        <a href="#notas">Notas</a>
      </nav>
    {/if}
    <fieldset
      class="crm-form-sections"
      class:split-details={unified && !singlePanel}
      class:single-details={singlePanel}
      data-save-lock
      disabled={(submitting && !preparing) || disabled}
      inert={uncertain || preparing || verifying}
    >
      {#snippet prices()}
        <section id="preco" class="vehicle-field-panel">
          <PanelHeader icon={Wallet} title="Valores e aquisição" level={2} />
          <div class="vehicle-field-content">
            <div class="crm-compact-fields" class:edit-prices={editing}>
              <label class="flex flex-col" style="--field-width: 170px">
                <span class={fieldLabelClass()}>Preço de compra</span>
                <NumericInput
                  name="purchasePrice"
                  unit="€"
                  min={0}
                  onkeydown={submitNumberOnEnter}
                  required
                  bind:value={draft.purchasePrice}
                  placeholder="14 000,00"
                  class="{inputClass()} tabular-nums"
                  style="border-radius: var(--radius-btn);"
                />
              </label>
              <label class="flex flex-col" style="--field-width: 240px">
                <span class={fieldLabelClass()}
                  >{saleRecorded ? 'Preço registado da venda' : 'Preço de venda'}</span
                >
                <NumericInput
                  name="salePrice"
                  required={saleRecorded}
                  unit="€"
                  min={0}
                  onkeydown={submitNumberOnEnter}
                  bind:value={draft.salePrice}
                  placeholder={saleRecorded ? '17 950,00' : 'Sob consulta'}
                  class="{inputClass()} tabular-nums"
                  style="border-radius: var(--radius-btn);"
                />
              </label>
              <label class="flex flex-col field-acquired" style="--field-width: 170px">
                <span class={fieldLabelClass()}>Aquisição</span>
                <DateInput
                  name="acquisitionDate"
                  required
                  bind:value={draft.acquisitionDate}
                  class={inputClass()}
                  style="border-radius: var(--radius-btn);"
                />
              </label>
              {#if editing}
                <div
                  class="price-difference"
                  data-result={priceDifference === null || priceDifference === 0
                    ? 'neutral'
                    : priceDifference > 0
                      ? 'gain'
                      : 'loss'}
                >
                  <span
                    >{priceDifference === null
                      ? 'Resultado estimado'
                      : priceDifference > 0
                        ? 'Lucro estimado'
                        : priceDifference < 0
                          ? 'Prejuízo estimado'
                          : 'Sem lucro nem prejuízo'}</span
                  >
                  <strong><SaleSummaryAmount value={formatEUR(priceDifference)} subtle /></strong>
                  <small>Antes de despesas e impostos</small>
                </div>
              {/if}
            </div>

            {#if saleRecorded}
              <p class="text-[13px] text-[var(--color-text-muted)]">
                Correções dos preços de compra ou venda recalculam a venda, mantendo o tipo de
                comprador e a comissão. A viatura vendida não é apresentada no website.
              </p>
            {/if}
          </div>
        </section>
      {/snippet}
      {#if editing}{@render prices()}{/if}
      <section id="identificacao" class="vehicle-field-panel">
        <PanelHeader icon={CarFront} title="Identificação da viatura" level={2} />
        <div class="vehicle-field-content">
          <div class="crm-compact-fields" class:edit-identity={editing}>
            <label class="flex flex-col field-brand" style="--field-width: 180px">
              <span class="{fieldLabelClass()} identification-label">Marca</span>
              <BrandCombobox bind:value={draft.brand} />
            </label>
            <label class="flex flex-col" style="--field-width: 280px">
              <span class="{fieldLabelClass()} identification-label">Modelo</span>
              <input
                name="model"
                type="text"
                required
                bind:value={draft.model}
                placeholder="Jogger"
                class={inputClass()}
                style="border-radius: var(--radius-btn);"
              />
            </label>

            <label class="flex flex-col" style="--field-width: 180px">
              <span
                class="{fieldLabelClass()} identification-label plate-label"
                title="Matrícula portuguesa"
              >
                Matrícula
              </span>
              <input
                name="licensePlate"
                type="text"
                required
                maxlength="10"
                autocomplete="off"
                spellcheck="false"
                bind:value={draft.licensePlate}
                onblur={onPlateBlur}
                placeholder="AA-00-AA"
                class="{inputClass()} font-mono tracking-[0.18em] uppercase"
                style="border-radius: var(--radius-btn); text-transform: uppercase;"
              />
            </label>

            <label class="flex flex-col" style="--field-width: 104px">
              <span class="{fieldLabelClass()} identification-label"
                ><VehicleSpecGlyph label="Ano" />Ano</span
              >
              <NumericInput
                name="year"
                group={false}
                min={1950}
                max={new Date().getFullYear() + 1}
                onkeydown={submitNumberOnEnter}
                required
                bind:value={draft.year}
                placeholder={String(new Date().getFullYear())}
                class={inputClass()}
                style="border-radius: var(--radius-btn);"
              />
            </label>
            <label class="flex flex-col" style="--field-width: 190px">
              <span class="{fieldLabelClass()} identification-label"
                ><VehicleSpecGlyph label="Combustível" />Combustível</span
              >
              <select
                name="fuel"
                required
                bind:value={draft.fuel}
                class={inputClass()}
                style="border-radius: var(--radius-btn);"
              >
                <option value="" disabled>Combustível</option>
                {#each FUELS as f (f.value)}
                  <option value={f.value}>{f.label}</option>
                {/each}
              </select>
            </label>
            <label class="flex flex-col" style="--field-width: 150px">
              <span class="{fieldLabelClass()} identification-label"
                ><VehicleSpecGlyph label="Quilometragem" />Quilometragem</span
              >
              <NumericInput
                name="mileage"
                unit="km"
                min={0}
                max={2000000}
                onkeydown={submitNumberOnEnter}
                bind:value={draft.mileage}
                class="{inputClass()} tabular-nums"
                style="border-radius: var(--radius-btn);"
              />
            </label>
            <label class="flex flex-col" style="--field-width: 220px">
              <span class="{fieldLabelClass()} identification-label"
                ><VehicleSpecGlyph label="Estado" />Estado</span
              >
              {#if saleRecorded || initial.status === 'SOLD' || initial.status === 'DELIVERED' || initial.status === 'RETURNED'}
                <input type="hidden" name="status" value={initial.status} />
                <p class="text-[13px] text-[var(--color-text-muted)]">
                  {#if initial.status === 'RETURNED'}
                    Devolvida ao cliente · Ficha histórica fora do stock. Regularize uma nova
                    aquisição separadamente.
                  {:else}
                    {initial.status === 'DELIVERED' ? 'Entregue' : 'Vendido'} · Altere a entrega ou anule
                    a venda no detalhe da venda.
                  {/if}
                </p>
              {:else}
                <select
                  name="status"
                  bind:value={draft.status}
                  class={inputClass()}
                  style="border-radius: var(--radius-btn);"
                >
                  {#each STATUSES as s (s.value)}
                    <option value={s.value}>{s.label}</option>
                  {/each}
                </select>
              {/if}
            </label>
            <label class="flex flex-col" style="--field-width: 260px">
              <span class="{fieldLabelClass()} identification-label">VIN · opcional</span>
              <input
                name="vin"
                type="text"
                maxlength="17"
                minlength="17"
                bind:value={draft.vin}
                placeholder="WAUZZZ8K9CA000000"
                class="{inputClass()} font-mono tracking-wider uppercase"
                style="border-radius: var(--radius-btn); text-transform: uppercase;"
              />
            </label>
          </div>
        </div>
      </section>

      {#if !editing}{@render prices()}{/if}
      {#if photosBeforeValues}
        <div id="fotografias" class="photo-tools">{@render photosBeforeValues()}</div>
      {/if}
      {#if singlePanel && !editing}
        <button
          type="button"
          class="optional"
          aria-expanded={extrasVisible}
          aria-controls={moreId}
          onclick={() => (extrasVisible = !extrasVisible)}
        >
          Características, documentos e notas <span>{extrasVisible ? 'Recolher' : 'Mostrar'}</span>
        </button>
      {/if}
      <div
        class="other-data"
        id={moreId}
        class:fold={singlePanel && !editing}
        class:expanded={extrasVisible}
        inert={singlePanel && !editing && !extrasVisible}
      >
        <div>
          {@render characteristics?.()}
          <section id="notas" class="vehicle-field-panel">
            <PanelHeader icon={ClipboardList} title="Documentação e notas" level={2} />
            <div class="vehicle-field-content" class:edit-notes={editing}>
              <PendingDocuments
                id="documentos"
                tradeIn={editing}
                bind:flags={draft.pendingDocFlags}
              />

              <label class="notes-field flex flex-col">
                <span class={fieldLabelClass()}>Notas</span>
                <textarea
                  name="description"
                  rows="3"
                  placeholder="Histórico de manutenção, extras, observações…"
                  class="px-3 py-2 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
                  style="border-radius: var(--radius-btn);"
                  bind:value={draft.description}
                ></textarea>
              </label>
            </div>
          </section>
        </div>
      </div>
    </fieldset>
  </form>

  {#if uncertain && !submitting}
    <OperationRecovery
      message={recoveryMessage}
      pending={verifying}
      actionLabel={confirmed && !creationConflict
        ? 'Abrir criação registada'
        : unavailable || (confirmed && creationConflict)
          ? 'Preparar outro pedido'
          : 'Verificar criação'}
      onrecover={() => void recoverCreation()}
      href={confirmed && creationConflict ? crmPath(`/viaturas/${confirmed.id}`) : undefined}
    />
  {/if}

  <!-- Actions -->
  {#if !unified || extraActions}
    <div
      class="flex flex-wrap items-center justify-between gap-3"
      class:pt-2={!singlePanel}
      class:editor-action-strip={singlePanel && !unified}
      data-state={singlePanel && !unified && submitting ? 'saving' : undefined}
    >
      <div>
        {#if extraActions}
          {@render extraActions()}
        {/if}
      </div>
      {#if !unified}<div class="editor-action-buttons">
          {#if oncancel}<Button
              variant="ghost"
              onclick={oncancel}
              disabled={submitting || disabled || uncertain || verifying}>{cancelLabel}</Button
            >
          {:else}<Button variant="ghost" href={crmPath('/viaturas')}>{cancelLabel}</Button>{/if}
          <Button
            variant="primary"
            type="submit"
            form={formId}
            loading={submitting}
            disabled={submitting ||
              disabled ||
              verifying ||
              (uncertain && !checkedEmpty) ||
              (requireChanges && !dirty)}
          >
            {submitting && creating
              ? 'A criar rascunho…'
              : uncertain && checkedEmpty
                ? 'Repetir pedido em segurança'
                : submitLabel}
          </Button>
        </div>{/if}
    </div>
  {/if}
  {#if requireChanges && !unified}<p class="text-xs text-[var(--color-text-muted)]" role="status">
      {dirty
        ? 'Dados internos por guardar. Este botão não guarda a publicação no site.'
        : 'Dados internos guardados · sem alterações.'}
    </p>{/if}
</div>

<style>
  .vehicle-field-panel {
    min-width: 0;
  }
  .vehicle-field-content {
    display: grid;
    gap: 16px;
    min-width: 0;
    padding-block-start: 16px;
  }
  .single-details {
    gap: 4px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
  }
  .single-details .vehicle-field-content,
  .single-details :global(.vehicle-characteristics) {
    padding: 16px clamp(22px, 3cqi, 30px) 20px;
  }
  .single-details :global(.vehicle-characteristics) {
    border-top: 0;
  }
  .split-details .vehicle-field-panel,
  .split-details :global(.characteristics-panel) {
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
  }
  .split-details .vehicle-field-content,
  .split-details :global(.vehicle-characteristics) {
    padding: clamp(14px, 2.4cqi, 24px);
  }
  .split-details :global(.vehicle-characteristics) {
    border-top: 0;
  }
  label:has(input[required], select[required], textarea[required]) > span:first-child::after {
    content: ' *';
    color: var(--color-red);
    font-weight: 700;
  }
  .identification-label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 20px;
  }
  .plate-label {
    white-space: nowrap;
    gap: 6px;
  }
  .notes-field {
    border-top: 1px solid var(--color-border);
    padding-top: 16px;
  }
  .sections,
  .optional {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-bottom: 1px solid var(--color-border);
    margin: 0 0 12px;
    font: 600 14px/1.35 var(--font-sans);
  }
  .sections a,
  .optional {
    display: flex;
    align-items: center;
    min-height: 44px;
    color: var(--color-text-muted);
    min-width: 44px;
    justify-content: center;
  }
  .sections a:is(:hover, :focus-visible),
  .optional:is(:hover, :focus-visible) {
    color: var(--color-text);
    box-shadow: inset 0 -2px var(--color-red);
  }
  .optional {
    padding: 10px 16px;
    justify-content: space-between;
    text-align: left;
    border-block: 1px solid var(--color-border);
    margin: 0;
    color: var(--color-text);
  }
  .optional span {
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .photo-tools,
  .vehicle-field-panel {
    scroll-margin-block-start: calc(var(--crm-sticky-offset, 12px) + 180px);
  }
  .other-data:not(.fold),
  .other-data:not(.fold) > div {
    display: contents;
  }
  .fold {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .fold > div {
    min-height: 0;
    overflow: clip;
  }
  .fold.expanded {
    grid-template-rows: 1fr;
    opacity: 1;
  }
  @media (prefers-reduced-motion: no-preference) {
    .fold {
      transition:
        grid-template-rows 0.32s var(--ease-brand),
        opacity 0.19s;
    }
    .sections a {
      transition:
        box-shadow 0.16s,
        color 0.16s;
    }
  }
  @media (max-width: 767px) {
    .single-details .vehicle-field-content {
      padding: 14px;
    }
    #identificacao .crm-compact-fields > label:first-child {
      grid-column: 1/-1;
    }
    .photo-tools,
    .vehicle-field-panel {
      scroll-margin-block-start: calc(var(--crm-sticky-offset, 12px) + 128px);
    }
    .single-details .crm-compact-fields,
    .edit-prices,
    .edit-identity {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .single-details
      .crm-compact-fields
      > label:is(:has([name='model']), .field-brand, :has([name='fuel']), :has([name='vin'])),
    .edit-identity
      > label:is(:has([name='model']), .field-brand, :has([name='fuel']), :has([name='vin'])) {
      grid-column: 1/-1;
    }
    .vehicle-field-content .crm-compact-fields > label.field-acquired,
    .price-difference {
      grid-column: 1/-1;
    }
    .sections {
      margin-top: -8px;
    }
    .sections a {
      font-size: 13px;
    }
  }
  #preco .crm-compact-fields :global(.crm-number-control.with-unit input) {
    padding-inline-end: 2em !important;
  }
  @media (max-width: 405px) {
    #preco .crm-compact-fields {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 370px) {
    .single-details .crm-compact-fields,
    .edit-identity,
    .edit-prices {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
