<script lang="ts">
  import DashboardPreview from './DashboardPreview.svelte';
  import { tick } from 'svelte';
  import { Check, ChevronDown, PanelsTopLeft } from 'lucide-svelte';
  import { layoutsFor, resolveLayout, type LayoutId } from './layouts';

  let {
    value,
    onPick,
    personal = false,
  }: { value: LayoutId; onPick: (id: LayoutId) => void; personal?: boolean } = $props();
  const id = $props.id();
  let open = $state(false);
  let holder: HTMLDivElement;
  let trigger: HTMLButtonElement;
  let menu: HTMLDivElement;
  const layouts = $derived(layoutsFor(personal));
  const active = $derived(resolveLayout(value, personal));
  const personalHints: Partial<Record<LayoutId, string>> = {
    original: 'Os meus pedidos, tarefas e vendas',
    panorama: 'Montra do stand',
    galeria: 'Comparar destaques',
  };

  function close(focus = false) {
    open = false;
    if (focus) trigger.focus({ preventScroll: true });
  }
  function focusItem(i: number) {
    const buttons = menu.querySelectorAll('button');
    const next = buttons[(i + buttons.length) % buttons.length];
    next?.focus({ preventScroll: true });
    if (next) {
      const offset = next.offsetTop;
      if (offset < menu.scrollTop) menu.scrollTop = Math.max(0, offset - 6);
      if (offset + next.offsetHeight > menu.scrollTop + menu.clientHeight)
        menu.scrollTop = offset + next.offsetHeight - menu.clientHeight + 6;
    }
  }
  async function show() {
    open = true;
    await tick();
    if (!open) return;
    focusItem(layouts.indexOf(active));
    if (!menu.contains(document.activeElement))
      requestAnimationFrame(() => {
        if (open && !menu.contains(document.activeElement)) focusItem(layouts.indexOf(active));
      });
  }
  function keydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        void show();
      }
      return;
    }
    const index = Array.from(menu.querySelectorAll('button')).findIndex((b) => b === event.target);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    const next = (
      { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: layouts.length - 1 } as Record<
        string,
        number
      >
    )[event.key];
    if (next != null) {
      event.preventDefault();
      focusItem(next);
    }
  }
  $effect(() => {
    if (!open) return;
    const controller = new AbortController();
    const { signal } = controller;
    const outside = (e: Event) => {
      if (!holder.contains(e.target as Node)) close();
    };
    const position = () => {
      const r = trigger.getBoundingClientRect();
      // Keep the entire list clear of both the shell and the bottom navigation.
      const bottom = (window.visualViewport?.height ?? innerHeight) - (innerWidth < 768 ? 78 : 15);
      const above = bottom - r.bottom < 170 && r.top > bottom - r.bottom;
      menu.classList.toggle('above', above);
      menu.style.setProperty(
        '--room',
        Math.max(100, (above ? r.top - 14 : bottom - r.bottom) - 8) + 'px',
      );
      menu.style.setProperty('--outset', Math.min(0, r.right - menu.offsetWidth - 10) + 'px');
    };
    position();
    document.addEventListener('pointerdown', outside, { signal });
    document.addEventListener('focusin', outside, { signal });
    menu.addEventListener('keydown', keydown, { signal });
    window.addEventListener('resize', position, { signal });
    window.addEventListener('scroll', position, { signal, passive: true });
    return () => controller.abort();
  });
</script>

