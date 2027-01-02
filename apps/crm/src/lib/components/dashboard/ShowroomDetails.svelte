<script lang="ts">
  import { tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, CarFront, RotateCw, Globe } from 'lucide-svelte';
  import { PUBLIC_BACKEND_URL, PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publicVehiclePhotoUrl } from '$lib/photos/publicVehiclePhoto';
  import { publicVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import { crmPath } from '$lib/paths';
  import { formatEUR,formatKm } from '$lib/utils/format';
  import { dashboardPhotoFraming } from '$lib/highlights/dashboardPhotoFraming';
  import type { DashboardHighlight,StockAgedRow } from '$lib/server/dashboard';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import Amount from '../sale/SaleSummaryAmount.svelte';
  import type { LayoutId } from './layouts';

  let {current,items,ages,view,labels,onPick,onBack,open}:{
    current:DashboardHighlight;items:DashboardHighlight[];ages:StockAgedRow[];view:LayoutId;
    labels:Record<string,string>;onPick:(index:number)=>void;onBack:()=>void;open:boolean;
  }=$props();

  const car=$derived(current.vehicle);
  const position=$derived(items.findIndex(r=>r.id===current.id));
  const price=$derived(car.price==null?null:Number(car.price));
  const priced=$derived(items.flatMap(row=>row.vehicle.price!=null&&Number.isFinite(Number(row.vehicle.price))?[Number(row.vehicle.price)]:[]));
  const low=$derived(Math.min(...priced));
  const high=$derived(Math.max(...priced));
  const age=$derived(ages.find(row=>row.id===current.id)?.daysInStock);
  const money=(n:number)=>formatEUR(n).replace(/,00(?=\s)/,'');
  const media=(url:string,width:number)=>publicVehiclePhotoUrl(PUBLIC_BACKEND_URL,url,width);
  let rail=$state<HTMLDivElement>();
  let photo=$state<{id:string;index:number}>();
  const index=$derived(photo?.id===current.id && car.photos[photo.index]?photo.index:current.photoIndex);
  const requested=$derived(car.photos[index]);
  type Frame={src:string;path:string;vehicle:string;caption:string;framing:NonNullable<typeof car.galleryFraming>[number]|undefined;};
  let frame=$state<Frame>();
  let broken=$state('');
  let refresh=$state(0);
  let direction=$state(1);
  let dragging=$state(0);
  let reduce=$state(false);
  let start:{x:number;y:number;id:number}|undefined;
  const wait=$derived(!!requested&&frame?.path!==requested&&broken!==requested);
  const currentImage=$derived(frame?.vehicle===current.id?frame:undefined);
  $effect(()=>{
    const mq=matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>reduce=mq.matches;
    update();
    mq.addEventListener('change',update);
    return ()=>mq.removeEventListener('change',update);
  });
  // Keep the last complete exposure until the requested photo is decoded.
  // Ignoring stale promises prevents a slow photo from overtaking a swipe.
  $effect(()=>{
    if(!open || !requested)return;
    const url=requested;
    const incoming:Frame={
      src:media(url,innerWidth<=640 && devicePixelRatio<2?800:innerWidth>2080?2560:1600),
      path:url,vehicle:current.id,caption:car.brand+' '+car.model+' · fotografia '+(index+1),
      framing:car.galleryFraming?.[index]
    };
    refresh;
    broken='';
    let disposed=false;
    const img=new Image();
    img.src=incoming.src;
    void img.decode().then(()=>{
      if(!disposed)frame=incoming;
    }).catch(()=>{if(!disposed)broken=url;});
    return ()=>{disposed=true;};
  });
  $effect(()=>{
    const button=rail?.children[index] as HTMLElement|undefined;
    if(!rail||!button||!open)return;
    rail.scrollTo({left:button.offsetLeft+(button.offsetWidth-rail.clientWidth)*.5,behavior:reduce?'instant':'smooth'});
  });
  async function pick(i:number,focus=false){
    if(!car.photos.length)return;
    direction=i>=index?1:-1;
    photo={id:current.id,index:(i+car.photos.length)%car.photos.length};
    if(focus){
      await tick();
      rail?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true});
    }
  }
  function change(step:number){
    direction=step;
    photo=undefined;
    onPick((position+step+items.length)%items.length);
  }
  function arrow(e:KeyboardEvent){
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    const to=({ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:car.photos.length-1} as Record<string,number>)[e.key];
    if(to==null)return;
    e.preventDefault();
    void pick(to,true);
  }
  function begin(e:PointerEvent & {currentTarget:HTMLDivElement}){
    if(!e.isPrimary||e.button!==0||car.photos.length<2||(e.target as HTMLElement).closest('button'))return;
    start={x:e.clientX,y:e.clientY,id:e.pointerId};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function drag(e:PointerEvent){
    if(e.pointerId!==start?.id)return;
    const dx=e.clientX-start.x;
    dragging=reduce||Math.abs(dx)<Math.abs(e.clientY-start.y)?0:30*Math.tanh(dx/100);
  }
  function reset(){start=undefined;dragging=0;}
  function release(e:PointerEvent){
    if(e.pointerId!==start?.id)return;
    const dx=e.clientX-start.x;
    if(Math.abs(dx)>Math.max(44,Math.abs(e.clientY-start.y)*1.25))void pick(index+(dx<0?1:-1));
    reset();
  }
</script>

<div class="inside" data-design={view} class:backwards={direction<0}>
  <header>
    <button class="return" type="button" onclick={onBack}><ArrowLeft size={17}/>Montra</button>
    {#if items.length>1}
      <div class="select-car">
        <button type="button" aria-label="Viatura anterior" onclick={()=>change(-1)}><ChevronLeft size={19}/></button>
        <span>{position+1} / {items.length}</span>
        <button type="button" aria-label="Viatura seguinte" onclick={()=>change(1)}><ChevronRight size={19}/></button>
      </div>
    {/if}
  </header>
  <div class="photos">
    <div class="film" role="group" aria-label="Fotografias públicas" class:many={car.photos.length>1} class:busy={wait} class:dragging={!!dragging}
      onpointerdown={begin} onpointermove={drag} onpointerup={release} onpointercancel={reset} onlostpointercapture={reset}>
      <div class="exposure" style:--shift={dragging+'px'}>
        {#if currentImage&&requested&&broken!==requested}
          {#key currentImage.path}
            <img src={currentImage.src} alt={currentImage.caption} draggable="false"
              use:dashboardPhotoFraming={{framing:currentImage.framing??undefined,active:true}}
              in:fade={{duration:reduce?0:450}} out:fade={{duration:reduce?0:300}}/>
          {/key}
        {:else if !wait}
          <div class="error" role="status">
            <CarFront size={30}/> Fotografia indisponível
            {#if requested}<button type="button" onclick={()=>refresh++}><RotateCw size={15}/>Tentar novamente</button>{/if}
          </div>
        {/if}
      </div>
      {#if car.photos.length>1}
        <button class="prev" type="button" aria-label="Fotografia anterior" onclick={()=>pick(index-1)}><ArrowLeft size={21}/></button>
        <button class="next" type="button" aria-label="Fotografia seguinte" onclick={()=>pick(index+1)}><ArrowRight size={21}/></button>
        <span class="counter" aria-live="polite">{index+1} / {car.photos.length}</span>
      {/if}
    </div>
    {#if car.photos.length>1}
      <div class="thumbnails" role="group" aria-label="Escolher fotografia" bind:this={rail}>
        {#each car.photos as url,i (`${i}:${url}`)}
          <button type="button" aria-label={'Fotografia '+(i+1)} aria-pressed={i===index} tabindex={i===index?0:-1}
            onkeydown={arrow} onclick={()=>pick(i)}>
            <img src={media(url,320)} loading="lazy" decoding="async" alt="" onerror={e=>e.currentTarget.setAttribute('hidden','')}/>
            <span>{i+1}</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>
  <div class="about">
    <div class="vehicle" aria-live="polite" aria-atomic="true">
      {#key current.id}
        <div class="identity">
          <div class="meta">
            {#if current.licensePlate}<VehiclePlate plate={current.licensePlate}/>{/if}
            {#if car.availability==='RESERVED'}<span class="reserved">Reservada</span>{/if}
            {#if age!=null}<span>{age} {age===1?'dia':'dias'} em stock</span>{/if}
          </div>
          <h3>{car.brand} <em>{car.model.replace(/(\S) (\d)(?= |$)/g,'$1\u00a0$2')}</em></h3>
          <div class="attributes">
            <span>{car.year}</span>
            {#if car.mileage!=null}<span>{formatKm(car.mileage)}</span>{/if}
            {#if car.fuel}<span>{labels[car.fuel]??car.fuel}</span>{/if}
            {#if car.transmission}<span>{car.transmission==='AUTOMATIC'?'Automática':'Manual'}</span>{/if}
          </div>
        </div>
      {/key}
      <div class="asking">
        <strong><Amount value={price==null?'Sob consulta':money(price)} subtle/></strong>
        {#if price!=null && car.promotion?.referencePrice}
          <s>{money(Number(car.promotion.referencePrice))}</s>
        {/if}
      </div>
    </div>
    {#if price!=null && priced.length>=2 && high>low}
      <div class="placement">
        <span>Preços na montra</span>
        <div class="ruler" aria-hidden="true">
          {#each priced as amount}<i style:left={100*(amount-low)/(high-low)+'%'}></i>{/each}
          <b style:left={100*(price-low)/(high-low)+'%'}></b>
        </div>
        <div class="ends"><span>{money(low)}</span><span>{money(high)}</span></div>
      </div>
    {/if}
    <div class="actions">
      <a class="record" href={crmPath('/viaturas/'+current.id)}>Ver ficha <ArrowRight size={16}/></a>
      {#if car.slug}<a class="public" href={publicVehicleUrl(PUBLIC_WEBSITE_URL,car.slug)} target="_blank" rel="noopener noreferrer"><Globe size={16}/>Ver no site</a>{/if}
    </div>
  </div>
</div>

<style>
  .inside{
    --hot:var(--brand-bright);
    --muted:var(--night-muted);
    --space:clamp(20px,3cqi,64px);
    display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);
    grid-template-areas:'links links' 'film details';
    grid-template-rows:auto minmax(0,1fr);align-content:start;
    min-width:0;gap:14px var(--space);padding:16px var(--space) var(--space);
    color:var(--night-text);background:var(--night);
    font:510 14px/1.35 var(--font-sans);font-variant-numeric:tabular-nums;
    --color-text:#f9f9f9;--color-text-muted:#b1b1b4;--color-border:#ffffff25;
  }
  header,.select-car,.return,.meta,.attributes,.actions,.actions a,.asking,.ends,.error,button {display:flex;align-items:center;}
  header{grid-area:links;justify-content:space-between;font-size:13px;font-weight:600;gap:10px;}
  button,a {color:#eee;min-height:42px;padding:0;gap:9px;justify-content:center;box-shadow:none;border:0;background:none;font:inherit;}
  :is(a,button):focus-visible{outline:2px solid #fff;outline-offset:2px;}
  .select-car {font:500 12px var(--font-mono);gap:10px;}
  .select-car button{width:42px;border-radius:50%;}
  .return {border-radius:3px;padding:0 10px 0 6px;}
  .select-car button:hover,.return:hover {background:#ffffff11;color:white;}
  .photos{grid-area:film;min-width:0;display:grid;align-content:center;gap:9px;}
  .film {position:relative;isolation:isolate;overflow:clip;min-height:230px;aspect-ratio:1.55;max-height:min(65svh,770px);width:100%;background:#101012;}
  .film.many {touch-action:pan-y pinch-zoom;cursor:grab;}
  .film.dragging {cursor:grabbing;}
  .exposure,.exposure::before,.exposure img,.error {position:absolute;inset:0;}
  .exposure {translate:var(--shift) 0;user-select:none;}
  .exposure::before{content:'';background:var(--dashboard-backdrop) var(--dashboard-backdrop-position,center)/cover;filter:blur(22px) brightness(.42);scale:1.1;z-index:-1;}
  .exposure img{max-width:none;transform:none;pointer-events:none;height:100%;width:100%;object-fit:contain;inset:auto;}
  .error {color:var(--muted);gap:9px;flex-direction:column;justify-content:center;}
  .busy::after {content:'';position:absolute;inset:auto 0 0;height:2px;background:#fff9;transform-origin:left;}
  .prev,.next {position:absolute;top:50%;translate:0 -50%;width:46px;height:46px;background:#09090b99;backdrop-filter:blur(8px);border:1px solid #ffffff3d;border-radius:50%;}
  .prev{left:16px;}
  .next{right:16px;}
  .counter{position:absolute;inset:auto 16px 14px auto;padding:5px 9px;border-radius:2px;background:#070709ad;font:500 12px var(--font-mono);}
  .thumbnails{position:relative;display:flex;align-items:center;gap:8px;overflow-x:auto;min-width:0;scrollbar-width:thin;overscroll-behavior-x:contain;padding-bottom:5px;scroll-snap-type:x proximity;}
  .thumbnails button{position:relative;flex:0 0 clamp(58px,6.6cqi,112px);aspect-ratio:1.5;overflow:hidden;border-radius:2px;scroll-snap-align:center;background:#19191b;}
  .thumbnails button:focus-visible {outline-offset:-3px;}
  .thumbnails span {font:500 11px var(--font-mono);color:var(--muted);}
  .thumbnails img{position:absolute;inset:0;height:100%;width:100%;object-fit:cover;opacity:.65;background:#0a0a0b;}
  .thumbnails [aria-pressed=true] img,.thumbnails button:hover img{opacity:1;}
  .thumbnails button::after{content:'';position:absolute;inset:0;border-bottom:3px solid var(--hot);opacity:0;}
  .thumbnails [aria-pressed=true]::after{opacity:1;}
  .about{grid-area:details;align-self:center;display:grid;align-content:center;gap:clamp(22px,3.8cqi,72px);min-width:0;padding:16px 0;}
  h3{font:700 clamp(29px,3.7cqi,85px)/1.02 var(--font-sans);letter-spacing:-.05em;overflow-wrap:anywhere;text-wrap:balance;}
  em{color:var(--hot);font-style:normal;}
  .meta,.attributes{color:var(--muted);gap:8px 14px;flex-wrap:wrap;font-size:clamp(13px,1.1cqi,19px);}
  .meta:not(:empty){margin-bottom:20px;}
  .attributes{margin-top:14px;}
  .attributes span+span::before{content:'·';margin-right:14px;}
  .meta .reserved{color:var(--night-warning);}
  .asking {margin-top:clamp(18px,2.1cqi,42px);gap:12px;flex-wrap:wrap;}
  .asking strong{font:600 clamp(24px,2.6cqi,54px)/1.12 var(--font-sans);letter-spacing:-.038em;}
  s{color:var(--muted);font-size:clamp(13px,1.3cqi,24px);}
  .placement {color:var(--muted);font-size:clamp(12px,1cqi,16px);}
  .ruler{position:relative;height:2px;background:#ffffff32;margin:14px 5px;}
  .ruler i,.ruler b{position:absolute;top:50%;translate:-50% -50%;height:8px;width:2px;background:#c8c8cc;}
  .ruler b{height:13px;width:4px;background:var(--hot);box-shadow:0 0 0 3px #0a0a0c;}
  .ends{justify-content:space-between;gap:16px;}
  .actions {gap:14px clamp(16px,2.4cqi,45px);flex-wrap:wrap;}
  .record {background:var(--action);color:var(--action-ink);min-height:45px;padding:0 17px;border-radius:var(--radius-btn);font-weight:620;}
  .public{color:var(--night-muted);}
  .public:hover {color:#fff;}
  .record:hover{background:var(--action-hover);}
  .prev:hover,.next:hover {background:#0b0b0cdc;border-color:#ffffff96;}
  .inside[data-design=panorama] h3{font-weight:730;font-family:var(--font-sans);letter-spacing:-.02em;}
  @container showroom (width>=960px) { .inside[data-design=panorama]{padding-top:26px;} }
  @container showroom (width < 820px){
    .inside {grid-template-columns:minmax(0,1fr);grid-template-areas:'links' 'film' 'details';grid-template-rows:auto auto 1fr;align-self:stretch;gap:12px;--space:0px;padding-top:0;}
    header,.about{padding-inline:16px;}
    .film{aspect-ratio:1.6;min-height:195px;max-height:405px;}
    .about{gap:20px;padding-block:4px 18px;}
    .meta:not(:empty) {margin-bottom:12px;}
    .meta:empty{display:none;}
    .asking {margin-top:12px;}
    .thumbnails{padding:0 12px 4px;}
    .prev,.next{width:42px;height:42px;}
    .prev{left:10px;}
    .next{right:10px;}
    .actions{gap:10px 20px;font-size:13px;}
    .attributes {gap:6px 9px;margin-top:8px;}
    .attributes span+span::before{margin-right:9px;}
  }
  @container showroom (width>=500px) and (width<820px) {
    .about {grid-template-columns: minmax(0,1.25fr) minmax(0,1fr);align-items:center;column-gap:20px;row-gap:12px;padding:8px 18px 22px;}
    .vehicle {grid-row:span 2;}
    .asking {margin-top:9px;}
    .actions {flex-wrap:wrap;gap:8px 14px;}
    .actions a {min-height:42px;}
    .record {padding-inline:11px;}
    .placement{padding-top:2px;}
    .film{aspect-ratio:1.75;}
    .inside[data-design=pulso] .actions {font-size:12px;}
  }
  @container showroom (width>=820px) and (width<1010px){
    .about{gap:20px;}
    .inside{--space:20px;}
    .actions{font-size:13px;gap:14px;}
  }
  @media(prefers-reduced-motion:no-preference) {
    button,.actions a,.thumbnails img,.thumbnails button::after {transition:opacity .32s ease,background-color .27s,color .25s,border-color .3s,scale .33s var(--ease-brand);}
    button:active{scale:.95;}
    button :global(svg),a :global(svg) {transition:translate .42s var(--ease-brand);}
    .prev:hover :global(svg),.return:hover :global(svg){translate:-2px 0;}
    .next:hover :global(svg){translate:2px 0;}
    .record:hover :global(svg){translate:2px 0;}
    .ruler b{transition:left .58s cubic-bezier(.15,.83,.21,1);}
    .exposure{transition:translate .5s var(--ease-brand);}
    .dragging .exposure{transition:none;}
    .identity {animation:read-in .48s var(--ease-brand);}
    .backwards .identity {--from:-14px;}
    .busy::after {animation:wait 1.4s ease-in-out infinite alternate .18s backwards;}
    @keyframes read-in {from{translate:var(--from,14px) 0;opacity:.1;}}
    @keyframes wait {from{scale:0 1;opacity:0;}to{scale:1 1;opacity:.75;}}
  }
</style>
