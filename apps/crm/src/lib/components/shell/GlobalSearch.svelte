<script lang="ts">
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { onMount, onDestroy } from 'svelte';
  import { ArrowRight, CornerDownLeft, Plus, Search, X } from 'lucide-svelte';
  import { primaryArea } from './destinations';
  import ModuleIcon from './ModuleIcon.svelte';
  import BrandLogo from '$lib/components/vehicle/BrandLogo.svelte';
  import { photoFallback } from '$lib/photos/vehicleImage';
  import { topbarTransition } from './panelTransition';
  import './topbarPanel.css';
  import {
    matchingAreas,
    invoiceResult,
    searchShortcuts,
    searchDetail,
    vehicleResult,
    safeSearchHit,
    rememberSearchHit,
    type SearchHit,
  } from './searchNavigation';
  let {
    userKey = '',
    onDismiss,
    recentHits = $bindable<SearchHit[]>([]),
  }: {
    userKey?: string;
    onDismiss?: () => void;
    recentHits?: SearchHit[];
  } = $props();
  type Payload = {
    vehicles: SearchHit[];
    customers: SearchHit[];
    tasks: SearchHit[];
    invoices: SearchHit[];
    opportunities: SearchHit[];
    total: number;
  };
  let query = $state(''),
    open = $state(false),
    loading = $state(false),
    error = $state('');
  let results = $state<Payload | null>(null),
    activeIndex = $state(-1);
  // Keep the last complete view in place while the next query is in flight.
  // Pending rows are inert and never participate in keyboard selection.
  let presented = $state('');
  let pointing = $state(false);
  let panelHeight = $state(0);
  let settled = $state(false);
  let loadedUserKey: string | undefined;
  let inputEl: HTMLInputElement, containerEl: HTMLDivElement;
  let listEl = $state<HTMLDivElement>();
  let listHeight = $state(0);
  const uid = $props.id(),
    listId = uid + '-results';
  const cache = new Map<string, { results: Payload; time: number }>();
  let debounce: ReturnType<typeof setTimeout> | undefined,
    controller: AbortController | undefined,
    generation = 0;
  const needle = $derived(query.trim());
  const allowedShortcut = (hit: SearchHit) =>
    (hit.href !== '/viaturas/nova' || $page.data?.access?.createVehicle) &&
    (hit.href !== '/dashboard' || $page.data?.access?.dashboard !== 'off');
  const pending = $derived(presented !== needle);
  const waiting = $derived(loading && (pending || !!error));
  const areas = $derived(matchingAreas(presented).filter(allowedShortcut));
  const groups = $derived(
    presented
      ? results
        ? [
            { label: 'Acesso rápido', hits: areas },
            { label: 'Viaturas', hits: results.vehicles },
            { label: 'Faturas de venda', hits: results.invoices },
            { label: 'Clientes', hits: results.customers },
            { label: 'Pedidos em aberto', hits: results.opportunities },
            { label: 'Tarefas', hits: results.tasks },
          ].filter((group) => group.hits.length)
        : []
      : [
          { label: 'Recentes nesta sessão', hits: recentHits.filter(allowedShortcut) },
          { label: 'Acesso rápido', hits: searchShortcuts.filter(allowedShortcut) },
        ].filter((group) => group.hits.length),
  );
  const flat = $derived(pending ? [] : groups.flatMap((group) => group.hits));
  const status = $derived(
    error ||
      (waiting
        ? 'A pesquisar…'
        : !needle
          ? ''
          : !flat.length
            ? 'Sem resultados para esta pesquisa.'
            : flat.length === 1
              ? '1 resultado'
              : `${flat.length} resultados`),
  );
  function cancelRequest() {
    clearTimeout(debounce);
    controller?.abort();
    generation += 1;
    loading = false;
  }
  function close() {
    open = false;
    settled = false;
    cancelRequest();
    activeIndex = -1;
  }
  function clear() {
    cancelRequest();
    query = '';
    presented = '';
    results = null;
    error = '';
    activeIndex = -1;
    open = true;
    inputEl?.focus();
  }
  export function focus() {
    inputEl?.focus({ preventScroll: true });
    reveal();
  }
  export function reset() {
    close();
    query = '';
    presented = '';
    results = null;
    error = '';
  }
  async function search(value: string) {
    const current = ++generation;
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;

    loading = true;
    try {
      const response = await sessionFetch(
        crmPath(`/api/search?q=${encodeURIComponent(value)}&limit=5`),
        { signal, headers: { accept: 'application/json' } },
      );
      if (!response.ok) throw new Error('Pesquisa indisponível. Tente novamente.');
      const data = (await response.json()) as Payload;
      if (signal.aborted || current !== generation || value !== query.trim()) return;
      if (![data.vehicles, data.customers, data.tasks].every(Array.isArray))
        throw new Error('Resposta de pesquisa inválida.');
      const selected = flat[activeIndex]?.href;
      error = '';
      presented = value;
      results = {
        ...data,
        vehicles: data.vehicles.filter(safeSearchHit),
        customers: data.customers.filter(safeSearchHit),
        tasks: data.tasks.filter(safeSearchHit),
        opportunities: (data.opportunities ?? []).filter(safeSearchHit),
        invoices: (data.invoices ?? [])
          .filter(safeSearchHit)
          .map((hit) =>
            /^\/vendas\/[^/?#]+$/.test(hit.href)
              ? { ...hit, href: hit.href + '?secao=documentos#ficheiros' }
              : hit,
          ),
      };
      cache.delete(value);
      cache.set(value, { results, time: Date.now() });
      if (cache.size > 50) cache.delete(cache.keys().next().value!);
      activeIndex = selected ? flat.findIndex((hit) => hit.href === selected) : -1;
    } catch {
      if (signal.aborted || current !== generation) return;
      if (presented === value && results) return;
      presented = value;
      results = null;
      activeIndex = -1;
      error = 'Pesquisa indisponível. Tente novamente.';
    } finally {
      if (current === generation) loading = false;
    }
  }
  function onInput(event: Event & { currentTarget: HTMLInputElement }) {
    query = event.currentTarget.value;
    cancelRequest();
    activeIndex = -1;
    open = true;
    const value = query.trim();
    const cached = cachedResult(value);
    if (!value || cached) {
      presented = value;
      results = cached ?? null;
      error = '';
    }
    if (value && !cached) {
      loading = true;
      debounce = setTimeout(() => void search(value), 135);
    }
  }

  function cachedResult(value: string) {
    const hit = cache.get(value);
    return hit && Date.now() - hit.time < 4000 ? hit.results : null;
  }

  function reveal() {
    if (open) return;
    open = true;
    if (needle && !cachedResult(needle)) void search(needle);
  }

  function searchStock() {
    if (needle)
      void pick({
        id: 'query',
        primary: needle,
        secondary: 'Pesquisa no stock',
        href: '/viaturas?q=' + encodeURIComponent(needle),
      });
  }

  async function pick(hit: SearchHit) {
    if (!safeSearchHit(hit)) return;
    close();
    try {
      await goto(crmPath(hit.href));
      const target = new URL(crmPath(hit.href), location.origin);
      if (location.pathname + location.search === target.pathname + target.search) {
        if (hit.id !== 'query') recentHits = rememberSearchHit(recentHits, hit);
        query = '';
        presented = '';
        results = null;
        error = '';
      }
    } catch {
      /* The unsaved-changes guard can cancel navigation; keep the typed query. */
    }
  }
  function keydown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (onDismiss) onDismiss();
      else close();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      reveal();
      if (!flat.length) return;
      pointing = false;
      activeIndex =
        event.key === 'ArrowDown'
          ? Math.min(flat.length - 1, activeIndex + 1)
          : activeIndex < 0
            ? flat.length - 1
            : Math.max(0, activeIndex - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (open && flat[activeIndex]) void pick(flat[activeIndex]!);
      else if (open && !pending && !error && !results?.total && areas[0]) void pick(areas[0]);
      else searchStock();
    }
  }
  $effect(() => {
    if (!open || pending || !presented || !results) return;
    const hits = results.vehicles.filter((hit) => hit.hasPhoto && hit.thumbnailUrl === undefined);
    if (!hits.length) return;
    const request = new AbortController();
    const query = new URLSearchParams({ q: presented, limit: '5', thumbnails: '1' });
    const timer = setTimeout(async () => {
      try {
        const response = await sessionFetch(crmPath('/api/search?' + query), {
          signal: request.signal,
          headers: { accept: 'application/json' },
        });
        if (!response.ok) return;
        const { thumbnails } = (await response.json()) as {
          thumbnails?: Pick<SearchHit, 'id' | 'thumbnailUrl' | 'thumbnailOriginalUrl'>[];
        };
        if (request.signal.aborted || !Array.isArray(thumbnails)) return;
        for (const hit of hits) {
          const photo = thumbnails.find((item) => item.id === hit.id);
          hit.thumbnailUrl = photo?.thumbnailUrl ?? null;
          hit.thumbnailOriginalUrl = photo?.thumbnailOriginalUrl ?? null;
        }
      } catch {
        // The text results and brand marks remain usable without Storage.
      }
    }, 75);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  });
  $effect(() => {
    const nextUser = userKey;
    if (loadedUserKey !== undefined && loadedUserKey !== nextUser) recentHits = [];
    loadedUserKey = nextUser;
    cancelRequest();
    cache.clear();
    query = '';
    presented = '';
    results = null;
    error = '';
    open = false;
  });
  $effect(() => {
    if (presented === needle && listEl) listEl.scrollTop = 0;
  });
  $effect(() => {
    if (!listHeight || pointing || activeIndex < 0 || !listEl) return;
    const item = listEl.querySelector<HTMLElement>('[data-search-idx="' + activeIndex + '"]');
    if (!item) return;
    // The row may still be sliding in. Its layout position is already final,
    // while a visual bounding box would leave its bottom under the footer.
    const inset = Math.min(5, Math.max(0, Math.floor((listHeight - item.offsetHeight) / 2)));
    const top = item.offsetTop - inset;
    const bottom = item.offsetTop + item.offsetHeight + inset;
    if (top < listEl.scrollTop || item.offsetHeight > listHeight) listEl.scrollTop = top;
    else if (bottom > listEl.scrollTop + listHeight) listEl.scrollTop = bottom - listHeight;
  });
  let shortcutLabel = $state('Ctrl K');
  onMount(() => {
    if (/Mac|iPhone|iPad|iPod/.test(navigator.platform)) shortcutLabel = '⌘K';
    const outside = (event: PointerEvent) => {
      if (!containerEl.contains(event.target as Node)) close();
    };
    const shortcut = (event: KeyboardEvent) => {
      if (document.querySelector('dialog:modal')) return;
      if (!inputEl?.getClientRects().length || inputEl.closest('[inert]')) return;
      const target = document.activeElement;
      if (
        event.key === 'Escape' &&
        open &&
        !event.defaultPrevented &&
        containerEl.contains(target)
      ) {
        event.preventDefault();
        if (onDismiss) onDismiss();
        else {
          inputEl.focus({ preventScroll: true });
          close();
        }
        return;
      }
      if (
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') ||
        (event.key === '/' &&
          !(
            target instanceof HTMLElement &&
            target.closest('input,textarea,select,[contenteditable="true"]')
          ))
      ) {
        event.preventDefault();
        inputEl.focus();
        inputEl.select();
        reveal();
      }
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', shortcut);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', shortcut);
    };
  });
  onDestroy(cancelRequest);
