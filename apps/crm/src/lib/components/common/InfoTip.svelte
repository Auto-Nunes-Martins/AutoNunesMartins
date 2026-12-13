<script lang="ts">
  import { Info, Star } from 'lucide-svelte';
  import { onDestroy } from 'svelte';

  let { label, text, note }: { label: string; text: string; note?: string } = $props();
  const id = $props.id();
  let trigger: HTMLButtonElement;
  let tip: HTMLSpanElement;
  let opening: ReturnType<typeof setTimeout>;
  let closing: ReturnType<typeof setTimeout>;

  function position() {
    const anchor = trigger.getBoundingClientRect();
    const above = anchor.bottom + tip.offsetHeight + 12 > innerHeight;
    tip.style.top = (above ? anchor.top - tip.offsetHeight - 4 : anchor.bottom + 4) + 'px';
    tip.style.left = Math.max(8, Math.min(anchor.right, innerWidth - 8) - tip.offsetWidth) + 'px';
  }

  function show() {
    clearTimeout(opening);
    clearTimeout(closing);
    if (!trigger.isConnected || trigger.closest('[inert]')) return;
    tip.showPopover();
    position();
  }

  function hover(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    clearTimeout(closing);
    opening = setTimeout(show, 140);
  }

  function leave() {
    clearTimeout(opening);
    clearTimeout(closing);
    closing = setTimeout(() => {
      if (!trigger.matches(':focus-visible')) tip.hidePopover();
    }, 120);
  }

  function trackPosition() {
    if (tip.matches(':popover-open')) {
      position();
      window.addEventListener('scroll', position, true);
      window.addEventListener('resize', position);
    } else stopTracking();
  }

  function stopTracking() {
    clearTimeout(opening);
    clearTimeout(closing);
    window.removeEventListener('scroll', position, true);
    window.removeEventListener('resize', position);
  }
  onDestroy(() => {
    if (typeof window !== 'undefined') stopTracking();
  });
</script>

<button
  bind:this={trigger}
  type="button"
  aria-label={label}
  aria-describedby={id}
  popovertarget={id}
  onpointerenter={hover}
  onpointerdown={() => clearTimeout(opening)}
  onpointerleave={(event) => { if (event.pointerType !== 'touch') leave(); }}
  onfocus={() => { if (trigger.matches(':focus-visible')) show(); }}
  onblur={() => tip.hidePopover()}
>
  <Info size={16} aria-hidden="true" />
</button>
<span
  bind:this={tip}
  {id}
  role="tooltip"
  class:with-note={!!note}
  popover="auto"
  ontoggle={trackPosition}
  onpointerenter={() => clearTimeout(closing)}
  onpointerleave={leave}
>
  {text}
  {#if note}
    <span class="tip-note"><Star size={14} strokeWidth={1.8} aria-hidden="true" />{note}</span>
  {/if}
</span>

<style>
  button {
    display: grid;
    place-items: center;
    flex: none;
    width: 36px;
    height: 36px;
    margin: -6px -9px -6px 0;
    border-radius: 50%;
    box-shadow: none;
    color: var(--color-text-muted);
    cursor: help;
  }
  button:is(:hover, :focus-visible), button:has(+ :popover-open) {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  button:focus-visible { outline: 2px solid currentColor; }
  [popover] {
    position: fixed;
    inset: auto;
    margin: 0;
    width: min(272px, calc(100vw - 16px));
    padding: 10px 12px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-card);
    color: var(--color-text);
    background: var(--color-bg-elevated);
    box-shadow: var(--shadow-floating, 0 6px 20px #0004);
    font: 450 13px/1.5 var(--font-sans);
    text-align: left;
  }
  .with-note { width: min(320px, calc(100vw - 16px)); padding: 14px 16px; }
  .tip-note {
    display: grid;
    grid-template-columns: 14px 1fr;
    gap: 9px;
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid var(--color-border);
    color: var(--color-text-muted);
  }
  .tip-note :global(svg) { margin-top: 3px; }
  @media (prefers-reduced-motion: no-preference) {
    button { transition: color 200ms ease, background-color 220ms ease; }
    [popover] {
      opacity: 0;
      translate: 0 3px;
      transition: opacity 140ms ease, translate 160ms ease,
        display 160ms allow-discrete, overlay 160ms allow-discrete;
    }
    [popover]:popover-open {
      opacity: 1;
      translate: 0 0;
      transition-duration: 190ms, 220ms, 220ms, 220ms;
      @starting-style { opacity: 0; translate: 0 4px; }
    }
  }
</style>
