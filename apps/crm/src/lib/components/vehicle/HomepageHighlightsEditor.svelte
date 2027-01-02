<script lang="ts">
  import { flip } from 'svelte/animate';
  import { slide } from 'svelte/transition';
  import { disclosureMotion, reorderMotion, revealFraming } from '$lib/photos/reorderMotion';
  import { selectPhoto } from '$lib/photos/reusablePhoto';
  import { framingStyle, photoFraming, type PhotoFraming } from '@anm/types';
  import { photoFallback } from '$lib/photos/vehicleImage';
  import PhotoFramingEditor from './PhotoFramingEditor.svelte';
  import VehicleCatalogue from './VehicleCatalogue.svelte';
  import { crmPath } from '$lib/paths';
  import { untrack, onMount } from 'svelte';
  import { enhance } from '$lib/auth/enhance';
  import { sessionFetch } from '$lib/auth/session';
  import { tick } from 'svelte';
  import { formFeedback, markFormSaved, refreshFormFeedback } from '$lib/forms/formFeedback';
  import {
    prepareVehicleHighlight,
    principalHighlightItems,
  } from '$lib/highlights/highlightSelection';
  import { siteSavedFeedback, type SiteSaveSummary } from '../site/siteSaveFeedback';
  import { Crop, Plus, Image, RefreshCw } from 'lucide-svelte';
  import SelectionOrderActions from '../site/SelectionOrderActions.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import VehiclePlate from './VehiclePlate.svelte';
  import { unitName, matchesUnit, focusUnit } from '../site/catalogue';
  import Button from '$lib/components/common/Button.svelte';
  import Skeleton from '$lib/components/common/Skeleton.svelte';
  import HomepageHighlightsSkeleton from './HomepageHighlightsSkeleton.svelte';
  import {
    featuredFramingPosition,
    featuredFramingRatio,
    type HighlightsEditor,
    type HighlightItem,
  } from '$lib/highlights/homepageHighlights';
  import {
    createHighlightPhotoRequests,
    decodeHighlightPreview,
    type HighlightGalleryPhoto,
    type HighlightGalleryState,
    type HighlightPreview,
  } from '$lib/highlights/highlightPhotoRequests';

  let {
    editor,
    selectedVehicleId = null,
  }: { editor: HighlightsEditor; selectedVehicleId?: string | null } = $props();
  let items = $state<HighlightItem[]>(untrack(() => principalHighlightItems(editor)));
  let savedItems = $state<HighlightItem[]>(untrack(() => principalHighlightItems(editor)));
  function saveSummary(submitted: HighlightItem[]): SiteSaveSummary {
    const previous = new Map(savedItems.map((item) => [item.vehicleId, item]));
    const next = new Map(submitted.map((item) => [item.vehicleId, item]));
    const modified = submitted.filter(
      (item) => JSON.stringify(previous.get(item.vehicleId)) !== JSON.stringify(item),
    );
    const removed = savedItems.filter((item) => !next.has(item.vehicleId));
    const orderChanged =
      !modified.length &&
      !removed.length &&
      submitted.some((item, index) => savedItems[index]?.vehicleId !== item.vehicleId);
    if (modified.length + removed.length === 1 && !orderChanged) {
      const item = modified[0] ?? removed[0]!;
      const vehicle = editor.candidates.find((vehicle) => vehicle.id === item.vehicleId);
      const removing = !next.has(item.vehicleId);
      const position = featuredFramingPosition(item.framing, 'desktop');
      return {
        kind: 'highlight',
        title: removing
          ? 'Viatura retirada dos destaques'
          : previous.has(item.vehicleId)
            ? 'Destaque atualizado'
            : 'Viatura adicionada aos destaques',
        label: vehicle
          ? `${vehicle.brand} ${vehicle.model} · ${vehicle.year}`
          : 'Destaque da homepage',
        imageUrl: previews[item.photoPath]?.url ?? undefined,
        imagePosition: `${position.x}% ${position.y}%`,
        detail: removing
          ? 'A seleção da homepage foi guardada.'
          : `Posição ${submitted.indexOf(item) + 1} na homepage · Fotografia e enquadramento guardados.`,
      };
    }
    return {
      kind: 'highlight',
      title: 'Destaques da homepage guardados',
      label: orderChanged
        ? 'Ordem dos destaques atualizada'
        : `${modified.length + removed.length} alterações guardadas`,
      detail: submitted.length
        ? `${submitted.length} ${submitted.length === 1 ? 'viatura em destaque.' : 'viaturas em destaque.'}`
        : 'A seleção de destaques ficou vazia.',
    };
  }
  let revision = $state(untrack(() => editor.revision));
  let query = $state('');
  let saving = $state(false);
  let message = $state('');
  let choosing = $state<string | null>(null);
  let reordering = $state(false);
  let mounted = $state(false);
  let appliedContext = '';
  let contextMessage = $state('');
  let selectionForm: HTMLFormElement;
  let editorGrid: HTMLDivElement;
  let preparing = $state(true);
  let initialPaths = $state<string[]>([]);
  const initialScope = new AbortController();
  let previews = $state.raw<Partial<Record<string, HighlightPreview | null>>>({});
  let galleries = $state.raw<Record<string, HighlightGalleryState>>({});
  async function fetchPhotos<T>(query: URLSearchParams, signal: AbortSignal): Promise<T[]> {
    const response = await sessionFetch(crmPath(`/site/destaques/fotografias?${query}`), {
      signal,
    });
    if (!response.ok) throw new Error('Não foi possível carregar as fotografias.');
    const { photos } = (await response.json()) as { photos?: T[] };
    if (!Array.isArray(photos)) throw new Error('Resposta de fotografias inválida.');
    return photos;
  }
  const requests = createHighlightPhotoRequests({
    previews: (paths, signal) =>
      fetchPhotos<HighlightPreview>(
        new URLSearchParams(paths.map((path) => ['path', path])),
        signal,
      ),
    gallery: (id, signal) =>
      fetchPhotos<HighlightGalleryPhoto>(new URLSearchParams({ viatura: id }), signal),
    onPreview: (path, photo) => {
      if (photo || !previews[path]) previews = { ...previews, [path]: photo };
    },
    onGallery: (id, state) => {
      galleries = { ...galleries, [id]: state };
      if (state.status !== 'ready') return;
      const principal = state.photos[0]?.path;
      if (principal)
        items = items.map((item) =>
          item.vehicleId === id && item.photoPath !== principal
            ? { vehicleId: id, photoPath: principal }
            : item,
        );
      const available = { ...previews };
      for (const photo of state.photos) {
        const thumbnail = selectPhoto(photo, 320);
        if (!available[photo.path] && thumbnail) {
          available[photo.path] = { path: photo.path, url: thumbnail.url, originalUrl: photo.url };
          requests.rememberPreview(photo.path);
        }
      }
      previews = available;
    },
  });
  function observePreview(node: HTMLElement, initial: string | undefined) {
    let path = initial;
    let visible = false;
    function request() {
      if (!preparing && visible && path && previews[path] !== null) requests.preview(path);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      request();
    });
    observer.observe(node);
    return {
      update(next: string | undefined) {
        path = next;
        request();
      },
      destroy() {
        observer.disconnect();
      },
    };
  }
  async function prepareInitialPreviews() {
    const paths = [
      ...new Set([
        ...principalHighlightItems(editor).flatMap((item) =>
          editor.candidates.some(
            (vehicle) =>
              vehicle.id === item.vehicleId && vehicle.photoPaths.includes(item.photoPath),
          )
            ? [item.photoPath]
            : [],
        ),
        ...editor.candidates.flatMap((vehicle) => vehicle.photoPaths.slice(0, 1)),
      ]),
    ];
    initialPaths = paths;
    const signal = AbortSignal.any([initialScope.signal, AbortSignal.timeout(12_000)]);
    const resolved = new Map<string, string | null>();
    try {
      await requests.preparePreviews(paths, signal);
      if (initialScope.signal.aborted) return;
      await tick();
      await Promise.all(
        [...editorGrid.querySelectorAll<HTMLImageElement>('img[data-highlight-preview]')].map(
          async (image) => {
            const path = image.dataset.highlightPreview!;
            const source = await decodeHighlightPreview(
              image,
              previews[path]?.originalUrl ?? null,
              signal,
            );
            if (resolved.get(path) !== null) resolved.set(path, source);
          },
        ),
      );
    } catch {
      // Any thumbnail still unresolved below gets a local retry control.
    } finally {
      if (!initialScope.signal.aborted) {
        const next = { ...previews };
        for (const path of paths) {
          const url = resolved.get(path);
          const preview = next[path];
          next[path] = url && preview ? { ...preview, url } : null;
        }
        previews = next;
        preparing = false;
      }
    }
  }
  onMount(() => {
    mounted = true;
    void prepareInitialPreviews();
    return () => {
      initialScope.abort();
      requests.destroy();
    };
  });
  $effect(() => {
    const id = choosing;
    if (id) void untrack(() => requests.gallery(id));
  });
  $effect(() => {
    const next = editor;
    if (untrack(() => dirty || saving || next.revision === revision)) return;
    items = principalHighlightItems(next);
    savedItems = principalHighlightItems(editor);
    revision = editor.revision;
  });
  $effect(() => {
    const id = selectedVehicleId;
    if (!mounted || preparing || !id || id === appliedContext) return;
    untrack(() => {
      appliedContext = id;
      if (dirty || saving) {
        contextMessage = 'Guarde ou reponha a seleção antes de preparar outro destaque.';
        return;
      }
      const prepared = prepareVehicleHighlight(editor, id);
      items = prepared.items;
      choosing = null;
      contextMessage = prepared.message;
      const vehicle = editor.candidates.find((candidate) => candidate.id === id);
      if (!prepared.choosing && vehicle) query = `${vehicle.brand} ${vehicle.model}`;
      void tick().then(() => {
        if (selectionForm) refreshFormFeedback(selectionForm);
        const row = editorGrid.querySelector<HTMLElement>(
          `[data-highlight-vehicle="${CSS.escape(id)}"]`,
        );
        row?.scrollIntoView({ block: 'center' });
        row?.querySelector<HTMLButtonElement>('button.frame-photo')?.focus({ preventScroll: true });
      });
    });
  });
  const dirty = $derived(JSON.stringify(items) !== JSON.stringify(savedItems));
  const filtered = $derived(editor.candidates.filter((vehicle) => matchesUnit(vehicle, query)));
  function add(vehicleId: string, photoPath: string) {
    if (items.length >= 5 || items.some((item) => item.vehicleId === vehicleId)) return;
    reordering = false;
    if (saving) return;
    if (removed.some((r) => r.item.vehicleId === vehicleId)) {
      undo(vehicleId);
      return;
    }
    message = contextMessage = '';
    items = [...items, { vehicleId, photoPath }];
    choosing = vehicleId;
    void focusPhoto(vehicleId);
  }
  function move(index: number, direction: number) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    reordering = true;
    const next = [...items];
    [next[index], next[target]] = [next[target]!, next[index]!];
    items = next;
  }

  function toggleFraming(id: string) {
    reordering = false;
    choosing = choosing === id ? null : id;
  }

  let removed = $state<{ item: HighlightItem; index: number }[]>([]);
  function remove(index: number) {
    const item = items[index];
    if (!item || saving) return;
    reordering = true;
    if (item.vehicleId === choosing) choosing = null;
    items = items.filter((_, i) => i !== index);
    message = contextMessage = '';
    if (savedItems.some((s) => s.vehicleId === item.vehicleId)) {
      removed = [...removed, { item, index }];
      void tick().then(() =>
        focusUnit(editorGrid.querySelector<HTMLButtonElement>('.retired:last-of-type button')),
      );
    } else {
      void tick().then(() =>
        focusUnit(editorGrid.querySelector<HTMLHeadingElement>('#selected-highlights')),
      );
    }
  }
  async function focusPhoto(id: string) {
    await tick();
    const button = editorGrid.querySelector<HTMLButtonElement>(
      '[data-highlight-vehicle="' + CSS.escape(id) + '"] .frame-photo',
    );
    if (button) {
      button.focus({ preventScroll: true });
      revealFraming(button);
    }
  }
  function undo(id: string) {
    const row = removed.find((r) => r.item.vehicleId === id);
    if (!row || saving || items.length >= 5 || items.some((item) => item.vehicleId === id)) return;
    const next = [...items];
    next.splice(row.index, 0, row.item);
    reordering = true;
    removed = removed.filter((r) => r.item.vehicleId !== id);
    items = next;
    message = contextMessage = '';
    void focusPhoto(id);
  }
  async function restore() {
    if (saving) return;
    choosing = null;
    reordering = true;
    items = $state.snapshot(savedItems);
    removed = [];
    message = contextMessage = '';
    await tick();
    markFormSaved(selectionForm);
    focusUnit(editorGrid.querySelector('#selected-highlights'));
  }
