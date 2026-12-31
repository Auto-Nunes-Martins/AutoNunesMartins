<script lang="ts">
  import { tick } from 'svelte';
  import { ArrowUpRight, ArrowLeft, ArrowRight, Maximize, Play, Pause, CarFront, SlidersHorizontal, MoveDiagonal2 } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { PUBLIC_BACKEND_URL, PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publicVehiclePhotoUrl } from '$lib/photos/publicVehiclePhoto';
  import { publicVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import { dashboardPhotoFraming } from '$lib/highlights/dashboardPhotoFraming';
  import { formatEUR,formatKm } from '$lib/utils/format';
  import type { ShowcaseControls } from './layouts';
  import VehiclePlate from '../vehicle/VehiclePlate.svelte';

  let {highlights,active,onPick,canManage,fuelLabels,playing,playingNow,onPlay,expand,explore}:ShowcaseControls=$props();

  let list:HTMLDivElement;
  let failures=$state<Record<string,boolean>>({});
  const current=$derived(highlights[active] ?? highlights[0]!);
  const car=$derived(current.vehicle);
  const count=$derived(highlights.length);
  const price=(v:string|null)=>v==null?'Sob consulta':formatEUR(v).replace(/,00(?=\s)/,'');
  const number=(i:number)=>String(i+1).padStart(2,'0');
  const shift=(i:number)=>onPick((count+i)%count);

  // The aperture grows around a constant-size photograph. Confining scroll to
  // this rail leaves the surrounding page and the row of actions stationary.
  $effect(()=>{
    const index=active;
    let lastTarget=-1;
    const reveal=()=>{
      const el=list.children[index] as HTMLElement|undefined;
      if(!el)return;
      const extent=el.querySelector<HTMLElement>('.picture')?.offsetWidth??el.offsetWidth;
      const target = Math.round(el.offsetLeft+extent/2-list.clientWidth/2);
      if(lastTarget===target)return;
      lastTarget=target;
      list.scrollTo({left:target,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
    };
    const observer=new ResizeObserver(reveal);
    observer.observe(list);
    list.addEventListener('transitionend',reveal);
    return ()=>{observer.disconnect();list.removeEventListener('transitionend',reveal)};
  });

  async function key(e:KeyboardEvent,i:number){
    if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
    const n=({ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:count-1} as Record<string,number>)[e.key];
    if(n===undefined)return;
    e.preventDefault();
    shift(n);
    await tick();
    list.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({preventScroll:true});
  }
  let drag:{id:number;x:number;y:number}|null=null;
  let dx=$state(0);
  let ignoreClick=0;
  function down(e:PointerEvent & {currentTarget:HTMLButtonElement}){
    if(!e.isPrimary||e.button!==0||count<2)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    ignoreClick=0;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e:PointerEvent){
    if(!drag||e.pointerId!==drag.id)return;
    dx=Math.abs(e.clientX-drag.x)>Math.abs(e.clientY-drag.y)?Math.tanh((e.clientX-drag.x)/110)*37:0;
  }
  function reset(){drag=null;dx=0;}
  function up(e:PointerEvent){
    if(!drag||e.pointerId!==drag.id)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    reset();
    if(Math.hypot(x,y)>8)ignoreClick=performance.now()+400;
    if(Math.abs(x)>46&&Math.abs(x)>Math.abs(y)*1.25)shift(active+(x<0?1:-1));
  }
</script>

<div class="wall">
  <div class="topline">
    <strong>Montra do site</strong>
    <div class="counter">{number(active)} <span>/ {number(count-1)}</span></div>
    {#if count>1}
      <button class="play" type="button" aria-label={playing?'Pausar apresentação':'Reproduzir destaques'} onclick={onPlay}>
        {#if playing}<Pause size={15} fill="currentColor"/>{:else}<Play size={14} fill="currentColor"/>{/if}
      </button>
    {/if}
    <span class="spacer"></span>
    {#if canManage}<a class="admin" href={crmPath('/site/destaques')} aria-label="Gerir destaques"><SlidersHorizontal size={17}/><span>Gerir destaques</span></a>{/if}
    {#if count>1}
      <button type="button" aria-label="Destaque anterior" onclick={()=>shift(active-1)}><ArrowLeft size={22} strokeWidth={1.6}/></button>
      <button type="button" aria-label="Destaque seguinte" onclick={()=>shift(active+1)}><ArrowRight size={22} strokeWidth={1.6}/></button>
    {/if}
  </div>
  <div class="accordion" class:solo={count===1} style:--others={Math.min(count-1,4)} bind:this={list} role="group" aria-label="Escolher viatura">
    {#each highlights as entry,i(entry.id)}
      {@const model=entry.vehicle}
      {@const source=model.photos[entry.photoIndex]}
      {@const photo=model.galleryFraming?.[entry.photoIndex]??undefined}
      <article class:current={i===active} class:dragging={i===active&&!!dx} style:--drag={i===active?dx+'px':'0px'}>
        <button type="button" class="window" aria-pressed={i===active} tabindex={i===active?0:-1}
          aria-label={(i===active && expand?'Ampliar ':'Mostrar ')+model.brand+' '+model.model} onkeydown={e=>key(e,i)}
          onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={reset} onlostpointercapture={reset}
          onclick={(e)=>{if(!e.detail||performance.now()>=ignoreClick){if(i===active && expand)expand();else onPick(i)}}}>
          <span class="picture">
            {#if source && !failures[entry.id]}
              <img src={publicVehiclePhotoUrl(PUBLIC_BACKEND_URL,source,1600)}
                srcset={[320,800,1600,2560].map(w=>publicVehiclePhotoUrl(PUBLIC_BACKEND_URL,source,w)+' '+w+'w').join(', ')}
                sizes="(max-width: 950px) 100vw, (min-width: 2000px) 1250px, 60vw"
                alt="" draggable="false" fetchpriority={i===active?'high':'low'}
                onerror={()=>failures[entry.id]=true}
                use:dashboardPhotoFraming={{framing:photo,active:true}}/>
            {:else}<span class="missing"><CarFront size={42} strokeWidth={1.35}/>{#if i===active}Fotografia indisponível{/if}</span>{/if}
          </span>
          <span class="veil"></span>
          <span class="serial">{number(i)}</span>
          <span class="caption"><strong>{model.brand}</strong><span>{model.model}</span></span>
          <span class="peek"><MoveDiagonal2 size={21} strokeWidth={1.5}/></span>
        </button>
        {#if i===active}
          {#if expand}<button type="button" class="screen" aria-label="Ver montra em ecrã inteiro" onclick={expand}><Maximize size={18}/></button>{/if}
          {#if playingNow}<span class="time"></span>{/if}
        {/if}
      </article>
    {/each}
  </div>
  <div class="catalogue">
    <div class="identity" aria-live={playing?'off':'polite'}>
      {#key current.id}
        <h2>{car.brand} <em>{car.model}</em></h2>
        <div class="specs">
          {#if current.licensePlate}<VehiclePlate plate={current.licensePlate}/>{/if}
          <span>{car.year}</span>
          {#if car.mileage!=null}<span>{formatKm(car.mileage)}</span>{/if}
          {#if car.fuel}<span>{fuelLabels[car.fuel]??car.fuel}</span>{/if}
          {#if car.availability==='RESERVED'}<span class="reserved">Reservada</span>{/if}
        </div>
      {/key}
    </div>
    <div class="links">
      <strong>{#key current.id}<b>{price(car.price)}</b>{/key}</strong>
      {@render explore?.()}
      {#if car.slug}<a class="site" href={publicVehicleUrl(PUBLIC_WEBSITE_URL,car.slug)} target="_blank" rel="noopener noreferrer" aria-label="Ver ficha pública">Ver no site <ArrowUpRight size={16}/></a>{/if}
      <a class="primary" href={crmPath('/viaturas/'+current.id)}>Ver ficha <ArrowUpRight size={17}/></a>
    </div>
  </div>
</div>

<style>
  .wall{container:wall / inline-size;min-width:0;}
  .topline,.admin,.counter,.links,a,button,.specs,.catalogue{display:flex;align-items:center;}
  a,button{box-shadow:none;background:none;border:none;color:inherit;gap:8px;justify-content:center;min-height:44px;min-width:44px;font:580 14px/1.3 var(--font-sans);cursor:pointer;}
  .topline {gap:6px;min-height:54px;border-block-start:1px solid var(--color-border-strong);padding-block:8px 12px;}
  .topline strong {font:620 clamp(15px,1.42cqi,23px)/1.2 var(--font-sans);letter-spacing:-.03em;}
  .topline .counter{gap:7px;margin-left:12px;font:500 13px/1.4 var(--font-mono);}
  .counter span,.topline .admin {color:var(--color-text-muted);}
  .topline .admin {margin-right:15px;}
  .topline button,.screen,.peek{border-radius:50%;border:1px solid var(--dash-line);}
  .topline .play {border:0;}
  .spacer {flex:1}
  .accordion {
    --gap:clamp(6px,.8cqi,16px);
    --panel:min(19cqi,calc(46cqi / max(1,var(--others))));
    --open:calc(100cqi - var(--others) * (var(--panel) + var(--gap)));
    width:100%;display:flex;gap:var(--gap);position:relative;
    height:clamp(272px,calc(var(--open) * .64),650px);
    overflow-x:auto;overflow-y:hidden;scrollbar-width:none;overscroll-behavior-x:contain;
  }
  article {flex:0 0 var(--panel);position:relative;min-width:0;isolation:isolate;overflow:clip;border-radius:4px;}
  article.current {flex-basis:var(--open);}
  .window {position:absolute;inset:0;isolation:isolate;background:#19191c;display:block;width:100%;height:100%;padding:0;text-align:left;overflow:hidden;touch-action:pan-y pinch-zoom;user-select:none;color:white;}
  .picture,.picture::before,img,.veil{position:absolute;}
  .picture{inset:0 auto 0 50%;width:var(--open);translate:-50% 0;pointer-events:none;overflow:hidden;}
  .picture:global([data-dashboard-fit='safe'])::before{content:'';inset:-14px;background:var(--dashboard-backdrop) var(--dashboard-backdrop-position,center)/cover;filter:blur(19px) brightness(.66);}
  img{width:100%;height:100%;max-width:none;object-fit:cover;translate:var(--drag) 0}
  .missing {position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:12px;}
  .veil {inset:0;background:linear-gradient(180deg,#09090ba1,transparent 30%,transparent 50%,#060609eb 100%),linear-gradient(135deg,#100d0d44,#08091122);}
  .current .veil {opacity:.17;}
  .current .serial {color:white;}
  .current .serial::after {content:""; display:block;margin-top:8px;width:100%;height:2px;background:#ff3545;transform:skewX(-20deg);}
  .window:not([aria-pressed=true]) .picture{filter:saturate(.6);}
  .window:hover .picture,.window:focus-visible .picture{filter:none;}
  .serial {position:absolute;left:16px;top:17px;font:490 13px/1 var(--font-mono);text-shadow:0 1px 5px #000;}
  .caption {position:absolute;inset:auto 16px 21px;display:grid;grid-template-columns:minmax(0,1fr);gap:3px;letter-spacing:-.025em;}
  .caption strong {font:680 clamp(19px,1.84cqi,32px)/1.15 var(--font-display);max-width:100%;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;}
  .caption span {font:470 clamp(13px,1.1cqi,20px)/1.3 var(--font-display);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85;}
  .current .caption, .current .peek{opacity:0;translate:0 8px;pointer-events:none;}
  .peek {position:absolute;top:12px;right:12px;display:grid;place-items:center;width:34px;height:34px;opacity:0;translate:-5px 5px;}
  .screen {position:absolute;top:12px;right:12px;color:#fff;backdrop-filter:blur(9px);background:#09090b99;border:1px solid #fff3;}
  .time{position:absolute;inset:auto 0 0;pointer-events:none;height:3px;background:var(--gallery-ink);transform-origin:left;}
  .catalogue {justify-content:space-between;gap:18px 34px;flex-wrap:wrap;padding:clamp(20px,2.1cqi,36px) 0;}
  .identity {flex:1 1 36%;min-width:min(100%,290px);}
  h2{font:720 clamp(30px,3.7cqi,72px)/1.1 var(--font-display);letter-spacing:-.055em;overflow-wrap:anywhere;display:-webkit-box;line-clamp:2;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
  em{font-weight:660;font-style:normal;color:var(--gallery-ink);}
  .specs {margin-top:12px;gap:8px 14px;flex-wrap:wrap;color:var(--color-text-muted);font:500 14px/1.3 var(--font-sans);}
  .specs span+span::before{content:'·';margin-right:14px;}
  .specs .reserved {color:var(--color-warning);}
  .links {gap:clamp(18px,2cqi,36px);flex-wrap:wrap;}
  .links strong {font:640 clamp(22px,2.1cqi,38px)/1.25 var(--font-display);letter-spacing:-.035em;}
  .links b {display:block;font-weight:inherit;}
  .primary {background:var(--color-red);color:white;border-radius:var(--radius-btn);padding-inline:20px;min-height:48px;}
  .window:focus-visible {outline:3px solid var(--gallery-ink);outline-offset:-3px;}
  .screen:focus-visible {outline:2px solid white;outline-offset:1px;}
  @media (hover:hover){
    .topline button:hover {color:var(--color-text);background:var(--color-bg-2);border-color:var(--color-border-strong);}
    .primary:hover{background:color-mix(in srgb,var(--color-red) 88%,white);}
    .screen:hover{color:#111;background:#fff;}
    a:hover:not(.primary){color:var(--gallery-ink);}
    article:not(.current) .window:is(:hover,:focus-visible) .veil{opacity:.62;}
    article:not(.current) .window:is(:hover,:focus-visible) .peek{opacity:1;translate:0 0;}
  }
  @container wall (width < 790px){
    .accordion {--panel:min(14cqi,calc(30cqi / max(1,var(--others))));height:calc(var(--open) * .68);}
    .caption{inset:auto auto 15px 50%;translate:-50% 0;writing-mode:vertical-rl;rotate:180deg;}
    .caption span,.peek{display:none;}
    .current .caption{translate:-50% 0;}
    .serial {left:50%;translate:-50% 0;}
    .current .serial{left:16px;translate:0 0;}
    .links {width:100%;justify-content:flex-end;gap:16px;}
    .links strong{margin-right:auto;}
  }
  @container wall (width<520px) {
    .accordion {--panel:44px;--gap:5px;--open:calc(100cqi - min(2,var(--others)) * 49px);height:clamp(176px,calc(var(--open)*.81),340px);}
    .topline {gap:2px;padding-block:4px;}
    .topline .counter{margin-left:4px;font-size:11px;gap:3px;}
    .topline .admin {margin-right:0;}
    .admin span {display:none;}
    .topline button {border:none;}
    .caption strong{font-size:15px;}
    .screen{top:6px;right:6px;min-width:40px;min-height:40px;}
    .specs{font-size:12px;gap:6px 10px;}
    .specs span+span::before{margin-right:10px;}
    .links{gap:5px 14px;}
    .links strong {font-size:20px;}
    .links a {font-size:13px;}
    .primary{padding-inline:13px;min-height:44px;gap:4px;}
  }
  @container wall (width<360px) {
    .topline .counter{display:none;}
    .links strong {flex:1 0 100%;}
    .links{justify-content:space-between;}
  }
  @media (prefers-reduced-motion:no-preference) {
    article {transition:flex-basis .74s cubic-bezier(.22,.74,.15,1);}
    .veil,.peek,.caption,.serial {transition:opacity .42s,translate .52s var(--ease-brand),left .46s var(--ease-brand);}
    article:not(.current) .caption {transition-delay:.16s;}
    article:not(.dragging) img {transition:translate .5s var(--ease-brand);}
    .time{animation:wait 8s linear both;}
    .identity h2,.links b,.specs,.screen {animation:show .55s var(--ease-brand) both;}
    .specs {animation-delay:.045s;}
    a,button:not(.window){transition:background .34s,color .3s,border-color .3s;}
    a :global(svg){transition:translate .38s var(--ease-brand);}
    a:hover :global(svg){translate:2px -2px;}
    @keyframes wait{from{scale:0 1;}}
    @keyframes show{from{opacity:0;translate:0 6px}}
  }

  @container wall (width < 345px){
    .specs {column-gap:13px;font-size:12px;}
    .specs span+span::before {display:none;}
    .specs span{white-space:nowrap;}
  }
</style>
