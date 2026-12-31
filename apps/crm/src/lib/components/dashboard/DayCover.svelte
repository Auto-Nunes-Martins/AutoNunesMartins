<script lang="ts">
  import {Play, Pause, ArrowLeft, ArrowRight, ArrowUpRight, Maximize, Globe, SlidersHorizontal, CarFront} from 'lucide-svelte';
  import { PUBLIC_BACKEND_URL, PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { crmPath } from '$lib/paths';
  import { publicVehiclePhotoUrl } from '$lib/photos/publicVehiclePhoto';
  import { publicVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import { dashboardPhotoFraming } from '$lib/highlights/dashboardPhotoFraming';
  import { formatEUR,formatKm } from '$lib/utils/format';
  import BrandLogo from '../vehicle/BrandLogo.svelte';
  import VehiclePlate from '../vehicle/VehiclePlate.svelte';
  import type {ShowcaseControls} from './layouts';

  let {highlights,active,onPick,canManage,fuelLabels,playing,playingNow,onPlay,expand,explore}:ShowcaseControls=$props();
  const current=$derived(highlights[active]??highlights[0]!);
  const car=$derived(current.vehicle);
  const count=$derived(highlights.length);
  const order=(n:number)=>String(n).padStart(2,'0');
  let failures=$state<Record<string,boolean>>({});
  let pull=$state(0);
  let ignoreBefore=0;
  let start:{id:number;x:number;y:number}|undefined;
  const step=(by:number)=>onPick((active+by+count)%count);
  function down(e:PointerEvent & {currentTarget:HTMLAnchorElement}){
    if(!e.isPrimary||e.button!==0||count<2)return;
    ignoreBefore=0;
    start={id:e.pointerId,x:e.clientX,y:e.clientY};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function drag(e:PointerEvent) {
    if(!start||start.id!==e.pointerId)return;
    const dx=e.clientX-start.x;
    pull=Math.abs(dx)>Math.max(4,Math.abs(e.clientY-start.y))?Math.tanh(dx/127):0;
  }
  function release(){start=undefined;pull=0;}
  function up(e:PointerEvent) {
    if(!start||start.id!==e.pointerId)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    release();
    if(Math.hypot(dx,dy)>8)ignoreBefore=performance.now()+400;
    if(Math.abs(dx)>44&&Math.abs(dx)>Math.abs(dy)*1.25)step(dx<0?1:-1);
  }
  // An outgoing print crosses the top of the deck while its successor slides
  // into focus. The link, actions and keyboard focus never move with it.
  function print(node:HTMLDivElement,place:number){
    let motion:Animation|undefined;
    return {
      update(depth:number) {
        const previous=place;
        place=depth;
        motion?.cancel();
        if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
        if(!depth)motion=node.animate([
          {transform:'translateY(-13px) scale(.93)',opacity:.75,filter:'brightness(.67)'},
          {transform:'none',opacity:1,filter:'brightness(1)'}
        ],{duration:560,easing:'cubic-bezier(.16,.76,.24,1)'});
        else if(!previous){
          const side=depth===1&&count>2?1:-1;
          motion=node.animate([
            {transform:'none',opacity:1,zIndex:5},
            {transform:'translateX('+side*8+'%) rotate('+side*2+'deg)',opacity:0,zIndex:5,offset:.60},
            {opacity:0,zIndex:0,offset:.63},
            {opacity:depth>2?0:1}
          ],{duration:540,easing:'cubic-bezier(.26,.64,.26,1)'});
        }
      },
      destroy(){motion?.cancel()}
    };
  }
</script>

<div class="desk-cover">
  <header>
    <h2>Montra do site</h2>
    {#if count>1}
      <span class="position"><b>{order(active+1)}</b> / {order(count)}</span>
      <button class="play" type="button" aria-label={playing?'Pausar apresentação':'Reproduzir destaques'} onclick={onPlay}>
        {#if playing}<Pause size={15} fill="currentColor"/>{:else}<Play size={14} fill="currentColor"/>{/if}
      </button>
    {/if}
    <span class="spacer"></span>
    {#if canManage}<a class="config" href={crmPath('/site/destaques')} aria-label="Gerir destaques" title="Gerir destaques"><SlidersHorizontal size={17}/></a>{/if}
    {#if count>1}
      <button type="button" aria-label="Destaque anterior" onclick={()=>step(-1)}><ArrowLeft size={20} strokeWidth={1.7}/></button>
      <button type="button" aria-label="Destaque seguinte" onclick={()=>step(1)}><ArrowRight size={20} strokeWidth={1.7}/></button>
    {/if}
  </header>
  <div class="deck" class:solo={count===1} class:dragging={!!pull} style:--pull={pull}>
    {#each highlights as entry,i(entry.id)}
      {@const model=entry.vehicle}
      {@const source=model.photos[entry.photoIndex]}
      {@const depth=(count+i-active)%count}
      <div class="print" aria-hidden="true" use:print={depth} data-depth={depth}>
        <div class="negative">
          {#if source && !failures[entry.id]}
            <img src={publicVehiclePhotoUrl(PUBLIC_BACKEND_URL,source,1600)}
              srcset={[320,800,1600,2560].map(w=>publicVehiclePhotoUrl(PUBLIC_BACKEND_URL,source,w)+' '+w+'w').join(', ')}
              sizes="(max-width: 950px) 100vw, (min-width: 2400px) 1240px, 50vw"
              alt="" draggable="false" fetchpriority={i===active?'high':'low'}
              onerror={()=>failures[entry.id]=true}
              use:dashboardPhotoFraming={{framing:model.galleryFraming?.[entry.photoIndex]??undefined,active:depth<3}}/>
          {:else}<span class="missing"><CarFront size={42} strokeWidth={1.3}/>Fotografia indisponível</span>{/if}
        </div>
      </div>
    {/each}
    <a class="grip" href={crmPath('/viaturas/'+current.id)} aria-label={'Abrir ficha de '+car.brand+' '+car.model} draggable="false"
      onpointerdown={down} onpointermove={drag} onpointerup={up} onlostpointercapture={release} onpointercancel={release}
      onclick={(e)=>{if(e.detail && performance.now()<ignoreBefore)e.preventDefault()}}>
    </a>
    {#if current.licensePlate}<div class="plate"><VehiclePlate plate={current.licensePlate}/></div>{/if}
    {#if expand}<button type="button" class="screen" aria-label="Ver montra em ecrã inteiro" onclick={expand}><Maximize size={18}/></button>{/if}
    {#if playingNow}{#key current.id}<span class="timer"></span>{/key}{/if}
  </div>
  <div class="details" aria-live={playing?'off':'polite'} aria-atomic="true">
    {#key current.id}
      <div class="logo"><BrandLogo name={car.brand} size={44}/></div>
      <div class="ident">
        <h3 title={car.brand+' '+car.model}>{car.brand} <em>{car.model}</em></h3>
        <div class="specs">
          <span>{car.year}</span>
          {#if car.mileage!=null}<span>{formatKm(car.mileage)}</span>{/if}
          {#if car.fuel}<span>{fuelLabels[car.fuel]??car.fuel}</span>{/if}
          {#if car.availability==='RESERVED'}<span class="reserved">Reservada</span>{/if}
        </div>
      </div>
    {/key}
  </div>
  <footer>
    <strong>{#key current.id}{car.price?formatEUR(car.price).replace(/,00(?=\s)/,''):'Sob consulta'}{/key}</strong>
    {@render explore?.()}
    {#if car.slug}<a class="external" href={publicVehicleUrl(PUBLIC_WEBSITE_URL,car.slug)} target="_blank" rel="noopener noreferrer" aria-label="Ver ficha pública"><span>Ver no site</span><Globe size={17}/></a>{/if}
    <a class="open" href={crmPath('/viaturas/'+current.id)}>Ver ficha <ArrowUpRight size={16}/></a>
  </footer>
</div>

<style>
  .desk-cover {min-width:0;container:cover / inline-size;}
  header,footer,.details,.specs,.plate,button,a {display:flex;align-items:center;}
  a,button {border:0;box-shadow:none;background:none;color:var(--color-text);font:560 14px/1.26 var(--font-sans);justify-content:center;gap:7px;min-width:40px;min-height:44px;}
  header {gap:4px;padding-block:0 6px;}
  h2 {font:630 clamp(16px,3.8cqi,26px)/1.1 var(--font-sans);letter-spacing:-.043em;}
  .position {font:500 12px/1.1 var(--font-mono);color:var(--color-text-muted);margin-left:10px;}
  .position b {color:var(--color-text);font-weight:550;}
  .spacer{flex:1;}
  header button,.config,.screen {border-radius:50%;min-width:0;min-height:0;width:42px;height:42px;flex-shrink:0;}
  .config {color:var(--color-text-muted);margin-right:6px;}
  header .play {color:var(--color-text-muted);}
  header button:not(.play){background:var(--color-bg-1);}
  header :is(button,.config):is(:hover,:focus-visible) {background:var(--color-bg-2);color:var(--color-text);}
  .deck {isolation:isolate;position:relative;margin:clamp(18px,4cqi,34px) 0 0;aspect-ratio:1.55;border-radius:var(--radius-card);}
  .deck.solo {margin-top:4px;}
  .print {position:absolute;inset:0;z-index:0;isolation:isolate;border-radius:inherit;pointer-events:none;background:var(--color-bg-1);
    transform-origin:50% 30%;box-shadow:0 1px 3px #0001,0 0 0 1px var(--color-border);opacity:0;}
  .print[data-depth="0"]{opacity:1;z-index:3;box-shadow:0 10px 24px #0002,0 0 0 1px var(--color-border);}
  .print[data-depth="1"]{opacity:1;z-index:2;transform:translateY(-5.4%) scale(.94);filter:brightness(.65);}
  .print[data-depth="2"]{opacity:1;z-index:1;transform:translateY(-10%) scale(.88);filter:brightness(.36);}
  .negative{position:absolute;inset:0;overflow:hidden;border-radius:inherit;}
  .negative:global([data-dashboard-fit='safe'])::before{content:'';position:absolute;inset:-14px;background:var(--dashboard-backdrop) var(--dashboard-backdrop-position,center)/cover;filter:blur(19px) brightness(.66);}
  img{width:100%;height:100%;max-width:none;object-fit:contain;position:absolute;inset:0;}
  .print::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,#0404054a,transparent 30%,transparent 87%,#06060924);pointer-events:none;border-radius:inherit;}
  .missing{display:grid;place-content:center;justify-items:center;gap:12px;width:100%;height:100%;font-size:14px;color:var(--color-text-muted);}
  .grip{position:absolute;inset:0;z-index:6;border-radius:inherit;user-select:none;touch-action:pan-y pinch-zoom;}
  .grip:focus-visible {outline-offset:-3px;outline-color:white;}
  .plate {position:absolute;top:clamp(12px,3cqi,20px);left:clamp(12px,3cqi,20px);z-index:7;pointer-events:none;}
  .screen {position:absolute;right:13px;top:13px;z-index:7;color:white;background:#0b0b0f73;backdrop-filter:blur(12px);border:1px solid #fff3;}
  .screen:hover{background:#09090bc9;}
  .timer{position:absolute;inset:auto 0 0;background:#ff3a4a;z-index:8;height:3px;transform-origin:left;pointer-events:none;}
  .details{gap:16px;margin-top:clamp(15px,3.6cqi,28px);}
  .logo{flex:none;padding-right:16px;border-right:1px solid var(--dash-line);}
  .ident{flex:1;min-width:0;display:grid;gap:7px;}
  h3{display:block;color:var(--color-text);font:760 clamp(23px,5.55cqi,49px)/1.05 var(--font-sans);letter-spacing:-.045em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  em{color:var(--color-red-soft);font-style:normal;}
  .specs{color:var(--color-text-muted);font:510 clamp(12px,2.4cqi,16px)/1.32 var(--font-sans);gap:4px 11px;flex-wrap:wrap;}
  .specs span+span::before{content:'·';margin-right:11px;}
  .reserved{color:var(--color-warning);}
  footer{min-height:51px;gap:8px 18px;flex-wrap:wrap;border-bottom:1px solid var(--dash-line);padding:10px 0 14px;}
  footer strong{margin-right:auto;font:660 clamp(20px,4.4cqi,34px)/1.1 var(--font-sans);letter-spacing:-.035em;}
  .external{color:var(--color-text-muted);}
  .external:hover{color:var(--color-text);}
  .open{background:var(--color-bg-2);border-radius:var(--radius-btn);padding:0 16px;}
  .open:hover{background:var(--color-bg-3);}
  .open :global(svg){color:var(--color-red-soft);}
  @container cover (width < 460px) {
    .position,.external span{display:none;}
    header{gap:2px;}
    header button,.config{width:38px;height:40px;}
    .config{margin-right:0;}
    footer{column-gap:8px;padding:8px 0;}
    footer a{font-size:13px;gap:5px;}
    .open{padding:0 11px;}
    .plate{transform-origin:top left;scale:.85;}
    .details{gap:11px;}
    .logo{padding-right:10px;}
  }
  @container cover (width < 334px){
   .logo{display:none;}
   header h2{font-size:14px;letter-spacing:-.02em;}
   .config,header .play{width:34px;}
  }
  @media (prefers-reduced-motion:no-preference) {
    .deck:not(.dragging):is(:hover,:focus-within) .print[data-depth="1"]{transform:translateY(-6.3%) scale(.95);}
    .deck:not(.dragging):is(:hover,:focus-within) .print[data-depth="2"]{transform:translateY(-11.8%) scale(.89);}
    .print[data-depth="0"]{transform:translateX(calc(var(--pull)*4%)) rotate(calc(var(--pull)*1.75deg));}
    .deck:not(.dragging) .print {transition:transform .52s var(--ease-brand),filter .38s,opacity .45s;}
    button,a{transition:background .3s,color .3s,border-color .3s;}
    a :global(svg),button :global(svg){transition:translate .4s var(--ease-brand);}
    footer a:hover :global(svg){translate:2px -2px;}
    header button:last-child:hover :global(svg){translate:2px 0;}
    .ident,.logo {animation:label .45s var(--ease-brand);}
    .timer{animation:run 8s linear;}
    @keyframes run{from{scale:0 1}}
    @keyframes label{from{opacity:.42;translate:0 5px}}
  }
</style>
