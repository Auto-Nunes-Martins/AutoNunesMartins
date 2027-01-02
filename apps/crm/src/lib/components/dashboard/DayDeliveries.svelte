<script lang="ts">
  import ModelName from '$lib/components/vehicle/ModelName.svelte';
  import { ChevronLeft, ChevronRight, KeyRound, FileClock, ArrowRight } from 'lucide-svelte';
  import { afterNavigate } from '$app/navigation';
  import { crmPath, crmRoute } from '$lib/paths';
  import { formatEUR } from '$lib/utils/format';
  import type { Workday } from '$lib/server/dashboard';
  import { lisbonClock } from '../task/lisbonClock';

  type Delivery = NonNullable<Workday['deliveries']>[number];
  let { items }: { items: Delivery[] } = $props();
  let track = $state<HTMLDivElement>();
  let shown = $state(0);
  let requested = $state<number>();
  const index = $derived(Math.min(items.length - 1, shown));
  const day = new Intl.DateTimeFormat('pt-PT', { timeZone: 'UTC', day: 'numeric', month: 'short' });
  const year = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  function when(date: string | null, today: string) {
    if (!date) return 'Por marcar';
    const key = date.slice(0, 10);
    if (key === today) return 'Hoje';
    if (key === new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10)) return 'Amanhã';
    return (key.slice(0, 4) === today.slice(0, 4) ? day : year).format(new Date(date));
  }
  const heights = $state<Record<string, number>>({});
  const activeHeight = $derived(heights[items[index]?.id ?? '']);
  // Only resume a sale still visible in the current user's list.
  afterNavigate(({ from }) => {
    if (!from || !track) return;
    const match = /^\/vendas\/([^/]+)\/?$/.exec(crmRoute(from.url.pathname));
    if (!match) return;
    const found = items.findIndex((item) => item.id === match[1]);
    if (found >= 0) {
      shown = found;
      track.scrollLeft = found * track.clientWidth;
    }
  });
  function move(delta: number) {
    if (!track || items.length < 2) return;
    const dest = ((requested ?? index) + delta + items.length) % items.length;
    requested = dest;
    track.scrollTo({
      left: dest * track.clientWidth,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  function position() {
    if (!track?.clientWidth) return;
    const slide = track.scrollLeft / track.clientWidth;
    shown = Math.max(0, Math.round(slide));
    if (requested !== undefined && Math.abs(slide - requested) < 0.01) requested = undefined;
  }
</script>

<section class="handover" id="proximas-entregas" tabindex="-1" aria-label="Próximas entregas">
  <header>
    <h2>
      <a href={crmPath('/vendas')} title="Consultar vendas"
        ><KeyRound size={17} aria-hidden="true" />Próximas entregas</a
      >
    </h2>
    {#if items.length > 1}
      <div class="pager">
        <button onclick={() => move(-1)} aria-label="Entrega anterior" type="button"
          ><ChevronLeft size={17} aria-hidden="true" /></button
        >
        <span aria-hidden="true">{index + 1} / {items.length}</span>
        <button onclick={() => move(1)} aria-label="Entrega seguinte" type="button"
          ><ChevronRight size={17} aria-hidden="true" /></button
        >
      </div>
      <span aria-live="polite" class="sr-only"
        >Entrega {index + 1} de {items.length} em destaque, {items[index]?.vehicle}, {items[index]
          ?.customer}</span
      >
    {/if}
  </header>
  <div
    class="track"
    bind:this={track}
    role="group"
    aria-label="Entregas em destaque"
    style:height={activeHeight ? activeHeight + 'px' : undefined}
    onscroll={position}
    onscrollend={() => (requested = undefined)}
    onpointerdown={() => (requested = undefined)}
    onwheel={() => (requested = undefined)}
  >
    {#each items as item, i (item.id)}
      {@const url = crmPath('/vendas/' + item.id)}
      {@const pending =
        item.deliveryStatus === 'PENDING' || (!item.deliveryStatus && !item.deliveryDate)}
      {@const late =
        !pending && !!item.deliveryDate && item.deliveryDate.slice(0, 10) < $lisbonClock.day}
      <article inert={i !== index} bind:offsetHeight={heights[item.id]}>
        <a class="identity" href={url + (pending ? '?marcar=1' : '#entrega')}>
          <span class="time" class:late
            >{pending
              ? 'Marcar entrega'
              : (late ? 'Data ultrapassada · ' : 'Entrega · ') +
                when(item.deliveryDate, $lisbonClock.day)}</span
          >
          <strong><ModelName value={item.vehicle} /></strong>
          <span>{item.customer}</span>
        </a>
        <a
          class="delivery"
          href={url + '#recebimentos'}
          title={'Consultar recebimentos · ' + item.customer}
        >
          {#if item.remaining == null}
            <strong class="amount">Rever recebimentos</strong>
          {:else if item.remaining === 0}
            <strong class="amount">Saldo liquidado</strong>
          {:else}
            <span>{item.remaining < 0 ? 'Crédito a rever' : 'Por receber'}</span>
            <strong class="amount number">{formatEUR(Math.abs(item.remaining) / 100)}</strong>
          {/if}
          {#if item.lender != null && item.lender > 0}
            <span class="finance"
              >{item.remaining != null && item.remaining >= item.lender
                ? 'Inclui '
                : 'Em falta · '}<span>{formatEUR(item.lender / 100)}</span> da&nbsp;financeira</span
            >
          {/if}
          <ArrowRight size={17} aria-hidden="true" />
          <span class="sr-only"> · {item.vehicle}, {item.customer}</span>
        </a>
        {#if item.documents?.length}
          <a class="documents" href={url + '#documentos'}>
            <FileClock size={16} aria-hidden="true" />Em falta · {item.documents.join(', ')}
            <ChevronRight size={15} aria-hidden="true" />
          </a>
        {/if}
      </article>
    {:else}
      <p>Sem entregas pendentes.</p>
    {/each}
  </div>
</section>

<style>
  .handover {
    margin-top: 14px;
    min-width: 0;
    scroll-margin-block: 110px;
    background: var(--color-bg-1);
    border-radius: 20px;
    container: deliveries/inline-size;
    color: var(--color-text);
    outline-offset: 3px;
    --pad: 18px;
  }
  header,
  h2 a,
  .pager,
  button,
  .documents {
    display: flex;
    align-items: center;
  }
  header {
    justify-content: space-between;
    gap: 4px;
    padding: 3px 4px 0 var(--pad);
  }
  h2 {
    margin: 0;
    font: 695 15px/1.26 var(--font-display);
  }
  h2 a {
    gap: 7px;
    min-height: 44px;
  }
  .pager {
    gap: 1px;
    font: 570 12px/1 var(--font-sans);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
  }
  a,
  button {
    border-radius: 12px;
  }
  a:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: -2px;
  }
  button {
    justify-content: center;
    cursor: pointer;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    color: var(--color-text);
    position: relative;
    isolation: isolate;
  }
  button::before {
    content: '';
    position: absolute;
    inset: 5px;
    border-radius: 50%;
    z-index: -1;
    background: var(--color-bg-2);
  }
  .track {
    display: flex;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    align-items: start;
  }
  .track::-webkit-scrollbar {
    display: none;
  }
  p {
    margin: 0 var(--pad) 14px;
    color: var(--color-text-muted);
  }
  article {
    display: grid;
    grid-template-columns: 1fr minmax(152px, auto);
    align-items: center;
    gap: 2px 6px;
    min-width: 0;
    flex: 0 0 100%;
    scroll-snap-align: start;
    padding: 0 calc(var(--pad) - 5px) 9px;
  }
  article a {
    min-width: 0;
    padding: 5px;
    min-height: 44px;
    line-height: 1.36;
    color: var(--color-text-muted);
    font-size: 13px;
    font-weight: 555;
  }
  .identity,
  .delivery {
    display: grid;
    align-content: center;
    gap: 2px;
    align-self: stretch;
  }
  .identity strong,
  .amount {
    color: var(--color-text);
    font: 665 15px/1.34 var(--font-display);
  }
  .time {
    font-size: 12px;
    font-weight: 650;
    color: var(--color-text-muted);
  }
  .time.late {
    color: var(--color-danger);
  }
  .delivery {
    grid-template-columns: minmax(0, 1fr) auto;
    align-content: center;
    align-items: center;
    text-align: right;
    column-gap: 9px;
    font-variant-numeric: tabular-nums;
  }
  .delivery :global(svg) {
    grid-area: 1/2/4/3;
    color: var(--color-text);
  }
  .delivery > span,
  .amount {
    grid-column: 1;
  }
  .finance span {
    white-space: nowrap;
  }
  .amount.number {
    white-space: nowrap;
    font: 630 20px/1.16 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
  }
  .amount {
    font-weight: 655;
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
  }
  .documents {
    grid-column: 1/-1;
    color: var(--color-warning);
    gap: 8px;
    font-weight: 610;
  }
  .documents :global(svg:last-child) {
    margin-inline-start: auto;
  }
  .handover :global(svg) {
    flex: none;
  }
  @media (hover: hover) and (pointer: fine) {
    h2 a:hover {
      color: var(--brand-text);
    }
    article a:hover,
    button:hover::before {
      background: var(--color-interaction-hover);
    }
  }
  .handover :global([data-crm-press]):is(a),
  button:global([data-crm-press])::before {
    background: var(--color-interaction-active);
  }
  button:global([data-crm-press])::before {
    scale: 0.85;
  }
  button:global([data-crm-press]) :global(svg) {
    color: var(--brand-text);
  }
  @media (prefers-reduced-motion: no-preference) {
    .track {
      transition: height 0.25s var(--ease-brand);
    }
    a,
    button::before {
      transition:
        background 0.16s ease,
        color 0.16s ease,
        scale 0.2s var(--ease-brand);
    }
  }
  @container deliveries (width < 490px) {
    header {
      padding-left: 14px;
    }
    article {
      grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr);
      padding-inline: 9px;
    }
    .identity strong,
    .amount {
      font-size: 14px;
    }
    .amount.number {
      font-size: 18px;
    }
    .delivery {
      column-gap: 5px;
    }
    article a {
      font-size: 12px;
    }
  }
  @container deliveries (width < 386px) {
    h2 {
      font-size: 14px;
    }
    .delivery :global(svg) {
      grid-area: 1/2;
      width: 16px;
      height: 16px;
    }
    .delivery .amount.number,
    .delivery .finance {
      grid-column: 1/-1;
    }
    .delivery {
      column-gap: 4px;
    }
    .identity strong,
    .amount {
      font-size: 13.5px;
    }
  }
  @container deliveries (width < 323px) {
    h2 :global(svg) {
      display: none;
    }
    h2 {
      font-size: 13px;
    }
    .pager {
      font-size: 11.5px;
    }
    .amount.number {
      font-size: 17px;
    }
  }
</style>
