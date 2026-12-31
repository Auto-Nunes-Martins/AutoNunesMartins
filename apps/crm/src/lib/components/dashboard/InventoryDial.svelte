<script lang="ts">
  import Amount from '../sale/SaleSummaryAmount.svelte';
  import { formatInt } from '$lib/utils/format';

  import type { WheelData } from './stockInstrument';
  let {
    engine = false,
    byState = false,
    slices,
    selected,
    units,
    caption,
    emphasis,
    onInspect,
    onPick,
  }: {
    engine?:boolean;
    byState?:boolean;
    slices: number[];
    selected: number;
    units: number;
    caption: string;
    emphasis: string;
    onInspect: (i: number | undefined) => void;
    onPick: (i: number) => void;
  } = $props();
  const total = $derived(slices.reduce((sum, n) => sum + n, 0));
  const arcs = $derived.by(() => {
    let start = 0;
    return Array.from({ length: 4 }, (_, i) => {
      const fraction = total ? (slices[i] ?? 0) / total : 0;
      // The sweep occupies three quarters of the dial. Keep narrow slices visible.
      const size = fraction * 75;
      const gap = Math.min(0.72, size * 0.18);
      const arc = { offset: start + gap / 2, length: size - gap };
      start += size;
      return arc;
    });
  });
  const id = $props.id();
  // Mirror the adjacent keyboard-accessible legend. Read the polar angle rather
  // than the SVG bounding box, so the centre never activates a category.
  function hitArea(node: SVGCircleElement) {
    const indexAt = (e: MouseEvent) => {
      const rect = node.ownerSVGElement!.getBoundingClientRect();
      const angle = Math.atan2(
        e.clientY - rect.top - rect.width * 0.5,
        e.clientX - rect.left - rect.width * 0.5,
      );
      const offset = ((angle * 50) / Math.PI - 37.5 + 100) % 100;
      return arcs.findIndex((a) => a.length && offset >= a.offset && offset < a.offset + a.length);
    };
    const reset = () => {
      node.style.cursor = '';
      onInspect(undefined);
    };
    const inspect = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const i = indexAt(e);
      if (i < 0) {
        reset();
        return;
      }
      node.style.cursor = 'pointer';
      onInspect(i);
    };
    const select = (e: MouseEvent) => {
      const i = indexAt(e);
      if (i >= 0) onPick(i);
    };
    node.addEventListener('pointermove', inspect);
    node.addEventListener('pointerleave', reset);
    node.addEventListener('click', select);
    return {
      destroy() {
        node.removeEventListener('pointermove', inspect);
        node.removeEventListener('pointerleave', reset);
        node.removeEventListener('click', select);
      },
    };
  }
  // Three is only downloaded for a visible Cockpit dial. The same SVG legend
  // is usable while loading, on context loss and on devices without WebGL2.
  function instrument(canvas: HTMLCanvasElement, model:WheelData) {
    let current=model, destroyed=false;
    let scene:ReturnType<typeof import('./stockInstrument').createInstrument>|undefined;
    function lost() {
      canvas.removeAttribute('data-rendered');
      scene?.dispose();
      scene=undefined;
      onInspect(undefined);
    }
    const observer=new IntersectionObserver(async ([entry])=>{
      if(!entry?.isIntersecting||destroyed)return;
      observer.disconnect();
      try {
        const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:true});
        if(!context)return;
        const {createInstrument}=await import('./stockInstrument');
        if(destroyed||context.isContextLost())return;
        scene=createInstrument(canvas,context,current,onInspect,onPick);
        canvas.addEventListener('webglcontextlost',lost);
      } catch {
        lost();
      }
    });
    observer.observe(canvas);
    return {
      update(data:WheelData) {current=data;scene?.update(data)},
      destroy(){
        destroyed=true;
        observer.disconnect();
        canvas.removeEventListener('webglcontextlost',lost);
        scene?.dispose();
      }
    };
  }
</script>

