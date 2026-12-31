<script lang="ts">
  import { Minus, Plus, RotateCcw, SlidersHorizontal } from 'lucide-svelte';
  import { formatEUR } from '$lib/utils/format';
  import type { Performance } from './performance';
  import { salesScenario } from './salesScenario';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  let { report }:{report:Performance}=$props();
  const id=$props.id();
  let override = $state<{range:string;units:number}>();
  const current=$derived(report.current);
  const model=$derived(salesScenario(current,override?.range===report.query?override.units:current.count));
  function setUnits(units:number){override={range:report.query,units};}
</script>

{#if model}
  {@const {quantity,limit,net,average,target}=model}
  {@const ratio=quantity/limit}
  {@const delta=(Math.round(net*100)-Math.round(current.result*100))/100}
  <section class="simulator" aria-labelledby={id}>
    <header>
      <SlidersHorizontal size={17} aria-hidden="true"/>
      <h3 id={id}>Simular vendas</h3>
      <button onclick={()=>{override=undefined;}} disabled={quantity===current.count} title="Repor quantidade real">
        <RotateCcw size={14} aria-hidden="true"/> Repor
      </button>
    </header>
    <div class="readout">
      <div>
        <span>Vendas simuladas</span>
        <div class="steppers">
          <button type="button" aria-label="Menos uma venda" disabled={quantity===0} onclick={()=>setUnits(quantity-1)}><Minus size={16}/></button>
          <strong>{quantity}</strong>
          <button type="button" aria-label="Mais uma venda" disabled={quantity===limit} onclick={()=>setUnits(quantity+1)}><Plus size={16}/></button>
        </div>
      </div>
      <div class="scale" style:--fill={ratio*100+'%'}>
        <div class="ruler">
          <div class="band"></div>
          {#if target && target <= limit}
            <i style:left={target/limit*100+'%'} title={'Equilíbrio a partir de '+target}></i>
          {/if}
          <input type="range" min="0" max={limit} value={quantity} aria-label="Simular quantidade de vendas" aria-valuetext={quantity+(quantity===1?' viatura':' viaturas')} oninput={(e)=>setUnits(+e.currentTarget.value)}/>
        </div>
        <div class="limits"><span>0</span>
          {#if target && target<=limit}
            <button type="button" class="balance" onclick={()=>setUnits(target)} aria-label={'Simular equilíbrio com '+target+(target===1?' venda':' vendas')}>Equilíbrio · {target} {target===1?'venda':'vendas'}</button>
          {:else if target}<span>Equilíbrio a partir de <b>{target}</b> vendas</span>
          {:else if average<=0}<span>Lucro médio {average===0?'nulo':'negativo'}</span>
          {:else}<span>Sem despesas a cobrir</span>{/if}
          <span>{limit}</span>
        </div>
      </div>
      <output aria-live="polite" aria-atomic="true">
        <span>{quantity===current.count?'Resultado do período':'Resultado simulado'}</span>
        <strong class:negative={net<0}><Amount value={formatEUR(net)} subtle/></strong>
        <small class:positive={delta>0} class:negative={delta<0}>
          {#if delta}{delta>0?'+':'−'}{formatEUR(Math.abs(delta))} face ao real{:else}Igual ao resultado real{/if}
        </small>
      </output>
    </div>
    <p>Com o mesmo lucro médio de <b>{formatEUR(average)}</b> por viatura e <b>{formatEUR(current.expenses)}</b> em despesas no período.</p>
  </section>
{/if}

<style>
  .simulator{background:linear-gradient(112deg,color-mix(in srgb,var(--color-red-soft) 5%,var(--color-bg-2)),var(--color-bg-2) 53%,var(--color-bg-1));border:1px solid var(--color-border);padding:clamp(14px,2.1cqi,30px);margin-bottom:var(--dash-gap);font-size:13px;font-variant-numeric:tabular-nums;}
  header,.readout,.limits,.steppers,button{display:flex;align-items:center;}
  header{gap:10px;color:var(--color-red-soft);}
  h3{font:600 23px/1.1 var(--font-display);letter-spacing:.015em;text-transform:uppercase;color:var(--color-text);}
  header button{margin-left:auto;justify-content:center;gap:6px;padding:0 6px;}
  button{height:36px;font:550 13px var(--font-sans);background:transparent;color:var(--color-text);outline-offset:3px;}
  button:disabled{color:var(--color-text-muted);opacity:.68;cursor:default;}
  button:enabled:is(:hover,:focus-visible){color:var(--color-red-soft);background:var(--color-interaction-hover);}
  button:enabled:active{scale:.95;}
  .readout{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(190px,24%);gap:clamp(18px,3cqi,50px);margin:18px 0;}
  span, p{color:var(--color-text-muted);font:440 13px/1.45 var(--font-sans);}
  p b,.limits b{color:var(--color-text);font-weight:550;}
  .steppers{margin-top:5px;}
  .steppers button {display:grid;place-items:center;width:36px;background:var(--color-bg-1);border:1px solid var(--color-border-strong);border-radius:2px;}
  strong{display:block;font:600 clamp(28px,2.9cqi,46px)/1 var(--font-display);letter-spacing:.01em;}
  .steppers strong{min-width:3.75ch;text-align:center;padding:0 8px;}
  output{text-align:right;overflow-wrap:anywhere;min-width:0;}
  output strong {margin-block:5px;color:var(--color-text);}
  output small {display:block;font:500 12px/1.35 var(--font-sans);color:var(--color-text-muted);}
  output small.positive {color:var(--color-success);}
  output small.negative {color:var(--color-danger);}
  output strong.negative{color:var(--color-danger);}
  .ruler{position:relative;height:46px;display:grid;align-items:center;margin-inline:8px;}
  .band{height:23px;background:linear-gradient(to right,var(--color-red-soft) var(--fill),var(--color-border-strong) var(--fill));mask-image:repeating-linear-gradient(90deg,black 0 3px,transparent 3px 6px);}
  i {position:absolute;width:0;height:0;top:3px;translate:-50% 0;border:4px solid transparent;border-top:6px solid currentColor;}
  input[type='range'] {position:absolute;inset:0 -8px;width:calc(100% + 16px);height:46px;border:0;background:transparent;appearance:none;margin:0;padding:0;cursor:ew-resize;box-shadow:none;outline-offset:2px;}
  input::-webkit-slider-thumb {appearance:none;width:16px;height:34px;background:linear-gradient(90deg,#d9d9d9,#fff 40%,#ccc);border-radius:2px;box-shadow:0 2px 6px #0005,inset 0 0 0 1px #0004;}
  input::-moz-range-thumb {width:16px;height:34px;border-radius:2px;background:#eee;border:1px solid #0006;}
  input:focus-visible{outline:2px solid currentColor;}
  .limits{justify-content:space-between;gap:8px;text-align:center;}
  .limits span{font-size:12px;}
  .limits .balance {height:auto;min-height:30px;text-decoration:underline;text-underline-offset:4px;text-decoration-color:var(--color-border-strong);font-size:12px;padding:4px 8px;line-height:1.3;}
  .limits .balance:is(:hover,:focus-visible){text-decoration-color:currentColor;}
  .limits {min-height:30px;}
  p{margin:0;padding-top:13px;border-top:1px solid var(--color-border);}
  @container business (width < 700px) {
    .readout{grid-template-columns:auto minmax(0,1fr);gap:10px;}
    .scale{grid-area:2/1/3/-1;}
    .steppers button{width:39px;height:39px;}
  }
  @container business (width < 390px) {
    .readout{grid-template-columns:minmax(0,1fr);}
    .scale{grid-area:auto;}
    output,.readout > div{text-align:center;}
    .steppers{justify-content:center;}
    h3{font-size:20px;}
    header{gap:6px;}
    header :global(>svg){display:none;}
  }
  @media(prefers-reduced-motion:no-preference){
    button{transition:color 240ms,background-color 260ms,scale .22s var(--ease-brand);}
    input::-webkit-slider-thumb{transition:transform .28s var(--ease-brand);}
    input:hover::-webkit-slider-thumb{transform:scaleY(1.2);}
    output strong, output small{transition:color .3s;}
  }
</style>