</script>

{#snippet preview(path: string | undefined, alt: string, framing?: PhotoFraming, defaultY = 53)}
  {@const thumbnail = path ? previews[path] : undefined}
  {#if thumbnail?.url}
    <img
      src={thumbnail.url}
      use:photoFallback={preparing ? null : thumbnail.originalUrl}
      {alt}
      data-highlight-preview={path}
      use:photoFraming={{ framing, defaultY }}
      decoding="async"
      onerror={() => {
        if (path && !preparing) previews = { ...previews, [path]: null };
      }}
    />
  {:else if path && thumbnail === null}
    <button
      type="button"
      class="preview-retry"
      aria-label="Tentar carregar a miniatura novamente"
      title="Tentar carregar a miniatura novamente"
      onclick={() => {
        previews = { ...previews, [path]: undefined };
        requests.preview(path, true);
      }}><RefreshCw size={17} aria-hidden="true" /></button
    >
  {:else if path}
    <span class="preview-loading" aria-hidden="true"><Skeleton height="100%" /></span>
  {:else}
    <Image size={20} aria-hidden="true" />
  {/if}
{/snippet}

{#if preparing}
  <HomepageHighlightsSkeleton
    label="A carregar as fotografias dos destaques…"
    selected={editor.items.length}
    candidates={editor.candidates.length}
  />
{:else if initialPaths.some((path) => previews[path] === null)}
  <Panel
    ><p class="initial-status" role="status">
      Algumas miniaturas não ficaram disponíveis. Pode voltar a tentar junto de cada fotografia.
    </p></Panel
  >
{/if}

<div class="editor-grid showcase-grid" class:preparing bind:this={editorGrid}>
  <section class="curation" aria-labelledby="selected-highlights">
    <header class="selection-heading">
      <h2 tabindex="-1" id="selected-highlights">Em destaque<span>{items.length} / 5</span></h2>
      {#if items.length < 5}
        <a
          class="catalog-link"
          href="#highlight-catalog"
          onclick={(e) => {
            e.preventDefault();
            focusUnit(document.getElementById('highlight-catalog'));
          }}><Plus size={17} aria-hidden="true" />Adicionar</a
        >
      {/if}
    </header>
    {#if contextMessage}<p class="context-message" role="status">{contextMessage}</p>{/if}
    {#if !items.length}
      <p class="absence">
        {dirty
          ? 'Ao guardar, deixa de haver destaques escolhidos.'
          : 'Escolha até cinco viaturas publicadas. A primeira abre a seleção do site.'}
      </p>
    {/if}
    <ol class="selected-list">
      {#each items as item, index (item.vehicleId)}
        {@const vehicle = editor.candidates.find((candidate) => candidate.id === item.vehicleId)}
        {@const gallery = galleries[item.vehicleId]}
        {@const selectedPhoto = gallery?.status === 'ready' ? gallery.photos[0] : undefined}
        {@const selectedPath =
          gallery?.status === 'ready'
            ? selectedPhoto?.path
            : vehicle?.photoPaths.includes(item.photoPath)
              ? item.photoPath
              : undefined}
        <li
          data-highlight-vehicle={item.vehicleId}
          animate:flip={{ ...reorderMotion(), duration: reordering ? reorderMotion().duration : 0 }}
        >
          <div class="selected-row">
            <div
              class="cover"
              style:aspect-ratio={featuredFramingRatio.desktop}
              use:observePreview={selectedPath}
            >
              {@render preview(
                selectedPath,
                vehicle ? vehicle.brand + ' ' + vehicle.model + ' — fotografia principal' : '',
                item.framing,
              )}
              <span class="position" aria-label={'Posição ' + (index + 1)}>{index + 1}</span>
            </div>
            <div class="vehicle-info">
              <strong
                >{vehicle ? vehicle.brand + ' ' + vehicle.model : 'Viatura indisponível'}</strong
              >
              <span class="unit-meta">
                {#if vehicle?.licensePlate}<VehiclePlate plate={vehicle.licensePlate} />{/if}
                {vehicle?.year ?? 'Retirada do site ou vendida'}
              </span>
              {#if !selectedPath}<span class="warning"
                  >Sem fotografia principal. Atualize a viatura ou retire este destaque.</span
                >{/if}
            </div>
            <div class="selection-options">
              {#if vehicle}
                <button
                  type="button"
                  class="frame-photo"
                  disabled={saving || !selectedPath}
                  aria-label={'Enquadrar ' + unitName(vehicle)}
                  aria-expanded={choosing === item.vehicleId}
                  onclick={(event) => {
                    toggleFraming(item.vehicleId);
                    revealFraming(event.currentTarget);
                  }}
                >
                  <Crop size={16} aria-hidden="true" />Enquadrar
                </button>
              {/if}
              <SelectionOrderActions
                {index}
                count={items.length}
                kind="destaque"
                disabled={saving}
                removeLabel={'Retirar ' +
                  (vehicle ? unitName(vehicle) : 'viatura indisponível') +
                  ' dos destaques'}
                onmove={(direction) => move(index, direction)}
                onremove={() => remove(index)}
              />
            </div>
          </div>
          {#if choosing === item.vehicleId && vehicle && (gallery?.status === 'error' || (gallery?.status === 'ready' && !selectedPhoto?.url))}
            <div class="gallery-status" role="status">
              <span>Não foi possível carregar as fotografias desta viatura.</span>
              <Button
                type="button"
                variant="outline"
                onclick={() => void requests.gallery(vehicle.id, true)}>Tentar novamente</Button
              >
            </div>
          {:else if choosing === item.vehicleId && vehicle}
            <div class="framing-panel" transition:slide={disclosureMotion()}>
              <PhotoFramingEditor
                photo={selectedPhoto}
                src={selectedPhoto?.url ?? previews[item.photoPath]?.url ?? ''}
                value={item.framing}
                context="featured"
                loading={gallery?.status !== 'ready'}
                disabled={saving || gallery?.status !== 'ready'}
                onchange={(framing) =>
                  (items = items.map((entry) =>
                    entry.vehicleId === item.vehicleId ? { ...entry, framing } : entry,
                  ))}
              />
            </div>
          {/if}
        </li>
      {/each}
    </ol>
    {#each removed as row (row.item.vehicleId)}
      {@const vehicle = editor.candidates.find((v) => v.id === row.item.vehicleId)}
      <div class="retired">
        <div>
          <strong>{vehicle ? unitName(vehicle) : 'Viatura indisponível'}</strong>
          <p>
            {items.length === 5
              ? 'Seleção cheia. Liberte um lugar para recuperar o destaque.'
              : 'Sai dos destaques ao guardar.'}
          </p>
        </div>
        <button
          type="button"
          disabled={saving || items.length === 5}
          onclick={() => undo(row.item.vehicleId)}>Desfazer</button
        >
      </div>
    {/each}
  </section>
  <VehicleCatalogue
    fixedHeight
    limit={5}
    focusTarget="highlight-catalog"
    vehicles={filtered}
    selected={new Set(items.map(({ vehicleId }) => vehicleId))}
    canAdd={!saving && items.length < 5}
    onAdd={(vehicle) => add(vehicle.id, vehicle.photoPaths[0]!)}
    bind:query
    searchLabel="Pesquisar viaturas publicadas"
    placeholder="Modelo, ano ou matrícula"
    empty={query
      ? 'Nenhuma viatura encontrada.'
      : 'Ainda não há viaturas publicadas com fotografias. Publique uma viatura para a adicionar aqui.'}
  >
    {#snippet thumbnail(vehicle)}
      <div
        class="candidate-placeholder"
        style={framingStyle(vehicle.coverFraming)}
        use:observePreview={vehicle.photoPaths[0]}
      >
        {@render preview(vehicle.photoPaths[0], '', vehicle.coverFraming, 50)}
      </div>
    {/snippet}
    {#snippet detail(vehicle)}
      {vehicle.photoPaths.length}
      {vehicle.photoPaths.length === 1 ? 'fotografia' : 'fotografias'}{/snippet}
  </VehicleCatalogue>
</div>

<form
  class="showcase-commit"
  hidden={!dirty && !saving && !message}
  bind:this={selectionForm}
  method="POST"
  use:formFeedback
  use:enhance={({ formElement, cancel }) => {
    if (saving || !dirty) return cancel();
    const submitted = $state.snapshot(items);
    const opened = choosing;
    const summary = saveSummary(submitted);
    saving = true;
    message = '';
    return async ({ result, update }) => {
      try {
        if (result.type === 'success') {
          const savedRevision = result.data?.revision;
          if (typeof savedRevision !== 'string') {
            message =
              'Não foi possível confirmar a gravação. Recarregue antes de tentar novamente.';
            return;
          }
          // The save response contains the new revision. Keep the streamed
          // editor mounted instead of reloading its full photo catalogue.
          await update({ reset: false, invalidateAll: false });
          savedItems = submitted;
          removed = [];
          revision = savedRevision;
          await tick();
          markFormSaved(formElement);
          choosing = null;
          if (selectedVehicleId)
            contextMessage = savedItems.some((item) => item.vehicleId === selectedVehicleId)
              ? 'Seleção de destaques guardada. O enquadramento da fotografia principal foi confirmado.'
              : 'A viatura foi retirada da seleção guardada.';
          siteSavedFeedback(summary);
        } else if (result.type === 'failure') {
          message = (result.data as { error?: string })?.error ?? 'Não foi possível guardar.';
        } else if (result.type === 'redirect') {
          await update({ reset: false });
        } else {
          message =
            'Não foi possível confirmar a gravação. Reveja os destaques antes de guardar novamente.';
        }
      } finally {
        saving = false;
        if (!dirty && !message) {
          await tick();
          if (opened) void focusPhoto(opened);
          else focusUnit(editorGrid.querySelector('#selected-highlights'));
        }
      }
    };
  }}
>
  <input type="hidden" name="selection" value={JSON.stringify({ revision, items })} />
  {#if dirty || saving || message}
    {#if message}<p role="alert">{message}</p>
    {:else}
      <span class="status-summary" role="status"
        >{#if choosing}Seleção e foto{:else}{items.length
            ? items.length + ' ' + (items.length === 1 ? 'viatura' : 'viaturas')
            : 'Sem destaques'}{/if}<span class="extra">&nbsp;· Alterações por guardar</span></span
      >
    {/if}
    <div class="tools">
      <button type="button" class="revert" disabled={saving} onclick={restore}>Repor</button>
      <Button type="submit" disabled={saving || !dirty} loading={saving}
        ><span>Guardar<span class="extra">&nbsp;destaques</span></span></Button
      >
    </div>
  {/if}
</form>

<style>
  .editor-grid.preparing,
  form[hidden] {
    display: none;
  }
  .framing-panel :global(.hint) {
    margin-bottom: 6px;
  }
  .initial-status,
  .gallery-status {
    color: var(--color-text-muted);
    font: 500 14px/1.5 var(--font-sans);
    margin: 8px 0 16px;
  }
  .gallery-status,
  .selection-options {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .selected-list > li {
    padding-block: 18px;
    border-top: 1px solid var(--color-border);
    scroll-margin-block: 110px 180px;
  }
  .selected-list > li:first-child {
    padding-top: 10px;
    border-top: 0;
  }
  .selected-row {
    display: grid;
    grid-template-columns: clamp(128px, 23cqw, 208px) minmax(0, 1fr) auto;
    align-items: center;
    gap: 18px;
  }
  .framing-panel {
    margin-top: 12px;
    min-width: 0;
  }
  .cover,
  .candidate-placeholder {
    position: relative;
    display: grid;
    place-items: center;
    overflow: hidden;
    width: 100%;
    border-radius: 16px;
    background: var(--color-bg-3);
    color: var(--color-text-muted);
  }
  .candidate-placeholder {
    height: 100%;
    border-radius: inherit;
  }
  .cover img,
  .candidate-placeholder img,
  .preview-loading,
  .preview-retry {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .candidate-placeholder img {
    object-position: var(--photo-desktop, 50% 50%);
  }
  .preview-retry {
    display: grid;
    place-items: center;
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  .preview-retry:focus-visible {
    outline-offset: -3px;
  }
  .position {
    position: absolute;
    left: 8px;
    top: 8px;
    color: var(--night-text);
    background: color-mix(in srgb, var(--night) 86%, transparent);
    pointer-events: none;
    border-radius: 20px;
    display: grid;
    place-items: center;
    width: 25px;
    height: 25px;
    font: 620 14px var(--font-numeric);
  }
  .vehicle-info {
    display: grid;
    align-content: center;
    gap: 9px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  strong {
    font: 685 19px/1.28 var(--font-sans);
    letter-spacing: -0.018em;
    text-wrap: pretty;
  }
  .warning {
    font-size: 13px;
    color: var(--color-warning);
  }
  .retired {
    display: flex;
    align-items: center;
    gap: 12px;
    justify-content: space-between;
    font: 520 14px/1.45 var(--font-sans);
    padding-block: 14px;
    border-block-start: 1px solid var(--color-border);
  }
  .retired strong {
    font-size: 15px;
  }
  .retired p {
    color: var(--color-text-muted);
    margin-top: 5px;
  }
  .retired button {
    display: inline-flex;
    align-items: center;
    color: var(--brand-text);
    font-weight: 640;
    min-height: 44px;
  }
  .retired button:is(:hover, :global([data-crm-press])) {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .retired button:disabled {
    opacity: 0.55;
  }
  .selected-list {
    overflow-anchor: none;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .selected-list li {
    min-width: 0;
  }
  @container curation (max-width:730px) {
    .selected-row {
      grid-template-columns: clamp(102px, 32cqw, 158px) minmax(0, 1fr);
      gap: 10px 14px;
    }
    .selection-options {
      grid-column: 1/-1;
    }
    .selected-list > li {
      padding-block: 14px;
    }
    strong {
      font-size: 17px;
    }
  }
  @container curation (max-width:355px) {
    .selected-row {
      grid-template-columns: 93px minmax(0, 1fr);
      gap: 9px 11px;
    }
    .selection-options {
      gap: 4px;
    }
    .selection-options .frame-photo {
      font-size: 13px;
      padding-inline: 8px;
      gap: 6px;
    }
    .position {
      width: 21px;
      height: 21px;
      left: 5px;
      top: 5px;
      font-size: 12px;
    }
    .vehicle-info .unit-meta {
      font-size: 13px;
      gap: 6px;
    }
    .vehicle-info {
      gap: 7px;
    }
    strong {
      font-size: 16px;
    }
  }
  @media (max-width: 700px) {
    .candidate-placeholder img {
      object-position: var(--photo-mobile, 50% 50%);
    }
  }
</style>