<div class="chooser" bind:this={holder}>
  <button
    type="button"
    class="trigger"
    class:changed={value !== 'original'}
    aria-haspopup="menu"
    aria-expanded={open}
    aria-controls={id}
    aria-label={'Escolher vista · ' + active.name}
    title={'Escolher vista · ' + active.name}
    onclick={() => (open ? close() : show())}
    onkeydown={(e) => {
      if (!open) keydown(e);
    }}
    bind:this={trigger}
  >
    <PanelsTopLeft size={17} strokeWidth={1.7} aria-hidden="true" />
    <span
      >{#key value}<b>Vista</b>{/key}</span
    >
    <ChevronDown size={14} aria-hidden="true" />
  </button>
  <div
    {id}
    class="choices"
    class:open
    bind:this={menu}
    role="menu"
    aria-label="Vistas de Hoje"
    aria-hidden={!open}
    inert={!open}
  >
    <div class="title">Vista inicial</div>
    {#each layouts as view (view.id)}
      <button
        type="button"
        role="menuitemradio"
        data-view-id={view.id}
        aria-label={view.name}
        aria-checked={view.id === value}
        tabindex="-1"
        onclick={() => {
          close(true);
          onPick(view.id);
        }}
      >
        <div class="preview"><DashboardPreview layout={view.id} /></div>
        <span
          ><b>{view.name}</b><small
            >{personal ? (personalHints[view.id] ?? view.hint) : view.hint}</small
          ></span
        >
        {#if value === view.id}<Check size={17} aria-hidden="true" />{/if}
      </button>
    {/each}
  </div>
</div>

<style>
  .chooser {
    position: relative;
    z-index: 9;
    flex: none;
  }
  button {
    box-shadow: none;
    background: transparent;
    color: var(--color-text-muted);
    font: 500 13px/1.3 var(--font-sans);
    border: 0;
  }
  .trigger {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 38px;
    border: 1px solid var(--color-border);
    padding: 0 10px;
    border-radius: var(--radius-btn);
    color: var(--color-text);
  }
  .trigger span {
    min-width: 42px;
    display: grid;
  }
  .trigger b {
    font-weight: 550;
  }
  .trigger:is(:hover, [aria-expanded='true']) {
    border-color: var(--color-border-strong);
    background: var(--color-interaction-hover);
  }
  .trigger[aria-expanded='true'] :global(svg:last-child) {
    rotate: 180deg;
  }
  .choices {
    position: absolute;
    top: calc(100% + 8px);
    right: var(--outset, 0px);
    width: min(324px, calc(100vw - 20px));
    max-height: var(--room, 60dvh);
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    padding: 6px;
    border: 1px solid var(--color-border);
    border-radius: 22px;
    box-shadow: var(--shadow-floating, 0 22px 54px -14px #000b, 0 4px 14px #0004);
    background: var(--color-bg-elevated);
    transform-origin: top right;
  }
  .choices:global(.above) {
    top: auto;
    bottom: calc(100% + 8px);
    transform-origin: bottom right;
  }
  .choices:not(.open) {
    opacity: 0;
    pointer-events: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .choices:not(.open) {
      display: none;
    }
  }
  .title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font: 600 13px/1.2 var(--font-sans);
    color: var(--color-text);
    padding: 10px 10px 14px;
    margin-bottom: 4px;
    border-bottom: 1px solid var(--color-border);
  }

  .choices button {
    display: grid;
    grid-template-columns: min(22%, 62px) 1fr 18px;
    gap: 12px;
    align-items: center;
    padding: 10px;
    width: 100%;
    min-height: 59px;
    border-radius: 16px;
    text-align: left;
    scroll-margin-block: 0 !important;
  }
  .choices button span {
    display: grid;
    gap: 3px;
    min-width: 0;
  }
  .choices button b {
    font-size: 14px;
    font-weight: 690;
    color: var(--color-text);
  }
  .choices small {
    font-size: 12px;
  }
  .preview {
    aspect-ratio: 74/46;
    overflow: hidden;
    border-radius: 4px;
    box-shadow: 0 0 0 1px var(--color-border);
    opacity: 0.84;
  }
  .choices button[aria-checked='true'] {
    background: var(--color-bg-2);
  }
  .choices button:is(:hover, :focus-visible) {
    background: var(--color-interaction-hover);
  }
  .choices button:is(:hover, :focus-visible, [aria-checked='true']) .preview {
    color: var(--color-text);
    opacity: 1;
  }
  .choices button[aria-checked='true'] :global(svg:last-child) {
    color: var(--color-red-soft);
  }
  button:focus-visible {
    outline: 2px solid var(--color-text);
    outline-offset: -2px;
  }
  @container dashboard (width < 905px) {
    .trigger {
      width: 40px;
      padding: 0;
    }
    .trigger span,
    .trigger :global(svg:last-child) {
      display: none;
    }
  }
  @container dashboard (width < 550px) {
    .trigger {
      min-height: 44px;
      width: 44px;
    }
  }
  /* Inert and aria-hidden allow the fade-out without delaying focus on reopen. */
  @media (prefers-reduced-motion: no-preference) {
    .trigger :global(svg:last-child) {
      transition: rotate 360ms var(--ease-brand);
    }
    .choices button,
    .trigger,
    .preview {
      transition:
        background-color 0.22s,
        color 0.24s,
        border-color 0.2s,
        opacity 0.28s,
        translate 0.38s var(--ease-brand);
    }
    .choices button:is(:hover, :focus-visible) .preview {
      translate: 1px -1px;
      box-shadow: 0 0 0 1px var(--color-border-strong);
    }
    .choices {
      transition:
        opacity 210ms,
        transform 320ms var(--ease-brand);
    }
    .choices:not(.open) {
      transform: translateY(-5px) scale(0.986);
      transition:
        opacity 0.16s,
        transform 0.21s;
    }
    .trigger b {
      animation: switch 0.38s var(--ease-brand);
    }
    @keyframes switch {
      from {
        opacity: 0;
        translate: 0 4px;
      }
    }
  }
</style>
