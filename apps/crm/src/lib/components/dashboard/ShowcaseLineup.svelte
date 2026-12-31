<script lang="ts">
  import { ArrowUpRight, CarFront, Columns2, ChevronDown } from 'lucide-svelte';
  import CompareHighlights from './CompareHighlights.svelte';
  import { tick } from 'svelte';
  import { crmPath } from '$lib/paths';
  import { formatEUR,formatKm } from '$lib/utils/format';
  import type { DashboardHighlight } from '$lib/server/dashboard';

  let { highlights, active, images, failures, gallery, onPick, fuelLabels }: {
    highlights: DashboardHighlight[];
    active:number;
    images: Record<string,string>;
    failures: Record<string,boolean>;
    gallery:boolean;
    onPick:(i:number)=>void;
    fuelLabels:Record<string,string>
  }=$props();
  const id=$props.id();
  let list=$state<HTMLDivElement>()!;
  let compare=$state(false);
  let all=$state(false);
  let bodyHeight=$state<number>();
  let region: HTMLDivElement=$state()!;
  const price=(v:string|null)=>v==null?'Sob consulta':formatEUR(v).replace(/,00(?=\s)/,'');
  const behavior=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
  function reveal(index:number) {
    const b=list.children[index] as HTMLElement|undefined;
    if(!b) return;
    const left=b.offsetLeft,right=left+b.offsetWidth,top=b.offsetTop,bottom=top+b.offsetHeight;
    list.scrollTo({
      left:left<list.scrollLeft?left:Math.max(list.scrollLeft,right-list.clientWidth),
      top:top<list.scrollTop?top:Math.max(list.scrollTop,bottom-list.clientHeight),
      behavior:behavior()
    });
  }
  $effect(()=>{
    const index=active;
    if(gallery) return;
    const observer=new ResizeObserver(()=>reveal(index));
    observer.observe(list);
    return ()=>observer.disconnect();
  });
  let revealFrom: number | undefined;
  async function toggleCompare(trigger:HTMLButtonElement){
    compare=!compare;
    if(!compare){
      if(revealFrom!=null && trigger.getBoundingClientRect().top>=0)
        window.scrollTo({top:revealFrom,behavior:behavior()});
      revealFrom=undefined;
      return;
    }
    await tick();
    if(!compare||!trigger.isConnected)return;
    const rect=trigger.getBoundingClientRect();
    const bottom=window.innerHeight-(window.innerWidth<768?86:28);
    const top=(trigger.closest('.dashboard')?.clientWidth??0)>=960?114:26;
    const offset=Math.min(rect.top-top,rect.bottom+(bodyHeight??420)+18-bottom);
    if(offset>0){
      revealFrom=window.scrollY;
      window.scrollBy({top:offset,behavior:behavior()});
    }
  }
  async function toggleAll(){
    all=!all;
    if(all) {
      await tick();
      const cell=region?.querySelectorAll<HTMLTableCellElement>('thead th')[active];
      if(cell) region.scrollLeft=cell.offsetLeft-132;
    }
  }
  function browse(e:KeyboardEvent,i:number){
    if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
    const target=({ArrowRight:i+1,ArrowDown:i+1,ArrowLeft:i-1,ArrowUp:i-1,Home:0,End:highlights.length-1} as Record<string,number>)[e.key];
    if(target==null)return;
    e.preventDefault();
    const next=(target+highlights.length)%highlights.length;
    onPick(next);
    list.querySelectorAll('button')[next]?.focus({preventScroll:true});
  }
</script>

