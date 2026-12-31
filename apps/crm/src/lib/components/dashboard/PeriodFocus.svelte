<script lang="ts">
  import { ChartNoAxesColumn,ChevronDown, X } from 'lucide-svelte';
  import { tick } from 'svelte';
  import GrowingRegion from './GrowingRegion.svelte';
  import VehicleSales from './VehicleSales.svelte';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  import { chartMoney,type Metric,type Performance } from './performance';

  type Point=Performance['series'][number];
  let {report,metric,detail,onClose,onZoom,canZoom}:{
    report:Performance;metric:Metric;detail?:Point;onClose:()=>void;
    onZoom:()=>void;canZoom:boolean
  }=$props();
  let last=$state<Point>();
  let transactions=$state(false);
  const point=$derived(detail??last);
  const id=$props.id();
  let bar=$state<HTMLElement>();
  const pct=new Intl.NumberFormat('pt-PT',{maximumFractionDigits:1,minimumFractionDigits:1});
  const expanded=$derived(transactions&&!!detail?.count);
  $effect(()=>{
    if(detail)last=detail;
    if(!detail) transactions=false;
  });
  async function toggle(){
    transactions=!transactions;
    await tick();
    if(!transactions||!bar?.isConnected)return;
    const rect=bar.getBoundingClientRect();
    const available=window.innerHeight-(window.innerWidth<768?85:24);
    const top=bar.closest('.dashboard')?.querySelector('.intro.docked')?.clientHeight??0;
    const offset=Math.min(rect.top-top-18,rect.bottom+330-available);
    if(offset>0)window.scrollBy({top:offset,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
</script>

<GrowingRegion open={!!detail} clip>
  {#if point}
    <section class="focus" aria-label="Detalhe da seleção">
      <div class="summary" bind:this={bar}>
        <div class="identity">
          <time datetime={point.key}>{#key point.key}<b>{point.title}</b>{/key}</time>
          <span>{point.count===1?'1 venda':point.count+' vendas'}</span>
        </div>
        <div class="measure">
          <small>Preço médio</small>
          <strong><Amount value={point.ticket==null?'—':chartMoney(point.ticket)} subtle/></strong>
        </div>
        <div class="measure">
          <small>Margem</small>
          <strong><Amount value={point.margin==null?'—':pct.format(point.margin)+'%'} subtle/></strong>
        </div>
        <div class="actions">
          {#if canZoom}<button class="zoom" type="button" onclick={onZoom}><ChartNoAxesColumn size={15}/>Ver por dia</button>{/if}
          {#if point.count>0}
            <button type="button" class="details" aria-expanded={expanded} aria-controls={id} onclick={toggle}>
              Viaturas vendidas <ChevronDown size={16}/>
            </button>
          {/if}
        </div>
        <button type="button" class="close" aria-label="Fechar detalhe da seleção" onclick={onClose}><X size={17}/></button>
      </div>
      <GrowingRegion open={expanded} {id} clip>
        <VehicleSales {point} {metric} open={expanded}/>
      </GrowingRegion>
    </section>
  {/if}
</GrowingRegion>

<style>
  .focus{margin-top:clamp(16px,1.8cqi,28px);border-top:1px solid var(--color-border-strong);container:detail / inline-size;font-variant-numeric:tabular-nums;}
  .summary{display:grid;grid-template-columns: minmax(130px,1.2fr) minmax(0,1.3fr) minmax(0,1fr) auto 40px;gap:clamp(14px,2.4cqi,55px);align-items:center;padding:clamp(14px,1.6cqi,28px) 0;}
  .identity,.measure{display:grid;gap:4px;}
  time b,strong{display:block;font:610 clamp(17px,1.75cqi,29px)/1.16 var(--font-sans);letter-spacing:-.03em;overflow-wrap:anywhere;}
  .identity span,small{font:500 13px/1.3 var(--font-sans);color:var(--color-text-muted);}
  .measure strong{font-weight:550;font-size:clamp(16px,1.6cqi,27px);}
  .actions,button{display:flex;align-items:center;gap:8px;}
  button{font:560 13px/1.35 var(--font-sans);border:0;box-shadow:none;background:none;min-height:42px;padding:4px 13px;border-radius:var(--radius-btn);justify-content:center;color:var(--color-text);}
  .details{background:var(--color-bg-2);border:1px solid var(--color-border);}
  .details[aria-expanded=true] :global(svg){rotate:180deg;}
  .close{width:40px;padding:0;color:var(--color-text-muted);border-radius:50%;}
  button:is(:hover,:focus-visible){background:var(--color-interaction-hover);color:var(--color-text);}
  @container detail (width < 840px){
    .summary{grid-template-columns:minmax(0,1.2fr) minmax(0,1.5fr) minmax(0,1fr) 40px;gap:12px;}
    .actions{grid-area:2/1/3/-1;}
    .close{grid-area:1/4;}
    .actions:empty{display:none;}
  }
  @container detail (width < 480px) {
    .summary{grid-template-columns:1fr 1fr 40px;gap:12px;}
    .identity {grid-column:1/3;display:flex;gap:12px;align-items:baseline;}
    .close{grid-area:1/3;}
    .measure:nth-child(3){grid-column:2/4;}
    .actions{grid-area:3/1/4/-1;flex-wrap:wrap;}
    .actions button {padding-inline:10px;font-size:12px;flex:auto;min-height:44px;}
    .zoom :global(svg){display:none;}
  }
  @media (prefers-reduced-motion:no-preference){
    button,button :global(svg){transition:rotate .38s var(--ease-brand),background-color .24s,color .24s;}
    time b{animation:mark .4s var(--ease-brand);}
    @keyframes mark{from{opacity:.42;translate:0 6px;}}
  }
</style>
