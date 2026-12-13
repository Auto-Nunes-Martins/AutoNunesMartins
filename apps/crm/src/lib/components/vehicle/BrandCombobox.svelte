<script lang="ts">
  import { vehicleBrands, searchVehicleBrands, registeredBrand } from '@anm/types';
  import { brandLogo } from '$lib/vehicles/brandLogos';
  import { ChevronDown, Search } from 'lucide-svelte';
  import { onDestroy, tick } from 'svelte';
  import { anchorSelectPanel } from '$lib/forms/selectPanel';
  import { simpleSelectMotion } from '$lib/forms/simpleSelectMotion';
  let { value = $bindable(''), name = 'brand' }: { value?: string; name?: string } = $props();
  const id = $props.id();
  let query = $state('');
  let open = $state(false);
  let rendered = $state(false);
  let navigation = $state<'keyboard' | 'pointer'>('keyboard');
  let control: HTMLDivElement;
  let list = $state<HTMLDivElement>();
  let motion: ReturnType<typeof simpleSelectMotion> | undefined;
  let release: (() => void) | undefined;
  let active = $state(0);
  let input: HTMLInputElement;
  let root: HTMLDivElement;
  let broken = $state<string[]>([]);
  const selected = $derived(registeredBrand(value));
  const results = $derived(searchVehicleBrands(query));
  $effect(() => {
    if (!rendered) query = selected?.name ?? value;
  });
  $effect(() => {
    input?.setCustomValidity(selected ? '' : 'Selecione uma marca registada na lista.');
  });
  function revealActive(center = false) {
    if (!list) return;
    const row = list.children[active] as HTMLElement | undefined;
    if (!row) return;
    if (center) {
      const precedingRows = Math.floor(list.clientHeight / row.offsetHeight / 2);
      list.scrollTop = row.offsetTop - 6 - precedingRows * row.offsetHeight;
    } else if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop - 6;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight + 6;
  }

  async function show(mode: typeof navigation, search = '') {
    navigation = mode;
    query = search;
    active = search ? 0 : Math.max(0, results.findIndex((brand) => brand.key === selected?.key));
    const wasOpen = open;
    open = rendered = true;
    await tick();
    if (!open || !list) return;
    if (!motion) {
      list.showPopover?.();
      release = anchorSelectPanel(control, list, vehicleBrands.length, close);
      motion = simpleSelectMotion(list);
    }
    revealActive(!wasOpen && Boolean(selected));
    if (wasOpen) motion.settle();
    else motion.run(1);
  }

  function close() {
    if (!open) return;
    open = false;
    function finish() {
      release?.();
      release = undefined;
      motion = undefined;
      list?.hidePopover?.();
      rendered = false;
    }
    if (motion) motion.run(0, finish);
    else finish();
  }
  onDestroy(() => {
    motion?.stop();
    release?.();
  });

  async function choose(brand: (typeof vehicleBrands)[number]) {
    value = brand.name;
    close();
    await tick();
    root.querySelector('input[type=hidden]')!.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.focus({ preventScroll: true });
  }
  function keydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') {
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) void show('keyboard');
      else {
        navigation = 'keyboard';
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % Math.max(results.length, 1);
        void tick().then(() => revealActive());
      }
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (results[active]) void choose(results[active]!);
    }
  }
</script>

<svelte:window onpointerdown={(e) => { if (open && !root.contains(e.target as Node)) close(); }} />

<div
  class="brand-picker"
  bind:this={root}
  onfocusout={(e) => {
    if (!root.contains(e.relatedTarget as Node)) close();
  }}
