<script lang="ts">
  import { photoFallback } from '$lib/photos/vehicleImage';
  import { crmPath } from '$lib/paths';
  import { ArrowUpRight, Car, ChevronLeft, ChevronRight } from 'lucide-svelte';
  import { formatEUR, formatInt } from '$lib/utils/format';
  import type { DashboardAnalytics, StockAgedRow } from '$lib/server/dashboard';

  import type { LayoutId } from './layouts';
  interface Props {
    view?:LayoutId;
    items: StockAgedRow[];
    threshold?: number;
    total?: number;
    available?: DashboardAnalytics['stock'][number];
  }

  let { items, view='original', threshold = 60, total = items.length, available }: Props = $props();
  const catalog=$derived(view==='galeria');
  const list=$derived(view==='agenda'||view==='cockpit');
  const known = $derived(available?.agedPriced ?? 0);
  const agedPvp = $derived(Number(available?.agedValue ?? 0));
  const allPvp = $derived(Number(available?.value ?? 0));
  const percent = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 });

  let viewport: HTMLDivElement = $state()!;
  let width = $state(0);
  let content = $state(0);
  let offset = $state(0);
  const count=$derived(Math.max(1,Math.min(items.length,1+Math.round(offset / Math.max(1,width+12)))));
  const id = $props.id();
  let destination=$state<number | undefined>();
  function step(direction: number) {
    const from=destination??offset;
    if ((direction < 0 && from <= 1) || (direction > 0 && from + width >= content - 1)) return;
    const stride = viewport.querySelector('li')?.offsetWidth ?? width;
    destination = Math.max(
      0,
      Math.min(content - width, from + direction * (stride + 12)),
    );
    viewport.scrollTo({
      left: destination,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
</script>

<section class="aging" class:catalog class:list data-layout={view} aria-labelledby="watch-heading">
  <header>
    <div class="top">
      <h3 id="watch-heading">Viaturas a rever</h3>
      {#if total}
        <a href={crmPath('/viaturas?agedStock=true')}
          >Ver todas ({total})<ArrowUpRight size={15} aria-hidden="true" /></a
        >
      {/if}
    </div>
    {#if total}
      <p class="exposure">
        <span>Disponíveis há mais de {threshold} dias</span>
        {#if known && available?.agedValue != null}
          <span
            >PVP {formatEUR(agedPvp)}
            {#if known < total}
              ({total - known} sem preço)
            {:else if allPvp > 0}
              ({percent.format((100 * agedPvp) / allPvp)}% do disponível){/if}
          </span>
        {:else if available?.agedPriced === 0}<span>Sem preço definido</span>{/if}
      </p>
    {/if}
  </header>
  {#if items.length === 0}
    <p class="empty">
      {#if total}
        Pré-visualização indisponível
      {:else}
        Sem viaturas disponíveis há mais de {threshold} dias
      {/if}
    </p>
  {:else}
    <div
      class="aged"
      role="group"
      aria-label="Galeria das viaturas a rever"
      {id}
      bind:this={viewport}
      bind:clientWidth={width}
      onscroll={() => {
        offset = viewport.scrollLeft;
        content = viewport.scrollWidth;
        if (destination != null && Math.abs(offset - destination) < 1) destination = undefined;
      }}
      onpointerdown={() => (destination = undefined)}
      onwheel={() => (destination = undefined)}
      onfocusin={() => (destination = undefined)}
      onscrollend={() => (destination = undefined)}
    >
      <ul aria-label="Há mais tempo em stock" bind:clientWidth={content}>
        {#each items as v (v.id)}
          <li>
            <a href={crmPath(`/viaturas/${v.id}`)} class="row-link">
              <div class="photo">
                {#if v.thumbnailUrl}
                  <img
                    src={v.thumbnailUrl}
                    use:photoFallback={v.thumbnailOriginalUrl ?? v.thumbnailUrl}
                    alt=""
                    loading="lazy"
                  />
                {:else}<Car size={22} />{/if}
                {#if !list}<span class="days">{v.daysInStock} {v.daysInStock === 1 ? 'dia' : 'dias'}</span>{/if}
              </div>
              <div class="identity">
                <strong title={v.brand + ' ' + v.model}>{v.brand} {v.model}</strong>
                <span>
                  {#if v.licensePlate || v.vin}<span class="plate"
                      >{v.licensePlate ?? v.vin} ·{' '}</span
                    >
                  {/if}{v.year}{#if v.mileage != null}
                    · {formatInt(v.mileage)} km{/if}
                </span>
              </div>
              <div class="cost">
                <strong>{v.salePrice == null ? 'Sem preço' : formatEUR(v.salePrice)}</strong>
              </div>
              {#if list}<span class="age">{v.daysInStock} {v.daysInStock===1?'dia':'dias'}</span>{/if}
              <ChevronRight size={16} aria-hidden="true" />
            </a>
          </li>
        {/each}
      </ul>
    </div>
    {#if !list && content > width + 1}
      <div class="browse">
        {#if catalog}<span class="index" aria-live="polite">{count} <span>/</span> {items.length}</span>{/if}
        <div class="track"><i style:--progress={Math.min(1, (offset + width) / content)}></i></div>
        <button
          aria-controls={id}
          aria-label="Viaturas anteriores"
          aria-disabled={(destination ?? offset) <= 1}
          onclick={() => step(-1)}><ChevronLeft size={18} /></button
        >
        <button
          aria-controls={id}
          aria-label="Viaturas seguintes"
          aria-disabled={(destination ?? offset) + width >= content - 1}
          onclick={() => step(1)}><ChevronRight size={18} /></button
        >
      </div>
    {/if}
  {/if}
</section>

<style>
  .aging {
    container: aging / inline-size;
    min-width: 0;
    font-variant-numeric: tabular-nums;
  }
  header {
    border-top: 1px solid var(--dash-line, var(--color-border));
    padding-top: 10px;
  }
  .top,
  header a,
  .exposure {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .top,
  .exposure {
    justify-content: space-between;
    flex-wrap: wrap;
  }
  h3 {
    font: 500 clamp(16px, 3cqi, 20px)/1.35 var(--font-sans);
    letter-spacing: -0.025em;
  }
  header a {
    min-height: 40px;
    font: 400 clamp(13px, 2.45cqi, 15px)/1.4 var(--font-sans);
    white-space: nowrap;
    color: var(--color-text-muted);
  }
  header a:is(:hover, :focus-visible) {
    color: var(--color-text);
  }
  .exposure {
    padding-bottom: 14px;
    gap: 2px 10px;
  }
  span,
  p {
    color: var(--color-text-muted);
    font: 400 clamp(12px, 2.2cqi, 14px)/1.5 var(--font-sans);
  }
  .empty {
    padding: 18px 0;
  }
  .aged {
    --cards: 2;
    --gap: 12px;
    overflow-x: auto;
    scrollbar-width: none;
    scroll-snap-type: x mandatory;
    overscroll-behavior-x: contain;
    container-type: inline-size;
  }
  ul {
    display: flex;
    gap: var(--gap);
    width: max-content;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    width: calc((100cqi + var(--gap)) / var(--cards) - var(--gap));
    scroll-snap-align: start;
  }
  li:only-child {
    width: 100cqi;
  }
  .row-link {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 5px 8px;
    outline-offset: -3px;
    min-width: 0;
  }
  .photo {
    grid-column: 1/-1;
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 1.88;
    overflow: hidden;
    width: 100%;
    border-radius: var(--radius-btn);
    background: var(--color-bg-2);
    color: var(--color-text-muted);
    margin-bottom: 5px;
  }
  .photo img {
    position: absolute;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .days {
    position: absolute;
    inset: auto auto 9px 9px;
    font: 550 12px/1.35 var(--font-sans);
    color: #fff;
    background: #09090ac9;
    padding: 4px 8px;
    backdrop-filter: blur(8px);
    border-radius: 4px;
  }
  .identity {
    grid-column: 1/-1;
    min-width: 0;
  }
  strong,
  .identity > span {
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  strong {
    font: 600 clamp(14px, 2.4cqi, 16px)/1.45 var(--font-sans);
    letter-spacing: -0.02em;
  }
  .identity > span {
    margin-top: 3px;
  }
  .cost {
    min-width: 0;
  }
  .row-link > :global(svg) {
    align-self: center;
    color: var(--color-text-muted);
  }
  .row-link:is(:hover, :focus-visible) > :global(svg) {
    color: var(--color-text);
  }
  .browse {
    display: flex;
    gap: 4px;
    align-items: center;
    margin-top: 8px;
  }
  .track {
    height: 2px;
    flex: 1;
    background: var(--dash-line);
    margin-right: 14px;
  }
  .track i {
    display: block;
    height: 100%;
    background: var(--color-text);
    transform: scaleX(var(--progress));
    transform-origin: left;
  }
  button {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    box-shadow: none;
    border-radius: 50%;
  }
  button[aria-disabled='true'] {
    opacity: 0.35;
    cursor: default;
  }
  button[aria-disabled='false']:is(:focus-visible, :hover) {
    background-color: var(--color-interaction-hover);
  }
  @container aging (width >= 820px) {
    .aged {
      --cards: 3;
    }
    li:nth-last-child(2):first-child,
    li:nth-last-child(2):first-child + li {
      --cards: 2;
    }
  }
  @container aging (width < 425px) {
    .aged {
      --cards: 1.14;
    }
  }
  @container aging (width > 425px) {
    li:only-child .row-link {
      grid-template-columns: 38% minmax(0, 1fr) 16px;
      align-content: center;
      align-items: center;
      gap: 3px 14px;
    }
    li:only-child .photo {
      grid-area: 1/1/3/2;
      margin: 0;
    }
    li:only-child .identity {
      grid-area: 1/2;
      align-self: end;
    }
    li:only-child .cost {
      grid-area: 2/2;
      align-self: start;
    }
    li:only-child .row-link > :global(svg) {
      grid-area: 1/3/3/4;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .row-link:is(:hover, :focus-visible) .photo img {
      transform: scale(1.045);
    }
    .row-link:is(:hover, :focus-visible) > :global(svg) {
      translate: 2px;
    }
    .row-link:is(:hover, :focus-visible) .days {
      translate: 0 -3px;
    }
    header a:hover :global(svg) {
      translate: 2px -2px;
    }
    .photo img {
      transition: transform 680ms var(--ease-brand);
    }
    a,
    button,
    a :global(svg),
    .days,
    .track i {
      transition:
        background-color 260ms,
        color 240ms,
        opacity 260ms,
        translate 360ms var(--ease-brand),
        transform 230ms var(--ease-brand);
    }
  }

  .catalog .aged li{--cards:1;}
  .catalog .aged li .row-link{grid-template-columns:minmax(0,1fr) max-content auto;grid-template-rows:auto auto;gap:12px;align-items:center;}
  .catalog .aged li .photo{grid-area:1/1/2/-1;margin:0;max-height:360px;aspect-ratio:2.2;}
  .catalog .aged li .identity{grid-area:2/1;align-self:center;}
  .catalog .aged li .cost{grid-area:2/2;align-self:center;}
  .catalog .aged li .row-link > :global(svg){grid-area:2/3;}
  .catalog strong {font-weight:640;font-size:clamp(15px,3cqi,20px);}
  .catalog .days{left:16px;bottom:15px;background:#0b1413dc;padding:6px 12px;}
  .catalog .index{font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;}
  .index span {color:var(--color-text-faint);margin:0 6px;}
  .list .aged{overflow-x:hidden;overflow-y:auto;scroll-snap-type:y proximity;max-height:396px;}
  .list ul {display:block;width:auto;}
  .list li{width:100%;border-bottom:1px solid var(--color-border);}
  .list .aged li .row-link{grid-template-columns:clamp(62px,17cqi,118px) minmax(0,1fr) minmax(0,max-content) auto;grid-template-rows:auto auto;gap:3px clamp(8px,2.1cqi,15px);padding:12px 4px;align-items:center;}
  .list .aged li .photo{grid-area:1/1/3/2;margin:0;aspect-ratio:1.55;}
  .list .aged li .identity{grid-area:1/2/3/3;align-self:center;}
  .list .aged li .cost{grid-area:1/3;align-self:end;text-align:right;}
  .age{grid-area:2/3;align-self:start;text-align:right;color:var(--color-red-soft);font:500 13px/1.5 var(--font-sans);font-variant-numeric:tabular-nums;}
  .list .aged li .row-link > :global(svg){grid-area:1/4/3/5;}
  .list .row-link:is(:hover,:focus-visible){background:var(--color-interaction-hover);}
  @container aging (width < 455px) {
    .catalog .aged li .row-link{gap:7px;}
    .catalog .aged li .photo{aspect-ratio:1.75;}
    .catalog .aged li .identity{grid-area:2/1/3/-1;}
    .catalog .aged li .cost{grid-area:3/1/4/3;}
    .catalog .aged li .row-link > :global(svg){grid-area:3/3;}
    .list .aged li .row-link{grid-template-columns:clamp(56px,20cqi,88px) minmax(0,1fr) auto;grid-template-rows:auto auto;}
    .list .aged li .identity{grid-area:1/2/2/-1;}
    .list .aged li .cost{grid-area:2/2;align-self:center;text-align:left;}
    .list .aged li .row-link > :global(svg){display:none;}
    .list .aged li .photo {aspect-ratio:1.1;}
    .age {align-self:center;}
  }
</style>
