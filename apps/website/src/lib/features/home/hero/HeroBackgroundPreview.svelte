<script lang="ts">
  import { tick } from 'svelte';
  import { ChevronLeft, ChevronRight, Layers, X, Minimize2, Check } from 'lucide-svelte';
  import { roadScenes } from '../roadScenes';
  import { backgroundCycle, concepts, same, type Selection } from '../sceneCombinations';
  let { scenes = $bindable(), cycling = $bindable() }: {
    scenes: Selection;
    cycling: boolean;
  } = $props();
  let open = $state(false);
  let mini = $state(false);
  export async function showPanel() {
    mini = false;
    open = true;
    await tick();
    root.querySelector<HTMLButtonElement>('.panel header button')?.focus({ preventScroll: true });
  }
  let root: HTMLDivElement;
  let trigger = $state<HTMLButtonElement>();
  const index = $derived(concepts.findIndex(item => same(item.frames, scenes)));
  const title = $derived(concepts[index]?.name ?? concepts[0].name);
  const count = concepts.length;
  function toggleCycle() {
    cycling = !cycling;
    if (cycling) {
      scenes = { ...backgroundCycle[0]! };
    }
  }
  function show(n: number) {
    cycling = false;
    const next = (n + count) % count;
    scenes = { ...concepts[next]!.frames };
  }
  function outside(event: Event) {
    if (open && event.target instanceof Node && !root.contains(event.target)) open = false;
  }
  function close() {
    open = false;
    const target = window.matchMedia('(max-width: 1000px)').matches
      ? document.querySelector<HTMLButtonElement>('.site-home .mobile-menu') : trigger;
    target?.focus({ preventScroll: true });
  }
</script>

<svelte:window onpointerdown={outside} onfocusin={outside}
  onkeydown={(e) => { if (open && e.key === 'Escape') close(); }} />
<div class="studio" bind:this={root} data-picker="home">
  {#if mini}
    <button class="restore" type="button" aria-label="Mostrar versões" onclick={() => { mini = false; open = true; }}>
      <Layers size={18} />
    </button>
  {:else}
    {#if open}
      <div class="panel" role="group" aria-label="Versões da página inicial">
        <header><strong>Fundos da página</strong>
          <button type="button" aria-label="Fechar opções" onclick={close}><X size={16} /></button>
        </header>
        <button class="cycle" type="button" aria-pressed={cycling} onclick={toggleCycle}>
          {cycling ? 'Fixar este tema' : 'Reiniciar rotação dos temas'}
        </button>
        {#each concepts as item, i}
          {@const choice = roadScenes.hero[item.frames.hero]!}
          <button type="button" class="preset" aria-pressed={i === index} onclick={() => show(i)}>
            <picture>
              <source type="image/avif" srcset={choice.avifDesktop} />
              <img src={choice.src} alt="" width="68" height="42" />
            </picture>
            <span>{item.name}</span>
            {#if i === index}<Check size={17} aria-hidden="true" />{/if}
          </button>
        {/each}
      </div>
    {/if}
    <div class="bar">
      <button type="button" aria-label="Versão anterior" onclick={() => show(index - 1)}><ChevronLeft size={17} /></button>
      <button type="button" class="trigger" bind:this={trigger} aria-expanded={open} onclick={() => open = !open}>
        <Layers size={15} /><span aria-live={cycling ? 'off' : 'polite'}>{title}</span>
      </button>
      <button type="button" aria-label="Versão seguinte" onclick={() => show(index + 1)}><ChevronRight size={17} /></button>
      <button type="button" aria-label="Minimizar seletor" onclick={() => { open = false; mini = true; }}><Minimize2 size={14} /></button>
    </div>
  {/if}
</div>

<style>
  .studio {
    position: fixed;
    bottom: max(14px, env(safe-area-inset-bottom));
    left: 14px;
    z-index: 45;
    font: 500 13px/1.35 'ANM Inter', Arial, sans-serif;
    color: #fafafa;
    color-scheme: dark;
    text-align: left;
  }
  .studio * { box-sizing: border-box; }
  .panel, .bar, .studio .restore {
    background: #141518fa;
    border: 1px solid #ffffff38;
    border-radius: 6px;
    box-shadow: 0 6px 24px #0004;
  }
  .studio button {
    color: inherit;
    font: inherit;
    background: none;
    cursor: pointer;
    border: none;
    margin: 0;
    border-radius: 4px;
    padding: 0;
  }
  .studio button {
    display: inline-flex; gap: 8px; align-items: center; justify-content: center;
    min-width: 38px; min-height: 40px;
  }
  .studio button:hover { background-color: #ffffff10; }
  .studio button:focus-visible { outline: 2px solid white; outline-offset: -2px; }
  .bar, header { display: flex; align-items: center; justify-content: space-between; }
  .bar { width: fit-content; }
  .studio .trigger { min-width: 146px; padding: 0 6px; justify-content: flex-start; }
  .studio .trigger :global(svg) { color: #ef3945; }
  .panel {
    position: absolute; bottom: calc(100% + 8px); left: 0;
    width: min(313px, calc(100vw - 28px));
    max-height: calc(96dvh - 82px); overflow-y: auto;
    overscroll-behavior: contain; padding: 8px 14px 12px;
  }
  header { font-size: 15px; }
  .studio .cycle {
    width: 100%; margin: 4px 0; font-size: 13px;
    background: #ffffff0d; border: 1px solid #ffffff30;
  }
  .studio .preset {
    display: grid; width: 100%; align-items: center;
    grid-template-columns: 68px 1fr 22px; gap: 12px;
    text-align: left; padding: 6px; margin-top: 4px;
    border: 1px solid transparent;
  }
  .preset img { display: block; object-fit: cover; border-radius: 2px; }
  .studio .preset[aria-pressed='true'] { background: #ffffff10; border-color: #ffffff60; }
  @media (min-width: 1001px) {
    :global(body:has(.home-contact[data-contact-visible])) .studio {
      left: 50%;
      transform: translateX(-50%);
    }
  }
  @media(max-width: 1000px) {
    .studio:not(:has(.panel)), .studio .bar button:last-child { display: none; }
    .studio .bar { width: min(313px, calc(100vw - 28px)); }
  }
  @media(max-width: 420px) {
    .studio { left: 8px; }
    .studio button { min-width: 34px; }
    .studio .trigger { width: 131px; min-width: 0; font-size: 11px; padding: 0 3px; gap: 5px; }
  }
  @media(prefers-reduced-motion: no-preference) {
    .panel { animation: reveal 170ms ease-out; }
    @keyframes reveal { from { opacity: 0; transform: translateY(6px); } }
  }
</style>