>
  <input type="hidden" {name} value={selected?.name ?? ''} />
  <div class="brand-control" bind:this={control}>
    {#if open}<span class="search-icon"><Search size={16} aria-hidden="true" /></span>{:else if selected?.logo && brandLogo(selected.logo) && !broken.includes(selected.logo)}
      <img
        src={brandLogo(selected.logo)}
        alt=""
        onerror={() => (broken = [...broken, selected!.logo!])}
      />
    {/if}
    <input
      bind:this={input}
      {id}
      class="brand-query"
      data-error-field={name}
      type="text"
      role="combobox"
      aria-label="Marca"
      aria-expanded={open}
      aria-controls={id + '-list'}
      aria-autocomplete="list"
      aria-activedescendant={open && results[active] ? id + '-' + results[active]!.key : undefined}
      autocomplete="off"
      required
      value={open ? query : selected?.name ?? value}
      placeholder={open ? 'Pesquisar…' : 'Pesquisar marca…'}
      onkeydown={keydown}
      oninput={(e) => {
        value = '';
        void show('keyboard', e.currentTarget.value);
      }}
      onclick={() => { if (!open) void show('pointer'); }}
    />
    <button
      type="button"
      class="brand-toggle"
      aria-label={open ? 'Fechar lista de marcas' : 'Abrir lista de marcas'}
      aria-expanded={open}
      aria-controls={id + '-list'}
      onclick={() => {
        if (open) close();
        else {
          input.focus({ preventScroll: true });
          void show('pointer');
        }
      }}
    >
      <ChevronDown size={16} aria-hidden="true" />
    </button>
  </div>
  {#if value && !selected}<p class="legacy" role="status">
      Marca antiga: {value}. Selecione uma marca da lista para guardar.
    </p>{/if}
  {#if rendered}
    <div
      bind:this={list}
      popover="manual"
      inert={!open}
      aria-hidden={!open}
      class="brand-list crm-simple-options"
      data-navigation={navigation}
      id={id + '-list'}
      role="listbox"
      aria-label="Marcas registadas"
    >
      {#each results as brand, i (brand.key)}
        <button
          type="button"
          role="option"
          tabindex="-1"
          id={id + '-' + brand.key}
          aria-selected={selected?.key === brand.key}
          data-active={active === i ? true : undefined}
          onpointermove={(event) => {
            if (event.pointerType === 'mouse' && (event.movementX || event.movementY)) {
              navigation = 'pointer';
              active = i;
            }
          }}
          onpointerdown={(e) => e.preventDefault()}
          onclick={() => choose(brand)}
        >
          <span class="logo"
            >{#if brand.logo && brandLogo(brand.logo) && !broken.includes(brand.logo)}<img
                src={brandLogo(brand.logo)}
                alt=""
                onerror={() => (broken = [...broken, brand.logo!])}
              />{:else}<span aria-hidden="true">{brand.name.slice(0, 2).toUpperCase()}</span
              >{/if}</span
          >
          <span class="option-label">{brand.name}</span>
        </button>
      {:else}<p role="status">Nenhuma marca encontrada. Escolha uma marca registada.</p>{/each}
    </div>
  {/if}
</div>

<style>
  .brand-picker {
    --brand-height: 44px;
    position: relative;
    min-width: 0;
    width: 100%;
    font-size: 14px;
  }
  .brand-control {
    display: flex;
    align-items: center;
    height: var(--brand-height);
    border: 1px solid var(--crm-field-edge, var(--color-border));
    border-radius: var(--crm-field-radius, var(--radius-btn));
    background: var(--color-control, var(--color-bg-0));
  }
  .brand-control:hover { border-color: var(--crm-field-hover); }
  .brand-control:focus-within, .brand-control:has([aria-expanded='true']) {
    border-color: var(--color-text-muted);
    box-shadow: var(--crm-field-ring);
  }
  .brand-control:has(:global(.brand-query[aria-invalid='true'])) {
    border-color: var(--color-red);
  }
  @media (prefers-reduced-motion: no-preference) {
    .brand-control { transition: border-color var(--crm-validation-motion), box-shadow 140ms; }
  }
  .brand-query {
    flex: 1;
    width: 100%;
    min-width: 0;
    background: transparent;
    border: 0;
    outline: 0;
    padding: 10px 12px;
    color: var(--color-text);
    font: inherit;
  }
  .brand-query[aria-expanded='false'] {
    caret-color: transparent;
  }
  .brand-toggle {
    display: grid;
    place-items: center;
    flex: 0 0 38px;
    height: 100%;
    background: transparent;
    border-radius: 0 var(--radius-btn) var(--radius-btn) 0;
    box-shadow: none;
    color: var(--color-text-muted);
    cursor: pointer;
    transition: color 140ms ease;
  }
  .brand-toggle:is(:hover, [aria-expanded='true']) {
    color: var(--color-text);
  }
  @media (prefers-reduced-motion: no-preference) {
    .brand-toggle :global(svg) {
      transition: rotate 180ms var(--ease-brand);
    }
    .brand-toggle[aria-expanded='true'] :global(svg) {
      rotate: 180deg;
    }
  }
  .brand-toggle:focus-visible {
    outline-offset: -3px;
  }
  @media (pointer: coarse) {
    .brand-query { font-size: 16px; }
  }
  img {
    width: 30px;
    height: 26px;
    object-fit: contain;
    filter: grayscale(1);
    flex-shrink: 0;
  }
  .brand-control > img {
    margin-left: 10px;
  }
  :global(:root:not([data-theme='light'])) img {
    filter: grayscale(1) invert(1);
  }
  .search-icon {
    margin-inline-start: 12px;
    display: grid;
    place-items: center;
    color: var(--color-text-muted);
  }
  .brand-list { z-index: 40; }
  .brand-list button {
    width: 100%;
    border: 0;
    background: transparent;
    text-align: start;
    column-gap: 12px;
  }
  .logo {
    width: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    color: var(--color-text-muted);
  }
  .legacy,
  .brand-list p {
    font-size: 12px;
    padding: 8px;
    color: var(--color-text-muted);
  }
</style>
