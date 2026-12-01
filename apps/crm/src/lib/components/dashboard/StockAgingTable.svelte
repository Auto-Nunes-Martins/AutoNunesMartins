<script lang="ts">
  import { photoFallback } from '$lib/photos/vehicleImage';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { Car, ChevronRight, Clock } from 'lucide-svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import { formatEUR, formatInt } from '$lib/utils/format';
  import type { StockAgedRow } from '$lib/server/dashboard';

  interface Props {
    items: StockAgedRow[];
  }

  let { items }: Props = $props();
</script>

<Panel>
  <PanelHeader
    variant="dashboard"
    icon={Car}
    iconClass="text-[var(--color-warning)]"
    title="Em stock há 60+ dias"
    meta={`${items.length} ${items.length === 1 ? 'viatura' : 'viaturas'}`}
  >
    {#snippet actions()}
      <a
        href={crmPath('/viaturas?status=AVAILABLE')}
        class="inline-flex items-center gap-1 px-3 h-8 border border-[var(--color-border)] hover:border-[var(--color-border-strong)] crm-field-caption hover:text-[var(--color-text)] transition-colors"
        style="border-radius: var(--radius-btn);"
      >
        Ver stock completo
        <ChevronRight class="h-3 w-3" />
      </a>
    {/snippet}
  </PanelHeader>

  {#if items.length === 0}
    <div
      class="p-8 text-center crm-field-caption"
    >
      Sem viaturas em stock prolongado
    </div>
  {:else}
    <!-- Native horizontal scrolling by keyboard. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="crm-list-scroll overflow-x-auto"
      tabindex="0"
      role="region"
      aria-label="Stock prolongado — tabela com deslocamento horizontal"
    >
      <table class="crm-table crm-list-table aging-table w-full text-[13px]">
        <thead>
          <tr>
            <th
              class="text-left px-5 py-3.5"
            >
              Viatura
            </th>
            <th
              class="text-left px-5 py-3.5"
            >
              Ano
            </th>
            <th
              class="text-right px-5 py-3.5"
            >
              Km
            </th>
            <th
              class="text-right px-5 py-3.5"
            >
              PVP
            </th>
            <th
              class="text-right px-5 py-3.5"
            >
              Em stock
            </th>
          </tr>
        </thead>
        <tbody>
          {#each items as v (v.id)}
            <tr use:linkedRow class="linked-row">
              <td class="px-5 py-3.5">
                <a href={crmPath(`/viaturas/${v.id}`)} class="row-link flex items-center gap-3">
                  <div
                    class="h-10 w-14 flex items-center justify-center bg-[var(--color-bg-2)] border border-[var(--color-border)] flex-shrink-0 overflow-hidden rounded-lg"
                  >
                    {#if v.thumbnailUrl}
                      <img
                        src={v.thumbnailUrl}
                        use:photoFallback={v.thumbnailOriginalUrl ?? v.thumbnailUrl}
                        alt=""
                        class="h-full w-full object-cover"
                        loading="lazy"
                      />
                    {:else}
                      <Car class="h-4 w-4 text-[var(--color-red)]" />
                    {/if}
                  </div>
                  <div class="min-w-0">
                    <div
                      class="crm-list-title"
                    >
                      {v.brand}
                      {v.model}
                    </div>
                    <div class="font-mono text-[10px] text-[var(--color-text-faint)] truncate">
                      {v.licensePlate ?? v.vin}
                    </div>
                  </div>
                </a>
              </td>
              <td class="px-5 py-3.5 num-value text-[13px]">{v.year}</td>
              <td class="px-5 py-3.5 num-value text-[13px] text-right">
                {v.mileage == null ? '' : formatInt(v.mileage)}
              </td>
              <td class="px-5 py-3.5 num-value text-[13px] text-right text-[var(--color-text)]">
                {v.salePrice ? formatEUR(v.salePrice) : '—'}
              </td>
              <td class="px-5 py-3.5 text-right">
                <span
                  class="inline-flex items-center gap-1 px-2 py-1 bg-[color-mix(in_oklab,var(--color-red)_7%,transparent)] text-[var(--color-red)] text-[11px] font-semibold tabular-nums"
                  style="border-radius: 3px;"
                >
                  <Clock class="h-2.5 w-2.5" />
                  {v.daysInStock}d
                </span>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</Panel>

<style>
  .aging-table {
    min-width: 560px;
  }
  .aging-table td {
    white-space: nowrap;
  }
  .aging-table a:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 4px;
  }
</style>
