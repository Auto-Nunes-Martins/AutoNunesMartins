<script lang="ts">
  import { tick } from 'svelte';
  import {ArrowUpRight,ArrowLeftRight,ChevronLeft,ChevronRight,CarFront} from 'lucide-svelte';
  import { PUBLIC_BACKEND_URL } from '$env/static/public';
  import { publicVehiclePhotoUrl } from '$lib/photos/publicVehiclePhoto';
  import { crmPath } from '$lib/paths';
  import { formatEUR,formatKm } from '$lib/utils/format';
  import type { ShowcaseControls } from './layouts';

  let {highlights,active,onPick,fuelLabels}:Pick<ShowcaseControls,'highlights'|'active'|'onPick'|'fuelLabels'>=$props();
  const base=$derived(highlights[active]??highlights[0]!);
  const others=$derived(highlights.filter(row=>row.id!==base.id));
  let opponent=$state('');
  const other=$derived(others.find(row=>row.id===opponent)??others[0]!);
  const pair=$derived([base,other]);
  const position=$derived(others.indexOf(other));
  let failures=$state<Record<string,boolean>>({});
  let rail=$state<HTMLDivElement>();
  const money=(price:number)=>formatEUR(price).replace(/,00(?=\s)/,'');
  const prices=$derived(pair.map(row=>row.vehicle.price==null?null:Math.round(Number(row.vehicle.price)*100)));
  const pricesKnown=$derived(prices.every(p=>p!=null&&Number.isFinite(p)));
  const km=$derived(pair.map(row=>row.vehicle.mileage));
  const priceGap=$derived(pricesKnown?(prices[1]!-prices[0]!)/100:null);
  const rows=$derived([
    {caption:'Preço',values:prices.map(p=>p!=null?money(p/100):'Sob consulta'),quantities:pricesKnown?prices as number[]:null},
    {caption:'Ano',values:pair.map(row=>String(row.vehicle.year)),quantities:null},
    {caption:'Quilómetros',values:km.map(m=>m!=null?formatKm(m):'—'),quantities:km.every(m=>m!=null)?km as number[]:null},
    {caption:'Combustível',values:pair.map(row=>fuelLabels[row.vehicle.fuel]??(row.vehicle.fuel||'—')),quantities:null},
  ]);
  const magnitude=(n:number,values:number[])=>Math.max(0,n)/Math.max(1,...values);
  function choose(i:number){
    opponent=others[(i+others.length)%others.length]!.id;
  }
  function swap(){
    const next=highlights.indexOf(other);
    opponent=base.id;
    onPick(next);
  }
  async function arrow(event:KeyboardEvent,i:number){
    const t=({ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:others.length-1} as Record<string,number>)[event.key];
    if(t==null||event.ctrlKey||event.metaKey||event.altKey)return;
    event.preventDefault();
    choose(t);
    await tick();
    rail?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true});
  }
  $effect(()=>{
    const cell=rail?.children[position] as HTMLElement|undefined;
    if(cell && rail){
      const offset=cell.offsetLeft + (cell.offsetWidth-rail.clientWidth)/2;
      if(cell.offsetLeft<rail.scrollLeft||cell.offsetLeft+cell.offsetWidth>rail.scrollLeft+rail.clientWidth)
        rail.scrollTo({left:offset,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
    }
  });
</script>

<div class="duet">
  {#if others.length>1}
    <header>
      <span>Comparar com</span>
      <button type="button" aria-label="Comparar com a anterior" onclick={()=>choose(position-1)}><ChevronLeft size={17}/></button>
      <div role="group" aria-label="Segunda viatura" class="rail" bind:this={rail}>
        {#each others as row,i(row.id)}
          <button type="button" aria-pressed={other===row} tabindex={other===row?0:-1}
            onkeydown={e=>arrow(e,i)} onclick={()=>choose(i)}>{row.vehicle.brand} {row.vehicle.model}</button>
        {/each}
      </div>
      <button type="button" aria-label="Comparar com a seguinte" onclick={()=>choose(position+1)}><ChevronRight size={17}/></button>
    </header>
  {/if}
  <div class="match">
    {#each pair as entry,i}
      {@const car=entry.vehicle}
      {@const photo=car.photos[entry.photoIndex]}
      <a href={crmPath('/viaturas/'+entry.id)} class:right={i===1} aria-label={'Ver ficha de '+car.brand+' '+car.model}>
        {#key entry.id}
          <div class="description">
            <div class="visual">
              {#if photo && !failures[entry.id]}<img src={publicVehiclePhotoUrl(PUBLIC_BACKEND_URL,photo,320)} loading="lazy"
                onerror={()=>failures[entry.id]=true} alt=""/>
              {:else}<CarFront size={30} strokeWidth={1.35}/>{/if}
            </div>
            <div class="name">
              <strong>{car.brand} <ArrowUpRight size={17} aria-hidden="true"/></strong>
              <span title={car.model}>{car.model}</span>
            </div>
          </div>
        {/key}
      </a>
    {/each}
    <button class="reverse" type="button" title="Trocar posição das viaturas" aria-label="Trocar posição das viaturas" onclick={swap}><ArrowLeftRight size={18}/></button>
  </div>
  <div aria-live="polite" aria-atomic="true" class="difference">
    {#if priceGap==null}Preço por confirmar
    {:else if priceGap===0}Mesmo preço
    {:else}<b>{money(Math.abs(priceGap))}</b> de diferença{/if}
  </div>
  <dl>
    {#each rows as row}
      <div class="line">
        <dt>{row.caption}</dt>
        {#each row.values as value,i}
          <dd class:right={i===1}>
            <span class="sr-only">{pair[i]?.vehicle.brand} {pair[i]?.vehicle.model}</span>
            {#key value}<strong>{value}</strong>{/key}
            {#if row.quantities}<div class="progress" aria-hidden="true"><i style:--ratio={magnitude(row.quantities[i]??0,row.quantities)}></i></div>{/if}
          </dd>
        {/each}
      </div>
    {/each}
  </dl>
</div>
<style>
  .duet{container:duet/inline-size;min-width:0;padding:var(--dash-pad);background:var(--color-bg-1);font:500 14px/1.3 var(--font-sans);font-variant-numeric:tabular-nums;}
  header,.rail,button,.description,.name strong,.difference {display:flex;align-items:center;}
  header {gap:10px;padding-bottom:15px;margin-bottom:18px;border-bottom:1px solid var(--dash-line);color:var(--color-text-muted);}
  header>span{white-space:nowrap;margin-right:6px;}
  button{border:0;box-shadow:none;background:none;min-height:44px;min-width:42px;justify-content:center;flex:none;color:var(--color-text-muted);}
  button:focus-visible {outline-offset:-2px;}
  .rail {gap:6px;min-width:0;flex:1;overflow:auto;position:relative;scrollbar-width:none;overscroll-behavior-x:contain;}
  .rail button {padding:0 12px;border-radius:var(--radius-btn);font-weight:550;white-space:nowrap;}
  button[aria-pressed=true], button:hover {background:var(--color-bg-2);color:var(--color-text);}
  .match,.line {display:grid;grid-template-columns: minmax(0,1fr) clamp(120px,16cqi,248px) minmax(0,1fr);align-items:center;}
  .match a, .reverse, .line>* {grid-row:1;}
  .match a {min-width:0;grid-column:1;outline-offset:3px;}
  .match a.right,.line dd.right {grid-column:3;}
  .reverse {grid-column:2;justify-self:center;min-width:44px;border-radius:50%;border:1px solid var(--color-border-strong);}
  .description {gap:clamp(12px,1.8cqi,32px);min-width:0;}
  .right .description{flex-direction:row-reverse;text-align:right;}
  .name {display:grid;gap:4px;min-width:0;overflow:hidden;}
  .name strong{font:670 clamp(18px,2.1cqi,34px)/1.17 var(--font-display);letter-spacing:-.04em;gap:8px;}
  .name :global(svg){color:var(--color-text-muted);flex:none;}
  .right strong{flex-direction:row-reverse;}
  .name span{font-size:clamp(15px,1.4cqi,24px);color:var(--color-text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  a:hover .name strong :global(svg){color:var(--color-red-soft);translate:2px -2px;}
  a:hover .name span{color:var(--color-text);}
  .visual{display:grid;place-items:center;flex:none;width:clamp(92px,12cqi,212px);aspect-ratio:1.55;border-radius:var(--radius-btn);overflow:hidden;background:var(--color-bg-2);color:var(--color-text-muted);}
  img{width:100%;height:100%;object-fit:cover;}
  .difference{font-weight:470;color:var(--color-text-muted);gap:6px;justify-content:center;padding-block:12px 16px;}
  .difference b{font-weight:650;color:var(--color-text);}
  .line{min-height:52px;padding-block:10px;border-top:1px solid var(--dash-line);}
  dt{grid-column:2;text-align:center;color:var(--color-text-muted);font-size:13px;}
  dd{grid-column:1;display:grid;gap:6px;}
  dd strong{display:block;font:570 clamp(14px,1.3cqi,21px)/1.3 var(--font-sans);}
  dd.right{text-align:right;}
  .progress{height:3px;background:var(--color-bg-3);}
  .progress i{background:var(--color-text-muted);height:100%;display:block;transform-origin:left;scale:var(--ratio) 1;}
  .right i {transform-origin:right;background:var(--color-red-soft);}
  @container duet (width < 700px) {
    header{gap:4px;display:grid;grid-template-columns:40px minmax(0,1fr) 40px;}
    header>span{grid-column:1/-1;font-size:12px;margin-bottom:7px;}
    .match {grid-template-columns:minmax(0,1fr) 54px minmax(0,1fr);}
    .match a{align-self:start;}
    .line{grid-template-columns:minmax(0,1fr) min(26%,96px) minmax(0,1fr);}
    .description,.right .description{display:grid;gap:9px;}
    .visual {width:100%;}
    .name strong{font-size:16px;justify-content:start;overflow-wrap:anywhere;letter-spacing:-.02em;}
    .name span{font-size:13px;}
    dt{font-size:12px;}
    .line dd strong {font-size:13px;overflow-wrap:anywhere;}
    .reverse{align-self:start;margin-top:clamp(6px,9cqi,80px);}
  }
  @container duet (width < 360px) {
    .name :global(svg){display:none;}
    dt{font-size:11px;}
    .difference{font-size:12px;}
    .line{grid-template-columns:minmax(0,1fr) 72px minmax(0,1fr);}
    .line dd strong{font-size:12px;}
    .line{min-height:46px;}
  }
  @media(prefers-reduced-motion:no-preference) {
    .progress i{transition:scale .55s var(--ease-brand);}
    button,.name span,.name :global(svg){transition:background .28s,color .3s,translate .42s var(--ease-brand);}
    .reverse :global(svg){transition:rotate .45s var(--ease-brand);}
    .reverse:active :global(svg) {rotate:180deg;}
    .description,dd strong {animation:exchange .48s var(--ease-brand) both;}
    @keyframes exchange{from{opacity:.42;translate:0 4px;}}
  }
</style>
