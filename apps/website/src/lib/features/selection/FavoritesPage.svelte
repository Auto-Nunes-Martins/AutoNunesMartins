<script lang="ts">
  import { photoGroup } from '$lib/features/catalog/photoGroup';
  import { page } from '$app/stores';
  import SocialMetadata from '$lib/components/SocialMetadata.svelte';
  import { tick, untrack, onDestroy, type Snippet } from 'svelte';
  import CompareSelection from './CompareSelection.svelte';
  import BackLink from '../ui/BackLink.svelte';
  import SelectionStart from './SelectionStart.svelte';
  import { ArrowUpRight, ArrowLeft, ArrowRight } from 'lucide-svelte';
  import { useFavorites } from '$lib/favorites';
  import { publicCard, type PublicCard } from '$lib/publicVehicles';
  import {
    loadSelectedVehicles,
    rememberSelectionIdentity,
    retainSelectionIdentity,
    type SelectedVehicle,
    type SelectionIdentity,
  } from '$lib/selectedVehicles';
  import UnavailableFavorite from './UnavailableFavorite.svelte';
  import PendingFavorite from './PendingFavorite.svelte';
  let { card }: { card: Snippet<[PublicCard | null, number]> } = $props();
  const favorites = useFavorites();
  const { ids, ready, removed } = favorites;
  const pageSize = 12;
  let requestedPage = $state(1);
  const memory = new Map<string, SelectionIdentity>();
  const retries = new Set<AbortController>();
  const retrying = $state<Record<string, boolean>>({});
  onDestroy(() => retries.forEach((controller) => controller.abort()));
  let entries = $state<SelectedVehicle[]>([]);
  let loading = $state(false);
  let heading: HTMLHeadingElement;
  const pages = $derived(Math.max(1, Math.ceil($ids.length / pageSize)));
  const currentPage = $derived(Math.min(requestedPage, pages));
  const normal = $derived(
    $ids
      .slice((currentPage - 1) * pageSize, currentPage * pageSize)
      .map((id) => entries.find((entry) => entry.id === id) ?? { id, status: 0, vehicle: null })
      .filter((entry) => entry.status !== 404),
  );
  const unavailable = $derived(entries.filter((entry) => !entry.vehicle && entry.status === 404));
  $effect(() => {
    const selected = $ids.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    for (const id of memory.keys()) if (!$ids.includes(id)) memory.delete(id);
    if (!$ready || !selected.length) {
      entries = [];
      loading = false;
      return;
    }
    const controller = new AbortController();
    loading = true;
    // Keep remaining cards mounted during removal so keyboard focus can be restored.
    entries = untrack(() => {
      rememberSelectionIdentity(
        entries.filter((entry) => $ids.includes(entry.id)),
        memory,
        document.querySelector('.favorites-page'),
      );
      return entries.filter((entry) => selected.includes(entry.id));
    });
    void loadSelectedVehicles(selected, controller.signal).then((fresh) => {
      if (!controller.signal.aborted) {
        rememberSelectionIdentity(entries, memory, document.querySelector('.favorites-page'));
        entries = retainSelectionIdentity(fresh, memory);
        loading = false;
      }
    });
    return () => controller.abort();
  });
  async function retry(id: string) {
    if (retrying[id]) return;
    const controller = new AbortController();
    retries.add(controller);
    retrying[id] = true;
    rememberSelectionIdentity(entries, memory, document.querySelector('.favorites-page'));
    try {
      const fresh = await loadSelectedVehicles([id], controller.signal);
      if (!controller.signal.aborted && $ids.includes(id)) {
        rememberSelectionIdentity(entries, memory, document.querySelector('.favorites-page'));
        const [next] = retainSelectionIdentity(fresh, memory);
        if (next) entries = entries.map((entry) => (entry.id === id ? next : entry));
      }
    } finally {
      retrying[id] = false;
      retries.delete(controller);
    }
  }
  async function remove(id?: string) {
    if (id) favorites.remove(id);
    else favorites.clear();
    await tick();
    heading?.focus({ preventScroll: true });
  }
  async function changePage(value: number) {
    requestedPage = value;
    await tick();
    heading?.focus();
  }
</script>

<SocialMetadata
  title="Favoritos — Auto Nunes Martins"
  description="Retome as viaturas que guardou e compare as suas opções ao seu ritmo."
  canonical={new URL('/favoritos', $page.url.origin).href}
