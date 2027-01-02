<script lang="ts">
  import type { DashboardPayload } from '$lib/server/dashboard';
  import { formatInt } from '$lib/utils/format';
  import { ChevronRight } from 'lucide-svelte';
  import { chartMoney, performanceFor, type Metric } from './performance';

  let { data, jump }: { data: DashboardPayload; jump: (id: string, metric?: Metric) => void } =
    $props();
  const recent = $derived(performanceFor(data, 'six'));
  const current = $derived(performanceFor(data, 'month'));
  const percent = new Intl.NumberFormat('pt-PT', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  const measures = [
    ['count', 'Vendas'],
    ['revenue', 'Faturação'],
    ['margin', 'Margem'],
  ] as const;
  type Field = (typeof measures)[number][0];
  const format = (key: Field, n: number | null) =>
    n === null
      ? '—'
      : key === 'margin'
        ? percent.format(n) + '%'
        : key === 'count'
          ? formatInt(n)
          : chartMoney(n);
  const rows = $derived(
    measures.map(([key, name]) => {
      const values = recent.series.map((month) => month[key]);
      const measured = values.filter((value): value is number => value != null);
      const top = Math.max(0, ...measured),
        bottom = Math.min(0, ...measured),
        scale = 100 / (top - bottom || 1);
      return {
        key,
        name,
        values,
        scale,
        baseline: -bottom * scale,
        value: format(key, current.current[key]),
        previous: current.previous && format(key, current.previous[key]),
      };
    }),
  );
</script>

<section class="telemetry" aria-label="Indicadores do mês">
  <div class="readings" class:wide-values={rows.some((row) => row.value.length > 11)}>
    <header>
      <h2>{current.partial ? 'Até ' + current.partial : current.label}</h2>
      <span title={recent.label}>Evolução · 6 meses</span>
    </header>
    {#each rows as row (row.key)}
      {@const margin = row.key === 'margin'}
      <button
        type="button"
        aria-controls={margin ? 'margem' : 'resumo'}
        onclick={() => (row.key === 'margin' ? jump('margem') : jump('resumo', row.key))}
        title={'Analisar ' +
          (margin ? 'margem das vendas' : row.name.toLowerCase()) +
          ' · ' +
          current.label}
      >
        <span class="meter"
          >{row.name}{#if margin && current.taxReview}<span class="review">Provisória</span
            >{/if}</span
        >
        <strong class:long={row.value.length > 10}>{row.value}</strong>
        <span class="trend" aria-hidden="true" style:--baseline={row.baseline + '%'}>
          {#each row.values as value, i}
            <i
              class:partial={current.partial && i === row.values.length - 1}
              class:unknown={value === null}
              class:negative={value != null && value < 0}
              style:--height={Math.abs(value ?? 0) * row.scale + '%'}
              style:--offset={Math.max(0, row.baseline + Math.min(0, value ?? 0) * row.scale) + '%'}
              title={recent.series[i]!.title + ' · ' + format(row.key, value)}
            ></i>
          {/each}
        </span>
        {#if row.previous}
          <span class="history">{current.previousLabel}<b>{row.previous}</b></span>
        {/if}
        <ChevronRight size={17} aria-hidden="true" />
      </button>
    {/each}
  </div>
</section>

<style>
  .telemetry {
    container: readings / inline-size;
    min-width: 0;
    background: var(--color-bg-1);
    border-radius: var(--radius-card);
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
  }
  .readings {
    height: 100%;
    display: grid;
    grid-template-rows: auto repeat(3, minmax(86px, 1fr));
    padding: var(--dash-pad);
    gap: 0;
  }
  header,
  button {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(110px, 1fr) 20px;
    align-items: center;
    gap: 3px clamp(8px, 2.4cqi, 20px);
  }
  header {
    min-height: 44px;
    padding-bottom: 8px;
  }
  h2 {
    font: 710 var(--dash-title, 18px)/1.35 var(--font-display);
  }
  header span,
  .history {
    font: 555 12px/1.35 var(--font-sans);
    color: var(--color-text-muted);
  }
  header span {
    text-align: right;
  }
  button {
    position: relative;
    text-align: left;
    color: inherit;
    padding: 12px 0;
    background: none;
    box-shadow: none;
    border: 0;
    border-top: 1px solid var(--dash-line);
    border-radius: 0;
    align-content: center;
    min-width: 0;
  }
  button::before {
    content: '';
    position: absolute;
    inset: 5px -9px;
    border-radius: 16px;
    background: var(--color-interaction-hover);
    opacity: 0;
  }
  button > * {
    position: relative;
  }
  .meter {
    display: flex;
    align-items: baseline;
    gap: 4px 9px;
    flex-wrap: wrap;
    font: 645 14px/1.35 var(--font-sans);
  }
  .review {
    font: 570 12px/1.3 var(--font-sans);
    color: var(--color-text-muted);
  }
  strong {
    grid-column: 1;
    font: 595 clamp(24px, 5.4cqi, 35px)/1.12 var(--font-numeric);
    white-space: nowrap;
    letter-spacing: -0.02em;
  }
  strong.long {
    font-size: clamp(18px, 4.35cqi, 30px);
  }
  .history {
    grid-column: 1;
    display: flex;
    flex-wrap: wrap;
    gap: 0 9px;
    margin-top: 3px;
  }
  .history b {
    font-weight: 640;
  }
  button :global(svg) {
    grid-column: 3;
    grid-row: 1/4;
    justify-self: end;
    color: var(--color-text-muted);
  }
  .trend {
    grid-row: 1/4;
    grid-column: 2;
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    align-self: center;
    gap: clamp(4px, 1.1cqi, 9px);
    height: clamp(32px, 8cqi, 60px);
  }
  .trend:before {
    content: '';
    position: absolute;
    bottom: var(--baseline);
    width: 100%;
    height: 1px;
    background: var(--color-border-strong);
    opacity: 0.55;
  }
  .trend i {
    position: relative;
    display: block;
  }
  .trend i::before {
    content: '';
    position: absolute;
    inset: auto 0 var(--offset);
    min-height: 2px;
    height: var(--height);
    background: var(--color-text-muted);
    opacity: 0.65;
    border-radius: 5px 5px 0 0;
  }
  .trend i.negative::before {
    border-radius: 0 0 5px 5px;
  }
  .trend i.unknown::before {
    background: none;
    border-bottom: 1px dashed var(--color-text-muted);
  }
  .trend i:last-child:not(.unknown)::before {
    background: var(--action-edge);
    opacity: 1;
  }
  .trend i.partial:not(.unknown)::before {
    background: repeating-linear-gradient(135deg, var(--action-edge) 0 3px, transparent 3px 6px);
    outline: 1px solid var(--action-edge);
    outline-offset: -1px;
  }
  button:focus-visible {
    outline-offset: 3px;
  }
  button:global([data-crm-press])::before {
    background: var(--color-interaction-active);
    opacity: 1;
  }
  button:global([data-crm-press]) :global(svg) {
    translate: 3px;
    color: var(--brand-text);
  }
  @media (hover: hover) {
    button:hover::before {
      opacity: 1;
    }
    button:hover .trend i:not(:last-child)::before {
      opacity: 0.9;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button::before,
    .trend i::before,
    button :global(svg) {
      transition:
        background 0.22s,
        opacity 0.2s,
        translate 0.2s var(--ease-brand);
    }
  }
  @container readings (width<380px) {
    .readings {
      padding: 10px 12px;
    }
    header,
    button {
      grid-template-columns: minmax(0, 1fr) 27% 14px;
    }
    header span {
      grid-column: 2/-1;
    }
    .trend {
      gap: 3px;
    }
  }
  @container dashboard (width<840px) {
    .telemetry {
      background: none;
    }
    .readings:not(.wide-values) {
      grid-template-rows: auto auto;
      grid-template-columns: 0.86fr 1.24fr 0.9fr;
      gap: 0;
      padding: 0;
    }
    header {
      grid-column: 1/-1;
      min-height: 30px;
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    h2 {
      font-size: 14px;
    }
    header span {
      font-size: 12px;
    }
    .readings:not(.wide-values) button {
      grid-template-columns: 1fr;
      grid-template-rows: 1fr auto auto;
      gap: 4px;
      align-content: start;
      padding: 9px 5px 15px;
    }
    .readings:not(.wide-values) .meter {
      align-self: start;
      font-size: clamp(12px, 3.55cqi, 14px);
    }
    .readings:not(.wide-values) strong {
      font-size: clamp(16px, 5.3cqi, 25px);
    }
    .readings:not(.wide-values) strong.long {
      font-size: clamp(14px, 4.45cqi, 20px);
    }
    .readings:not(.wide-values) .trend {
      grid-row: 3;
      grid-column: 1;
      height: 24px;
      gap: 4px;
      margin-top: 4px;
    }
    .readings:not(.wide-values) button :global(svg),
    .readings:not(.wide-values) .history {
      display: none;
    }
  }
</style>