<div class="dial" class:engine aria-hidden="true">
  {#if engine}<canvas use:instrument={{values:slices,active:selected,byState}}></canvas>{/if}
  <svg viewBox="0 0 220 202" fill="none" data-draw>
    <defs>
      <linearGradient {id} x1="0%" y1="0%" x2="95%" y2="100%">
        <stop stop-color="currentColor" stop-opacity=".2" />
        <stop offset=".42" stop-color="currentColor" stop-opacity=".035" />
        <stop offset="1" stop-color="currentColor" stop-opacity=".08" />
      </linearGradient>
    </defs>
    <circle cx="110" cy="110" r="73" fill={'url(#' + id + ')'} stroke="var(--dash-line)" />
    {#each Array(55) as _, i}
      <line
        x1="110"
        x2="110"
        y1="4"
        y2={i % 6 === 0 ? 13 : 8}
        stroke="currentColor"
        opacity={i % 6 === 0 ? 0.73 : 0.32}
        transform={'rotate(' + (i * 5 - 135) + ' 110 110)'}
      />
    {/each}
    <g transform="rotate(135 110 110)">
      <circle
        cx="110"
        cy="110"
        r="86"
        pathLength="100"
        stroke="var(--dash-line)"
        stroke-width="12"
        stroke-dasharray="75 100"
      />
      {#each arcs as arc, i}
        <circle
          class="sector"
          class:inspect={selected === i}
          class:muted={selected >= 0 && selected !== i}
          cx="110"
          cy="110"
          r="86"
          pathLength="100"
          stroke={'var(--tone-' + i + ')'}
          stroke-width="12"
          stroke-dasharray={arc.length + ' 100'}
          stroke-dashoffset={-arc.offset}
        />
      {/each}
    </g>
    <circle
      cx="110"
      cy="110"
      r="87"
      stroke="transparent"
      stroke-width="36"
      pointer-events="stroke"
      use:hitArea
    />
  </svg>
  <div class="readout">
    <strong class:long={emphasis.length > 4}
      ><Amount value={emphasis || formatInt(units)} subtle /></strong
    >
    <span>{caption}</span>
  </div>
</div>

<style>
  canvas {position:absolute;inset:0;width:100%;height:100%;opacity:0;pointer-events:none;}
  canvas:global([data-rendered]) {opacity:1;pointer-events:auto;}
  canvas:global([data-rendered]) + svg {opacity:0;pointer-events:none;visibility:hidden;}
  .engine .readout {inset:31% 21% auto;}
  .engine strong {font-size:20cqi;}
  .engine strong.long {font-size:13cqi;}
  .engine span {font-size:clamp(11px,5.6cqi,14px);}
  .engine {isolation:isolate;}
  .engine::before {content:'';position:absolute;inset:20% 20% 17%;z-index:-1;background:radial-gradient(ellipse at 38% 30%,#313237,#121215 66%,#070709);border-radius:50%;box-shadow:0 12px 25px #0005;}
  .engine .readout {color:#f9f8f6;}
  .engine .readout span {color:#cac9c7;}
  @media(prefers-reduced-motion:no-preference){canvas,svg {transition:opacity .38s;}}

  .dial {
    width: 100%;
    position: relative;
    container-type: inline-size;
    align-self: start;
  }
  svg {
    width: 100%;
    display: block;
    overflow: visible;
  }
  .readout {
    pointer-events: none;
    position: absolute;
    inset: 30% 16% auto;
    display: grid;
    place-items: center;
    gap: 3px;
  }
  strong {
    font: 650 24cqi/1.1 var(--font-display);
    letter-spacing: -0.03em;
  }
  strong.long {
    font-size: 16cqi;
    line-height: 1.45;
  }
  span {
    font: 500 clamp(11px, 6cqi, 14px)/1.2 var(--font-sans);
    text-align: center;
    color: var(--color-text-muted);
  }
  .inspect {
    stroke-width: 16;
  }
  .muted {
    opacity: 0.42;
  }
  @media (prefers-reduced-motion: no-preference) {
    .sector {
      transition:
        stroke-dasharray 590ms var(--ease-brand),
        stroke-dashoffset 590ms var(--ease-brand),
        stroke-width 320ms var(--ease-brand),
        opacity 270ms,
        stroke 460ms;
    }
    svg:not([data-waiting]) .sector {
      animation: wind 850ms var(--ease-brand) backwards;
    }
    @keyframes wind {
      from {
        stroke-dasharray: 0 100;
        stroke-dashoffset: 0;
      }
    }
  }
</style>
