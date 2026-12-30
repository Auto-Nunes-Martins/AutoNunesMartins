<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { page } from '$app/stores';
  import { replaceState } from '$app/navigation';
  import { SlidersHorizontal, X } from 'lucide-svelte';

  import { newsletterChoice, newsletterNames } from './Newsletter.svelte';
  import LayoutPicker from './LayoutPicker.svelte';

  let { joined }: { joined: boolean } = $props();
  let open = $state(false);
  let trigger: HTMLButtonElement;
  let panel: HTMLDivElement;

  // Keep development controls away from the mobile hero and the reading area.
  let docked = $state(false);
  onMount(() => {
    const phone = matchMedia('(max-width: 700px)');
    const visible = new Set<Element>();
    const updateDock = () => { docked = phone.matches || visible.size > 0; };
    updateDock();
    phone.addEventListener('change', updateDock);
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      updateDock();
    });
    document.querySelectorAll('#newsletter, #why-us, .home-choice-group, #contactos').forEach(el => observer.observe(el));
    return () => {
      phone.removeEventListener('change', updateDock);
      observer.disconnect();
    };
  });

  function selectNewsletter(value: number) {
    const url = new URL(location.href);
    url.searchParams.set('newsletter', String(value));
    replaceState(url, { ...$page.state, newsletterStyle: value });
  }

  function close() {
    open = false;
    trigger.focus({ preventScroll: true });
  }
  function outside(event: PointerEvent) {
    if (open && event.target instanceof Node && !panel.contains(event.target)) open = false;
  }

  async function toggle() {
    const value = joined ? 'antes' : 'depois';
    const url = new URL(location.href);
    url.searchParams.set('ritmo', value);

    // Keep the part being compared in view when preceding sections change height.
    const reference = ['#contactos', '#sobre', '#avaliacoes', '#propostas-servicos', '#why-us', '#newsletter', '#campanhas', '#selecao']
      .map(selector => ({ selector, rect: document.querySelector(selector)?.getBoundingClientRect() }))
      .filter(({ rect }) => rect && rect.height && rect.top < innerHeight * .5)
      .sort((a, b) => b.rect!.top - a.rect!.top)[0];
    replaceState(url, { ...$page.state, homeFlow: value });
    await tick();
    if (reference?.rect) {
      const current = document.querySelector(reference.selector)?.getBoundingClientRect();
      if (current?.height) window.scrollBy({ top: current.top - reference.rect.top, behavior: 'instant' });
    }
  }
</script>

<svelte:window onpointerdown={outside} onkeydown={e => { if (open && e.key === 'Escape') close(); }} />
<div class="flow-preview" class:docked bind:this={panel}>
  <button type="button" class="flow-trigger" bind:this={trigger} aria-label="Página inicial" title="Página inicial"
    aria-expanded={open} aria-controls="flow-options" onclick={() => open = !open}>
    <SlidersHorizontal size={15} aria-hidden="true" /> <span>Página inicial</span>
  </button>
  <div id="flow-options" hidden={!open} role="group" aria-label="Experiências da página inicial">
    <div class="top">Comparar versões
      <button type="button" aria-label="Fechar experiências" onclick={close}><X size={15} /></button>
    </div>
    <button type="button" role="switch" aria-checked={joined} class="toggle" onclick={toggle}>
      Viaturas em separadores<span aria-hidden="true">{joined ? 'On' : 'Off'}</span>
    </button>
    <div id="newsletter-picker">
      <a href="#newsletter" onclick={() => open = false}>Newsletter</a>
      <LayoutPicker label="Apresentação da newsletter" names={newsletterNames}
        controls="newsletter-view" selected={newsletterChoice($page)} onchoose={selectNewsletter} />
    </div>
  </div>
</div>

<style>
  .flow-preview {
    position: fixed;
    left: 286px;
    bottom: max(14px, env(safe-area-inset-bottom));
    z-index: 46;
    color: #fafafa;
    font: 510 13px/1.3 var(--site-font);
    letter-spacing: -.01em;
  }
  .flow-trigger, #flow-options {
    background: #141518f7;
    border: 1px solid #ffffff38;
    border-radius: 6px;
    box-shadow: 0 6px 24px #0003;
  }
  button, .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  button { color: inherit; background: transparent; padding: 0; border: 0; font: inherit; cursor: pointer; }
  button:focus-visible { outline: 2px solid white; outline-offset: -2px; }
  .flow-trigger { padding: 0 13px; min-height: 42px; }
  .flow-trigger :global(svg) { color: #ff4652; }
  #flow-options {
    position: absolute;
    bottom: calc(100% + 8px);
    left: 0;
    width: min(310px, calc(100vw - 24px));
    max-height: calc(100dvh - 88px);
    overflow: auto;
    --site-panel-bg: #ffffff06;
    --line: #ffffff26;
    --text: #fafafa;
    --bg: #141518;
    --muted: #d3d4d7;
    padding: 6px 14px;
    box-sizing: border-box;
  }
  .top { font-weight: 630; font-size: 15px; }
  .top button { height: 36px; width: 36px; justify-content: center; margin-right: -8px; }
  .toggle { min-height: 45px; width: 100%; border-top: 1px solid #ffffff20; }
  .toggle span { font-size: 12px; padding: 5px 0; width: 42px; border-radius: 5px; background: #333438; color: #d3d4d7; }
  .toggle[aria-checked=true] span { background: #fafaf8; color: #161719; }
  @media (hover: hover) { .toggle:hover, .top button:hover { color: #ff727b; } }
  @media (max-width: 1000px) {
    .flow-preview { left: 10px; bottom: max(10px, env(safe-area-inset-bottom)); }
    .flow-trigger { min-height: 36px; font-size: 12px; padding-inline: 9px; }
  }
  .docked { left: 0; }
  .docked #flow-options { left: 8px; }
  .docked .flow-trigger {
    justify-content: center;
    width: 24px;
    min-height: 48px;
    padding: 0;
    border-radius: 0 6px 6px 0;
  }
  .docked .flow-trigger span { display: none; }
  @media (max-width: 700px) {
    .docked .flow-trigger {
      width: 20px;
      position: relative;
    }
    .docked .flow-trigger::after {
      content: '';
      position: absolute;
      inset: -1px -5px -1px -1px;
    }
  }
  #newsletter-picker { padding-bottom: 8px; border-top: 1px solid var(--line); }
  #newsletter-picker a {
    display: inline-flex;
    align-items: center;
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 3px;
    min-height: 40px;
  }
  #newsletter-picker :global(.layouts) { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; }
  #newsletter-picker :global(.layouts button) { padding: 0; font-size: 13px; }
  @media (scripting: none) { .flow-preview { display: none; } }
</style>