/>

<svelte:head>
  <link rel="canonical" href={new URL('/favoritos', $page.url.origin).href} /><title
    >Favoritos — Auto Nunes Martins</title
  ><meta name="robots" content="noindex, follow" /><meta
    name="description"
    content="Retome as viaturas que guardou e compare as suas opções ao seu ritmo."
  /></svelte:head
>
<main class="favorites-page" class:selection-start={!$ids.length}>
  <BackLink />
  <div class="intro">
    <div>
      <h1 bind:this={heading} tabindex="-1">Viaturas guardadas<span>.</span></h1>
    </div>
  </div>
  {#if $removed.length}
    <button class="restore" type="button" onclick={async () => {
      favorites.undoRemoval();
      await tick();
      heading.focus({ preventScroll: true });
    }}>Repor seleção anterior</button>
  {/if}
  {#if !$ready || !$ids.length}
    <SelectionStart ready={$ready}>
      <a class="primary" href="/viaturas"
        >Descobrir viaturas <ArrowUpRight size={18} aria-hidden="true" /></a
      >
    </SelectionStart>
  {:else}
    <div class="toolbar">
      <p>{$ids.length} {$ids.length === 1 ? 'viatura guardada' : 'viaturas guardadas'}</p>
      <div class="choices">
        {#if !loading}<CompareSelection candidates={normal.flatMap(entry => entry.vehicle ? [entry.id] : [])} />{/if}
        <button type="button" onclick={() => remove()}>Limpar favoritos</button>
      </div>
    </div>
    <p role="status" class="sr-only">{loading ? 'A consultar os dados atuais…' : '\u00a0'}</p>
    <h2 class="sr-only">Viaturas guardadas</h2>
    <div use:photoGroup class="favorites-grid" aria-busy={loading}>
      {#each normal as entry, index (entry.id)}
        <div data-selection-id={entry.id} class="saved-slot">
          {#if entry.vehicle}{@render card(publicCard(entry.vehicle), index)}
          {:else if entry.status === 503}<PendingFavorite
              {entry}
              position={$ids.indexOf(entry.id) + 1}
              retrying={!!retrying[entry.id]}
              onretry={() => retry(entry.id)}
              onremove={() => remove(entry.id)}
            />
          {:else}{@render card(null, index)}
          {/if}
        </div>
      {/each}
    </div>
    {#if unavailable.length}
      <section class="unavailable-group" aria-labelledby="unavailable-favorites-title">
        <h2 id="unavailable-favorites-title">
          Já não disponíveis <span>{unavailable.length}{pages > 1 ? ' nesta página' : ''}</span>
        </h2>
        <p>
          Saíram da oferta pública, mas continuam nos seus guardados. Pode removê-las quando quiser.
        </p>
        <div class="unavailable-list">
          {#each unavailable as entry (entry.id)}<div data-selection-id={entry.id}>
              <UnavailableFavorite
                {entry}
                position={$ids.indexOf(entry.id) + 1}
                onremove={() => remove(entry.id)}
              />
            </div>{/each}
        </div>
      </section>
    {/if}
    {#if pages > 1}<nav class="pagination" aria-label="Paginação de favoritos">
        <button
          type="button"
          disabled={currentPage === 1}
          onclick={() => changePage(currentPage - 1)}
          ><ArrowLeft size={16} aria-hidden="true" /> Anterior</button
        ><span>{currentPage} / {pages}</span><button
          type="button"
          disabled={currentPage === pages}
          onclick={() => changePage(currentPage + 1)}
          >Seguinte <ArrowRight size={16} aria-hidden="true" /></button
        >
      </nav>{/if}
    <div class="next-choice">
      <a href="/viaturas">Continuar no catálogo <ArrowUpRight size={16} aria-hidden="true" /></a>
    </div>
  {/if}
  <p class="storage-note">
    As escolhas ficam neste navegador e podem ser removidas a qualquer momento.
    <a href="/politica-de-privacidade#escolhas">Política de privacidade</a>
  </p>
</main>

<style>
  .restore {
    display: block;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text);
    font: 520 14px var(--site-font);
    text-decoration: underline;
    text-underline-offset: 4px;
    cursor: pointer;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }
  .favorites-page {
    width: var(--site-frame);
    max-width: var(--site-frame-max);
    margin: auto;
    padding: 25px 0 64px;
    color: var(--text);
  }
  a {
    color: inherit;
    text-decoration: none;
  }
  button {
    font: inherit;
    color: inherit;
    cursor: pointer;
  }
  a:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--red);
    outline-offset: 4px;
  }
  h1:focus {
    outline: none;
  }
  .intro {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 30px;
    padding: 12px 0 22px;
  }
  h1 {
    font-size: var(--site-page-size);
    font-weight: var(--site-heading-weight);
    letter-spacing: var(--site-heading-track);
    line-height: var(--site-heading-leading);
    margin: 0;
  }
  h1 span {
    color: var(--red);
  }
  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 20px;
    border-top: 1px solid var(--line);
    padding: 10px 0;
    font-size: 13px;
  }
  .choices { display: flex; align-items: center; gap: 2px 18px; flex-wrap: wrap; }
  .toolbar button {
    border: none;
    background: none;
    min-height: 44px;
    font-size: 12px;
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .toolbar p {
    color: var(--muted);
  }
  .favorites-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 30px;
  }
  .saved-slot {
    min-width: 0;
  }
  h2 {
    margin: 0;
    font-size: clamp(26px, 3vw, 40px);
    font-weight: var(--site-heading-weight);
    letter-spacing: var(--site-heading-track);
    line-height: 1.15;
  }
  .primary {
    display: inline-flex;
    align-items: center;
    gap: 24px;
    background: var(--text);
    color: var(--bg);
    border-radius: 7px;
    padding: 15px 24px;
    min-height: 48px;
    font: 530 14px/1.3 var(--site-font);
  }
  .unavailable-group {
    margin-top: 32px;
  }
  .unavailable-group h2 {
    display: flex;
    align-items: baseline;
    gap: 12px;
    font-size: 23px;
    margin: 0 0 10px;
  }
  .unavailable-group h2 span {
    font-size: 13px;
    color: var(--muted);
    letter-spacing: 0;
  }
  .unavailable-group > p {
    font-size: 13px;
    line-height: 1.7;
    color: var(--muted);
    margin: 0 0 16px;
  }
  .unavailable-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 32px;
    border-top: 1px solid var(--line);
  }
  @media (max-width: 1000px) {
    .unavailable-list {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .pagination {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 30px;
    margin-top: 36px;
    font-size: 13px;
  }
  .pagination button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    border: none;
    background: none;
  }
  .pagination button:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .next-choice {
    margin-top: 24px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    column-gap: 22px;
  }
  .next-choice a { display: inline-flex; gap: 6px; align-items: center; min-height: 44px; font-size: 14px; }
  .next-choice :global(svg) { color: var(--red); }
  .storage-note {
    margin: 28px 0 0;
    max-width: 90ch;
    font-size: 12px;
    line-height: 1.8;
    color: var(--muted);
  }
  .storage-note a {
    display: inline-block;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .primary:focus-visible {
    background: var(--red);
    color: white;
  }
  @media (prefers-reduced-motion: no-preference) {
    .primary {
      transition:
        background-color 320ms ease,
        color 320ms ease;
    }
    .primary :global(svg) {
      transition: transform 220ms ease;
    }
    .primary:focus-visible :global(svg) {
      transform: translate(3px, -3px);
    }
    @media (hover: hover) {
      .primary:hover :global(svg) {
        transform: translate(3px, -3px);
      }
    }
  }
  @media (hover: hover) {
    .primary:hover {
      background: var(--red);
      color: white;
    }
  }
  @media (max-width: 1000px) {
    .favorites-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 20px;
    }
  }
  @media (max-width: 700px) {
    .favorites-page {
      padding: 12px 0 48px;
    }
    .intro {
      padding: 6px 0 14px;
      gap: 12px;
    }
    h1 { font-size: clamp(29px, 7.7vw, 42px); }
    .toolbar { padding: 6px 0; gap: 0 12px; flex-wrap: wrap; }
    .toolbar p { margin: 8px 0; }
    .choices { flex-grow: 1; justify-content: space-between; column-gap: 8px; }
    .favorites-grid {
      grid-template-columns: 1fr;
      gap: 24px;
    }
  }
</style>
