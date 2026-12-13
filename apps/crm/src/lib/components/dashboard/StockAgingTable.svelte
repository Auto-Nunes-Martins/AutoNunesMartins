<script lang="ts">
  import { photoFallback } from '$lib/photos/vehicleImage';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { Car, Clock } from 'lucide-svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import { formatEUR, formatInt } from '$lib/utils/format';
  import type { StockAgedRow } from '$lib/server/dashboard';

  interface Props {
    items: StockAgedRow[];
    threshold?: number;
    total?: number;
  }

  let { items, threshold = 60, total = items.length }: Props = $props();
</script>

<Panel>
  <PanelHeader
    variant="dashboard"
    wrapTitle
    icon={Car}
    iconClass="text-[var(--color-warning)]"
    title={`Em stock há mais de ${threshold} dias`}
    meta={`${total} ${total === 1 ? 'viatura' : 'viaturas'}`}
  />

  {#if items.length === 0}
    <div class="p-8 text-center crm-field-caption">Sem viaturas em stock prolongado</div>
  {:else}
    <ul class="aged">
      {#each items as v (v.id)}
        <li class="linked-row" use:linkedRow>
          <a href={crmPath(`/viaturas/${v.id}`)} class="row-link">
            <div class="photo">
              {#if v.thumbnailUrl}
                <img
                  src={v.thumbnailUrl}
                  use:photoFallback={v.thumbnailOriginalUrl ?? v.thumbnailUrl}
                  alt=""
                  loading="lazy"
                />
              {:else}<Car size={18} />{/if}
            </div>
            <div class="identity">
              <strong>{v.brand} {v.model}</strong>
              <span
                >{#if v.licensePlate || v.vin}{v.licensePlate ?? v.vin} ·
                {/if}{v.year}{#if v.mileage != null}
                  · {formatInt(v.mileage)} km{/if}</span
              >
            </div>
            <div class="cost">
              <strong>{formatEUR(v.salePrice)}</strong>
              <span><Clock size={13} /> {v.daysInStock} dias</span>
            </div>
          </a>
        </li>
      {/each}
    </ul>
    {#if total > items.length}
      <a class="more" href={crmPath('/viaturas?agedStock=true')}>Ver todas ({total}) →</a>
    {/if}
  {/if}
</Panel>

<style>
  .aged {
    container: aged / inline-size;
    background: var(--color-control, var(--color-bg-0));
  }
  li + li,
  .more {
    border-top: 1px solid var(--color-border);
  }
  .more {
    display: block;
    text-align: right;
    font-size: 13px;
    padding: 14px 18px;
  }
  .more:hover {
    background: var(--color-interaction-hover);
  }
  .row-link {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    padding: 14px 18px;
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .row-link:hover {
    background: var(--color-interaction-hover);
  }
  .photo {
    display: grid;
    place-items: center;
    aspect-ratio: 4/3;
    background: var(--color-bg-2);
    color: var(--color-text-muted);
    border-radius: 6px;
    overflow: hidden;
  }
  .photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  strong {
    font-weight: 600;
  }
  span {
    display: block;
    color: var(--color-text-muted);
    font-size: 12px;
    margin-top: 4px;
  }
  .cost {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .cost span {
    display: flex;
    gap: 5px;
    align-items: center;
    justify-content: end;
    color: var(--color-warning);
  }
  @container aged (max-width:440px) {
    .row-link {
      grid-template-columns: 50px minmax(0, 1fr);
      padding: 14px;
      gap: 10px;
    }
    .cost {
      grid-column: 1/-1;
      display: flex;
      gap: 6px;
      justify-content: space-between;
      align-items: center;
    }
    .cost span {
      margin: 0;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .row-link {
      transition: background-color 180ms;
    }
  }
</style>
