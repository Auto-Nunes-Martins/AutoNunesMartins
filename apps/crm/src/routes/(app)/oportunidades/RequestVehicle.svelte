<script lang="ts">
  import type { OpportunitySummary } from '@anm/types';
  import { useMedia } from '$lib/media/presentation';
  import { formatEUR } from '$lib/utils/format';
  import { crmPath } from '$lib/paths';
  let { item }: { item: OpportunitySummary } = $props();
  const { vehicleImage } = useMedia();
  let photoError = $state('');
</script>

{#if item.stock}
  {@const car = item.stock}
  <a class="stock-check" href={crmPath('/viaturas/' + car.id)}>
    {#if car.photo && photoError !== car.photo}
      <img
        src={car.photo}
        style:object-position={vehicleImage(car.photo).focus ?? undefined}
        width="234"
        height="162"
        alt=""
        onerror={() => (photoError = car.photo ?? '')}
      />
    {/if}
    <span>
      <strong>{item.vehicleLabel}</strong>
      <span class="stock-data">
        {#if car.plate}<span>{car.plate}</span>{/if}
        <span>{car.year}</span>
        {#if car.mileage != null}<span>{car.mileage.toLocaleString('pt-PT')} km</span>{/if}
      </span>
      <span class="availability" class:free={car.status === 'AVAILABLE'}
        ><em
          >{(
            {
              AVAILABLE: 'Disponível',
              RESERVED: 'Reservada',
              DOCS_PENDING: 'Documentação pendente',
              SOLD: 'Vendida',
              DELIVERED: 'Entregue',
              DRAFT: 'Rascunho',
              RETURNED: 'Devolvida',
            } as Record<string, string>
          )[car.status] || 'Verificar estado'}</em
        >{#if car.price != null}
          <b>{formatEUR(car.price)}</b>{/if}</span
      >
    </span>
  </a>
{/if}

<style>
  .stock-check {
    display: flex;
    align-items: center;
    gap: 15px;
    position: relative;
    min-width: 0;
    color: var(--color-text-muted);
    font-size: 13px;
    margin: 16px 0;
    min-height: 75px;
    border-radius: 17px;
    overflow-wrap: anywhere;
    letter-spacing: 0;
  }
  .stock-check img {
    flex: none;
    width: clamp(100px, 32cqi, 166px);
    aspect-ratio: 1.52;
    height: auto;
    object-fit: cover;
    border-radius: 17px;
  }
  .stock-check strong {
    line-height: 1.3;
    font: 715 clamp(15px, 3.8cqi, 21px)/1.3 var(--font-display);
    letter-spacing: -0.018em;
    color: var(--color-text);
  }
  .stock-check > span {
    display: grid;
    min-width: 0;
    gap: 6px;
    line-height: 1.4;
  }
  .stock-data {
    display: flex;
    flex-wrap: wrap;
    gap: 3px 8px;
    line-height: 1.38;
  }
  .stock-data span {
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .stock-data span + span::before {
    content: '';
    display: inline-block;
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: var(--color-text-faint);
  }
  .availability {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 11px;
    font-weight: 600;
    color: var(--color-warning);
  }
  .availability.free {
    color: var(--color-success);
  }
  .availability em {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-style: normal;
  }
  .availability em::before {
    content: '';
    width: 7px;
    height: 7px;
    flex-shrink: 0;
    border-radius: 50%;
    background: currentColor;
  }
  .availability b {
    font-size: 15px;
    font-weight: 720;
    letter-spacing: -0.015em;
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .stock-check:hover strong {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .stock-check:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  .stock-check:global([data-crm-press]) img {
    scale: 0.95;
  }
  @media (prefers-reduced-motion: no-preference) {
    .stock-check img {
      transition: scale 0.18s var(--ease-brand);
    }
    .stock-check:global([data-crm-press]) img {
      transition-duration: 65ms;
    }
  }
  @container (max-width:470px) {
    .stock-check {
      gap: 11px;
      margin: 14px 0;
      font-size: 12px;
    }
    .stock-check img {
      width: 32%;
      aspect-ratio: 1.19;
    }
    .availability b {
      font-size: 14px;
    }
    .stock-data {
      gap: 2px 6px;
    }
    .stock-data span {
      gap: 6px;
    }
  }
  @container (max-width:328px) {
    .stock-check {
      gap: 10px;
    }
    .stock-check > span {
      gap: 4px;
    }
    .stock-check img {
      width: 28%;
      border-radius: 14px;
      aspect-ratio: 1;
    }
    .availability {
      gap: 4px 6px;
    }
    .stock-check strong {
      font-size: 14px;
    }
  }
</style>
