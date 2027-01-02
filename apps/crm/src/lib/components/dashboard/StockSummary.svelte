<script lang="ts">
  import StockStrip from './StockStrip.svelte';
  import InventoryDial from './InventoryDial.svelte';
  import SelectionRail from './SelectionRail.svelte';
  import { crmPath } from '$lib/paths';
  import { formatEUR, formatInt } from '$lib/utils/format';
  import { ArrowRight, ChevronRight, ChevronDown } from 'lucide-svelte';
  import type { DashboardAnalytics } from '$lib/server/dashboard';
  import Amount from '../sale/SaleSummaryAmount.svelte';

  import type { LayoutId } from './layouts';
  let { stock, view: design='original' }: { stock: DashboardAnalytics['stock']; view?: LayoutId } = $props();
  const states = [
    ['AVAILABLE', 'Disponíveis'],
    ['RESERVED', 'Reservadas'],
    ['DOCS_PENDING', 'Documentação em falta'],
  ] as const;
  const labels = ['0–30 dias', '31–60 dias', '61–90 dias', '+90 dias'];
  const percent = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 });
  const units = $derived(stock.reduce((n, r) => n + r.count, 0));
  const priced = $derived(stock.reduce((n, r) => n + r.priced, 0));
  const cents = $derived(stock.reduce((n, r) => n + Math.round(Number(r.value) * 100), 0));

  // An older API response has no age data. Never infer the histogram from the watch list.
  const hasAges = $derived(stock.every((group) => group.ages?.length === labels.length));
  const ages = $derived(
    labels.map((_, i) => stock.reduce((n, row) => n + (row.ages?.[i] ?? 0), 0)),
  );
  let legend: HTMLDivElement;
  function inspect(i?: number) {
    ageHover = ageView ? i : undefined;
    hovered = !ageView && i != null ? states[i]?.[0] : undefined;
  }
  function pick(i: number) {
    legend.querySelectorAll<HTMLElement>(ageView ? '.age' : '.breakdown a')[i]?.click();
  }
  let ageHover = $state<number>();
  let ageFocus = $state<number>();
  let expanded = $state<number | null>(null);
  const ageDetailsId = $props.id();
  let view = $state<'age' | 'count' | 'pvp'>('age');
  let hovered = $state<string>();
  let focused = $state<string>();
  const ageView = $derived(hasAges && view === 'age');
  const byPrice = $derived(view === 'pvp');
  const segments = $derived(
    states.map(([status, label]) => {
      const row = stock.find((r) => r.status === status);
      const count = row?.count ?? 0;
      const price = Math.round(Number(row?.value ?? 0) * 100);
      const denominator = byPrice ? cents : units;
      return {
        status,
        label,
        count,
        cents: price,
        priced: row?.priced ?? 0,
        share: denominator ? ((byPrice ? price : count) * 100) / denominator : null,
      };
    }),
  );
  const focus = $derived(
    ageView ? undefined : segments.find((r) => r.status === (focused ?? hovered)),
  );
  const selected = $derived(focus ?? { count: units, priced, cents });
  const active = $derived(
    ageView ? (ageHover ?? ageFocus ?? expanded ?? -1) : segments.findIndex((r) => r === focus),
  );
  const slices = $derived(ageView ? ages : segments.map((r) => (byPrice ? r.cents : r.count)));
  const inspected = $derived(active >= 0 ? slices[active] : undefined);
  const caption = $derived(
    inspected == null
      ? 'em stock'
      : ageView
        ? labels[active]!
        : focus?.status === 'DOCS_PENDING'
          ? 'Doc. pendentes'
          : (focus?.label ?? ''),
  );
  const emphasis = $derived(
    inspected == null
      ? ''
      : byPrice
        ? focus?.share != null && (!focus.count || focus.priced)
          ? percent.format(focus.share) + '%'
          : '—'
        : formatInt(inspected),
  );
  const amount = $derived(selected.priced || !selected.count ? selected.cents / 100 : null);
</script>

