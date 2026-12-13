<script lang="ts">
  import { untrack } from 'svelte';
  import { crmPath } from '$lib/paths';
  import { sessionFetch } from '$lib/auth/session';
  import SaleOriginIcon from './SaleOriginIcon.svelte';
  import {
    saleOriginLabels,
    saleOriginSchema,
    type SaleOrigin,
    type OpportunitySaleMatch,
  } from '@anm/types';

  let {
    vehicleId,
    customerId,
    origin,
    preferredCustomerId,
    disabled = false,
    saleId,
    currentOrigin,
    manualOrigin = $bindable(''),
    alreadyLinked = false,
  }: {
    vehicleId: string;
    customerId: string;
    origin: OpportunitySaleMatch | null;
    preferredCustomerId: string;
    disabled?: boolean;
    saleId?: string;
    currentOrigin?: SaleOrigin;
    manualOrigin?: SaleOrigin | '';
    alreadyLinked?: boolean;
  } = $props();

  const originLabel = 'Origem do negócio';

  const initial = untrack(() => (customerId && customerId === preferredCustomerId ? origin : null));
  let options = $state<OpportunitySaleMatch[]>(initial ? [initial] : []);
  let selected = $state(initial?.id ?? '');
  const chosenOrigin = $derived(
    manualOrigin || (currentOrigin && (alreadyLinked || currentOrigin !== 'UNKNOWN') ? currentOrigin : ''),
  );
  const selectedMatch = $derived(options.find((option) => option.id === selected));
  const displayOrigin = $derived(
    chosenOrigin ||
      (selectedMatch?.websiteEnquiry
        ? 'WEBSITE'
        : selectedMatch && selectedMatch.websiteEnquiry === undefined
          ? ''
          : 'UNKNOWN'),
  );
  let loading = $state(false);
  let failed = $state(false);
  const dates = new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'medium',
    timeZone: 'Europe/Lisbon',
  });

  $effect(() => {
    if (!customerId || alreadyLinked) return;
    const url = crmPath(
      `/viaturas/${encodeURIComponent(vehicleId)}/vender/oportunidades?` +
        new URLSearchParams({ cliente: customerId, ...(saleId && { venda: saleId }) }),
    );
    const controller = new AbortController();
    loading = true;
    failed = false;
    void sessionFetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Pesquisa indisponível');
        const { items } = (await response.json()) as { items: OpportunitySaleMatch[] };
        if (controller.signal.aborted) return;
        options = items;
        if (!items.some(({ id }) => id === selected)) selected = '';
      })
      .catch(() => {
        if (!controller.signal.aborted) failed = true;
      })
      .finally(() => {
        if (!controller.signal.aborted) loading = false;
      });
    return () => controller.abort();
  });
</script>

<input type="hidden" name="opportunityId" value={selected} />
<input type="hidden" name="origin" value={chosenOrigin} />
<div class="sale-opportunity">
  <div class="picker-row origin">
    <span>{originLabel}</span>
    <span class="origin-control" class:unknown={!displayOrigin || displayOrigin === 'UNKNOWN'}>
      {#key displayOrigin}<SaleOriginIcon value={displayOrigin} />{/key}
      <select
        aria-label={originLabel}
        value={displayOrigin}
        onchange={(e) => (manualOrigin = saleOriginSchema.parse(e.currentTarget.value))}
        {disabled}
      >
        {#each saleOriginSchema.options as value (value)}
          <option {value} data-sale-origin
            >{saleOriginLabels[value]}{value === 'WEBSITE' &&
            !chosenOrigin &&
            selectedMatch?.websiteEnquiry
              ? ' · pedido do site'
              : ''}</option
          >
        {/each}
        {#if !displayOrigin}<option value="" disabled>Usar origem da conversa</option>{/if}
      </select>
    </span>
  </div>
  {#if customerId && !alreadyLinked}
    {#if options.length}
      <label class="picker-row">
        <span>Oportunidade associada</span>
        <select bind:value={selected} {disabled} data-error-field="opportunityId">
          <option value="">Sem oportunidade associada</option>
          {#each options as option (option.id)}
            <option value={option.id}>
              {option.subject} · {option.stage.name} · {dates.format(new Date(option.lastActivity))}
            </option>
          {/each}
        </select>
      </label>
    {/if}
    {#if failed}
      <p role="status">Não foi possível consultar as oportunidades.</p>
    {:else if !loading && origin && !options.some(({ id }) => id === origin.id)}
      <p data-error-field={options.length ? undefined : 'opportunityId'} tabindex="-1">
        A oportunidade de origem só pode ser ligada quando o email do pedido identifica um único
        cliente para esta viatura.
      </p>
    {/if}
  {/if}
</div>

<style>
  .sale-opportunity {
    display: grid;
    gap: 12px;
    min-width: 0;
  }
  .picker-row {
    display: grid;
    gap: 6px;
    min-width: 0;
    font: 550 14px/1.4 var(--font-sans);
  }
  .origin-control {
    position: relative;
    display: flex;
    align-items: center;
    min-width: 0;
  }
  .origin-control.unknown { --crm-field-value-color: var(--color-text-muted); }
  .origin-control :global(.origin-icon) {
    position: absolute;
    left: 13px;
    z-index: 1;
    pointer-events: none;
  }
  .origin-control select { padding-inline-start: 40px !important; }
  @media (prefers-reduced-motion: no-preference) {
    .origin-control :global(.origin-icon) { animation: origin-in 220ms var(--ease-brand); }
  }
  @keyframes origin-in {
    from { opacity: 0; transform: translateY(3px); }
  }
  select {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding-inline: 10px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn);
    background-color: var(--color-bg-2);
    color: var(--color-text);
  }
  select:hover {
    border-color: var(--color-text-muted);
  }
  select:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 2px;
  }
  p {
    margin: 4px 0 0;
    color: var(--color-text-muted);
    font-size: 13px;
  }
</style>
