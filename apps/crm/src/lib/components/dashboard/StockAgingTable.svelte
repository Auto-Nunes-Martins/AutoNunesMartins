<script lang="ts">
  import { photoFallback } from '$lib/photos/vehicleImage';
  import { crmPath } from '$lib/paths';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { Car, Clock } from 'lucide-svelte';
  import { formatEUR, formatInt } from '$lib/utils/format';
  import type { StockAgedRow } from '$lib/server/dashboard';

  interface Props {
    items: StockAgedRow[];
    threshold?: number;
    total?: number;
  }

  let { items, threshold = 60, total = items.length }: Props = $props();
</script>

<section class="aging">
  <header>
    <div>
      <h3>Stock prolongado</h3>
      <p>Disponíveis há mais de {threshold} dias</p>
    </div>
    {#if total}<a href={crmPath('/viaturas?agedStock=true')}>Ver todas ({total}) →</a>{/if}
  </header>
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
  {/if}
</section>

<style>
  .aging {
    min-width: 0;
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    overflow: clip;
    border: 1px solid var(--color-border);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 18px 20px;
    background: linear-gradient(120deg, var(--color-bg-2), transparent);
    border-bottom: 1px solid var(--color-border);
  }
  h3 {
    font: 650 16px/1.35 var(--font-sans);
    letter-spacing: -0.02em;
  }
  p,
  header a {
    color: var(--color-text-muted);
    font: 500 12px/1.5 var(--font-sans);
    margin-top: 4px;
  }
  header a {
    padding: 8px;
    border-radius: 6px;
    white-space: nowrap;
    margin: 0;
    font-size: 13px;
    font-weight: 600;
  }
  header a:hover {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }

  .aged {
    container: aged / inline-size;
    background: var(--color-control, var(--color-bg-0));
  }
  li + li {
    border-top: 1px solid var(--color-border);
  }
  .row-link {
    display: grid;
    grid-template-columns: 58px minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    padding: 12px 20px;
    font-size: 14px;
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