<section class="stock" data-design={design} aria-labelledby="stock-heading">
  <header>
    <h2 id="stock-heading">Gestão de stock</h2>
    <a href={crmPath('/viaturas')}>Ver viaturas<ArrowRight size={16} aria-hidden="true" /></a>
  </header>
  <span class="sr-only">{units} {units === 1 ? 'viatura' : 'viaturas'} em stock</span>
  <div class="switch" role="group" aria-label="Distribuição do stock">
    <SelectionRail value={ageView ? 'age' : byPrice ? 'pvp' : 'count'} />
    {#if hasAges}
      <button aria-pressed={ageView} onclick={() => (view = 'age')}>Tempo em stock</button>
    {/if}
    <button
      aria-label="Viaturas por estado"
      aria-pressed={!ageView && !byPrice}
      onclick={() => {
        expanded = null;
        view = 'count';
      }}>Viaturas<span>{' '}por estado</span></button
    >
    <button
      aria-label="PVP por estado"
      aria-pressed={byPrice}
      onclick={() => {
        expanded = null;
        view = 'pvp';
      }}>PVP<span>{' '}por estado</span></button
    >
  </div>
  {#if ageView}<p class="age-scope">Todo o stock · dias completos desde a aquisição</p>{/if}
  <div class="distribution" class:by-state={!ageView}>
    {#if design === 'cockpit' || design === 'original'}
    <InventoryDial
      engine={design === 'cockpit'} byState={!ageView}
      onInspect={inspect}
      onPick={pick}
      {slices}
      selected={active}
      {units}
      {caption}
      {emphasis}
    />
    {:else}
      <StockStrip {slices} selected={active} {units} {caption} {emphasis} {design} {byPrice} onInspect={inspect} onPick={pick} />
    {/if}
    <div class="legend" bind:this={legend}>
      {#if hasAges}
        <ol class="bars" data-draw inert={!ageView} aria-label="Viaturas por tempo em stock">
          {#each ages as count, i}
            <li>
              <button
                type="button"
                class="age"
                class:inspected={active === i}
                disabled={!count}
                onpointerenter={(e) => {
                  if (e.pointerType === 'mouse' && count) ageHover = i;
                }}
                onpointerleave={() => (ageHover = undefined)}
                onfocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) ageFocus = i;
                }}
                onblur={() => (ageFocus = undefined)}
                aria-expanded={expanded === i}
                aria-controls={ageDetailsId + '-' + i}
                onclick={() => (expanded = expanded === i ? null : i)}
              >
                <i aria-hidden="true" style:--tone={'var(--tone-' + i + ')'}></i><span
                  >{labels[i]}</span
                >
                <small>{units ? percent.format((count * 100) / units) + '%' : '—'}</small>
                <strong>{formatInt(count)}</strong>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
              <div class="age-detail" id={ageDetailsId + '-' + i} inert={expanded !== i}>
                <div>
                  {#each states as [status, label]}
                    <span
                      >{label}
                      <b>{stock.find((row) => row.status === status)?.ages?.[i] ?? 0}</b></span
                    >
                  {/each}
                </div>
              </div>
            </li>
          {/each}
        </ol>
      {/if}
      <div class="breakdown" inert={ageView}>
        {#each segments as group, i}
          <a
            class:inspected={active === i}
            href={crmPath('/viaturas?status=' + group.status)}
            onpointerenter={(e) => {
              if (e.pointerType === 'mouse') hovered = group.status;
            }}
            onpointerleave={() => (hovered = undefined)}
            onfocus={() => (focused = group.status)}
            onblur={() => (focused = undefined)}
          >
            <i aria-hidden="true" style:--tone={'var(--tone-' + i + ')'}></i><span
              >{group.label}</span
            >
            <small
              >{group.share == null || (byPrice && group.count && !group.priced)
                ? '—'
                : percent.format(group.share) + '%'}</small
            >
            <strong
              ><Amount
                value={byPrice
                  ? formatEUR(group.priced || !group.count ? group.cents / 100 : null)
                  : formatInt(group.count)}
                subtle
              /></strong
            >
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        {/each}
      </div>
    </div>
  </div>
  <div class="values">
    <span class="valuation"><span>{focus?.label ?? 'PVP total'}</span><strong><Amount value={formatEUR(amount)} subtle /></strong></span>
    <small>
      {#if selected.count > selected.priced}
        {selected.count - selected.priced} sem preço
      {:else}
        Preço médio · {formatEUR(selected.priced ? selected.cents / (100 * selected.priced) : null)}
      {/if}
    </small>
  </div>
</section>

<style>
  .age-scope{font:555 12px/1.45 var(--font-sans);margin:10px 0 0;color:var(--color-text-muted)}
  .stock {
    container: stock / inline-size;
    min-width: 0;
    font-variant-numeric: tabular-nums;
  }
  header,
  header a,
  .switch,
  .values {
    display: flex;
    align-items: center;
  }
  header,
  .values {
    justify-content: space-between;
    gap: 6px 12px;
    flex-wrap: wrap;
  }
  header a {
    gap: 6px;
    min-height: 42px;
    font-size: 13px;
    color: var(--color-text-muted);
  }
  h2 {
    font: 650 var(--dash-title, 18px)/1.3 var(--font-sans);
    letter-spacing: -0.025em;
  }
  .values {
    font: 500 clamp(13px, 2.4cqi, 15px)/1.55 var(--font-sans);
    color: var(--color-text-muted);
    background: var(--color-bg-0);
    padding: 12px 16px;
    border-radius: var(--radius-btn);
    margin-top: 12px;
  }
  .valuation{display:flex;align-items:baseline;gap:3px 8px;flex-wrap:wrap}
  .stock[data-design="cockpit"] .valuation{display:grid}
  .values strong {
    color: var(--color-text);
    font-weight: 600;
  }
  .values small {
    font-size: 12px;
  }
  .switch {
    position: relative;
    gap: clamp(16px, 4cqi, 28px);
    margin-top: 12px;
    border-bottom: 1px solid var(--dash-line);
  }
  button {
    box-shadow: none;
  }
  .switch button {
    font: 500 clamp(13px, 2.45cqi, 15px)/1.35 var(--font-sans);
    min-height: 44px;
    color: var(--color-text-muted);
  }
  .switch button:is(:hover, :focus-visible, [aria-pressed='true']),
  header a:is(:hover, :focus-visible) {
    color: var(--color-text);
  }
  .distribution {
    display: grid;
    grid-template-columns: minmax(155px, 36%) 1fr;
    align-items: center;
    gap: clamp(16px, 4cqi, 32px);
    margin-block: 20px 2px;
    --tone-0: var(--color-text);
    --tone-1: color-mix(in srgb, var(--color-text) 65%, var(--color-bg-1));
    --tone-2: color-mix(in srgb, var(--color-text) 38%, var(--color-bg-1));
    --tone-3: var(--color-red-soft);
    font: 500 clamp(13px, 2.25cqi, 16px)/1.45 var(--font-sans);
  }
  .age span,
  .breakdown span {
    overflow-wrap: anywhere;
  }
  .distribution.by-state {
    --tone-1: var(--color-warning);
    --tone-2: var(--color-red-soft);
  }
  .distribution > :global(.dial) {
    align-self: center;
    max-width: 245px;
    justify-self: center;
  }
  .legend {
    display: grid;
    min-width: 0;
  }
  .bars,
  .breakdown {
    grid-area: 1/1;
    min-width: 0;
    align-self: center;
  }
  .legend > [inert],
  .age-detail[inert] {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
  }
  .age,
  .breakdown a {
    display: grid;
    grid-template-columns: 9px minmax(0, 1fr) max-content max-content 15px;
    width: 100%;
    min-height: 46px;
    align-items: center;
    gap: clamp(6px, 1.8cqi, 15px);
    text-align: left;
    font: inherit;
    padding-inline: 5px;
    position: relative;
  }
  .age::before,
  .breakdown a::before {
    content: '';
    position: absolute;
    inset: 2px 0;
    background: var(--color-interaction-hover);
    opacity: 0;
    border-radius: var(--radius-btn);
    pointer-events: none;
  }
  :is(.age, .breakdown a):is(
      .inspected,
      :enabled:hover,
      :focus-visible,
      [aria-expanded='true'],
      a:hover
    )::before {
    opacity: 0.7;
  }
  .age i,
  .breakdown i {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    background: var(--tone);
  }
  .age :global(svg),
  .breakdown :global(svg),
  .legend small {
    color: var(--color-text-muted);
  }
  .legend small {
    font-size: 12px;
    text-align: right;
    font-weight: 400;
  }
  .legend strong {
    font: 600 clamp(14px, 2.65cqi, 17px)/1.25 var(--font-sans);
    min-width: 3ch;
    text-align: right;
  }
  .age:disabled :global(svg) {
    visibility: hidden;
  }
  .age[aria-expanded='true'] :global(svg) {
    rotate: 180deg;
    color: var(--color-text);
  }
  .age-detail {
    display: grid;
    grid-template-rows: 1fr;
  }
  .age-detail[inert] {
    grid-template-rows: 0fr;
  }
  .age-detail > div {
    min-height: 0;
    overflow: hidden;
    background: var(--color-bg-0);
    border-radius: var(--radius-btn);
  }
  .age-detail span {
    display: flex;
    justify-content: space-between;
    padding: 5px 12px;
    color: var(--color-text-muted);
    font: 400 12px/1.35 var(--font-sans);
  }
  .age-detail b {
    font-weight: 600;
    color: var(--color-text);
  }
  .breakdown a {
    min-height: 57px;
    grid-template-columns: 9px minmax(0, 1fr) max-content 15px;
    row-gap: 0;
    padding: 7px 0;
  }
  .breakdown small {
    grid-area: 2/2;
    text-align: left;
  }
  .breakdown strong {
    grid-area: 1/3/3/4;
    max-width: 18ch;
    overflow-wrap: anywhere;
  }
  .breakdown :global(svg) {
    grid-area: 1/4/3/5;
  }
  @container stock (width < 595px) {
    .breakdown a {
      grid-template-columns: 9px 1fr max-content 15px;
      row-gap: 1px;
    }
    .breakdown span {
      grid-column: 2/5;
    }
    .breakdown strong {
      grid-area: 2/3;
    }
    .breakdown :global(svg) {
      grid-area: 2/4;
    }
  }
  @container stock (width < 490px) {
    .switch button span {
      display: none;
    }
    .distribution {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
      margin-top: 14px;
    }
    .distribution > :global(.dial) {
      width: min(60%, 178px);
    }
    .values {
      gap: 1px;
    }
    .age {
      gap: 12px;
    }
  }
  @container stock (width < 320px) {
    .switch {
      gap: 13px;
    }
    .switch button,
    header a {
      font-size: 12px;
    }
    .values {
      padding: 10px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .age::before,
    .breakdown a::before,
    header a,
    button {
      transition:
        opacity 260ms,
        color 240ms;
    }
    a :global(svg),
    .age :global(svg) {
      transition:
        rotate 360ms var(--ease-brand),
        translate 320ms var(--ease-brand),
        color 260ms;
    }
    header a:hover :global(svg) {
      translate: 2px -2px;
    }
    .breakdown a:hover :global(svg) {
      translate: 2px;
    }
    .age-detail {
      transition:
        grid-template-rows 440ms var(--ease-brand),
        opacity 260ms,
        visibility 440ms;
    }
    .legend > * {
      transition:
        opacity 290ms 110ms,
        translate 400ms var(--ease-brand) 90ms;
    }
    .legend > [inert] {
      translate: 0 6px;
      transition:
        opacity 150ms,
        visibility 0s 150ms,
        translate 220ms var(--ease-brand);
    }
  }

  .stock[data-design="cockpit"] .distribution.by-state {--tone-1:var(--color-warning);--tone-2:var(--graphic-a);}
  .stock[data-design="cockpit"] .switch {margin-top:5px;}
  .stock[data-design="cockpit"] .distribution {margin-top:10px;}
  .stock[data-design="cockpit"] .distribution > :global(.dial) {width:100%;max-width:clamp(188px,45cqi,293px);}
  @container stock (width >= 420px) and (width < 590px){
    .stock[data-design="cockpit"] .distribution {grid-template-columns: minmax(166px,43%) minmax(0,1fr);gap:10px;}
    .stock[data-design="cockpit"] :is(.age,.breakdown a) {gap:6px;padding-inline:0;}
    .stock[data-design="cockpit"] .age {min-height:44px;}
    .stock[data-design="cockpit"] .values {padding:12px;}
  }
  .stock[data-design="cockpit"] .values {display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:8px 18px;font-size:13px;border-top:1px solid var(--dash-line);padding:16px 0 0;background:none;}
  .stock[data-design="cockpit"] .values strong {display:block;font:650 clamp(25px,5.3cqi,38px)/1.25 var(--font-display);letter-spacing:-.025em;}
  @container stock (width < 450px) { .stock[data-design="cockpit"] .values {grid-template-columns:1fr;} }
  .stock:not([data-design='original'],[data-design='cockpit']) .distribution {grid-template-columns:minmax(0,1fr); gap:8px; margin-block:10px 0;}
  .stock[data-design='agenda'] .distribution:not(.by-state) { --tone-0: var(--color-text);--tone-1:var(--color-text-muted);--tone-2:var(--color-warning);--tone-3:var(--color-red-soft);}
  .stock[data-design='galeria'] .distribution:not(.by-state) { --tone-0: var(--color-success);--tone-1: var(--color-text);--tone-2: var(--color-text-muted);--tone-3: var(--color-danger);}
  .stock[data-design='pulso'] .distribution:not(.by-state) { --tone-0: var(--color-text);--tone-1: var(--color-info);--tone-2: var(--color-red-soft);--tone-3: var(--color-warning);}
</style>
