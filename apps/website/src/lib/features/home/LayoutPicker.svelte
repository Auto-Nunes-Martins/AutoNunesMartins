<script lang="ts">
  import { tick } from 'svelte';

  let { label, names, controls, selected, onchoose }: {
    label: string;
    names: string[];
    controls: string;
    selected: number;
    onchoose: (value: number) => void;
  } = $props();

  async function choose(next: number) {
    if (selected === next) return;
    const stage = document.getElementById(controls);
    const before = stage?.getBoundingClientRect().height;
    // Two pickers may control one stage. Reverse from the currently visible height.
    stage?.getAnimations().find(animation => animation.id === 'layout-resize')?.cancel();
    onchoose(next);
    if (!stage || !before || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    await tick();
    if (selected !== next) return;
    const after = stage.getBoundingClientRect().height;
    stage.animate(
      [{ height: before + 'px' }, { height: after + 'px' }],
      { id: 'layout-resize', duration: 300, easing: 'cubic-bezier(.22,.7,.25,1)' },
    );
  }
</script>

<div class="layouts" role="group" aria-label={label}>
  {#each names as name, index}
    <button type="button" aria-pressed={selected === index + 1}
      aria-controls={controls} onclick={() => choose(index + 1)}>
      {name}
    </button>
  {/each}
</div>

<style>
  .layouts {
    display: flex;
    flex-wrap: wrap;
    max-width: 100%;
    box-sizing: border-box;
    padding: 3px;
    background: var(--site-panel-bg);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  button {
    background: transparent;
    border: 0;
    border-radius: 5px;
    cursor: pointer;
    color: var(--muted);
    padding: 0 clamp(10px, 1.05vw, 16px);
    min-height: 40px;
    font: 550 14px/1 var(--site-font);
  }
  button[aria-pressed='true'] { background: var(--text); color: var(--bg); }
  button:focus-visible { outline: 2px solid var(--red); outline-offset: -2px; }
  @media (scripting: none) { .layouts { display: none; } }
  @media (hover: hover) {
    button:not([aria-pressed='true']):hover { color: var(--text); }
  }
  @media (prefers-reduced-motion: no-preference) {
    button { transition: color .18s, background-color .18s; }
  }
  @media (max-width: 700px) {
    .layouts { width: 100%; }
    button { min-height: 42px; flex: 1; padding-inline: 3px; font-size: clamp(12px, 3.3vw, 15px); }
  }
</style>
