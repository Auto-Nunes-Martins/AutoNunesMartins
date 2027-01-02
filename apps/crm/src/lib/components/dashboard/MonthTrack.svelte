<script lang="ts">
  import { ArrowDownRight, ChevronLeft, ChevronRight } from 'lucide-svelte';
  import { formatInt } from '$lib/utils/format';
  import type { DashboardPayload } from '$lib/server/dashboard';
  import { chartMoney,metrics,performanceFor,type Metric } from './performance';
  import Amount from '../sale/SaleSummaryAmount.svelte';

  let {data,onInspect,picked=$bindable('')}:{data:DashboardPayload;picked?:string;onInspect:(key:string,measure:Metric)=>void}=$props();
  const overview=$derived(performanceFor(data,'all'));
  const timeline=$derived(overview.series);
  const last=$derived(timeline.length-1);

  const index=$derived(picked && timeline.some(p=>p.key===picked)?timeline.findIndex(p=>p.key===picked):last);
  const point=$derived(timeline[index]!);
  const previous=$derived(timeline[index-1]);
  const fmt=(metric:Metric,n:number)=>metric==='count'?formatInt(n):chartMoney(n);
  const when=new Intl.DateTimeFormat('pt-PT',{month:'long',timeZone:'UTC'});
  const name=$derived(when.format(new Date(point.key+'-01T12:00:00Z')));
  function choose(i:number){
    picked=timeline[Math.max(0,Math.min(last,i))]?.key??'';
  }
</script>

