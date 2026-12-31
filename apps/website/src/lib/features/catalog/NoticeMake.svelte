<script lang="ts">
  import { tick } from 'svelte';
  import { Check, ChevronDown } from 'lucide-svelte';
  import { menuRoom, revealOptions } from '../ui/filterMenu';
  import { brandLogo } from '$lib/brandLogos';

  let { choices, model = false, value, disabled, unconfirmed, write, commit }: {
    choices: { value: string }[];
    model?: boolean;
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
  const listId = $derived(model ? 'notice-models' : 'notice-brands');
  const query = $derived(value.trim());
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const matches = $derived(choices.map(b => b.value).filter(name => !unconfirmed || fold(name).includes(fold(query))));
  const custom = $derived(query && !matches.some(name => fold(name) === fold(query)));
  const items = $derived([...matches, ...(custom ? [query] : [])]);

  function position() {
    if (!open) return;
    const { below, over: before } = menuRoom(input);
    // Keep the next step below the model field accessible when there is room above.
    above = (model && before >= 250) || (below < 250 && before > below);
    const room = Math.max(56, Math.min(276, above ? before : below));
    root.style.setProperty('--room', 12 + Math.floor((room - 12) / 44) * 44 + 'px');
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
    if (event.key === 'Tab') {
      open = false;
      return;
    }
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
    if (disabled) open = false;
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
    };
  });
</script>

<svelte:window onpointerdown={outside} onfocusin={outside} onresize={position} onscroll={position} />

<div class="make" bind:this={root} class:above class:open>
  <input id={model ? 'notice-model' : 'notice-make'} aria-labelledby="notice-question" type="text" role="combobox" autocomplete="off" {disabled} {value}
    bind:this={input} placeholder="Escolher ou escrever" maxlength="100"
    aria-autocomplete="list" aria-controls={open ? listId : undefined} aria-expanded={open}
    aria-activedescendant={open && index >= 0 ? listId + '-' + index : undefined}
    oninput={event => { write(event.currentTarget.value); show(); }} onclick={show} onkeydown={keydown} />
  <button type="button" class="confirm" {disabled}
    aria-label={model ? (open ? 'Fechar modelos' : 'Mostrar modelos') :
      unconfirmed ? 'Confirmar marca' : open ? 'Fechar marcas' : 'Mostrar marcas'}
    onclick={() => {
      if (!model && unconfirmed) confirm();
      else if (open) open = false;
      else { input.focus({ preventScroll: true }); show(); }
    }}>
    {#if !model && unconfirmed}<Check size={18} aria-hidden="true" />{:else}<ChevronDown size={16} aria-hidden="true" />{/if}
  </button>
  {#if open}
    <ul role="listbox" aria-label={model ? 'Modelos' : 'Marcas'} id={listId}
      class="select-list" class:above transition:revealOptions>
      {#each items as item, i}
        {@const logo = !model && brandLogo(item)}
        <li role="presentation">
          <button type="button" id={listId + '-' + i} role="option" tabindex="-1" aria-selected={i === index}
            onmousedown={e => e.preventDefault()} onclick={() => {
              if (model) {
                write(item);
                open = false;
                input.focus({ preventScroll: true });
              } else confirm(item);
            }}>
            {#if logo}<img src={logo} width="22" height="18" alt="" />{/if}
            {custom && item === query ? 'Usar «' + item + '»' : item}
          </button>
        </li>
      {:else}
        <li class="empty" role="option" aria-selected="false" aria-disabled="true">
          {model ? 'Escreva o modelo que procura' : 'Escreva a marca que procura'}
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
    max-height: var(--room, 232px); overflow-y: auto; scrollbar-width: thin;
    padding: 5px; background: var(--bg); border: 1px solid var(--line); border-radius: 9px;
    box-shadow: 0 10px 24px -8px #0005; list-style: none;
  }
  ul.above { inset: auto 0 50px; }
  .make:not(.open) ul { pointer-events: none; }
  .empty { color: var(--muted); font-size: 13px; padding: 10px; }
  .open .confirm :global(.lucide-chevron-down) { transform: rotate(180deg); }
  li button {
    width: 100%; min-height: 44px; gap: 10px; padding: 6px 10px; border-radius: 5px;
    text-align: left; font: 480 14px/1.35 var(--site-font); overflow-wrap: anywhere;
  }
  li img { object-fit: contain; }
  :global(html[data-theme='dark']) img { filter: invert(1); }
  li button:is(:hover,[aria-selected=true]) { background: color-mix(in srgb,var(--text) 8%,transparent); }
  @media (prefers-reduced-motion: no-preference) {
    .confirm :global(svg) { transition: transform 210ms cubic-bezier(.22,.7,.25,1); }
  }
</style>