<section class="lineup" class:gallery aria-label="Destaques do site">
  {#if gallery}
    <header>
      <h3>{highlights.length} viaturas em destaque</h3>

      {#if compare && highlights.length>2}
        <button class="scope" onclick={toggleAll} aria-pressed={all} aria-controls={id}>{all?'Duas a duas':'Ver todas'}</button>
      {/if}
      <button class="compare" aria-expanded={compare} aria-controls={id} onclick={e=>toggleCompare(e.currentTarget)}>
        <Columns2 size={15} aria-hidden="true"/>Comparar<ChevronDown size={14} aria-hidden="true"/>
      </button>
    </header>
  {:else}
  <div class="rail" role="group" aria-label="Escolher viatura" bind:this={list}>
    {#each highlights as entry,i(entry.id)}
      {@const car=entry.vehicle}
      <button aria-pressed={i===active} aria-label={'Mostrar '+car.brand+' '+car.model} title={car.brand+' '+car.model}
        tabindex={i===active?0:-1} onclick={()=>onPick(i)} onkeydown={e=>browse(e,i)}>
        <span class="rank">{String(i+1).padStart(2,'0')}</span>
        <span class="thumbnail" style:--asset={failures[entry.id]?undefined:images[entry.id]}>
          {#if failures[entry.id] || !images[entry.id]}<CarFront size={20} aria-hidden="true"/>{/if}
        </span>
        <span class="info"><strong>{car.brand} <em>{car.model}</em></strong>
          <small>{car.year} · {price(car.price)}</small>
        </span>
      </button>
    {/each}
  </div>
  {/if}
</section>
{#if gallery}
  <div class="fold" class:expanded={compare} {id} inert={!compare}
    style:height={compare?(bodyHeight===undefined?'auto':bodyHeight+'px'):'0px'}>
    <div role="region" aria-label="Comparação de destaques" bind:offsetHeight={bodyHeight}>
      {#if all && highlights.length>2}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="comparison" bind:this={region} tabindex="0">
        <table>
          <thead>
            <tr>
              <td>Viatura</td>
              {#each highlights as {vehicle:car,id},i (id)}
              <th scope="col" class:chosen={i===active}>
                <a href={crmPath('/viaturas/'+id)}>{car.brand} {car.model}<ArrowUpRight size={15}/></a>
              </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            <tr><th scope="row">PVP</th>{#each highlights as {vehicle:car},i}<td class:chosen={i===active}>{price(car.price)}</td>{/each}</tr>
            <tr><th scope="row">Ano</th>{#each highlights as {vehicle:car},i}<td class:chosen={i===active}>{car.year}</td>{/each}</tr>
            <tr><th scope="row">Quilómetros</th>{#each highlights as {vehicle:car},i}<td class:chosen={i===active}>{car.mileage!=null?formatKm(car.mileage):'—'}</td>{/each}</tr>
            <tr><th scope="row">Combustível</th>{#each highlights as {vehicle:car},i}<td class:chosen={i===active}>{fuelLabels[car.fuel]??(car.fuel||'—')}</td>{/each}</tr>
          </tbody>
        </table>
      </div>
      {:else}
        <CompareHighlights {active} {onPick} {highlights} {fuelLabels}/>
      {/if}
    </div>
  </div>
{/if}

<style>
  .lineup {min-width:0;background:var(--color-bg-1);display:flex;flex-direction:column;container: lineup / inline-size;}
  .gallery {padding:0;background:none;}
  header,.compare,h3,.rail button,.thumbnail,.comparison a {display:flex;align-items:center;}
  header {gap:6px;flex-wrap:wrap;justify-content:space-between;border-block:1px solid var(--dash-line);padding:5px 0;}
  h3 {font:560 14px/1.3 var(--font-sans);letter-spacing:-.03em;gap:8px;}
  button {box-shadow:none;background:none;border:0;border-radius:0;text-align:left;}
  button:focus-visible, .comparison:focus-visible {outline:2px solid var(--color-text);outline-offset:-3px;}
  .scope {margin-left:auto;justify-self:end;min-height:42px;padding:0 12px;color:var(--color-text-muted);font:500 13px/1.25 var(--font-sans);border-right:1px solid var(--dash-line);}
  .scope:is(:hover,:focus-visible){color:var(--color-text);}
  header:has(.scope) h3 {margin-right:auto;}
  @container lineup (width < 490px){header:has(.scope) h3{display:none;} .scope{margin-left:0;}}
  .compare {gap:7px;min-height:42px;font:500 13px/1.2 var(--font-sans);color:var(--color-text-muted);}
  .compare:is(:focus-visible,:hover,[aria-expanded=true]) {color:var(--color-text);}
  .compare[aria-expanded=true] :global(svg:last-child) {rotate:180deg}
  .rail {position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(min(240px,82%),1fr);overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;scrollbar-width:thin;}
  .rail button {gap:clamp(12px,1.3cqi,26px);padding:clamp(14px,1.5cqi,24px) clamp(12px,1.65cqi,28px);position:relative;scroll-snap-align:start;min-width:0;color:var(--color-text-muted);}
  .lineup:not(.gallery) .rail button + button {border-left:1px solid var(--dash-line);}
  .rank {font:500 12px/1 var(--font-mono);}
  .thumbnail {width:clamp(74px,7cqi,112px);aspect-ratio:1.55;border-radius:3px;flex-shrink:0;justify-content:center;position:relative;isolation:isolate;overflow:hidden;background:var(--color-bg-2);}
  .thumbnail::before {content:'';position:absolute;inset:0;background:var(--asset) center/cover;z-index:-1;opacity:.72;}
  .info {display:grid;gap:6px;min-width:0}
  .info strong,.info small {text-overflow:ellipsis;overflow:hidden;white-space:nowrap;}
  .info strong {font:600 clamp(14px,1.12cqi,19px)/1.25 var(--font-sans);letter-spacing:-.026em}
  em {font-style:normal;}
  .info small {color:var(--color-text-muted);font:440 clamp(12px,.9cqi,14px)/1.35 var(--font-sans);}
  .rail button::after {content:'';position:absolute;inset:auto 0 0;background:var(--color-red-soft);height:2px;scale:0 1;transform-origin:left;}
  .rail button:is(:hover,:focus-visible,[aria-pressed=true]) {color:var(--color-text);background:color-mix(in srgb,var(--color-text) 4%,transparent);}
  .rail button[aria-pressed=true]::after {scale:1;}
  .rail button:is(:hover,:focus-visible,[aria-pressed=true]) .thumbnail::before {opacity:1;}
  .rail button[aria-pressed=true] .rank {color:var(--color-red-soft);}
  @container lineup (width < 440px) {
    .rank {display:none;}
    .rail {grid-auto-columns:minmax(min(270px,90%),1fr);}
    .info strong {font-size:14px;}
  }
  @container lineup (width < 340px) {
    .rank {display:none;}
    .rail button {padding:11px 6px;gap:9px}
    h3 {font-size:12px;}
    .compare {gap:4px;font-size:12px}
  }
  .fold {grid-column:1/-1;min-width:0;overflow:clip;visibility:hidden;opacity:0;background:var(--color-bg-1);}
  .fold.expanded {visibility:visible;opacity:1;}
  .fold>div {min-height:0;overflow:hidden;}
  .comparison {overflow:auto;scroll-snap-type:x proximity;position:relative;border-top:1px solid var(--dash-line);font-variant-numeric:tabular-nums;}
  table {border-spacing:0;border-collapse:separate;width:100%;text-align:left;font:500 13px/1.3 var(--font-sans);}
  th,td {padding:12px clamp(15px,1.7cqi,30px);vertical-align:middle;min-width:166px;max-width:290px;scroll-snap-align:start;scroll-margin-left:130px;}
  .comparison a {font-weight:620;gap:6px;overflow-wrap:anywhere;justify-content:space-between;min-height:28px;}
  .comparison a:hover {color:var(--color-red-soft);}
  .comparison a :global(svg){flex:none;}
  tr>:first-child {font-weight:500;min-width:115px;width:132px;color:var(--color-text-muted);position:sticky;left:0;z-index:1;background:var(--color-bg-1);}
  tbody tr>* {border-top:1px solid var(--dash-line);}
  .chosen {background:color-mix(in srgb,var(--color-text) 5%,transparent);}
  @media(prefers-reduced-motion:no-preference) {
    .rail button,.thumbnail::before,.compare,.comparison a,.chosen {transition:background-color .3s,color .3s,opacity .38s;}
    .rail button::after,.compare :global(svg) {transition:scale 440ms var(--ease-brand),rotate 350ms var(--ease-brand);}
    .fold {transition:height .44s var(--ease-brand),opacity .24s,visibility 0s .44s;}
    .fold.expanded {transition:height .46s var(--ease-brand),opacity .34s,visibility 0s}
  }
</style>
