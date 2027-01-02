<script lang="ts">
  import { reusablePhoto } from '$lib/photos/reusablePhoto';
  import { photoAttrs, type SignedVariantPhoto } from '$lib/photos/vehicleImage';
  import { tick, untrack, type Snippet } from 'svelte';
  import { dndzone, TRIGGERS, SOURCES, type DndEvent } from 'svelte-dnd-action';
  import { flip } from 'svelte/animate';
  import { prefersReducedMotion } from 'svelte/motion';
  import { cubicOut } from 'svelte/easing';
  import { Clock3, Crop, Star, Trash2 } from 'lucide-svelte';
  import ProgressivePhoto from '$lib/components/common/ProgressivePhoto.svelte';
  import { committedPhotoOrder, type PhotoOrderItem } from './photoOrder';
  import GalleryFramingEditor from './GalleryFramingEditor.svelte';
  import PhotoFramingActions from './PhotoFramingActions.svelte';
  import { photoFraming, type GalleryPhotoFraming } from '@anm/types';
  let {
    selected = $bindable<string[]>([]),
    dragging = $bindable(false),
    allowed,
    photos,
    pending = false,
    preparingPaths,
    persisted = [],
    staged = false,
    form,
    primaryPath,
    onprimary,
    onreorder,
    ondelete,
    onpreview,
    addPhoto,
    dense = false,
    editing = false,
    revealPath,
    persistedCoverPath,
    framing = {},
    onframing,
  }: {
    selected: string[];
    dragging?: boolean;
    allowed: string[];
    photos: SignedVariantPhoto[];
    pending?: boolean;
    preparingPaths?: ReadonlySet<string>;
    persisted?: string[];
    staged?: boolean;
    form?: string;
    primaryPath?: string;
    onprimary?: (path: string) => Promise<void>;
    onreorder?: (paths: string[]) => Promise<boolean>;
    ondelete?: (path: string) => Promise<void>;
    onpreview?: (path: string) => void;
    addPhoto?: Snippet;
    dense?: boolean;
    editing?: boolean;
    revealPath?: string;
    persistedCoverPath?: string;
    framing?: Record<string, GalleryPhotoFraming>;
    onframing?: (path: string, value: GalleryPhotoFraming | undefined) => void | Promise<boolean>;
  } = $props();
  let items = $state<PhotoOrderItem[]>([]);
  let framingPath = $state<string>();
  let framingDraft = $state<GalleryPhotoFraming>();
  let framingPanel = $state<HTMLDivElement>();
  $effect(() => {
    if (framingPath)
      void tick().then(() => framingPanel?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  });
  const zoneId = $props.id();
  const duration = $derived(prefersReducedMotion.current ? 0 : editing ? 220 : 150);

  let scrollPort = $state<HTMLDivElement>(undefined!);
  const scrollId = zoneId + '-scroll';
  $effect(() => {
    const path = revealPath;
    if (!path) return;
    void tick().then(() => {
      const card = [...scrollPort.querySelectorAll<HTMLElement>('[data-photo-path]')].find(
        (node) => node.dataset.photoPath === path,
      );
      card?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
  });
  $effect(() => {
    const available = allowed;
    untrack(() => {
      if (dragging) return;
      items = available.map((path) => ({ id: path, path }));
      selected = [...available];
    });
  });
  function consider(event: CustomEvent<DndEvent<PhotoOrderItem>>) {
    dragging = event.detail.info.trigger !== TRIGGERS.DRAG_STOPPED;
    items = event.detail.items;
    if (event.detail.info.trigger === TRIGGERS.DRAG_STOPPED) void commitOrder(event.detail.items);
  }
  async function commitOrder(nextItems: PhotoOrderItem[]) {
    const order = committedPhotoOrder(nextItems, allowed);
    if (order) {
      items = order.map((path) => ({ id: path, path }));
      selected = [...order];
      if (onreorder && order.some((path, index) => path !== allowed[index])) {
        const saved = await onreorder(order);
        if (!saved) {
          items = allowed.map((path) => ({ id: path, path }));
          selected = [...allowed];
        }
      }
    } else items = allowed.map((path) => ({ id: path, path }));
    dragging = false;
  }
  function finalize(event: CustomEvent<DndEvent<PhotoOrderItem>>) {
    if (event.detail.info.source === SOURCES.KEYBOARD) {
      items = event.detail.items;
      return;
    }
    void commitOrder(event.detail.items);
  }
  function keepControlsInteractive(node: HTMLElement) {
    const stop = (event: Event) => event.stopPropagation();
    node.addEventListener('mousedown', stop);
    node.addEventListener('touchstart', stop, { passive: true });
    return {
      destroy() {
        node.removeEventListener('mousedown', stop);
        node.removeEventListener('touchstart', stop);
      },
    };
  }
  async function setCover(path: string) {
    if (onprimary) await onprimary(path);
  }
</script>

{#if onreorder}<p id={scrollId + '-instructions'} class="sr-only">Arraste o cartão para ordenar, ou use Espaço e as setas. No telemóvel, mantenha premido antes de arrastar.</p>{/if}
{#each selected as path}<input type="hidden" name="vehiclePhotoPaths" value={path} {form} />{/each}
{#if onframing}<p class="crop-hint">{allowed.length === 1
  ? 'A opção «Enquadrar» ajusta a área visível no anúncio.'
  : editing ? 'Arraste para ordenar ou use a estrela para escolher a foto principal.'
  : 'As miniaturas mostram o recorte da ficha pública neste ecrã. A opção «Enquadrar» permite deslocar a fotografia.'}</p>{/if}
<div class="photo-grid-shell" class:dense>
<!-- The gallery region supports keyboard access. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div id={scrollId} class="photo-grid-scroll" bind:this={scrollPort} tabindex={dense ? 0 : undefined} role="region" aria-label="Fotografias da viatura">
<div
  class="photo-grid"
  aria-label="Ordenar fotografias"
  use:dndzone={{
    items,
    type: 'public-photos-' + zoneId,
    flipDurationMs: duration,
    dragDisabled: pending || !onreorder,
    delayTouchStart: 350,
    morphDisabled: true,
    dropFromOthersDisabled: true,

    dropAnimationDisabled: prefersReducedMotion.current,
    dropTargetStyle: editing ? { outline: 'none' } : { outline: '2px solid var(--color-red)', outlineOffset: '4px' },
  }}
  onconsider={consider}
  onfinalize={finalize}
>
  {#each items as item, index (item.id)}
    {@const photo = photos.find((photo) => photo.path === item.path)}
    {@const crop = framingPath === item.path ? framingDraft : framing[item.path]}

    {@const saved = persisted.includes(item.path)}

    {@const isPrincipal = (primaryPath ?? selected[0]) === item.path}
    {@const awaitingSave = staged && !saved}
    {@const preparing = preparingPaths?.has(item.path) ?? false}
    {@const saveStateId = `${scrollId}-pending-${index}`}

    <div
      class="photo-card"
      class:editor-card={editing}
      class:framing-open={framingPath === item.path}
      class:reordering={dragging}
      role="listitem"
      class:is-cover={(primaryPath ?? selected[0]) === item.path}
      data-photo-path={item.path}
      animate:flip={{ duration, easing: cubicOut }}
      aria-label={'Fotografia ' + (index + 1)}
      aria-describedby={[onreorder ? scrollId + '-instructions' : '', awaitingSave ? saveStateId : ''].filter(Boolean).join(' ') || undefined}
    >
      <div class="photo-media" aria-busy={preparing || undefined}>
        {#snippet badges()}
          <span class="order-index" aria-hidden="true">
            {#if editing}
              {#key index}<span>{index + 1}</span>{/key}
            {:else}
              {index + 1}
            {/if}
          </span>
          {#if awaitingSave}<span class="photo-pending" aria-hidden="true"><Clock3 size={13} aria-hidden="true" />Por guardar</span>{/if}
          {#if isPrincipal}<span class="primary-badge"><Star size={11} fill="currentColor" aria-hidden="true" />{staged && !awaitingSave && item.path !== persistedCoverPath ? 'Foto principal · por guardar' : 'Foto principal'}</span>{/if}
        {/snippet}
        {#if preparing || (awaitingSave && photo?.url?.startsWith('blob:'))}
          <ProgressivePhoto identity={item.path} src={preparing ? undefined : photo?.url} framing={crop} loading={preparing}
            alt={'Fotografia ' + (index + 1)} draggable={false} ready={badges}>
            <span class="photo-preview-unavailable">Fotografia indisponível</span>
            {@render badges()}
          </ProgressivePhoto>
        {:else}
          {#if photo}<img {...photoAttrs(photo,320,'(max-width:480px) 160px, 210px')} use:photoFraming={{ framing: crop }} use:reusablePhoto={{photo}} alt={'Fotografia ' + (index + 1)} draggable="false" />{/if}
          {@render badges()}
        {/if}
        {#if awaitingSave}<span class="sr-only" id={saveStateId}>{preparing ? 'A preparar fotografia' : 'Por guardar'}</span>{/if}
      </div>
      <div class="photo-footer">
      {#if onpreview}<div use:keepControlsInteractive><button class="caption" type="button" disabled={pending || dragging} onclick={() => onpreview?.(item.path)} aria-label={'Ver fotografia ' + (index + 1)}>Ver fotografia</button></div>{/if}
      <div
        class="actions"
        use:keepControlsInteractive
        role="group"
        aria-label={'Ações da fotografia ' + (index + 1)}
      >
        {#if onframing && photo}<button type="button" disabled={pending || dragging || preparing} onclick={() => { framingDraft = framing[item.path]; framingPath = framingPath === item.path ? undefined : item.path; }} aria-expanded={framingPath === item.path} aria-label="Enquadrar" title="Enquadrar fotografia">{#if editing}<Crop size={17} aria-hidden="true" />{/if}<span>Enquadrar</span></button>{/if}
        {#if onprimary}<button
            type="button"
            class="set-cover"
            disabled={pending || dragging || isPrincipal}
            aria-label={'Definir fotografia ' + (index + 1) + ' como principal'}
            title={isPrincipal ? 'Foto principal' : 'Definir como foto principal'}
            onclick={() => setCover(item.path)}><Star size={17} fill={editing && isPrincipal ? "currentColor" : "none"} aria-hidden="true" /><span>Principal</span></button
          >{/if}
        {#if ondelete}<button
            type="button"
            class="delete-photo"
            disabled={pending || dragging}
            aria-label={'Eliminar fotografia ' + (index + 1)}
            title={staged ? 'Eliminar do CRM e do site ao guardar' : 'Eliminar fotografia do CRM e do site'}
            onclick={() => ondelete?.(item.path)}><Trash2 size={16} aria-hidden="true" /></button
          >{/if}
      </div>
      </div>
    </div>
  {/each}
</div>
{#if addPhoto}<div class="add-photo-slot">{@render addPhoto()}</div>{/if}
</div>
</div>
{#if !allowed.length && !staged}<p class="hint">Sem fotografias. Use «Carregar» para adicionar.</p>{/if}
{#if framingPath && onframing}
  {@const photo = photos.find(photo => photo.path === framingPath)}
  {#if photo}
    <div class="framing-editor" bind:this={framingPanel}>
      <p>Fotografia {allowed.indexOf(photo.path) + 1}</p>
      <GalleryFramingEditor {photo} value={framingDraft} isPrincipal={(primaryPath ?? selected[0]) === photo.path} disabled={pending} onchange={value => framingDraft = value}>
        {#snippet actions()}
          <PhotoFramingActions label="Aplicar enquadramento"
            note={staged ? 'Depois de aplicar, guarde a ficha da viatura para confirmar.' : 'Aplica os ajustes desta fotografia.'}
            disabled={pending}
            onsave={async () => { const saved = await onframing?.(photo.path, framingDraft); if (saved !== false) framingPath = undefined; }}
            oncancel={() => framingPath = undefined} />
        {/snippet}
      </GalleryFramingEditor>
    </div>
  {/if}
{/if}
{#if staged && allowed.length}<details class="publication-help"><summary class="crm-text-disclosure">Como funciona a publicação?</summary><p class="hint">Ao publicar a viatura, todas as fotografias guardadas ficam visíveis no site, pela mesma ordem e com a mesma foto principal. Adicionar, ordenar e eliminar só é aplicado ao guardar. Retirar a viatura do site oculta todas as fotografias. O caixote elimina a fotografia da viatura.</p></details>{/if}

<style>
  .framing-editor {
    margin: 16px auto 0;
    max-width: 1080px;
  }
  .framing-editor > p {
    font-size: 12px;
    color: var(--color-text-muted);
    margin-bottom: 8px;
  }
  .actions {
    flex-wrap: wrap;
  }
  .photo-grid-shell,
  .photo-grid-scroll {
    min-width: 0;
  }
  .photo-grid-scroll {
    padding: 4px;
    overflow: visible;
  }
  .photo-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(198px, 100%), 1fr));
    gap: 16px;
    align-items: start;
  }
  /* Card and child styles also apply to the drag clone outside the gallery. */
  .photo-card {
    position: relative;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    border: 1px solid var(--color-border-strong);
    border-radius: 10px;
    background: var(--color-bg-1);
    touch-action: pan-y;
    cursor: grab;
    box-sizing: border-box;
  }
  .photo-card.is-cover {
    border-color: var(--color-warning);
  }
  .photo-card:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 4px;
  }
  .crop-hint {
    font-size: 12px;
    color: var(--color-text-muted);
    line-height: 1.6;
    margin-bottom: 12px;
  }
  .photo-media {
    position: relative;
    aspect-ratio: 1.4;
    background: var(--color-bg-2);
    container: photo-thumbnail / inline-size;
    overflow: hidden;
    contain: paint;
  }
  .photo-preview-unavailable {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--color-text-muted);
    font-size: 11px;
    text-align: center;
  }
  .photo-media img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: var(--photo-desktop, 50% 50%);
    user-select: none;
    -webkit-touch-callout: none;
  }
  @media (max-width: 700px) {
    .photo-media {
      aspect-ratio: 4/3;
    }
    .photo-media img {
      object-position: var(--photo-mobile, 50% 50%);
    }
  }
  .order-index {
    position: absolute;
    top: 10px;
    right: 10px;
    display: grid;
    place-items: center;
    min-width: 24px;
    height: 24px;
    padding: 0 5px;
    border-radius: 5px;
    background: var(--color-bg-1);
    color: var(--color-text);
    font-size: 11px;
    border: 1px solid var(--color-border);
  }
  .primary-badge {
    position: absolute;
    left: 10px;
    bottom: 10px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    max-width: calc(100% - 20px);
    padding: 5px 7px;
    border-radius: 5px;
    background: var(--color-warning);
    color: #191000;
    font-size: 10px;
    line-height: 1.4;
    font-weight: 600;
  }
  .photo-footer {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
    border-top: 1px solid var(--color-border);
  }
  .photo-pending {
    position: absolute;
    inset-block-start: 10px;
    inset-inline-start: 10px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 6px;
    border: 1px solid color-mix(in srgb, var(--color-warning) 42%, var(--color-border));
    border-radius: 5px;
    background: var(--color-bg-1);
    color: var(--color-text);
    font-size: 11px;
    line-height: 16px;
    font-weight: 650;
    white-space: nowrap;
    pointer-events: none;
  }
  .photo-pending :global(svg) { color: var(--color-warning); }
  @container photo-thumbnail (max-width: 128px) {
    .order-index { right: 6px; }
    .photo-pending {
      inset-inline-start: 6px;
      padding-inline: 5px;
    }
    .photo-pending :global(svg) { display: none; }
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    min-height: 38px;
    padding: 8px 10px;
    border: 1px solid var(--color-border);
    border-radius: 6px;
    background: var(--color-bg-2);
    color: var(--color-text);
    font-size: 11px;
    line-height: 16px;
    cursor: pointer;
  }
  .actions button:not(.delete-photo) {
    flex: 1;
  }
  .delete-photo {
    flex: none;
    min-width: 38px;
    padding: 8px;
    color: var(--color-red);
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  button:focus-visible,
  summary:focus-visible,
  .photo-grid-scroll:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  .caption {
    width: 100%;
  }
  .add-photo-slot {
    display: flex;
    margin-top: 16px;
  }
  .hint {
    margin: 12px 0;
    color: var(--color-text-muted);
    font-size: 12px;
    line-height: 1.6;
  }
  .publication-help {
    margin-top: 20px;
    padding-top: 14px;
    border-top: 1px solid var(--color-border);
  }
  .publication-help summary { font-size: 12px; color: var(--color-text-muted); }
  @media (hover: hover) {
    .photo-card:hover {
      border-color: var(--color-text-muted);
    }
    button:not(:disabled):hover {
      border-color: var(--color-border-strong);
    }
  }
  @media (max-width: 480px) {
    .photo-grid {
      grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
      gap: 10px;
    }
    .photo-footer {
      padding: 10px;
      gap: 10px;
    }
    .actions {
      gap: 6px;
    }
    .actions button {
      min-height: 44px;
      padding-inline: 7px;
    }
    .delete-photo {
      min-width: 38px;
    }
    .primary-badge {
      left: 7px;
      bottom: 7px;
      font-size: 9px;
      max-width: calc(100% - 14px);
    }
    .order-index {
      top: 7px;
      right: 7px;
    }
  }
  /* Keep the same geometry when the drag library moves the clone to body. */
  .editor-card {
    container: editor-photo / inline-size;
    background: var(--color-bg-1);
    border-radius: 7px;
    box-shadow: 0 2px 6px #0002;
    border-color: var(--color-border);
  }
  .editor-card .order-index, .editor-card .primary-badge, .editor-card .photo-pending {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: rgb(12 12 14 / 86%);
    border: 1px solid #ffffff30;
    border-radius: 4px;
    font: 600 11px/1.35 var(--font-sans);
    color: #fafafa;
    padding: 4px 6px;
    gap: 4px;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .editor-card .order-index {
    top: 7px;
    right: 7px;
    width: 28px;
    height: 25px;
    padding: 0;
    font-size: 12px;
    line-height: 1;
    font-weight: 650;
    box-shadow: 0 1px 3px #0003;
  }
  .editor-card .photo-pending { inset: 7px auto auto 7px; }
  .editor-card .primary-badge { left: 7px; bottom: 7px; }
  .editor-card .primary-badge :global(svg), .editor-card .photo-pending :global(svg) { color: #ffd17a; flex: none; }
  .editor-card .photo-footer { padding: 6px; background: var(--color-bg-1); }
  .editor-card .actions { display: grid; grid-template-columns: minmax(0, 1fr) 44px 44px; gap: 4px; }
  .editor-card .actions button {
    min-height: 44px;
    background: transparent;
    border-color: transparent;
    color: var(--color-text-muted);
    min-width: 0;
    padding: 0;
    font: 550 12px/1.35 var(--font-sans);
  }
  .editor-card .actions button[aria-expanded] {
    color: var(--color-text);
    background: var(--color-bg-2);
    border-color: var(--color-border);
  }
  .editor-card .actions .set-cover span { display: none; }
  .editor-card .actions button[aria-expanded='true'],
  .editor-card .actions button:enabled:is(:hover, :focus-visible) {
    background: var(--color-bg-3);
    color: var(--color-text);
    border-color: var(--color-border-strong);
  }
  .editor-card:is(.is-cover, :has(.set-cover:enabled:hover)) .actions .set-cover {
    color: var(--color-warning);
    opacity: 1;
  }
  .editor-card .actions .delete-photo:enabled:is(:hover, :focus-visible) {
    color: var(--color-red-soft);
    background: color-mix(in srgb, currentColor 10%, transparent);
    border-color: transparent;
  }
  .editor-card:is(:hover, :focus-within, .framing-open) { border-color: var(--color-text-muted); }
  .editor-card.reordering { cursor: grabbing; }
  .editor-card:global(#dnd-action-dragged-el) {
    cursor: grabbing;
    box-shadow: 0 18px 36px #0005, 0 4px 10px #0004, 0 0 0 2px var(--color-text);
  }
  .editor-card:global(#dnd-action-dragged-el) .order-index { visibility: hidden; }
  @container editor-photo (max-width: 215px) {
    .editor-card .actions { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; }
    .editor-card .actions button span { display: none; }
    .editor-card .photo-footer { padding: 4px; }
    .editor-card .order-index { width: 24px; height: 22px; font-size: 11px; }
    .editor-card .photo-pending, .editor-card .primary-badge { font-size: 10px; padding: 3px 4px; }
  }
  @container editor-photo (max-width: 145px) {
    .editor-card .actions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .editor-card .actions button[aria-expanded] { grid-column: 1 / -1; }
    .editor-card .actions button[aria-expanded] span { display: inline; }
    .editor-card .photo-pending :global(svg) { display: none; }
    .editor-card .order-index { top: 4px; right: 4px; }
    .editor-card .photo-pending { top: 4px; left: 4px; }
    .editor-card .primary-badge { bottom: 4px; left: 4px; max-width: calc(100% - 8px); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .editor-card, .editor-card .actions button { transition: background-color 170ms, border-color 170ms, color 170ms, box-shadow 210ms; }
    .editor-card .order-index span { animation: badge-in 190ms var(--ease-brand); }
    .editor-card .primary-badge { animation: badge-in 220ms var(--ease-brand); }
    .editor-card .actions button:enabled:active :global(svg) { transform: scale(.9); }
    .editor-card .actions button :global(svg) { transition: transform 160ms ease; }
    @keyframes badge-in { from { opacity: 0; transform: translateY(4px); } }
  }
</style>