</script>

<div
  bind:this={containerEl}
  class="gs-root relative flex-1 min-w-0 max-w-[540px] mx-2"
  onfocusout={(event) => {
    if (event.relatedTarget instanceof Node && !containerEl.contains(event.relatedTarget)) close();
  }}
>
  <div class="gs-input-shell" class:is-open={open}>
    <span class="gs-lens" class:waiting aria-hidden="true">
      <Search size={19} aria-hidden="true" />
    </span>
    <span class="sr-only" id={uid + '-scope'}
      >Pesquisar viaturas, clientes, pedidos, faturas ou tarefas.</span
    >
    <input
      bind:this={inputEl}
      value={query}
      oninput={onInput}
      onclick={reveal}
      onfocus={reveal}
      onkeydown={keydown}
      type="search"
      maxlength="80"
      role="combobox"
      aria-autocomplete="list"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={open ? listId : undefined}
      aria-activedescendant={open && activeIndex >= 0 && flat[activeIndex]
        ? `${uid}-option-${activeIndex}`
        : undefined}
      placeholder="Pesquisar no CRM"
      aria-describedby={uid + '-scope'}
      class="flex-1 min-w-0 bg-transparent px-3 text-[13px] outline-none placeholder:text-[var(--color-text-faint)]"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
      spellcheck="false"
      aria-label="Pesquisar"
    />

    {#if query}<button type="button" onclick={clear} class="gs-clear" aria-label="Limpar pesquisa"
        ><X size={16} aria-hidden="true" /></button
      >{:else}<kbd class="gs-kbd-hint">{shortcutLabel}</kbd>{/if}
  </div>
  {#if open}
    <div
      class="topbar-panel gs-dropdown"
      class:settled
      transition:topbarTransition={{ reveal: true }}
      onintroend={() => (settled = open)}
      onoutroend={() => (panelHeight = 0)}
      style:height={panelHeight ? panelHeight + 2 + 'px' : 'auto'}
    >
      <div class="gs-frame" bind:offsetHeight={panelHeight}>
        <div class="sr-only" role="status">{pending ? 'A pesquisar…' : status}</div>
        <div
          class="gs-scroll"
          bind:this={listEl}
          bind:clientHeight={listHeight}
          class:pending
          inert={pending}
        >
          {#if error}
            <div class="gs-message">
              <strong>Pesquisa indisponível</strong>
              <button
                type="button"
                disabled={loading}
                onclick={() => {
                  inputEl.focus({ preventScroll: true });
                  void search(needle);
                }}>Tentar novamente</button
              >
            </div>
          {:else if presented && !groups.length}
            <div class="gs-message">
              <strong>Sem resultados</strong>
              <span>Experimente outro nome, matrícula ou número de fatura.</span>
            </div>
          {/if}
          {#if !presented && recentHits.some(allowedShortcut)}
            <div class="gs-recent-tools">
              <span>Recentes nesta sessão</span>
              <button
                type="button"
                onclick={() => {
                  recentHits = [];
                  activeIndex = -1;
                  inputEl.focus({ preventScroll: true });
                }}>Limpar recentes</button
              >
            </div>
          {/if}
          <div
            id={listId}
            role="listbox"
            aria-busy={waiting}
            aria-label={presented ? 'Resultados da pesquisa' : 'Recentes e acesso rápido'}
          >
            {#each groups as group, groupIndex (group.label)}
              {@const shortcuts = group.label === 'Acesso rápido'}
              {@const start = groups
                .slice(0, groupIndex)
                .reduce((count, item) => count + item.hits.length, 0)}
              <div class="gs-group" role="group" aria-label={group.label}>
                {#if presented || shortcuts}
                  <div class="gs-group-header" aria-hidden="true">
                    {group.label}
                    {#if presented}<span>{group.hits.length}</span>{/if}
                  </div>
                {/if}
                {#each group.hits as hit, localIndex (hit.href)}
                  {@const vehicle = vehicleResult(hit)}
                  {@const invoice = invoiceResult(hit)}
                  {@const photo = hit.thumbnailUrl ?? hit.thumbnailOriginalUrl}
                  {@const area = primaryArea(hit.href)}
                  {@const index = start + localIndex}
                  <button
                    type="button"
                    role="option"
                    tabindex="-1"
                    id={`${uid}-option-${index}`}
                    data-search-idx={index}
                    aria-selected={index === activeIndex}
                    onpointermove={(event) => {
                      if (event.pointerType !== 'mouse') return;
                      pointing = true;
                      activeIndex = index;
                    }}
                    onpointerleave={() => {
                      if (pointing && activeIndex === index) activeIndex = -1;
                    }}
                    onmousedown={(event) => event.preventDefault()}
                    onclick={() => void pick(hit)}
                    class="gs-item"
                    class:is-vehicle={!!vehicle}
                    class:is-active={index === activeIndex}
                  >
                    <span class="gs-item-icon" aria-hidden="true">
                      <span class="gs-symbol">
                        {#if vehicle?.brand}<BrandLogo name={vehicle.brand} size={24} />{/if}
                        {#if hit.href === '/viaturas/nova'}<Plus
                            size={18}
                            aria-hidden="true"
                          />{:else if area}<ModuleIcon type={area} size={19} />{:else}<Search
                            size={18}
                            aria-hidden="true"
                          />{/if}
                      </span>
                      {#if photo}
                        {#key photo}
                          <img
                            src={photo}
                            alt=""
                            decoding="async"
                            class="gs-photo"
                            use:photoFallback={hit.thumbnailOriginalUrl ?? null}
                            onload={(event) => event.currentTarget.classList.add('loaded')}
                          />
                        {/key}
                      {/if}
                    </span>
                    <span class="gs-item-body">
                      <span class="gs-item-title" title={hit.primary}>{hit.primary}</span>
                      {#if vehicle}
                        <span class="gs-item-sub vehicle-meta">
                          <span class="vehicle-year">{vehicle.year}</span>
                          <span
                            class="vehicle-status"
                            data-status={vehicle.status}
                            title={vehicle.label}>{vehicle.label}</span
                          >
                        </span>
                      {:else if invoice}
                        <span class="gs-item-sub invoice-vehicle">
                          <span title={invoice.model}>{invoice.model}</span>
                          <span>· {invoice.plate}</span>
                        </span>
                      {:else if !shortcuts && hit.secondary}
                        <span class="gs-item-sub">{searchDetail(hit)}</span>
                      {/if}
                    </span>
                    {#if vehicle?.plate}
                      <span class="gs-plate"
                        ><span class="sr-only">Matrícula </span>{vehicle.plate}</span
                      >
                    {:else if vehicle?.vin}
                      <span class="gs-vin" title={'VIN ' + vehicle.vin}>
                        <span>VIN</span>
                        <bdi>{vehicle.vin}</bdi>
                      </span>
                    {/if}
                    {#if shortcuts && hit.secondary}
                      <span class="gs-hint" aria-hidden="true">{hit.secondary}</span>
                    {/if}
                    <CornerDownLeft class="gs-item-arrow" size={15} aria-hidden="true" />
                  </button>
                {/each}
              </div>
            {/each}
          </div>
        </div>
        <div class="gs-footer">
          {#if presented}
            <button type="button" onclick={searchStock}>
              <ModuleIcon type="viaturas" size={18} /> Pesquisar no stock
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          {:else}
            <span><kbd>↑</kbd><kbd>↓</kbd> Navegar</span>
            <span><kbd>↵</kbd> Abrir</span>
          {/if}
          <span class="gs-escape"><kbd>Esc</kbd> Fechar</span>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .gs-input-shell {
    position: relative;
    display: flex;
    align-items: center;
    height: 44px;
    padding: 0 12px;
    border-radius: 22px;
    border: 1px solid var(--color-border);
    background: var(--color-bg-1);
    transition:
      border-color 170ms ease-out,
      box-shadow 210ms var(--ease-brand);
  }
  .gs-lens {
    display: grid;
    place-items: center;
    flex: none;
    color: var(--color-text-faint);
  }
  .gs-lens::after {
    content: '';
    grid-area: 1/1;
    width: 16px;
    height: 16px;
    opacity: 0;
    border-radius: 50%;
    border: 1.5px solid var(--color-border-strong);
    border-top-color: currentColor;
  }
  .gs-root .gs-input-shell:focus-within {
    border-color: var(--brand-focus);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand-focus) 14%, transparent);
  }
  .gs-lens :global(svg) {
    grid-area: 1/1;
  }
  .gs-input-shell:focus-within .gs-lens {
    color: var(--color-text);
  }
  .gs-input-shell:focus-within .gs-kbd-hint {
    opacity: 0.55;
  }
  .gs-root {
    --gs-list-max-height: max(80px, calc(81dvh - 134px));
    min-width: 0;
  }
  .gs-clear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 44px;
    min-height: 44px;
    border-radius: 100%;
    padding: 0;
    margin-right: -12px;
  }
  .gs-input-shell:hover,
  .gs-input-shell.is-open {
    border-color: var(--color-border-strong);
  }

  /* Hide the browser's built-in clear button on type="search" — we render
     our own X chip below so the native one would just duplicate it. */
  .gs-input-shell input::-webkit-search-cancel-button,
  .gs-input-shell input::-webkit-search-decoration {
    -webkit-appearance: none;
    appearance: none;
  }
  .gs-input-shell input {
    appearance: textfield;
    -moz-appearance: textfield;
  }
  @media (pointer: coarse) {
    .gs-input-shell input {
      font-size: 16px;
    }
  }

  .gs-kbd-hint {
    display: none;
    align-items: center;
    padding: 2px 6px;
    border: 1px solid var(--color-border);
    border-radius: 3px;
    color: var(--color-text-faint);
    font-family: 'JetBrains Mono', monospace;
    font-size: 10px;
    transition: opacity 170ms ease-out;
    user-select: none;
  }
  @media (min-width: 640px) {
    .gs-kbd-hint {
      display: inline-flex;
    }
  }

  .gs-dropdown {
    container-type: inline-size;
    position: absolute;
    inset-inline: 0;
    top: calc(100% + 8px);
    z-index: 30;
    background: var(--panel-well);
  }
  .gs-scroll {
    position: relative;
    max-height: min(460px, var(--gs-list-max-height));
    overflow-y: auto;
    padding: 5px 7px 7px;
  }
  .gs-scroll.pending {
    opacity: 0.58;
  }
  .gs-item:global([data-crm-press]) .gs-symbol {
    color: var(--brand-text);
  }
  @media (prefers-reduced-motion: no-preference) {
    .gs-symbol {
      transition: scale 0.18s var(--ease-brand);
    }
    .gs-item:global([data-crm-press]) .gs-symbol {
      scale: 0.85;
      transition-duration: 65ms;
    }
  }
  .gs-group + .gs-group {
    border-top: 1px solid var(--panel-rule);
    margin-top: 6px;
    padding-top: 2px;
  }
  .gs-group-header,
  .gs-recent-tools {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    min-height: 38px;
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-muted);
  }
  .gs-group-header span {
    font-weight: 500;
    color: var(--color-text-faint);
    font-variant-numeric: tabular-nums;
  }
  .gs-recent-tools {
    justify-content: space-between;
    padding-right: 4px;
  }
  .gs-item {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 44px;
    padding: 10px 12px;
    text-align: left;
    border-radius: var(--radius-card);
    cursor: pointer;
  }
  .gs-item.is-active,
  .gs-item:focus-visible,
  .gs-item:global([data-crm-press]) {
    background: var(--brand-faint);
  }
  .gs-item-icon {
    display: grid;
    place-items: center;
    flex: 0 0 22px;
    color: var(--color-text-muted);
  }
  .gs-item.is-active .gs-item-icon {
    color: var(--brand-text);
  }
  .gs-symbol {
    display: grid;
    place-items: center;
  }
  .gs-symbol :global(img + svg) {
    display: none;
  }
  .is-vehicle {
    padding-block: 8px;
    min-height: 60px;
    gap: 12px;
  }
  .is-vehicle .gs-item-icon {
    position: relative;
    --square: 44px;
    --landscape: 70px;
    height: var(--square);
    flex-basis: var(--square);
    overflow: hidden;
    border-radius: 6px;
    background: var(--color-bg-2);
  }
  .is-vehicle.is-active .gs-item-icon:has(.gs-photo:global(.loaded)) {
    flex-basis: var(--landscape);
  }
  .is-vehicle .gs-item-icon::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    border: 1px solid var(--color-border);
  }
  /* Only the opening changes size. The photo keeps the same crop and pixel density. */
  .gs-photo {
    position: absolute;
    top: 0;
    left: calc((100% - var(--landscape)) / 2);
    width: var(--landscape);
    max-width: none;
    height: 100%;
    object-fit: cover;
    background: var(--color-bg-2);
    opacity: 0;
  }
  .gs-photo:global(.loaded) {
    opacity: 1;
  }
  .is-vehicle .gs-item-title {
    display: block;
    font-size: 14px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .is-vehicle .vehicle-meta {
    display: flex;
    align-items: baseline;
    gap: 2px 10px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .vehicle-status {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .vehicle-status::before {
    content: '';
    display: inline-block;
    margin: 0 6px 2px 0;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--color-text-faint);
  }
  .vehicle-status[data-status='AVAILABLE']::before {
    background: var(--color-success);
  }
  .vehicle-status:is([data-status='RESERVED'], [data-status='DOCS_PENDING'])::before {
    background: var(--color-warning);
  }
  .gs-plate {
    border: 1px solid var(--color-border-strong);
    border-radius: 4px;
    padding: 4px 7px;
    color: var(--color-text);
    background: var(--color-bg-1);
    font: 600 12px/1.2 var(--font-sans);
    letter-spacing: 0.035em;
    font-variant-numeric: tabular-nums;
    max-width: 35%;
    white-space: nowrap;
  }
  .gs-vin {
    text-align: right;
    font: 550 12px/1.45 var(--font-sans);
    font-variant-numeric: tabular-nums;
    max-width: 32%;
  }
  .gs-vin span {
    font-size: 10px;
    color: var(--color-text-muted);
    letter-spacing: 0.05em;
  }
  .gs-vin bdi {
    display: block;
    direction: rtl;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .gs-hint {
    display: none;
  }
  @media (min-width: 1280px) and (hover: hover) {
    .gs-hint {
      display: block;
      color: var(--color-text-muted);
      font-size: 12px;
      opacity: 1;
      max-width: 44%;
      text-overflow: ellipsis;
      white-space: nowrap;
      overflow: hidden;
    }
  }
  .gs-item :global(.gs-item-arrow) {
    flex: none;
    color: var(--color-text-muted);
    opacity: 0;
    transform: translateX(-3px);
  }
  .gs-item.is-active :global(.gs-item-arrow) {
    opacity: 1;
    transform: none;
  }
  .gs-item-body {
    display: grid;
    gap: 4px;
    min-width: 0;
    flex: 1;
    line-height: 1.4;
  }
  .gs-item-title {
    font-size: 14px;
    font-weight: 645;
  }
  .gs-item-sub {
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .gs-item-sub,
  .gs-item-title {
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
  .gs-item-sub.invoice-vehicle {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 1px 5px;
  }
  .invoice-vehicle span:first-child {
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .invoice-vehicle span:last-child {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .gs-message {
    display: grid;
    justify-items: center;
    gap: 6px;
    padding: 26px 12px;
    text-align: center;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .gs-message strong {
    font-size: 14px;
    color: var(--color-text);
    font-weight: 600;
  }
  .gs-message button {
    border: 1px solid var(--color-border);
    margin-top: 4px;
  }
  .gs-frame {
    padding-bottom: 44px;
  }
  @container (max-width: 385px) {
    .gs-plate {
      padding: 4px 5px;
      font-size: 11.5px;
    }
    .gs-item :global(.gs-item-arrow),
    .gs-hint {
      display: none;
    }
    .is-vehicle .gs-item-icon {
      --square: 40px;
      --landscape: 60px;
    }
    .is-vehicle .vehicle-meta {
      column-gap: 7px;
    }
  }
  @container (max-width: 481px) {
    .gs-scroll .gs-item.is-vehicle {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr) max-content;
      align-items: center;
      gap: 4px 9px;
    }
    .gs-item.is-vehicle .gs-item-body {
      display: contents;
    }
    .gs-item.is-vehicle .gs-item-title {
      grid-area: 1/2/2/-1;
      white-space: normal;
      display: -webkit-box;
      line-height: 1.28;
      font-size: 14px;
      font-weight: 690;
    }
    .gs-item.is-vehicle .gs-item-icon {
      grid-area: 1/1/3;
      align-self: stretch;
      width: var(--landscape);
      height: auto;
      min-height: 44px;
      border-radius: 10px;
    }
    .gs-item.is-vehicle .gs-photo {
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .gs-item.is-vehicle .vehicle-meta {
      grid-area: 2/2;
      white-space: normal;
      font-size: 12px;
      line-height: 1.28;
    }
    .gs-item.is-vehicle .vehicle-status {
      text-overflow: clip;
      white-space: normal;
    }
    .is-vehicle :is(.gs-plate, .gs-vin) {
      grid-area: 2/3;
      max-width: 100%;
      align-self: center;
    }
    .gs-item.is-vehicle :global(.gs-item-arrow) {
      display: none;
    }
  }
  @container (max-width: 334px) {
    .is-vehicle .gs-item-icon {
      --landscape: 54px;
    }
    .gs-scroll .is-vehicle {
      gap: 7px;
      padding-inline: 6px;
    }
    .is-vehicle .vehicle-meta {
      font-size: 11.5px;
      column-gap: 6px;
    }
    .gs-vin {
      max-width: 70px;
    }
  }
  @container (max-width: 416px) {
    .vehicle-meta:has([data-status='RETURNED'], [data-status='DOCS_PENDING']) .vehicle-year {
      display: none;
    }
  }
  .gs-footer {
    position: absolute;
    inset: auto 0 0;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 16px;
    height: 44px;
    color: var(--color-text-muted);
    font-size: 11.5px;
    border-top: 1px solid var(--color-border);
    background: var(--color-bg-1);
  }
  .gs-footer span,
  .gs-footer button {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .gs-footer .gs-escape {
    margin-left: auto;
  }
  .gs-footer kbd {
    display: grid;
    place-items: center;
    font: 500 11px/1 var(--font-sans);
    min-width: 18px;
    height: 19px;
    padding: 0 4px;
    border-radius: 4px;
    background: var(--color-bg-2);
    border: 1px solid var(--color-border);
  }
  .gs-footer button,
  .gs-message button,
  .gs-recent-tools button {
    min-height: 44px;
    padding-inline: 8px;
    border-radius: var(--radius-btn);
    font-size: 12px;
    font-weight: 500;
  }
  .gs-footer button {
    margin-left: -8px;
    gap: 8px;
    color: var(--color-text);
  }
  .gs-footer button:hover,
  .gs-message button:hover,
  .gs-recent-tools button:hover,
  .gs-clear:hover {
    color: var(--color-text);
    background: var(--panel-highlight, var(--color-interaction-hover));
  }
  @media (pointer: coarse), (max-width: 639px) {
    .gs-frame:not(:has(.gs-footer button)) {
      padding-bottom: 0;
    }
    .gs-footer:not(:has(button)),
    .gs-footer span,
    .gs-item :global(.gs-item-arrow) {
      display: none;
    }
    .gs-footer button,
    .gs-message button,
    .gs-recent-tools button,
    .gs-clear {
      min-height: 44px;
    }
    .gs-clear {
      flex-basis: 44px;
    }
    .gs-footer button {
      flex: 1;
      justify-content: space-between;
      margin: 0;
      padding: 0;
    }
    .gs-footer button :global(svg:first-child) {
      display: none;
    }
    .gs-item {
      gap: 10px;
      padding-inline: 9px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .gs-dropdown {
      transition: height 245ms cubic-bezier(0.24, 0.74, 0.24, 1);
    }
    .gs-scroll {
      transition: opacity 150ms ease;
    }
    .gs-scroll.pending {
      transition-delay: 330ms;
    }
    .gs-lens {
      transition: color 170ms ease;
    }
    .gs-lens :global(svg),
    .gs-lens::after {
      transition: opacity 140ms ease;
    }
    .gs-lens.waiting :global(svg),
    .gs-lens.waiting::after {
      transition-delay: 330ms;
    }
    .gs-lens.waiting :global(svg) {
      opacity: 0;
    }
    .gs-lens.waiting::after {
      opacity: 1;
      animation: search-progress 850ms linear infinite;
    }
    .settled :is(.gs-item, .gs-message, .gs-group-header, .gs-recent-tools) {
      transition:
        opacity 185ms ease-out,
        translate 220ms var(--ease-brand),
        background-color 150ms ease;
    }
    @starting-style {
      .settled :is(.gs-item, .gs-message, .gs-group-header, .gs-recent-tools) {
        opacity: 0;
        translate: 0 -5px;
      }
    }
    .gs-item :global(.gs-item-arrow) {
      transition:
        opacity 155ms,
        transform 180ms var(--ease-brand);
    }
    .gs-item-icon {
      transition:
        color 155ms,
        flex-basis 260ms var(--ease-brand);
    }
    .gs-photo {
      transition: opacity 180ms ease-out;
    }
    .gs-hint {
      transition: opacity 155ms;
    }
    .gs-clear {
      transition: background-color 155ms;
    }
  }
  @keyframes search-progress {
    to {
      transform: rotate(360deg);
    }
  }
</style>
