<script lang="ts">
  import { untrack } from 'svelte';
  import { crmPath } from '$lib/paths';
  import { sessionFetch } from '$lib/auth/session';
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
    alreadyLinked = false,
  }: {
    vehicleId: string;
    customerId: string;
    origin: OpportunitySaleMatch | null;
    preferredCustomerId: string;
    disabled?: boolean;
    saleId?: string;
    currentOrigin?: SaleOrigin;
    alreadyLinked?: boolean;
  } = $props();

  const initial = untrack(() => (customerId && customerId === preferredCustomerId ? origin : null));
  let options = $state<OpportunitySaleMatch[]>(initial ? [initial] : []);
  let selected = $state(initial?.id ?? '');
  let chosenOrigin = $state<SaleOrigin | ''>(
    untrack(() =>
      currentOrigin && (alreadyLinked || currentOrigin !== 'UNKNOWN') ? currentOrigin : '',
    ),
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
  {#if !alreadyLinked && (options.length || loading || failed || origin)}
    {#if options.length}
      <label>
        <span class="crm-field-caption">Oportunidade associada</span>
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
    {#if loading && !options.length}
      <p role="status">A procurar oportunidades deste cliente…</p>
    {:else if failed}
      <p role="status">Não foi possível consultar as oportunidades.</p>
    {:else if origin && !options.some(({ id }) => id === origin.id)}
      <p data-error-field={options.length ? undefined : 'opportunityId'} tabindex="-1">
        A oportunidade de origem só pode ser ligada quando o email do pedido identifica um único
        cliente para esta viatura.
      </p>
    {/if}
  {/if}
  <label>
    <span class="crm-field-caption">Origem do negócio</span>
    <select
      value={displayOrigin}
      onchange={(e) => (chosenOrigin = saleOriginSchema.parse(e.currentTarget.value))}
      {disabled}
    >
      {#each saleOriginSchema.options as value (value)}
        <option {value}
          >{saleOriginLabels[value]}{value === 'WEBSITE' &&
          !chosenOrigin &&
          selectedMatch?.websiteEnquiry
            ? ' · pedido do site'
            : ''}</option
        >
      {/each}
      {#if !displayOrigin}<option value="" disabled>Usar origem da conversa</option>{/if}
    </select>
  </label>
</div>

<style>
  .sale-opportunity {
    display: grid;
    gap: 12px;
    padding-block-start: 12px;
    border-block-start: 1px solid var(--color-border);
  }
  label {
    display: grid;
    gap: 6px;
  }
  select {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding-inline: 10px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn);
    background: var(--color-bg);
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
