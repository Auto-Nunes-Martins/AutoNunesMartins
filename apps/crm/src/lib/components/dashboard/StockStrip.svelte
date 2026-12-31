<script lang="ts">
  import {formatInt} from '$lib/utils/format';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  import type { LayoutId } from './layouts';

  let {slices,selected,units,caption,emphasis,design,byPrice,onInspect,onPick}:{
    slices:number[];selected:number;units:number;caption:string;emphasis:string;
    design:LayoutId;byPrice:boolean;onInspect:(i?:number)=>void;onPick:(i:number)=>void;
  }=$props();
  const total=$derived(slices.reduce((a,b)=>a+b,0));
  const garage=$derived(design==='galeria' && !byPrice && total>0 && total<=60);
  const bay=$props.id();
  // Each car is one unit, never a rounded or partial one. For PVP or a larger
  // fleet, use a proportional strip with the exact totals in the legend.
  function inspect(node:HTMLElement) {
    const group=(target:EventTarget|null)=>target instanceof Element?target.closest<HTMLElement>('[data-group]')?.dataset.group:undefined;
    const move=(e:PointerEvent)=>{
      if(e.pointerType!=='mouse')return;
      const i=group(e.target);
      onInspect(i==null?undefined:Number(i));
    };
    const reset=()=>onInspect();
    const pick=(e:MouseEvent)=>{
      const i=group(e.target);
      if(i!=null)onPick(Number(i));
    };
    node.addEventListener('pointermove',move);
    node.addEventListener('pointerleave',reset);
    node.addEventListener('click',pick);
    return {destroy(){
      node.removeEventListener('pointermove',move);
      node.removeEventListener('pointerleave',reset);
      node.removeEventListener('click',pick);
    }};
  }
</script>

<div class="graphic" class:garage class:strip={!garage} aria-hidden="true" use:inspect>
  <div class="readout"><strong><Amount value={emphasis||formatInt(units)} subtle/></strong><span>{caption}</span></div>
  {#if garage}
    <svg class="definition" width="0" height="0"><defs>
      <symbol id={bay} viewBox="0 0 26 48">
        <path d="M5 3Q13 0 21 3L23 9V40Q23 46 19 46H7Q3 46 3 40V9Z" fill="currentColor"/>
        <path d="M4.6 14Q13 11 21.4 14L18.6 20Q13 18 7.4 20ZM7.4 34Q13 36 18.6 34L21 39Q13 41 5 39ZM5 17L6.4 21V33L5 36ZM21 17L19.6 21V33L21 36Z" fill="var(--color-bg-1)"/>
        <path d="M6 4L5 8M20 4L21 8M6 43H9M17 43H20" opacity=".55" stroke="var(--color-bg-1)" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M4 20H1M22 20H25" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </symbol>
    </defs></svg>
    <div class="bays" class:dense={total>30} data-draw>
      {#each slices as count,i}
        {#each Array(count) as _,j}
          <span data-group={i} style:--tone={'var(--tone-'+i+')'} style:--delay={(i*3+j%10)*24+'ms'} class:dim={selected>=0&&selected!==i} class:over={selected===i}>
            <svg viewBox="0 0 26 48"><use href={'#'+bay}/></svg>
          </span>
        {/each}
      {/each}
    </div>
  {:else}
    <div class="line" class:coarse={design==='pulso'} data-draw>
      {#each slices as amount,i}
        <i data-group={i} class:dim={selected>=0&&selected!==i} class:over={selected===i} style:--tone={'var(--tone-'+i+')'} style:width={total?amount*100/total+'%':'0%'}></i>
      {/each}
    </div>
  {/if}
</div>

<style>
.graphic {display:flex;align-items:center;gap:14px 26px;min-width:0;padding:16px 0;}
.readout {display:flex;align-items:baseline;gap:10px;white-space:nowrap;min-width:155px;}
.readout strong {font:670 clamp(34px,7cqi,64px)/1.08 var(--font-display);letter-spacing:-.03em;}
.readout span {font:500 13px/1.26 var(--font-sans);color:var(--color-text-muted);}
.line {height:29px;display:flex;align-items:center;flex:1;background:var(--dash-line);mask-image:repeating-linear-gradient(90deg,black 0 4px,transparent 4px 6px);}
.line.coarse {height:14px;mask-image:none;}
.line i {cursor:pointer;height:100%;background:var(--tone);}
.line i+i {box-shadow:inset 2px 0 0 var(--color-bg-0);}
.dim {opacity:.35;}
.definition {position:absolute;}
.garage {background:var(--color-bg-1);border-radius:var(--radius-card);padding:16px;flex-direction:column;align-items:flex-start;}
.garage .readout {width:100%;align-items:center;}
.garage .readout strong {font-size:clamp(28px,6cqi,42px);}
.bays {width:100%;display:grid;grid-template-columns:repeat(auto-fit,minmax(28px,1fr));align-content:start;gap:5px 0;}
.bays.dense {grid-template-columns:repeat(auto-fit,minmax(22px,1fr));}
.bays span {color:var(--tone);display:grid;place-items:center;cursor:pointer;border-right:1px solid var(--dash-line);padding-block:3px;}
.bays span svg {width:18px;height:34px;overflow:visible;}
.bays.dense span svg {width:14px;height:26px;}
.bays span.over svg {filter:drop-shadow(0 1px 5px color-mix(in srgb,var(--tone) 22%,transparent));}
@container stock (width<425px) {
  .graphic.strip {display:grid;grid-template-columns:1fr;gap:10px;}
  .line {width:100%;height:18px;}
  .garage {gap:10px;padding:12px;}
}
@media (prefers-reduced-motion:no-preference) {
 .line i {transition:width .52s var(--ease-brand),opacity .26s,background-color .42s;}
 .line:not([data-waiting]) {animation:scan 840ms var(--ease-brand) both;}
 .bays span {transition:opacity .32s,translate .38s var(--ease-brand),color .38s;}
 .bays span.over {translate:0 -3px;}
 .bays:not([data-waiting]) span svg {animation:park .5s var(--ease-brand) var(--delay) backwards;}
 @keyframes scan {from {clip-path:inset(0 100% 0 0)} to {clip-path:inset(0)}}
 @keyframes park {from {opacity:0;translate:0 6px}}
}
</style>
