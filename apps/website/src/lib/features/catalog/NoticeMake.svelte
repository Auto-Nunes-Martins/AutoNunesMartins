<script lang="ts">
  import { tick } from 'svelte';
  import { Check, ChevronDown } from 'lucide-svelte';
  import type { PublicCatalog } from '$lib/publicVehicles';
  import { brandLogo } from '$lib/brandLogos';

  let { brands, value, disabled, unconfirmed, write, commit }: {
    brands: PublicCatalog['facets']['brands'];
    value: string;
    disabled: boolean;
    unconfirmed: boolean;
    write: (text: string) => void;
    commit: (text: string) => void;
  } = $props();

  let root: HTMLDivElement;
  let input: HTMLInputElement;
  let open = $state(false);
  let above = $state(false);
  let index = $state(-1);
  const query = $derived(value.trim());
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const matches = $derived(brands.map(b => b.value).filter(name => !unconfirmed || fold(name).includes(fold(query))));
  const custom = $derived(query && !matches.some(name => fold(name) === fold(query)));
  const items = $derived([...matches, ...(custom ? [query] : [])]);

  function position() {
    if (!open) return;
    const rect = input.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const below = (viewport?.height ?? innerHeight) + top - rect.bottom - 16;
    const before = rect.top - top - 96;
    above = below < 220 && before > below;
    root.style.setProperty('--room', Math.max(70, above ? before : below) + 'px');
  }
  function show() {
    if (disabled) return;
    index = -1;
    open = true;
    position();
  }
  function outside(event: Event) {
    if (open && event.target instanceof Node && !root.contains(event.target)) open = false;
  }
  function confirm(name?: string) {
    commit(name ?? matches.find(item => fold(item) === fold(query)) ?? query);
    open = false;
    index = -1;
  }
  async function keydown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      if (open) event.stopPropagation();
      open = false;
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      confirm(open && index >= 0 ? items[index] : open && unconfirmed && matches.length === 1 ? matches[0] : undefined);
      return;
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    if (!open) show();
    if (!items.length) return;
    index = event.key === 'ArrowDown' ? (index + 1) % items.length : index <= 0 ? items.length - 1 : index - 1;
    await tick();
    const selected = root.querySelector<HTMLElement>('[aria-selected=true]');
    const list = root.querySelector('ul');
    if (!selected || !list) return;
    const rect = selected.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    if (rect.top < bounds.top) list.scrollTop -= bounds.top - rect.top;
    else if (rect.bottom > bounds.bottom) list.scrollTop += rect.bottom - bounds.bottom;
  }
  $effect(() => {
    if (!open) return;
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', position);
    return () => viewport?.removeEventListener('resize', position);
  });
</script>

<svelte:window onpointerdown={outside} onfocusin={outside} onresize={position} onscroll={position} />

<div class="make" bind:this={root} class:above>
  <input id="notice-make" aria-labelledby="notice-question" type="text" role="combobox" autocomplete="off" {disabled} {value}
    bind:this={input} placeholder="Escolher ou escrever" maxlength="100"
    aria-autocomplete="list" aria-controls="notice-brands" aria-expanded={open}
    aria-activedescendant={open && index >= 0 ? 'make-' + index : undefined}
    oninput={event => { write(event.currentTarget.value); show(); }} onclick={show} onkeydown={keydown} />
  <button type="button" class="confirm" {disabled}
    aria-label={unconfirmed ? 'Confirmar marca' : open ? 'Fechar marcas' : 'Mostrar marcas'}
    onclick={() => {
      if (unconfirmed) confirm();
      else if (open) open = false;
      else { input.focus({ preventScroll: true }); show(); }
    }}>
    {#if unconfirmed}<Check size={18} aria-hidden="true" />{:else}<ChevronDown size={16} aria-hidden="true" />{/if}
  </button>
  {#if open}
    <ul role="listbox" aria-label="Marcas" id="notice-brands">
      {#each items as item, i}
        {@const logo = brandLogo(item)}
        <li role="presentation">
          <button type="button" id={'make-' + i} role="option" tabindex="-1" aria-selected={i === index}
            onmousedown={e => e.preventDefault()} onclick={() => confirm(item)}>
            {#if logo}<img src={logo} width="22" height="18" alt="" />{/if}
            {custom && item === query ? 'Usar «' + item + '»' : item}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .make { position: relative; display: grid; gap: 6px; min-width: 0; }
  .make input { padding-right: 44px; width: 100%; }
  button { display: flex; align-items: center; cursor: pointer; border: 0; background: none; color: inherit; }
  button:focus-visible { outline: 2px solid var(--red); outline-offset: -2px; }
  .confirm { position: absolute; right: 0; bottom: 0; height: 44px; width: 44px; justify-content: center; }
  ul {
    position: absolute; z-index: 8; inset: calc(100% + 6px) 0 auto; margin: 0;
    max-height: min(250px,var(--room)); overflow-y: auto; scrollbar-width: thin;
    padding: 5px; background: var(--bg); border: 1px solid var(--line); border-radius: 9px;
    box-shadow: 0 10px 24px -8px #0005; list-style: none;
  }
  .above ul { inset: auto 0 50px; }
  li button {
    width: 100%; min-height: 44px; gap: 10px; padding: 6px 10px; border-radius: 5px;
    text-align: left; font: 480 14px/1.35 var(--site-font); overflow-wrap: anywhere;
  }
  li img { object-fit: contain; }
  :global(html[data-theme='dark']) img { filter: invert(1); }
  li button:is(:hover,[aria-selected=true]) { background: color-mix(in srgb,var(--text) 8%,transparent); }
  @media (prefers-reduced-motion: no-preference) {
    ul { animation: reveal 170ms ease-out; }
    @keyframes reveal { from { opacity: 0; } }
  }
</style>
