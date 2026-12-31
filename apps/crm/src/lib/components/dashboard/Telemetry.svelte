<script lang="ts">
  import type {DashboardPayload} from '$lib/server/dashboard';
  import {formatInt} from '$lib/utils/format';
  import {ArrowDownRight} from 'lucide-svelte';
  import {chartMoney,type Metric} from './performance';
  import {salesChartGeometry} from './salesChartGeometry';
  let {data,jump}:{data:DashboardPayload;jump:(id:string,metric?:Metric)=>void}=$props();
  const k=$derived(data.kpis);
  const percent=new Intl.NumberFormat('pt-PT',{maximumFractionDigits:1,minimumFractionDigits:1});
  const fmt=(n:number|null)=>n==null?'—':percent.format(n)+'%';
  const lines=$derived([
    {name:'Vendas',value:formatInt(k.vendasMes.count),trend:k.sparklines.vendas,previous:formatInt(k.vendasMes.previousCount),target:'resumo'},
    {name:'Faturação',value:chartMoney(Number(k.faturacaoMes.current)),trend:k.sparklines.faturacao,previous:chartMoney(Number(k.faturacaoMes.previous)),target:'resumo'},
    {name:'Margem',value:fmt(k.margemMedia.current),trend:k.sparklines.margem,previous:fmt(k.margemMedia.previous),target:'financas'}
  ]);
</script>
<section class="telemetry" aria-label="Indicadores do mês">
  <div class="month" aria-hidden="true">Este mês</div>
  {#each lines as line,i}
    {@const graph=salesChartGeometry(line.trend)}
    <button onclick={()=>jump(line.target,i===0?'count':i===1?'revenue':undefined)} title={'Ver '+line.name.toLowerCase()+' deste mês'}>
      <span class="meter">{line.name} <i>· mês</i><ArrowDownRight size={17} aria-hidden="true"/></span>
      <strong class:long={line.value.length>10}>{line.value}</strong>
      {#if graph.points.length>1}
        <svg data-draw viewBox="0 0 1000 185" width="100%" aria-hidden="true" preserveAspectRatio="none">
          {#each [0,92,184] as y}<path d={'M0 '+y+'h1000'} stroke="var(--dash-line)" vector-effect="non-scaling-stroke" stroke-dasharray="2 4"/>{/each}
          <path class="fill" d={graph.area} fill="currentColor" opacity=".1"/>
          <path class="wire" d={graph.line} style:--n={i} pathLength="1" stroke="currentColor" fill="none" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
        </svg>
      {/if}
      <small>Anterior <b>{line.previous}</b></small>
    </button>
  {/each}
</section>
<style>
.month {display:none;}
.telemetry {container:readings / inline-size;min-width:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid var(--dash-line);background:var(--color-bg-0);}
button {background:transparent;box-shadow:none;border:0;border-radius:0;text-align:left;min-width:0;color:var(--color-text);display:flex;flex-direction:column;justify-content:center;gap:7px;padding:clamp(12px,1.15cqi,26px);}
button+button{border-left:1px solid var(--dash-line);}
.meter,small {display:flex;align-items:center;gap:8px;line-height:1.2;color:var(--color-text-muted);width:100%;}
.meter {font:600 clamp(15px,1.24cqi,21px)/1.1 'Barlow Condensed',sans-serif;text-transform:uppercase;letter-spacing:.065em;}
i {font:500 11px/1.2 var(--font-mono);text-transform:lowercase;letter-spacing:0;}
.meter :global(svg) {margin-left:auto;opacity:.65;}
small {font:500 12px/1.3 var(--font-sans);flex-wrap:wrap;row-gap:2px;}
small b {font-weight:550;color:var(--color-text);}
strong {font:600 clamp(25px,2.4cqi,48px)/1.07 var(--font-display);letter-spacing:.012em;}
strong.long {font-size:clamp(20px,2.25cqi,40px);}
button>svg{height:clamp(22px,2.2cqi,46px);margin:3px 0;color:var(--color-red-soft);overflow:visible;}
.wire{stroke-dasharray:1;}
button:is(:hover,:focus-visible){background:var(--color-bg-2);}
button:is(:hover,:focus-visible) .meter {color:var(--color-red-soft);}
button:focus-visible {outline-offset:-3px;}
@container readings (width<520px) {
  button{padding:10px 7px;gap:6px;}
  .meter {font-size:14px;letter-spacing:.035em;}
  i,small,.meter :global(svg){display:none;}
  .month{display:flex;align-items:center;gap:10px;padding:8px 10px 0;grid-column:1/-1;font:500 10px/1.2 var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--color-text-muted);}
  .month::after{content:'';flex:1;background:var(--dash-line);height:1px;}
  strong {font-size:clamp(15px,5.6cqi,25px);}
  strong.long {font-size:clamp(14px,4cqi,21px);}
}
@container readings (width >= 800px){
 button{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);align-content:center;align-items:center;gap:6px clamp(10px,1.25cqi,24px);padding:clamp(16px,1.5cqi,30px) clamp(18px,2cqi,40px);position:relative;}
 .meter{grid-column:1/-1;font:550 clamp(13px,1.04cqi,18px)/1.25 var(--font-sans);letter-spacing:0;text-transform:none;}
 strong,strong.long {letter-spacing:-.038em;font-size:clamp(23px,2cqi,46px);font-variant-numeric:tabular-nums;}
 strong.long{font-size:clamp(19px,1.55cqi,40px);}
 small{grid-column:1/-1;}
 button>svg{grid-column:2;grid-row:2/4;height:clamp(38px,3.8cqi,76px);width:100%;margin:0;align-self:start;}
}

@media (prefers-reduced-motion:no-preference){
 button,.meter{transition:background .3s,color .3s;}
 .wire{animation:trace .94s var(--ease-brand) calc(var(--n) * 90ms) backwards;}
 .fill{transition:opacity .42s;}
 button:hover .fill{opacity:.23;}
 .meter :global(svg){transition:translate .4s var(--ease-brand);}
 button:hover .meter :global(svg){translate:2px 2px;}
 @keyframes trace{from{stroke-dashoffset:1;}}
}
</style>
