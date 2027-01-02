<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { ArrowRight } from 'lucide-svelte';
  import BrandLogo from '../vehicle/BrandLogo.svelte';
  import { bucketQuery, type Performance } from './performance';
  import { formatEUR } from '$lib/utils/format';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  let {
    report,
    detail,
    onSelect,
    gallery=false,
  }: {
    gallery?:boolean;
    report: Performance;
    detail: Performance['series'][number] | undefined;
    onSelect: (key: string) => void;
  } = $props();
  const point = $derived(detail ?? report.series.at(-1)!);
  const scope = $derived(bucketQuery(point.key));
</script>

<section class="ranking" class:gallery>
  <header>
    <h3>{detail ? point.title : 'Mais vendidos'}</h3>
    <button onclick={() => onSelect(detail ? '' : point.key)} aria-pressed={!!detail}>
      {detail ? 'Mais vendidos' : report.daily ? 'Ver dia' : 'Ver mês'}
    </button>
  </header>
  <div class="panes">
    <div class="pane" inert={!!detail}>
      <div class="leaders">
        {#each report.sellers ?? [] as item (item.rank)}
          {@const share = report.current.count ? (100 * item.count) / report.current.count : 0}
          <a
            href={crmPath(
              '/viaturas?brand=' +
                encodeURIComponent(item.brand) +
                '&model=' +
                encodeURIComponent(item.model) +
                '&status=ALL',
            )}
            title={item.brand + ' ' + item.model}
            aria-label={item.brand +
              ' ' +
              item.model +
              ' · ' +
              item.count +
              ' vendas · Ver viaturas'}
          >
            {#if gallery}
              <span class="rank">{String(item.rank).padStart(2,'0')}</span>
              <i class="rank-line" style:--width={Math.min(1,item.count/Math.max(1,report.sellers?.[0]?.count??1))}></i>
            {/if}
            <BrandLogo name={item.brand} size={gallery?42:26} />
            <div class="name">
              <strong>{#if gallery}{item.brand}<span class="model">{item.model}</span>{:else}{item.brand + ' ' + item.model}{/if}</strong>
            </div>
            <div class="number">
              <strong>{item.count}</strong><span
                >{share.toLocaleString('pt-PT', { maximumFractionDigits: 1 })}%</span
              >
            </div>
          </a>
        {:else}
          <p>
            {report.current.count
              ? 'Classificação indisponível neste período.'
              : 'Ainda não há vendas neste período.'}
          </p>
        {/each}
      </div>
      <a class="link" href={crmPath('/vendas' + report.query)}
        >Ver vendas do período <ArrowRight size={16} /></a
      >
    </div>
    <div class="pane" inert={!detail}>
      <p>{point.count} {point.count === 1 ? 'viatura vendida' : 'viaturas vendidas'}</p>
      <dl>
        {#each [['Faturação', point.revenue], ['Lucro das vendas', point.profit], ['Despesas', point.expenses], ['Resultado', point.result]] as pair}
          <div>
            <dt>{pair[0]}</dt>
            <dd><Amount value={formatEUR(Number(pair[1]))} subtle /></dd>
          </div>
        {/each}
      </dl>
      <div class="actions">
        <a class="link" href={crmPath('/vendas' + scope)}>Vendas <ArrowRight size={15} /></a>
        <a class="link" href={crmPath('/financeiro' + scope)}>Despesas <ArrowRight size={15} /></a
        >
      </div>
    </div>
  </div>
</section>

<style>
  .ranking {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  header,
  .link,
  dl div,
  a,
  .number {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  header {
    min-height: 34px;
    padding-inline: 8px;
    border-radius: var(--radius-btn);
  }
  h3 {
    font: 600 clamp(16px, 1.36cqi, 21px)/1.35 var(--font-sans);
    letter-spacing: -0.02em;
  }
  span,
  p,
  dt,
  button,
  .link {
    font: 440 12px/1.45 var(--font-sans);
    color: var(--color-text-muted);
  }
  button {
    min-height: 32px;
    box-shadow: none;
    white-space: nowrap;
  }
  button:is(:hover, :focus-visible, [aria-pressed='true']) {
    background: var(--color-interaction-hover);
  }
  button:hover,
  .link:hover {
    color: var(--color-text);
  }
  .panes {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(0, 1fr);
    overflow: clip;
  }
  .pane {
    grid-area: 1/1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .pane[inert] {
    opacity: 0;
    visibility: hidden;
    translate: -10px;
  }
  .pane:last-child[inert] {
    translate: 10px;
  }
  .leaders,
  dl {
    display: grid;
    align-content: space-evenly;
    flex: 1;
    padding: 5px 0;
  }
  .leaders {
    grid-template-columns: minmax(0, 1fr);
    max-height: 232px;
    overflow: auto;
  }
  .leaders a {
    gap: 11px;
    min-height: 44px;
    padding-block: 6px;
  }
  .leaders a + a,
  dl div + div {
    border-top: 1px solid var(--line);
  }
  .name {
    min-width: 0;
    flex: 1;
  }
  strong {
    display: block;
    font: 500 13px/1.35 var(--font-sans);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .number {
    flex-direction: row-reverse;
    gap: 10px;
    text-align: right;
  }
  .number strong {
    font-size: 15px;
    min-width: 16px;
  }
  .number span {
    font-size: 11px;
  }
  dl div {
    flex-wrap: wrap;
    padding: 6px 0;
  }
  dd {
    font: 500 13px/1.35 var(--font-sans);
    overflow-wrap: anywhere;
  }
  a:focus-visible {
    outline-offset: -2px;
  }
  .link {
    min-height: 36px;
    border-top: 1px solid var(--line);
    padding-top: 8px;
  }
  .actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px;
  }
  .leaders a:is(:hover, :focus-visible) {
    background-color: var(--color-interaction-hover);
  }
  @media (prefers-reduced-motion: no-preference) {
    .pane {
      transition:
        opacity 280ms 115ms,
        translate 415ms var(--ease-brand);
    }
    .pane[inert] {
      transition:
        opacity 160ms,
        translate 180ms,
        visibility 0s 160ms;
    }
    a,
    button {
      transition:
        background-color 250ms,
        color 250ms;
    }
    .link :global(svg) {
      transition: translate 310ms var(--ease-brand);
    }
    .link:hover :global(svg) {
      translate: 2px -2px;
    }
  }

  .gallery header {padding:0 0 12px;}
  .gallery h3 {font-size:clamp(20px,2.1cqi,26px);font-weight:560;}
  .gallery .leaders {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(224px,100%),1fr));gap:10px;overflow:visible;max-height:none;align-content:stretch;}
  .gallery .leaders a {display:grid;grid-template-columns:42px minmax(0,1fr) max-content;gap:14px;padding:20px 16px 21px;position:relative;background:var(--color-bg-1);border:0;min-height:110px;}
  .gallery .leaders a:is(:hover,:focus-visible) {background:var(--color-bg-2);}
  .rank {position:absolute;font:600 11px/1.2 var(--font-sans);top:9px;left:12px;letter-spacing:.04em;}
  .rank-line{position:absolute;height:2px;inset:auto 0 0;background:var(--color-success);transform:scaleX(var(--width));transform-origin:left;opacity:.6;}
  .gallery .name strong{font-size:16px;font-weight:650;}
  .model{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px;}
  .gallery .number {display:block;}
  .gallery .number strong {font-size:23px;line-height:1.2;font-weight:600;}
  .gallery .link {border-top:0;}
  @container business (width>=655px){
    .gallery dl{grid-template-columns:repeat(4,minmax(0,1fr));gap:18px;}
    .gallery dl div{display:grid;justify-items:start;border-top:0;}
    .gallery dd{font-size:clamp(17px,2.1cqi,24px);}
  }
  @media(prefers-reduced-motion:no-preference){
    .rank-line{transition:transform .65s var(--ease-brand),opacity .24s;}
    .gallery a:hover .rank-line{opacity:1;}
    .gallery .name {transition:translate .34s var(--ease-brand);}
    .gallery a:hover .name{translate:3px 0;}
  }
</style>