<section class="month-track" aria-label="Indicadores por mês" data-draw>
  <div class="date">
    <div class="read">
      <small>{point.key.slice(0,4)}{index===last?'  /  Este mês':''}</small>
      <strong>{#key name}<span>{name}</span>{/key}</strong>
    </div>
    <div class="buttons">
      <button onclick={()=>choose(index-1)} aria-label="Ver mês anterior" disabled={!index}><ChevronLeft size={18}/></button>
      <button onclick={()=>choose(index+1)} aria-label="Ver mês seguinte" disabled={index===last}><ChevronRight size={18}/></button>
    </div>
  </div>
  <div class="measured" aria-live="polite" aria-atomic="true">
    {#each metrics as [metric,label]}
      {@const n=point[metric]}
      {@const diff=previous?Math.round((n-previous[metric])*100)/100:null}
      <button onclick={()=>onInspect(point.key,metric)} aria-controls="resumo" title={'Analisar '+label.toLowerCase()+' · '+point.title}>
        <small>{label}<ArrowDownRight size={15} strokeWidth={1.7} aria-hidden="true"/></small>
        <strong class:debt={n<0} class:long={fmt(metric,n).length>10}><Amount value={fmt(metric,n)} subtle/></strong>
        <span class="change">
          {#if index===last && overview.partial}Mês em curso
          {:else if diff==null}Início da série
          {:else if !diff}Igual a {previous?.label}
          {:else}
            <b>{diff>0?'+':'−'}{fmt(metric,Math.abs(diff))}</b> face a {previous?.label}
          {/if}
        </span>
      </button>
    {/each}
  </div>
  <div class="track" style:--n={timeline.length} style:--pos={index}>
    <div class="scale" aria-hidden="true">
      <div class="line"></div>
      {#each timeline as row,i}
        <span class:current={index===i} class:past={index>i}>{row.label}</span>
      {/each}
    </div>
    <input type="range" min="0" max={last} step="1" value={index} aria-label="Mês dos indicadores"
      aria-valuetext={point.title} oninput={e=>choose(e.currentTarget.valueAsNumber)}/>
  </div>
</section>
<style>
  .month-track{container:chronology / inline-size;display:grid;grid-template-columns: minmax(0,1.05fr) minmax(0,4fr);
    gap:clamp(16px,2.4cqi,54px);align-items:center;padding:clamp(22px,2.6cqi,54px) 0 16px;border-bottom:1px solid var(--dash-line);
    font-variant-numeric:tabular-nums;}
  .date{display:grid;grid-template-columns:minmax(0,1fr);align-content:center;gap:12px;}
  .read {display:grid;gap:4px;}
  .read strong{font:720 clamp(24px,2.4cqi,42px)/1.16 var(--font-display);letter-spacing:-.02em;color:var(--color-text);text-transform:capitalize;}
  .read span{display:block;}
  .buttons,button small{display:flex;align-items:center;justify-content:space-between;}
  .buttons{justify-content:flex-start;gap:7px;}
  button{box-shadow:none;background:none;border:0;border-radius:0;text-align:left;min-width:0;}
  .buttons button{width:37px;height:31px;display:grid;place-items:center;position:relative;color:var(--color-text);outline-offset:3px;}
  .buttons button::before{content:'';position:absolute;inset:0;border:1px solid var(--color-border-strong);border-radius:50%;}
  .buttons button:hover:enabled::before {background:var(--color-interaction-hover);border-color:var(--color-text-muted);}
  .buttons button:disabled{opacity:.35;cursor:default;}
  small{font:550 clamp(11px,1cqi,13px)/1.25 var(--font-mono);text-transform:uppercase;letter-spacing:.045em;color:var(--color-text-muted);}
  .measured{display:grid;grid-template-columns: minmax(0,.82fr) minmax(0,1.2fr) minmax(0,1.1fr) minmax(0,1fr);align-self:stretch;}
  .measured button{display:flex;flex-direction:column;justify-content:center;gap:9px;padding:8px clamp(12px,1.7cqi,36px);
    border-left:1px solid var(--dash-line);}
  .measured button small{width:100%;gap:3px;}
  .measured button :global(svg){opacity:.5;flex-shrink:0;}
  .measured button:is(:hover,:focus-visible){background:linear-gradient(125deg,var(--color-interaction-hover),transparent);}
  .measured button:is(:hover,:focus-visible) :global(svg){color:var(--color-red-soft);opacity:1;}
  strong{font:620 clamp(18px,2.38cqi,38px)/1.18 var(--font-numeric);color:var(--color-text);font-variant-numeric:tabular-nums;white-space:nowrap;max-width:100%;}
  strong.debt{color:var(--color-danger);}
  strong.long{font-size:clamp(20px,2.44cqi,50px);}
  .change{font:440 clamp(12px,1.06cqi,16px)/1.36 var(--font-sans);color:var(--color-text-muted);overflow-wrap:anywhere;}
  .change b{font-weight:550;color:var(--color-text);}
  .track{grid-column:1/-1;position:relative;}
  .scale{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));position:relative;text-align:center;pointer-events:none;align-items:center;}
  .scale span{display:grid;place-items:center;color:var(--color-text-muted);font:500 11px/1.35 var(--font-mono);text-transform:uppercase;padding:7px 0;gap:9px;}
  .scale span::before{position:relative;content:'';width:1px;height:12px;background:var(--color-border-strong);}
  .scale span.current{color:var(--color-text);}
  .scale .current::before{width:4px;transform:scaleY(1.6);background:var(--color-red-soft);box-shadow:0 0 10px color-mix(in srgb,var(--color-red-soft) 64%,transparent);}
  .scale .past::before{background:var(--color-red-soft);}
  .line{height:1px;position:absolute;inset:13px calc(50% / var(--n)) auto;background:var(--color-border-strong);}
  .line::before{content:'';position:absolute;inset:0;background:linear-gradient(to right,transparent,var(--color-red-soft));transform-origin:left;scale:calc(var(--pos) / (var(--n) - 1)) 1;}
  input[type='range'] {position:absolute;inset:0;width:100%;min-height:44px;
    height:100%;cursor:ew-resize;margin:0;padding:0;border:0;box-shadow:none;background:none;appearance:none;color:transparent;touch-action:pan-y;}
  input::-webkit-slider-thumb{appearance:none;opacity:0;width:calc(100% / var(--n));height:38px;}
  input::-moz-range-thumb{opacity:0;width:calc(100% / var(--n));height:38px;border:0;}
  input:focus-visible {outline:1px solid var(--color-text-muted);}
  .track:has(input:hover) .scale span{color:var(--color-text);}
  @container dashboard (width < 920px){
    .month-track{grid-template-columns:minmax(0,1fr);}
    .date{grid-template-columns:1fr auto;align-items:center;}
    .read{display:flex;gap:14px;align-items:baseline;flex-direction:row-reverse;justify-content:flex-end;}
    .buttons button{height:42px;width:42px;}
    .measured button:first-child{padding-left:0;border:0;}
  }
  @container chronology (width < 650px){
    .measured{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:14px;}
    .measured button:nth-child(odd){padding-left:0;border:0;}
    .measured button{gap:4px;}
    .change {font-size:11px;}
    .scale span{font-size:10px;}
    .read strong{font-size:clamp(24px,6cqi,36px);}
    .read small{letter-spacing:0;font-size:10px;}
    .read{display:grid;gap:2px;justify-content:start;}
  }
  @container chronology (width<355px){.scale span:not(.current):nth-child(odd){font-size:0;}.scale{align-items:start;}}
  @media(prefers-reduced-motion:no-preference){
    .read span{animation:roll .32s var(--ease-brand);}
    .buttons button::before,.measured button :global(svg),.scale span,.scale span::before{transition:opacity .28s,translate .32s var(--ease-brand),color .3s,transform .28s var(--ease-brand),background-color .28s;}
    .buttons button:first-child:hover:enabled :global(svg){translate:-2px 0;}
    .buttons button:last-child:hover:enabled :global(svg){translate:2px 0;}
    .measured button:hover :global(svg){translate:2px 2px;}
    .line::before{transition:scale .42s var(--ease-brand);}
    .track:active .line::before{transition-duration:.13s;}
    .month-track:not([data-waiting]) .scale{animation:open .72s var(--ease-brand);}
    @keyframes roll{from{opacity:.15;translate:-5px 3px;}}
    @keyframes open{from{clip-path:inset(0 100% 0 0);}to{clip-path:inset(0);}}
  }
</style>
