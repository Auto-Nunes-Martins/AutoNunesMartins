<script lang="ts">
  import { tick } from 'svelte';
  import ShowroomDetails from './ShowroomDetails.svelte';
  import { GalleryHorizontalEnd } from 'lucide-svelte';
  import SpeedLines from './SpeedLines.svelte';
  import GalleryWall from './GalleryWall.svelte';
  import DayCover from './DayCover.svelte';
  import ShowcaseLineup from './ShowcaseLineup.svelte';
  import ShowroomLight from './ShowroomLight.svelte';
  import { crmPath } from '$lib/paths';
  import { descriptionPreviewNodes, type DescriptionPreviewNode } from '@anm/types/richDescription';
  import { PUBLIC_BACKEND_URL, PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publicVehiclePhotoUrl } from '$lib/photos/publicVehiclePhoto';
  import { publicVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import { framingStyle } from '@anm/types';
  import { dashboardPhotoFraming } from '$lib/highlights/dashboardPhotoFraming';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import {
    ArrowLeft,
    ArrowRight,
    ArrowUpRight,
    Globe,
    SlidersHorizontal,
    CarFront,
    Maximize,
    Minimize,
    Play,
    Pause,
  } from 'lucide-svelte';
  import type { DashboardHighlight,StockAgedRow } from '$lib/server/dashboard';
  import { formatEUR, formatKm } from '$lib/utils/format';
  import type { LayoutId } from './layouts';
  let {
    highlights,
    selectedId = $bindable(),
    unavailable = false,
    refreshing = false,
    onRefresh,
    ages = [],
    canManage = false,
    view = 'original',
  }: {
    highlights: DashboardHighlight[];
    selectedId?: string;
    unavailable?: boolean;
    refreshing?: boolean;
    onRefresh?: () => void;
    ages?: StockAgedRow[];
    canManage?: boolean;
    view?: LayoutId;
  } = $props();
  let backdrops = $state<Record<string, string>>({});
  const index = $derived(
    Math.max(
      0,
      highlights.findIndex((r) => r.id === selectedId),
    ),
  );
  const detailsId = $props.id();
  let exploring = $state(false);
  let visited = $state(false);
  let originY: number | undefined;
  async function exploreAlbum(next: boolean) {
    playing = false;
    if (next) visited = true;
    exploring = next;
    await tick();
    if(!room?.isConnected || exploring!==next)return;
    const target=room.querySelector<HTMLElement>(next?'.inspection .return':'.explore');
    target?.focus({preventScroll:true});
    const top=room.getBoundingClientRect().top;
    const inset=room.closest('.dashboard')?.querySelector('.intro.docked')?.clientHeight??0;
    const behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
    if(next){
      const offset=view==='panorama'&&room.clientWidth>=960?0:inset+12;
      if(top<offset||top>innerHeight*.47){
        originY=window.scrollY;
        window.scrollBy({top:top-offset,behavior});
      }
    }else{
      if(originY!=null && top>-innerHeight*.5)window.scrollTo({top:originY,behavior});
      originY=undefined;
    }
  }
  let playing = $state(false);
  let room: HTMLDivElement;
  let canExpand = $state(false);
  let expanded = $state(false);
  const AlternateShowcase=$derived(view==='galeria'?GalleryWall:view==='agenda'?DayCover:null);
  const lineup = $derived(!expanded && highlights.length > 1 && (view === 'galeria' || view === 'panorama'));
  function pickEntry(next: number) {
    playing = false;
    selectedId=highlights[next]?.id;
  }
  let restorePanel = false;
  async function toggleScreen() {
    try {
      if (document.fullscreenElement === room) await document.exitFullscreen();
      else {
        restorePanel=!!document.activeElement?.closest('.window');
        await room.requestFullscreen();
      }
    } catch {
      canExpand = !!document.fullscreenElement;
    }
  }
  let inView = $state(false);
  let visibleTab = $state(true);
  const playingNow = $derived(playing && inView && visibleTab && highlights.length > 1);
  $effect(() => {
    if (!playingNow || !current) return;
    const timer = window.setTimeout(() => move(1), 8000);
    return () => window.clearTimeout(timer);
  });
  // Only decorative layers follow the pointer. The public crop and the hit targets stay fixed.
  function stage(node: HTMLElement) {
    const observer = new IntersectionObserver(([entry]) => {
      inView = !!entry?.isIntersecting;
    });
    observer.observe(node);
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference) and (hover:hover)');
    const onVisibility = () => (visibleTab = !document.hidden);
    const stop = () => (playing = false);
    const controller = new AbortController();
    const options = { signal: controller.signal };
    canExpand = document.fullscreenEnabled && !!node.requestFullscreen;
    document.addEventListener(
      'fullscreenchange',
      () => {
        const wasExpanded = expanded;
        expanded = document.fullscreenElement === room;
        if (!expanded) stop();
        if (wasExpanded === expanded || !AlternateShowcase) return;
        // The deck and contact sheet give way to a shared fullscreen stage.
        // Return to the *current* vehicle after browsing with the keyboard.
        void tick().then(() => {
          if (!node.isConnected || (document.fullscreenElement && !expanded)) return;
          const control = !expanded && restorePanel ? '.current .window' : 'button.screen';
          node.querySelector<HTMLElement>(control)?.focus({ preventScroll: true });
        });
      },
      options,
    );
    document.addEventListener(
      'keydown',
      (event) => {
        if (exploring&&event.key==='Escape'&&!event.defaultPrevented&&node.parentElement?.contains(event.target as Node)){
          event.preventDefault();
          void exploreAlbum(false);
          return;
        }
        if (!expanded || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey)
          return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
          stop();
          move(event.key === 'ArrowRight' ? 1 : -1);
        }
      },
      options,
    );
    document.addEventListener('visibilitychange', onVisibility, options);
    node.addEventListener(
      'focusin',
      (e) => {
        if (e.target instanceof Element && !e.target.closest('.play,.screen')) stop();
      },
      options,
    );
    node.addEventListener(
      'pointerdown',
      (e) => {
        if (e.target instanceof Element && !e.target.closest('.play,.screen')) stop();
      },
      options,
    );
    let frame = 0;
    function set(x: number, y: number) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        node.style.setProperty('--shift-x', x + 'px');
        node.style.setProperty('--shift-y', y + 'px');
      });
    }
    node.addEventListener(
      'pointermove',
      (e) => {
        if (!motion.matches || e.pointerType !== 'mouse') return;
        const rect = node.getBoundingClientRect();
        set(
          ((e.clientX - rect.left) / rect.width - 0.5) * 46,
          ((e.clientY - rect.top) / rect.height - 0.5) * 24,
        );
      },
      options,
    );
    node.addEventListener('pointerleave', () => set(0, 0), options);
    return {
      destroy() {
        observer.disconnect();
        controller.abort();
        cancelAnimationFrame(frame);
      },
    };
  }
  $effect(() => {
    if (highlights.length < 2) playing = false;
  });
  let failedImages = $state<Record<string, boolean>>({});
  const current = $derived(highlights[index] ?? highlights[0]);
  const vehicle = $derived(current?.vehicle);

  const fuelLabels: Record<string, string> = {
    GASOLINE: 'Gasolina',
    DIESEL: 'Gasóleo',
    HYBRID: 'Híbrido',
    PLUGIN_HYBRID: 'Híbrido Plug-in',
    ELECTRIC: 'Elétrico',
    LPG: 'GPL',
  };
  $effect(() => {
    if(!current){exploring=false;selectedId=undefined;}
    else if(selectedId && selectedId!==current.id) selectedId=current.id;
  });
  function move(direction: number) {
    if (highlights.length) selectedId=highlights[(index + direction + highlights.length) % highlights.length]?.id;
  }
  let start: { id: number; x: number; y: number } | null = null;
  let pull = $state(0);
  let noClickBefore = 0;
  let strip = $state<HTMLDivElement>();
  $effect(() => {
    // Re-centre after switching away from the contact sheet or entering full screen.
    view;
    expanded;
    const button = strip?.children[index] as HTMLElement | undefined;
    if (
      strip &&
      button &&
      (strip.scrollWidth > strip.clientWidth || strip.scrollHeight > strip.clientHeight)
    )
      strip.scrollTo({
        left: button.offsetLeft + button.clientWidth / 2 - strip.clientWidth / 2,
        top: button.offsetTop + button.clientHeight / 2 - strip.clientHeight / 2,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
  });
  function startSwipe(e: PointerEvent & { currentTarget: HTMLAnchorElement }) {
    if (!e.isPrimary || e.button !== 0 || highlights.length < 2) return;
    noClickBefore = 0;
    start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function drag(e: PointerEvent) {
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    pull = Math.abs(dx) > Math.max(5, Math.abs(e.clientY - start.y) * 1.3) ? Math.tanh(dx / 84) : 0;
  }
  function resetSwipe() {
    start = null;
    pull = 0;
  }
  function endSwipe(e: PointerEvent) {
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    resetSwipe();
    if (Math.hypot(dx, dy) > 9) noClickBefore = performance.now() + 400;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) move(dx < 0 ? 1 : -1);
  }
  function chooseWithKeys(e: KeyboardEvent, from: number) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const count = highlights.length;
    switch (e.key) {
      case 'ArrowRight':
        pickEntry((from+1)%count);
        break;
      case 'ArrowLeft':
        pickEntry((from+count-1)%count);
        break;
      case 'Home':
        pickEntry(0);
        break;
      case 'End':
        pickEntry(count-1);
        break;
      default:
        return;
    }
    e.preventDefault();
    strip?.querySelectorAll('button')[index]?.focus({ preventScroll: true });
  }
</script>

{#snippet summary(nodes: DescriptionPreviewNode[])}
  {#each nodes as node}
    {#if typeof node === 'string'}{node}
    {:else if node.tag === 'br'}<br />
    {:else}<svelte:element this={node.tag}>{@render summary(node.children)}</svelte:element>{/if}
  {/each}
{/snippet}

{#snippet explore()}
  <button type="button" class="explore" aria-label="Explorar viatura" aria-controls={detailsId} aria-expanded={exploring} title="Explorar viatura" onclick={()=>exploreAlbum(true)}>
    <GalleryHorizontalEnd size={17} strokeWidth={1.7}/><span>Explorar</span>
  </button>
{/snippet}
<div class="showroom" data-design={view} class:lineup bind:this={room}>
  <div class="scene" class:exploring>
  <section
    class="hero-block" class:gallery-wall={AlternateShowcase && !expanded && !!vehicle}
    use:stage inert={exploring}
    class:without-highlight={!current}
    aria-label="Destaques da homepage"
    aria-roledescription={current ? 'carrossel' : undefined}
  >
    {#if AlternateShowcase && !expanded && vehicle}
      <AlternateShowcase {highlights} {fuelLabels} active={index} onPick={pickEntry} {canManage}
         {playing} {playingNow} {explore} onPlay={()=>playing=!playing} expand={canExpand?toggleScreen:undefined}/>
    {:else}
    {#if current && vehicle}
      {#each highlights as entry, slide (entry.id)}
        {#if backdrops[entry.id]}<div
            class="atmosphere"
            class:is-active={slide === index}
            style:background-image={backdrops[entry.id]}
          ></div>{/if}
      {/each}
      <div class="hero-photo" class:dragging={!!pull} style:--pull={pull}>
        {#each highlights as entry, slide (entry.id)}
          {@const image = entry.vehicle.photos[entry.photoIndex]}
          {@const framing = entry.vehicle.galleryFraming?.[entry.photoIndex] ?? undefined}
          {#if image}<img
              src={publicVehiclePhotoUrl(PUBLIC_BACKEND_URL, image, 1600)}
              srcset={[320, 800, 1600, 2560]
                .map(
                  (width) => `${publicVehiclePhotoUrl(PUBLIC_BACKEND_URL, image, width)} ${width}w`,
                )
                .join(', ')}
              sizes="(max-width: 950px) 100vw, (min-width: 2000px) 1230px, 66vw"
              alt={`${entry.vehicle.brand} ${entry.vehicle.model}`}
              class:is-active={slide === index}
              style={framingStyle(framing)}
              use:dashboardPhotoFraming={{ framing, active: slide === index }}
              aria-hidden={slide !== index}
              fetchpriority={slide === index ? 'high' : 'low'}
              onerror={() => (failedImages[entry.id] = true)}
              onload={(event) => {
                failedImages[entry.id] = false;
                if (event.currentTarget instanceof HTMLImageElement)
                  backdrops[entry.id] = 'url("' + event.currentTarget.currentSrc + '")';
              }}
            />{/if}
        {/each}
        {#if !vehicle.photos[current.photoIndex] || failedImages[current.id]}
          <div class="empty-photo">
            <CarFront size={42} strokeWidth={1.35} />Fotografia indisponível
          </div>
        {/if}
        <a
          class="photo-link"
          href={crmPath(`/viaturas/${current.id}`)}
          aria-label={`Abrir ficha de ${vehicle.brand} ${vehicle.model}`}
          onpointerdown={startSwipe}
          onpointermove={drag}
          onpointerup={endSwipe}
          onpointercancel={resetSwipe}
          onlostpointercapture={resetSwipe}
          ondragstart={(e) => e.preventDefault()}
          onclick={(e) => {
            if (e.detail && performance.now() < noClickBefore) e.preventDefault();
          }}
        ></a>
      </div>
    {/if}
    {#if view === 'original' || expanded || !current}
      <ShowroomLight active={inView && visibleTab} slide={current?.id ?? ''} />
    {/if}
    {#if view==='panorama' && !expanded && current}<SpeedLines slide={current.id}/>{/if}
    <div class="hero-copy" class:empty={!current}>
      <div class="eyebrow">
        {#if highlights.length > 1}
          <button
            type="button"
            class="play"
            aria-label={playing ? 'Pausar apresentação' : 'Reproduzir destaques'}
            title={playing ? 'Pausar apresentação' : 'Reproduzir destaques'}
            onclick={() => (playing = !playing)}
          >
            {#if playing}<Pause size={13} fill="currentColor" />{:else}<Play
                size={13}
                fill="currentColor"
              />{/if}
            {#if playingNow}
              {#key current?.id}
                <svg class="timer" viewBox="0 0 36 36" aria-hidden="true">
                  <circle cx="18" cy="18" r="16" pathLength="1" />
                </svg>
              {/key}
            {/if}
          </button>
        {/if}
        Montra do site {#if highlights.length > 1}<span>/</span><b
            >{String(index + 1).padStart(2, '0')} — {String(highlights.length).padStart(2, '0')}</b
          >{/if}
      </div>
      {#if current && vehicle}
        <!-- Reserve the tallest slide so navigation stays under the pointer. -->
        <div class="identities">
          {#each highlights as entry (entry.id)}
            {@const car = entry.vehicle}
            {@const preview = descriptionPreviewNodes(car.description)}
            <div
              class="identity"
              aria-hidden={entry.id !== current.id}
              inert={entry.id !== current.id}
            >
              <h2 title={car.brand + ' ' + car.model}>
                {car.brand}<br /><span>{car.model}</span>
              </h2>
              <div class="specs">
                <span>{car.year}</span>
                {#if car.mileage != null}<span>{formatKm(car.mileage)}</span>{/if}
                {#if car.fuel}<span>{fuelLabels[car.fuel] ?? car.fuel}</span>{/if}
                <strong
                  >{car.price
                    ? formatEUR(car.price).replace(/,00(?=\s)/, '')
                    : 'Sob consulta'}</strong
                >
                {#if car.availability === 'RESERVED'}<span class="reserved">Reservada</span>{/if}
              </div>
              <div class="description">
                {#if preview.length}
                  {@render summary(preview)}
                {:else}
                  Viatura em destaque na homepage.
                {/if}
              </div>
            </div>
          {/each}
        </div>
        <div class="links">
          <a class="primary" href={crmPath(`/viaturas/${current.id}`)}
            >Ver ficha <ArrowUpRight size={17} /></a
          >
          {#if !expanded}{@render explore()}{/if}
          {#if vehicle.slug}<a
              class="external"
              href={publicVehicleUrl(PUBLIC_WEBSITE_URL, vehicle.slug)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Ver ficha pública">Ver no site <Globe size={16}/></a
            >{/if}
          {#if canManage}<a
              class="manage"
              href={crmPath('/site/destaques')}
              aria-label="Gerir destaques"
              title="Gerir destaques"><SlidersHorizontal size={17} /></a
            >{/if}
        </div>
      {:else}
        {#if unavailable}
          <div class="identity" role="status">
            <h2>Montra <span>indisponível</span></h2>
            <p>Não foi possível consultar os destaques do site.</p>
          </div>
          <div class="links"><button class="explore" type="button" aria-busy={refreshing} onclick={onRefresh}>{refreshing?'A atualizar…':'Tentar novamente'}</button></div>
        {:else}
        <div class="identity">
          <h2>Sem <span>destaques</span></h2>
          <p>
            {canManage
              ? 'Escolha as viaturas que aparecem na página inicial do site.'
              : 'Ainda não há viaturas em destaque no site.'}
          </p>
        </div>
        {#if canManage}<div class="links">
            <a class="primary" href={crmPath('/site/destaques')}
              >Escolher destaques <ArrowRight size={16} /></a
            >
          </div>{/if}
        {/if}
      {/if}
    </div>
    {#if current}
      {#if current.licensePlate && !expanded && (view === 'cockpit' || view === 'pulso')}
        <div class="overprint" class:with-screen={canExpand}><VehiclePlate plate={current.licensePlate}/></div>
      {/if}
      {#if canExpand}
        {@const action = expanded ? 'Sair do ecrã inteiro' : 'Ver montra em ecrã inteiro'}
        <button
          type="button"
          class="screen"
          aria-label={action}
          title={action}
          onclick={toggleScreen}
        >
          {#if expanded}<Minimize size={19} aria-hidden="true" />{:else}<Maximize
              size={18}
              aria-hidden="true"
            />{/if}
        </button>
      {/if}
      <footer>
        {#if current.licensePlate && (expanded || (view!=='cockpit'&&view!=='pulso'))}<div class="plate">
            <VehiclePlate plate={current.licensePlate} />
          </div>{/if}
        {#if highlights.length > 1}
          <div class="carousel-controls">
            <button aria-label="Destaque anterior" onclick={() => move(-1)}
              ><ArrowLeft size={22} strokeWidth={1.6} /></button
            >
            {#if !lineup}<div bind:this={strip} class="previews">
              {#each highlights as entry, i (entry.id)}
                <button
                  class:chosen={index === i}
                  style:--thumbnail={failedImages[entry.id] ? undefined : backdrops[entry.id]}
                  aria-pressed={i === index}
                  aria-label={'Mostrar ' + entry.vehicle.brand + ' ' + entry.vehicle.model}
                  title={entry.vehicle.brand + ' ' + entry.vehicle.model}
                  onkeydown={(e) => chooseWithKeys(e, i)}
                  onclick={() => pickEntry(i)}
                ></button>
              {/each}
            </div>{/if}
            <button aria-label="Destaque seguinte" onclick={() => move(1)}
              ><ArrowRight size={22} strokeWidth={1.6} /></button
            >
          </div>
        {/if}
      </footer>
    {/if}
    <p class="sr-only" aria-live={playing ? 'off' : 'polite'} aria-atomic="true">
      {#if vehicle}Destaque {index + 1} de {highlights.length}: {vehicle.brand} {vehicle.model}{/if}
    </p>
    {/if}
  </section>
    <div class="inspection" id={detailsId} inert={!exploring}>
      <div>
        {#if visited && current}
          <ShowroomDetails {current} items={highlights} {ages} {view} labels={fuelLabels} onPick={pickEntry} onBack={()=>exploreAlbum(false)} open={exploring}/>
        {/if}
      </div>
    </div>
  </div>
  {#if lineup}
    <ShowcaseLineup {highlights} {fuelLabels} active={index} images={backdrops} failures={failedImages} gallery={view === 'galeria'} onPick={pickEntry}/>
  {/if}
</div>

<style>
  .showroom { min-width:0; }
  .overprint{position:absolute;z-index:1;right:var(--pad);top:var(--pad);pointer-events:none;transform-origin:top right;scale:.88;}
  .overprint.with-screen{right:calc(var(--pad) + 60px);}
  @container showroom (width < 490px){
    .overprint{scale:.8;}
    .overprint.with-screen{right:calc(var(--pad) + 50px);}
  }
  @container showroom (width < 353px){
    .overprint{scale:.75;top:calc(var(--pad) + 45px);right:auto;left:var(--pad);transform-origin:top left;}
  }
  .scene {
    container: showroom / inline-size;
    min-width: 0;
  }
  .showroom:fullscreen {
    background: #080809;
    overflow: auto;
    display: grid;
    align-items: center;
  }
  .showroom:fullscreen .hero-block {
    min-height: min(100dvh, 67cqi);
  }
  @container showroom (width>=940px) {
    .showroom:fullscreen .hero-photo {
      height: min(100%, 52cqi);
      right: 0;
      mask-image:
        linear-gradient(90deg, transparent 4%, black 42%),
        linear-gradient(0deg, transparent, black 9%, black 91%, transparent);
      mask-composite: intersect;
    }
    .showroom:fullscreen .hero-copy {
      width: 44%;
    }
    .showroom:fullscreen .hero-block::after {
      background:
        linear-gradient(90deg, #08080aeb 0%, #08080a85 32%, transparent 62%),
        linear-gradient(0deg, #070709bb, transparent 23%);
    }
  }
  .hero-block .screen {
    display: grid;
    place-items: center;
    position: absolute;
    top: 18px;
    right: 18px;
    border: 1px solid #ffffff36;
    border-radius: 50%;
    background: #09090b80;
    backdrop-filter: blur(10px);
    z-index: 2;
  }
  .screen:is(:hover, :focus-visible) {
    background: #101014ca;
    border-color: #fff8;
  }
  @media (prefers-reduced-motion: no-preference) {
    .screen {
      transition:
        background 0.28s,
        border-color 0.28s;
    }
    .screen :global(svg) {
      transition: scale 0.45s var(--ease-brand);
    }
    .screen:hover :global(svg) {
      scale: 1.16;
    }
    .showroom:fullscreen .hero-block {
      animation: arrive 570ms var(--ease-brand);
    }
    @keyframes arrive {
      from {
        opacity: 0.55;
        scale: 0.98;
      }
    }
  }
  @container showroom (width<710px) {
    .hero-block .screen {
      top: calc(var(--photo-height) - 78px);
      left: var(--pad);
      right: auto;
    }
    .hero-block:has(.screen) footer {
      max-width: calc(100% - 2 * var(--pad) - 50px);
    }
  }
  .hero-block {
    --pad: clamp(24px, 3cqi, 54px);
    --base: #09090a;
    --shift-x: 0px;
    --shift-y: 0px;
    min-height: clamp(318px, 32cqi, 565px);
    display: flex;
    flex-direction: column;
    justify-content: center;
    position: relative;
    isolation: isolate;
    overflow: clip;
    color: #fafaf9;
    background: radial-gradient(ellipse at 38% 95%, #52172077, transparent 47%), var(--base);
  }
  .hero-block .play {
    position: relative;
    pointer-events: auto;
    width: 36px;
    height: 36px;
    background: #10101377;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px #ffffff42;
    margin: -6px -4px -6px 0;
  }
  .play:is(:hover, :focus-visible) {
    background: #ffffff29;
    box-shadow: inset 0 0 0 1px #ffffff8a;
  }
  .timer {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    rotate: -90deg;
    fill: none;
    stroke: var(--color-red-soft);
    stroke-width: 2px;
    stroke-linecap: round;
  }
  @media (prefers-reduced-motion: no-preference) {
    .timer circle {
      stroke-dasharray: 1;
      animation: lap 8s linear forwards;
    }
  }
  @keyframes lap {
    from {
      stroke-dashoffset: 1;
    }
    to {
      stroke-dashoffset: 0;
    }
  }
  .hero-photo {
    position: absolute;
    inset: 0 0 0 auto;
    top: 50%;
    translate: 0 -50%;
    height: min(100%, 42cqi);
    aspect-ratio: 1.5;
    isolation: isolate;
    overflow: hidden;
    mask-image: linear-gradient(90deg, transparent 0%, #0001 5%, #0009 17%, black 31%);
  }
  .atmosphere {
    position: absolute;
    inset: -48px;
    background-size: cover;
    background-position: center;
    filter: blur(clamp(38px, 5cqi, 100px));
    opacity: 0;
  }
  .atmosphere.is-active {
    opacity: 0.32;
  }
  .hero-photo > img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    object-fit: contain;
    opacity: 0;
    pointer-events: none;
  }
  .hero-photo > img.is-active {
    opacity: 1;
  }
  .hero-photo:global([data-dashboard-fit='safe'])::before {
    content: '';
    position: absolute;
    inset: -18px;
    background-image: var(--dashboard-backdrop);
    background-position: var(--dashboard-backdrop-position, center);
    background-size: cover;
    filter: blur(14px) brightness(0.56);
  }
  .photo-link {
    position: absolute;
    inset: 0;
    touch-action: pan-y pinch-zoom;
    user-select: none;
    cursor: pointer;
  }
  .hero-block::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      linear-gradient(180deg, #05050622, transparent 25%),
      linear-gradient(90deg, rgba(7, 7, 8, 0.86), rgba(7, 7, 8, 0.44) 30%, transparent 48%),
      linear-gradient(0deg, #060607cc, transparent 28%);
  }
  .empty-photo {
    position: absolute;
    inset: 0;
    display: grid;
    justify-items: center;
    place-content: center;
    gap: 12px;
    color: #c3c4c6;
    font-size: 13px;
    background: radial-gradient(ellipse at 60% 48%, #303034, var(--base) 82%);
  }
  .hero-copy {
    z-index: 1;
    pointer-events: none;
    display: flex;
    flex-direction: column;
    gap: clamp(12px, 1.3cqi, 23px);
    width: 51%;
    padding: clamp(24px, 2.5cqi, 44px) 0 clamp(24px, 2.5cqi, 44px) var(--pad);
    text-shadow: 0 2px 14px #0007;
  }
  .identities {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
  }
  .identity {
    grid-area: 1/1;
  }
  .identity[inert] {
    visibility: hidden;
    opacity: 0;
    translate: 0 -6px;
  }
  .eyebrow,
  .specs,
  .links,
  .links a,
  .manage,
  footer,
  .previews,
  button,
  .carousel-controls {
    display: flex;
    align-items: center;
  }
  .eyebrow {
    gap: 16px;
    font: 500 clamp(11px, 0.85cqi, 14px)/1.4 var(--font-sans);
    text-transform: uppercase;
    letter-spacing: 0.11em;
    color: #ececed;
    font-variant-numeric: tabular-nums;
  }
  .eyebrow span {
    color: #b4b4ba;
  }
  .eyebrow b {
    font-weight: 500;
    letter-spacing: 0.07em;
  }
  h2 {
    font: 700 clamp(38px, 4.1cqi, 74px)/1.02 var(--font-display);
    letter-spacing: -0.028em;
    overflow-wrap: anywhere;
    text-wrap: balance;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    padding-bottom: 0.08em;
  }
  .identities h2 span {
    color: var(--color-red-soft);
  }
  :global([data-theme='light']) .identities h2 span {
    color: #ff5963;
  }
  .specs {
    --space: clamp(20px, 2cqi, 44px);
    gap: 5px var(--space);
    overflow: clip;
    flex-wrap: wrap;
    margin-top: clamp(12px, 1.3cqi, 25px);
    color: #eee;
    font: 500 clamp(13px, 1.15cqi, 17px)/1.45 var(--font-sans);
    letter-spacing: -0.022em;
  }
  .specs > * {
    position: relative;
  }
  .specs > * + *::before {
    content: '';
    position: absolute;
    left: calc(-0.5 * var(--space) - 1.5px);
    top: calc(50% - 1.5px);
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: #c9c9cc;
  }
  .specs strong {
    font-weight: 700;
    white-space: nowrap;
  }
  .specs .reserved {
    color: #f3ce95;
    font-size: 0.92em;
  }
  .description {
    font: 400 clamp(13px, 1cqi, 16px)/1.55 var(--font-sans);
    color: #c7c7cb;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
    margin-top: 8px;
    max-width: min(52ch, 100%);
    max-height: 3.1em;
  }
  .description :global(strong) {
    font-weight: 600;
  }
  .description :global(em) {
    font-style: italic;
  }
  .description :global(*) {
    color: inherit;
    font-family: inherit;
    font-size: inherit;
    margin: 0;
  }
  .links {
    gap: clamp(14px, 2cqi, 32px);
    flex-wrap: wrap;
  }
  .links a,
  .manage {
    pointer-events: auto;
    font: 600 clamp(13px, 1cqi, 15px)/1.3 var(--font-sans);
    gap: 8px;
    min-height: 44px;
    position: relative;
  }
  .links .primary {
    border: 1px solid #ffffff46;
    color: #141416;
    background: linear-gradient(110deg, #fefeff 33%, #dedee1, #fff 66%) 100% 50% / 300% 100%;
    box-shadow:
      inset 0 1px #fffa,
      0 3px 14px #0003;
    border-radius: var(--radius-btn);
    padding-inline: 15px;
    justify-content: center;
  }
  .links .primary:is(:hover, :focus-visible) {
    background-position: 0 50%;
    box-shadow: 0 5px 28px #ffffff38;
  }
  .links .primary:is(:hover, :focus-visible) :global(svg) {
    color: #c11122;
  }
  .links .manage:is(:hover, :focus-visible) {
    background: #ffffff20;
  }
  .links .external::after {
    content: '';
    position: absolute;
    inset: auto 0 3px;
    height: 1px;
    background: currentColor;
    transform-origin: left;
  }
  .links .external {
    color: #d7d7da;
    font-weight: 400;
  }
  .links .external::after {
    scale: 0 1;
  }
  .links a:is(:hover, :focus-visible)::after {
    scale: 1 1;
  }
  .links a:is(:hover, :focus-visible) :global(svg) {
    translate: 2px -2px;
  }
  .links .manage {
    min-width: 42px;
    border-radius: 50%;
    justify-content: center;
    color: #dedee0;
    margin-left: -10px;
  }
  .links .manage::after {
    display: none;
  }
  .links .manage:is(:hover, :focus-visible) :global(svg) {
    translate: 0;
    color: white;
  }
  footer {
    position: absolute;
    inset: auto var(--pad) clamp(18px, 2cqi, 36px) auto;
    max-width: 46%;
    gap: clamp(16px, 2cqi, 40px);
    z-index: 1;
  }
  .carousel-controls {
    gap: 8px;
    min-width: 0;
  }
  button {
    justify-content: center;
    flex: none;
    background: transparent;
    color: #fff;
    box-shadow: none;
    width: 44px;
    height: 44px;
    padding: 0;
    border-radius: 0;
  }
  .carousel-controls > button {
    background: rgba(14, 14, 16, 0.55);
    backdrop-filter: blur(8px);
    border: 1px solid #ffffff30;
    border-radius: 50%;
  }
  .carousel-controls > button:is(:hover, :focus-visible) {
    background: rgba(34, 34, 37, 0.9);
    border-color: #ffffff72;
  }
  .previews {
    position: relative;
    min-width: 0;
    overflow: auto;
    scrollbar-width: none;
    scroll-snap-type: x proximity;
  }
  .previews button {
    width: clamp(29px, 3cqi, 54px);
    scroll-snap-align: center;
    outline-offset: -2px;
  }
  .previews button::after {
    content: '';
    height: 2px;
    width: calc(100% - 5px);
    background: currentColor;
    box-shadow: 0 1px 4px #0006;
    opacity: 0.38;
  }
  .previews button:hover::after {
    opacity: 0.78;
  }
  .previews button.chosen::after {
    opacity: 1;
    scale: 1 1.5;
  }
  @container showroom (width >= 940px) {
    .carousel-controls {
      gap: 12px;
    }
    .previews {
      gap: 6px;
      max-width: min(29cqi, 390px);
      padding: 3px 1px;
    }
    .previews button {
      width: clamp(58px, 5.85cqi, 90px);
      border-radius: var(--radius-btn);
      position: relative;
      isolation: isolate;
      overflow: hidden;
      background: #101013;
    }
    .previews button::before {
      content: '';
      position: absolute;
      inset: 0;
      background: var(--thumbnail, linear-gradient(120deg, #19191d, #39393c)) center / cover;
      opacity: 0.62;
    }
    .previews button:is(.chosen, :hover, :focus-visible)::before {
      opacity: 1;
    }
    .previews button::after {
      position: absolute;
      inset: 0;
      height: auto;
      width: auto;
      border-radius: inherit;
      background: transparent;
      box-shadow: inset 0 0 0 1px #fff9;
    }
    .previews button.chosen::after {
      scale: 1;
      box-shadow: inset 0 0 0 2px #fff;
    }
  }
  :is(a, button):focus-visible {
    outline: 2px solid #fff;
    outline-offset: 1px;
  }
  .photo-link:focus-visible {
    outline-offset: -4px;
  }
  .without-highlight {
    min-height: 0;
    background: radial-gradient(ellipse at 90% 95%, #381619, transparent 75%), var(--base);
    justify-content: center;
  }
  .without-highlight h2 {
    font-size: clamp(26px, 3cqi, 38px);
  }
  .without-highlight .hero-copy {
    width: 100%;
    padding-right: var(--pad);
  }
  .without-highlight p {
    margin-top: 16px;
    font-size: 14px;
    color: #c1c1c6;
  }
  @container showroom (width > 1880px) {
    .hero-photo {
      right: 9%;
      mask-image: linear-gradient(90deg, transparent, black 22%, black 88%, transparent);
    }
  }
  @container showroom (width < 940px) {
    .hero-copy {
      width: 52%;
    }
    .hero-photo {
      mask-image:
        linear-gradient(90deg, transparent 0%, black 42%),
        linear-gradient(transparent, black 15%, black 85%, transparent);
      mask-composite: intersect;
    }
    .hero-block::after {
      background:
        linear-gradient(180deg, #050506db, transparent 40%),
        linear-gradient(90deg, #09090af5, #09090aa8 36%, transparent 72%),
        linear-gradient(0deg, #060607bd, transparent 27%);
    }
    footer {
      max-width: 42%;
      gap: 8px;
    }
    .carousel-controls {
      gap: 1px;
    }
    .plate {
      scale: 0.88;
      transform-origin: right;
    }
  }
  @container showroom (width < 710px) {
    .hero-block .play {
      width: 32px;
      height: 32px;
    }
    .hero-block {
      min-height: 0;
      --pad: clamp(14px, 4cqi, 22px);
      --photo-height: 66.667cqi;
    }
    .hero-photo {
      inset: 0 0 auto;
      mask-image: none;
      translate: 0;
      height: var(--photo-height);
      max-width: none;
      width: 100%;
    }
    .hero-block::after {
      background: linear-gradient(
        0deg,
        var(--base) 3%,
        transparent 32%,
        transparent 74%,
        #050506aa
      );
      height: var(--photo-height);
    }
    .hero-copy {
      width: 100%;
      padding: 0 var(--pad) 18px;
      margin-top: calc(var(--photo-height) - 14px);
      gap: 10px;
      background: transparent;
    }
    .atmosphere {
      display: none;
    }
    .eyebrow {
      font-size: 10px;
      gap: 12px;
    }
    .hero-copy:not(.empty) .eyebrow {
      position: absolute;
      inset: 15px auto auto var(--pad);
      height: 24px;
      text-shadow: 0 1px 5px black;
    }
    h2 {
      font-size: clamp(29px, 7cqi, 44px);
      line-height: 1.08;
      letter-spacing: -0.025em;
      text-wrap: pretty;
    }
    h2 br {
      display: none;
    }
    h2 span::before {
      content: ' ';
    }
    .specs {
      margin-top: 7px;
      --space: 18px;
      row-gap: 4px;
    }
    .description {
      font-size: 12px;
      max-width: none;
      margin-top: 5px;
    }
    .links a {
      font-size: 13px;
    }
    .links {
      gap: 18px;
    }
    .links .manage {
      margin-left: auto;
    }
    footer {
      inset: auto var(--pad) auto auto;
      top: calc(var(--photo-height) - 78px);
      max-width: calc(100% - 2 * var(--pad));
    }
    .plate {
      position: absolute;
      top: calc(93px - var(--photo-height));
      right: 0;
    }
    .previews button {
      width: 30px;
    }
    .without-highlight {
      min-height: 228px;
    }
    .without-highlight .hero-copy {
      margin: 0;
      padding: 24px var(--pad);
      background: none;
    }
  }
  @container showroom (width < 420px) {
    .links {
      gap: 8px;
    }
    .links .primary {
      padding-inline: 9px;
    }
    .eyebrow {
      font-size: 10px;
      gap: 6px;
      letter-spacing: 0.055em;
    }
    .eyebrow span,
    .eyebrow b {
      display: none;
    }
    .eyebrow b {
      letter-spacing: 0.025em;
    }
  }
  @media (max-width: 700px) {
    .hero-block {
      --photo-height: 76.923cqi;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .atmosphere {
      translate: calc(-0.55 * var(--shift-x)) calc(-0.55 * var(--shift-y));
    }
    .previews button {
      transition:
        transform 420ms var(--ease-brand),
        scale 260ms var(--ease-brand);
    }
    .previews button:is(:hover, :focus-visible) {
      transform: perspective(350px) translateY(-2px) rotateX(7deg);
    }
    .atmosphere,
    .hero-photo > img {
      transition:
        opacity 660ms cubic-bezier(0.33, 0.06, 0.22, 1),
        translate 0.32s var(--ease-brand),
        scale 0.32s var(--ease-brand);
    }
    .hero-photo > img {
      filter: brightness(0.6);
      transition:
        opacity 660ms var(--ease-brand),
        filter 820ms var(--ease-brand),
        translate 380ms var(--ease-brand),
        scale 380ms var(--ease-brand);
    }
    .hero-photo > img.is-active {
      filter: brightness(1);
    }
    .hero-photo.dragging > img.is-active {
      translate: calc(1.45% * var(--pull)) 0;
      scale: 1.03;
      transition: scale 0.18s var(--ease-brand);
    }
    .hero-photo.dragging .photo-link {
      cursor: grabbing;
    }
    .identity {
      transition:
        opacity 340ms ease-out 145ms,
        translate 490ms var(--ease-brand) 95ms;
    }
    .identity[inert] {
      transition:
        opacity 165ms ease-in,
        translate 270ms ease-in,
        visibility 0s 170ms;
    }
    .links a::after,
    .links a::before,
    .previews button::before,
    .previews button::after {
      transition:
        box-shadow 300ms var(--ease-brand),
        scale 0.28s var(--ease-brand),
        opacity 0.32s;
    }
    .links a,
    .carousel-controls > button,
    .eyebrow button,
    .manage {
      transition:
        color 240ms,
        background-position 730ms var(--ease-brand),
        box-shadow 380ms,
        background-color 300ms,
        border-color 300ms,
        scale 0.25s var(--ease-brand);
    }
    :is(a, button) :global(svg) {
      transition:
        translate 0.34s var(--ease-brand),
        color 0.2s;
    }
    .carousel-controls > button:last-child:hover :global(svg) {
      translate: 3px;
    }
    .carousel-controls > button:first-child:hover :global(svg) {
      translate: -3px;
    }
    button:active {
      scale: 0.96;
    }
    .hero-copy {
      animation: copy-in 0.55s var(--ease-brand);
    }
    @keyframes copy-in {
      from {
        opacity: 0;
        translate: 0 8px;
      }
    }
    .photo-link {
      transition: background 0.28s var(--ease-brand);
    }
    .photo-link:is(:hover, :focus-visible) {
      background: #ffffff09;
    }
  }

  /* The photo is always a projection of the public crop. Only its surround moves. */
  .showroom[data-design]:not([data-design='original'],:fullscreen) .hero-block {
    background:radial-gradient(ellipse at 42% 70%,#27272c 0%,transparent 60%),#09090a;
  }
  .showroom[data-design]:not([data-design='original'],:fullscreen) .hero-block:not(.without-highlight)::before {
    content:'';inset:0;pointer-events:none;position:absolute;z-index:1;
    background:radial-gradient(ellipse at calc(36% + var(--shift-x) * 2) calc(75% + var(--shift-y) * 2),#ffede909,transparent 52%);
  }
  .showroom[data-design='panorama']:not(:fullscreen) .hero-block:not(.without-highlight) {
    --pad:clamp(24px,4cqi,74px);
    background:linear-gradient(112deg,#0b0b0e 0%,#151216 50%,#0a0a0a 98%);
  }
  .showroom[data-design='panorama']:not(:fullscreen) .atmosphere.is-active {opacity:.5;}
  .showroom[data-design='panorama']:not(:fullscreen) h2 {font-weight:770;letter-spacing:-.04em;}
  .showroom[data-design='panorama']:not(:fullscreen) .eyebrow {font:500 clamp(11px,.88cqi,15px)/1.4 var(--font-mono);letter-spacing:.065em;}
  .showroom[data-design='panorama']:not(:fullscreen) .hero-copy::before {
    content:'';background:linear-gradient(90deg,#ff3543,#ff354344 64%,transparent);height:2px;width:clamp(50px,7cqi,136px);position:absolute;top:0;left:var(--pad);
  }
  @container showroom (width >= 710px) {
    .showroom[data-design='panorama']:not(:fullscreen) .hero-block:not(.without-highlight) {min-height:clamp(355px,38cqi,680px);}
    .showroom[data-design='panorama']:not(:fullscreen) .hero-copy:not(.empty) {gap:clamp(18px,2.1cqi,37px);width:47%;padding-block:3.1cqi;}
    .showroom[data-design='panorama']:not(:fullscreen) .hero-copy:not(.empty) h2 {font-size:clamp(40px,5.25cqi,102px);line-height:.98;}
    .showroom[data-design='panorama']:not(:fullscreen) .hero-photo {height:min(100%,46cqi);right:0;mask-image:linear-gradient(90deg,transparent 0%,#0004 10%,black 33%);}
    .showroom[data-design='panorama']:not(:fullscreen) .hero-block::after {background:linear-gradient(90deg,#070709b8,#08070955 36%,transparent 58%),linear-gradient(0deg,#060607ab,transparent 26%);}
    .showroom[data-design='panorama']:not(:fullscreen) .links {gap:clamp(18px,2.3cqi,54px);}
    .showroom[data-design='panorama']:not(:fullscreen) .links .primary {min-height:46px;padding-inline:20px;}
    .showroom[data-design='panorama']:not(:fullscreen) footer {right:clamp(18px,2cqi,38px);gap:20px;}
  }

  /* Agenda, cockpit and pulse share the same gallery controls. The amount of
     photo above the fold depends on the work occupying the neighbouring column. */
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .scene {height:100%;}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .hero-block:not(.without-highlight) {
    --pad:clamp(16px,3.8cqi,30px);
    --photo-height:clamp(180px,66.667cqi,480px);
    height:100%;min-height:0;
    justify-content:flex-start;background:#0d0d10;
  }
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .hero-block:not(.without-highlight)::after {background:linear-gradient(180deg,#060608a6,transparent 25%,transparent 66%,#07070998 92%,#09090ae6);height:var(--photo-height);}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .hero-photo {position:absolute;inset:0 0 auto;translate:0;aspect-ratio:auto;width:100%;height:var(--photo-height);mask-image:none;}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .hero-block .screen {inset:calc(var(--photo-height) - 58px) auto auto var(--pad);}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) footer {inset:calc(var(--photo-height) - 58px) var(--pad) auto auto;max-width:calc(100% - 2*var(--pad) - 50px);}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .plate {position:absolute;top:calc(73px - var(--photo-height));right:0;transform-origin:top right;scale:.86;}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .hero-copy:not(.empty) {
    margin-top:var(--photo-height);padding:clamp(12px,3.5cqi,26px) var(--pad) 14px;gap:12px;width:100%;flex:1;
    justify-content:center;
    background:linear-gradient(132deg,#1d1e22cf,#111114 86%);
    box-shadow:inset 0 1px #ffffff18;
  }
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .hero-copy:not(.empty) .eyebrow {position:absolute;inset:15px auto auto var(--pad);height:24px;gap:10px;font-size:10px;text-shadow:0 1px 5px #000;}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) h2 {font:700 clamp(24px,6.3cqi,44px)/1.08 var(--font-display);letter-spacing:-.028em;}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) h2 br {display:none;}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) h2 span::before {content:' ';}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .description {display:none;}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .specs {margin-top:7px;--space:18px;font-size:clamp(12px,2.8cqi,15px);}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .links .manage {margin-left:auto;}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .links {gap:16px;}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .links .primary {border:0;background:transparent;color:#fff;box-shadow:none;padding:0;}
  .showroom:is([data-design='pulso'],[data-design='cockpit']):not(:fullscreen) .links .primary :global(svg) {color:#ff5963;}
  .showroom[data-design='cockpit']:not(:fullscreen) .hero-copy:not(.empty) {background:linear-gradient(115deg,#16171bf2,#0e0e10e8);padding-block:16px 10px;gap:5px;}
  @container showroom (width >= 540px){
    .showroom[data-design='cockpit']:not(:fullscreen) .hero-block:not(.without-highlight) {--photo-height:clamp(272px,54cqi,440px);}
    .showroom[data-design='cockpit']:not(:fullscreen) .hero-copy:not(.empty) {padding-top:0;background:linear-gradient(180deg,transparent,#101012);box-shadow:none;}
    .showroom[data-design='cockpit']:not(:fullscreen) .hero-photo {mask-image:linear-gradient(0deg,transparent,black 28%);}
    .showroom[data-design='cockpit']:not(:fullscreen) .hero-block .screen,.showroom[data-design='cockpit']:not(:fullscreen) footer {top:calc(var(--photo-height) - 72px);}
    .showroom[data-design='cockpit']:not(:fullscreen) .plate {top:calc(88px - var(--photo-height));}
    .showroom[data-design='cockpit']:not(:fullscreen) .hero-block .hero-copy h2 {font-size:clamp(30px,5.4cqi,60px);}
  }

  .showroom:is([data-design='agenda'],[data-design='galeria']):not(:fullscreen) .scene section.hero-block.gallery-wall:not(.without-highlight) {
    display:block; min-height:0; height:auto; isolation:isolate; color:var(--color-text); background:none; overflow:visible; padding:0;
  }
  .showroom:is([data-design='agenda'],[data-design='galeria']):not(:fullscreen) .hero-block.gallery-wall::before,
  .showroom:is([data-design='agenda'],[data-design='galeria']):not(:fullscreen) .hero-block.gallery-wall::after {display:none;}
  @container showroom (width < 400px){
    .showroom:not([data-design='original'],:fullscreen) .plate {scale:.8;}
    .showroom:not([data-design='original'],:fullscreen) .hero-block .links {gap:11px;}
    .showroom[data-design='panorama']:not(:fullscreen) .hero-block {--pad:16px;}
  }
  @container showroom (width < 328px){
    .showroom:not([data-design='original'],:fullscreen) .hero-block .plate {scale:.69;}
    .showroom:not([data-design='original'],:fullscreen) .hero-block .eyebrow {font-size:9px;gap:7px;}
    .showroom:not([data-design='original'],:fullscreen) .hero-block .links {gap:8px;}
    .showroom:not([data-design='original'],:fullscreen) .links a {font-size:12px;gap:5px;}
  }
  @media (prefers-reduced-motion:no-preference) {
    .showroom:not([data-design='original'],:fullscreen) .hero-block:not(.without-highlight)::before {transition:opacity .42s;}
    .showroom:not([data-design='original'],:fullscreen) .hero-photo > img {transition:opacity .69s var(--ease-brand),filter .78s var(--ease-brand),translate .48s var(--ease-brand),scale .4s var(--ease-brand),clip-path .82s var(--ease-brand);}
    .showroom:not([data-design='original'],:fullscreen) .identity h2 span {display:inline;transition:opacity .39s ease;}
    .showroom:not([data-design='original'],:fullscreen) .identity[inert] h2 span {opacity:.25}
    .showroom:not([data-design='original'],:fullscreen) .specs {transition:opacity .46s .12s,translate .48s .12s var(--ease-brand);}
    .showroom:not([data-design='original'],:fullscreen) .identity[inert] .specs {transition-delay:0s;opacity:0;translate:0 -4px;}
    @supports (animation-timeline:view()) {
      .showroom[data-design='panorama']:not(:fullscreen) .atmosphere {animation:light-travel linear both;animation-timeline:view();animation-range:exit 0% exit 100%;}
      @keyframes light-travel {to {transform:translateY(12%) scale(1.13);}}
    }
  }

  @container dashboard (width < 940px) {
    .showroom[data-design='pulso']:not(:fullscreen) .scene .hero-block:not(.without-highlight) {
      --photo-height:clamp(210px,54cqi,370px);min-height:0;
    }
    .showroom[data-design='pulso']:not(:fullscreen) .scene .hero-copy:not(.empty){gap:2px;padding:12px var(--pad) 4px;}
    .showroom[data-design='pulso']:not(:fullscreen) .scene .hero-copy h2 {font-size:clamp(21px,5.4cqi,32px);}
    .showroom[data-design='pulso']:not(:fullscreen) .scene .hero-block .specs {margin-top:4px;}
  }


  /* The photo and the vehicle dossier share a stage. The larger side
     determines the height, so a change of mode also moves the following row. */
  .scene{display:grid;grid-template-columns:minmax(0,1fr);}
  .scene>.hero-block,.inspection {grid-area:1/1;min-width:0;}
  .inspection{display:grid;grid-template-rows:0fr;opacity:0;visibility:hidden;min-height:0;pointer-events:none;align-content:stretch;z-index:3;}
  .inspection>div{display:grid;min-width:0;min-height:0;overflow:clip;}
  .scene.exploring>.hero-block {opacity:0;visibility:hidden;pointer-events:none;}
  .scene.exploring>.inspection{opacity:1;visibility:visible;pointer-events:auto;grid-template-rows:1fr;}
  .explore {position:relative;display:inline-flex;flex:none;width:max-content;align-items:center;justify-content:center;gap:8px;
    pointer-events:auto;background:none;border:0;box-shadow:none;color:inherit;min-height:44px;min-width:42px;padding:0;
    font:600 clamp(13px,1cqi,15px)/1.3 var(--font-sans);border-radius:var(--radius-btn);}
  .explore :global(svg){color:inherit;flex:none;}
  .links .explore[aria-busy]{padding:0 12px;color:#eee;background:#ffffff14;}
  .explore:focus-visible {outline:1px solid currentColor;outline-offset:3px;}
  .explore:hover{color:#fff;}
  .gallery-wall .explore:hover{color:var(--color-red-soft);}
  .showroom[data-design='original']:not(:fullscreen) .scene .hero-block:not(.without-highlight)::before {opacity:.42;}
  .showroom[data-design='original']:not(:fullscreen) .hero-block :global(canvas) {opacity:.46;}
  .showroom[data-design='original']:not(:fullscreen) .links .primary{background:#f9f9f9;box-shadow:none;}
  .showroom[data-design='original']:not(:fullscreen) .links .primary:hover{background:#fff;}
  @container showroom (width>=710px){
    .showroom[data-design='original']:not(:fullscreen) .hero-block:not(.without-highlight) {--pad:clamp(28px,3.8cqi,88px);min-height:clamp(410px,42cqi,840px);}
    .showroom[data-design='original']:not(:fullscreen) .hero-photo {height:100%;width:67%;mask-image:linear-gradient(90deg,transparent 0%,#0004 12%,#000 38%);}
    .showroom[data-design='original']:not(:fullscreen) .hero-block:not(.without-highlight)::after {background:linear-gradient(90deg,#09090af5,#09090a75 33%,transparent 62%),linear-gradient(0deg,#070709c9,transparent 27%);}
    .showroom[data-design='original']:not(:fullscreen) .hero-copy{gap:clamp(18px,2.1cqi,38px);padding-block:52px 80px;}
    .showroom[data-design='original']:not(:fullscreen) .hero-copy:not(.empty) h2{font:740 clamp(39px,5.25cqi,122px)/1.02 var(--font-sans);letter-spacing:-.052em;}
    .showroom[data-design='original']:not(:fullscreen) .hero-copy h2 span{color:#ff404e;}
    .showroom[data-design='original']:not(:fullscreen) .hero-copy .specs{margin-top:clamp(12px,1.35cqi,26px);}
  }
  @container showroom (width < 1080px){
   .hero-copy .links .explore span {display:none;}
   .hero-copy .links .explore{background:#ffffff0b;}
   .hero-copy .links .explore:hover{background:#ffffff1a;}
  }
  @container showroom (width < 670px){.hero-block.gallery-wall .explore span{display:none;}}
  @container showroom (width < 480px) {
    .showroom:is([data-design='original'],[data-design='panorama']):not(:fullscreen) .hero-copy>.links{gap:clamp(6px,2cqi,12px);}
    .showroom:is([data-design='original'],[data-design='panorama']):not(:fullscreen) .hero-copy .links .external{font-size:0;gap:0;min-width:42px;justify-content:center;}
    .showroom:is([data-design='original'],[data-design='panorama']):not(:fullscreen) .hero-copy .links .external :global(svg){width:18px;height:18px;}
    .showroom:not(:fullscreen) .hero-copy>.links .manage{margin-left:auto;}
  }
  @media(prefers-reduced-motion:no-preference) {
    .inspection{transition:grid-template-rows .52s var(--ease-brand),opacity .28s,visibility 0s .44s;}
    .scene.exploring>.inspection{transition:grid-template-rows .54s var(--ease-brand),opacity .4s .055s,visibility 0s;}
    .scene>.hero-block {transition:opacity .39s .04s,visibility 0s;}
    .scene.exploring>.hero-block {transition:opacity .3s,visibility 0s .33s;}
    .inspection :global(.inside .about),.inspection :global(.inside .photos) {transition:opacity .26s,translate .44s var(--ease-brand);opacity:0;translate:0 12px;}
    .scene.exploring .inspection :global(.inside .about),.scene.exploring .inspection :global(.inside .photos){opacity:1;translate:0 0;transition-duration:.42s,.63s;transition-delay:60ms;}
    .scene.exploring .inspection :global(.inside .about) {transition-delay:130ms;}
    .explore :global(svg){transition:rotate .45s var(--ease-brand),translate .4s var(--ease-brand);}
    .explore:is(:hover,:focus-visible) :global(svg) {rotate:-6deg;translate:0 -1px;}
  }
  @media(prefers-reduced-motion:reduce){.inspection,.scene>.hero-block{transition-property:none!important;}}

</style>
