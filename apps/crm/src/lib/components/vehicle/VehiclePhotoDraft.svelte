<script lang="ts">
  import { reusablePhoto } from '$lib/photos/reusablePhoto';
  import { photoAttrs } from '$lib/photos/vehicleImage';
  import { onDestroy, tick, untrack } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { Camera, Plus, Upload, X, TriangleAlert } from 'lucide-svelte';
  import ProgressivePhoto from '$lib/components/common/ProgressivePhoto.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import PublicPhotoPicker from './PublicPhotoPicker.svelte';
  import type { EditPhoto } from './vehicleEditDraft';
  import { photoFraming, type GalleryPhotoFraming } from '@anm/types';
  import { PHOTO_ACCEPT, validatePhoto, preparePhoto } from '$lib/photos/photoPreparation';
  import { crmPath } from '$lib/paths';
  let {
    photos = $bindable<EditPhoto[]>([]),
    selected = $bindable<string[]>([]),
    persisted,
    persistedCoverPath,
    restoredCoverPath,
    retainedPhotos = [],
    editorRevision = 0,
    form,
    editing = false,
    headingLevel = 3,
    disabled = false,
    onDiscardPrepared,
    framing = $bindable<Record<string, GalleryPhotoFraming>>({}),
  }: {
    photos: EditPhoto[];
    selected: string[];
    persisted: string[];
    persistedCoverPath?: string;
    restoredCoverPath?: string;
    retainedPhotos?: EditPhoto[];
    editorRevision?: number;
    form: string;
    editing?: boolean;
    headingLevel?: 2 | 3;
    disabled?: boolean;
    onDiscardPrepared?: (paths: string[]) => Promise<void>;
    framing?: Record<string, GalleryPhotoFraming>;
  } = $props();
  let capacitySkipped = $state(0);
  let rejectedPhotos = $state<string[]>([]);
  let fileInput: HTMLInputElement;
  let uploadButton = $state<HTMLButtonElement>();
  let gallery: HTMLElement;
  const layout = $derived(!editing ? 'default' : !photos.length ? 'empty' : photos.length === 1 ? 'single' : 'multiple');
  // Only animate the change of layout, never a reorder or an image decoding.
  $effect.pre(() => {
    if (!editing) return;
    const collapsed = layout === 'empty';
    if (!gallery) return;
    const previous = gallery.getBoundingClientRect().height;
    const restoreFocus = gallery.contains(document.activeElement);
    let active = true;
    let resize: Animation | undefined;
    void tick().then(() => {
      if (!active || !gallery) return;
      if (restoreFocus && document.activeElement === document.body) uploadButton?.focus({ preventScroll: true });
      if (prefersReducedMotion.current) return;
      const current = gallery.getBoundingClientRect().height;
      if (current === previous) return;
      resize = gallery.animate(
        [{ height: previous + 'px' }, { height: current + 'px' }],
        { duration: collapsed ? 220 : 300, easing: 'cubic-bezier(.22,.7,.2,1)' },
      );
    });
    return () => { active = false; resize?.cancel(); };
  });
  let failedCoverUrl = $state('');
  let revealPath = $state('');
  let principalPath = $state(untrack(() => persistedCoverPath));
  const cover = $derived(photos.find((photo) => photo.path === principalPath) ?? photos[0]);
  const displayOrder = $derived(
    cover
      ? [
          cover.path,
          ...photos.filter((photo) => photo.path !== cover.path).map((photo) => photo.path),
        ]
      : [],
  );
  const uploadId = $props.id();
  const urls = new Set<string>();
  const controllers = new Map<string, AbortController>();
  const newPhotos = $derived(photos.filter((photo) => photo.file));
  const failedCount = $derived(newPhotos.filter((photo) => photo.preparationError).length);
  const preparingPaths = $derived(new Set(newPhotos.filter((photo) =>
    !photo.preparedFile && !photo.preparationError,
  ).map((photo) => photo.path)));
  $effect(() => {
    editorRevision;
    principalPath = untrack(() => restoredCoverPath ?? persistedCoverPath);
    rejectedPhotos = [];
    capacitySkipped = 0;
    failedCoverUrl = '';
    revealPath = '';
  });
  function enqueue(photo: EditPhoto) {
    const controller = new AbortController();
    controllers.set(photo.path, controller);
    photo.preparationError = undefined;
    photo.preparation = preparePhoto(photo.file!, controller.signal);
    void photo.preparation
      .then((file) => {
        const current = photos.find((item) => item.path === photo.path) ??
          retainedPhotos.find((item) => item.path === photo.path);
        if (!current || controller.signal.aborted) return;
        current.preparedFile = file;
        // Passthrough has already validated the original bytes. Keep its live
        // preview; conversions, missing previews and failed covers need a new URL.
        if (
          file !== current.file ||
          !current.url.startsWith('blob:') ||
          failedCoverUrl === current.url
        ) {
          const url = URL.createObjectURL(file);
          urls.add(url);
          current.url = url;
        }
        failedCoverUrl = '';
      })
      .catch((error) => {
        const current = photos.find((item) => item.path === photo.path) ??
          retainedPhotos.find((item) => item.path === photo.path);
        if (current && !controller.signal.aborted)
          current.preparationError = `${photo.file!.name}: ${error.message}`;
      });
  }
  $effect(() => {
    for (const photo of photos)
      if (photo.file && !photo.preparation && !photo.preparedFile) enqueue(photo);
    for (const [path, controller] of controllers)
      if (!photos.some((photo) => photo.path === path) && !retainedPhotos.some((photo) => photo.path === path)) {
        controller.abort();
        controllers.delete(path);
      }
  });
  $effect(() => {
    const used = new Set([...photos, ...retainedPhotos].map((photo) => photo.url));
    for (const url of urls)
      if (!used.has(url)) {
        URL.revokeObjectURL(url);
        urls.delete(url);
      }
  });
  function pick(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    if (!input.files?.length) return;
    const rejected: string[] = [];
    const previousCount = photos.length;
    const files = Array.from(input.files ?? []);
    capacitySkipped = 0;
    for (const [index, file] of files.entries()) {
      if (photos.length >= 20) {
        capacitySkipped = files.length - index;
        break;
      }
      try {
        validatePhoto(file);
      } catch (error) {
        rejected.push(`${file.name}: ${(error as Error).message}`);
        continue;
      }
      const uploadId = crypto.randomUUID(),
        url =
          /\.hei[cf]$/i.test(file.name) || /image\/hei[cf]/.test(file.type)
            ? crmPath('/catalog-placeholder.svg')
            : URL.createObjectURL(file);
      const photo = { path: 'draft:' + uploadId, url, file, uploadId };
      if (url.startsWith('blob:')) urls.add(url);
      photos = [...photos, photo];
    }
    input.value = '';
    if (photos.length > previousCount) {
      // An empty editor expands in place. Jumping straight to the last thumbnail
      // would scroll the page before the gallery has even opened.
      revealPath = editing && !previousCount ? '' : photos[photos.length - 1]!.path;
    }
    rejectedPhotos = rejected;
  }
  async function reorder(paths: string[]) {
    photos = paths.map((path) => photos.find((photo) => photo.path === path)!);
    principalPath = paths[0];
    return true;
  }
  async function primary(path: string) {
    await reorder([
      path,
      ...photos.filter((photo) => photo.path !== path).map((photo) => photo.path),
    ]);
  }
  async function remove(path: string) {
    const prepared = photos.find((photo) => photo.path === path)?.uploadedPath;
    if (prepared && onDiscardPrepared) {
      try {
        await onDiscardPrepared([prepared]);
      } catch {
        rejectedPhotos = ['Não foi possível descartar esta fotografia preparada. Tente novamente.'];
        return;
      }
    }
    const wasPrincipal = cover?.path === path;
    photos = photos.filter((photo) => photo.path !== path);
    selected = selected.filter((item) => item !== path);
    if (wasPrincipal) principalPath = photos[0]?.path;
  }
  function closeNotice() {
    rejectedPhotos = [];
    uploadButton?.focus({ preventScroll: true });
  }
  onDestroy(() => {
    for (const controller of controllers.values()) controller.abort();
    for (const url of urls) URL.revokeObjectURL(url);
  });
</script>

<section class="photo-draft" bind:this={gallery}>
  <PanelHeader icon={Camera} title="Fotografias" level={headingLevel} metaCount meta={`${photos.length} / 20`} />
  <div class="draft-content">
    <input
      id={uploadId}
      bind:this={fileInput}
      type="file"
      accept={PHOTO_ACCEPT}
      multiple
      hidden
      disabled={disabled || photos.length >= 20}
      onchange={pick}
    />
    {#each newPhotos.filter((photo) => photo.preparationError) as photo}
        <div class="preparation-error">
          <p>{photo.preparationError}</p>
          <button type="button" {disabled} onclick={() => enqueue(photo)}>Tentar novamente</button
          ><button type="button" {disabled} onclick={() => remove(photo.path)}>Remover</button>
        </div>
    {/each}
    {#if rejectedPhotos.length}<aside class="photo-notice" aria-label="Resultado da seleção de fotografias">
        <TriangleAlert size={18} aria-hidden="true" />
        <div class="notice-copy" role="status" aria-live="polite" aria-atomic="true">
          <h3>Rever fotografias</h3>
          <ul class="notice-reasons">
            {#each rejectedPhotos as reason}<li>{reason}</li>{/each}
          </ul>
        </div>
        <button
          type="button"
          class="notice-close"
          aria-label="Fechar notificação de fotografias"
          onclick={closeNotice}><X size={18} aria-hidden="true" /></button
        >
      </aside>{/if}
    {#each photos as photo}<input
        type="hidden"
        name="photoDraft"
        value={photo.path}
        {form}
      />{/each}
    {#if layout === 'empty'}
      <button class="empty-gallery" type="button" bind:this={uploadButton} {disabled}
        aria-controls={uploadId} aria-label="Adicionar fotografias" onclick={() => fileInput.click()}>
        <span class="empty-image"><Camera size={24} strokeWidth={1.6} aria-hidden="true" /></span>
        <span class="empty-copy">
          <strong>Adicionar fotografias</strong>
          <span>A primeira será a foto principal. Pode alterar a ordem antes de guardar.</span>
        </span>
        <span class="empty-action"><Upload size={16} aria-hidden="true" />Escolher ficheiros</span>
      </button>
    {:else}
      <div class="photo-workbench" class:single={layout === 'single'}>
        {#if layout !== 'single'}
          <div class="cover-slot">
            <figure class="cover-preview" aria-label="Pré-visualização da foto principal">
              <div class="cover-image">
                {#key cover?.path}<div class="cover-frame">
                {#snippet coverEmpty()}
                  <div class="cover-empty">
                    <Camera size={36} strokeWidth={1.2} aria-hidden="true" /><span
                      >{cover ? 'Fotografia indisponível' : 'A foto principal aparece aqui'}</span
                    >
                  </div>
                {/snippet}
                {#if cover?.file && (preparingPaths.has(cover.path) || cover.url.startsWith('blob:'))}
                  {@const preparing = preparingPaths.has(cover.path)}
                  <ProgressivePhoto identity={cover.path} src={preparing ? undefined : cover.url} loading={preparing}
                    framing={framing[cover.path]} alt="Foto principal · por guardar">
                    {@render coverEmpty()}
                  </ProgressivePhoto>
                {:else if cover && failedCoverUrl !== cover.url}
                  <img
                    {...photoAttrs(cover, 800, '320px')}
                    use:photoFraming={{ framing: framing[cover.path] }}
                    use:reusablePhoto={{ photo: cover }}
                    alt={cover.path !== persistedCoverPath
                      ? 'Foto principal · por guardar'
                      : 'Foto principal guardada'}
                    onerror={() => (failedCoverUrl = cover.url)}
                  />
                {:else}
                  {@render coverEmpty()}
                {/if}
                </div>{/key}
              </div>
              <figcaption>
                <strong
                  >{cover && cover.path !== persistedCoverPath
                    ? 'Foto principal · por guardar'
                    : 'Foto principal'}</strong
                ><span
                  >{cover
                    ? 'A fotografia de apresentação do anúncio'
                    : 'Adicione fotografias para escolher a principal'}</span
                >
              </figcaption>
            </figure>
          </div>
        {/if}
        <div class="organize-panel">
          <div class="organize-heading">
            <div>
              <h3>{layout === 'single' ? 'Fotografia principal' : 'Organizar fotografias'}</h3>
              {#if !editing}<p>As alterações só são aplicadas <strong>ao guardar</strong>.</p>{/if}
            </div>
            <button
              bind:this={uploadButton}
              type="button"
              class="upload-button"
              disabled={disabled || photos.length >= 20}
              aria-controls={uploadId}
              onclick={() => fileInput.click()}
              ><Upload size={17} aria-hidden="true" />Escolher fotografias</button
            >
          </div>
          <PublicPhotoPicker
            {editing}
            dense
            {revealPath}
            {persistedCoverPath}
            bind:selected
            allowed={displayOrder}
            {photos}
            {persisted}
            {form}
            {framing}
            onframing={(path, value) => {
              const next = { ...framing };
              if (value) next[path] = value;
              else delete next[path];
              framing = next;
            }}
            pending={disabled}
            {preparingPaths}
            staged
            onprimary={primary}
            onreorder={reorder}
            ondelete={remove}
            primaryPath={cover?.path}
          >
            {#snippet addPhoto()}
              {#if !editing || (photos.length > 4 && photos.length < 20)}
                <button
                  type="button"
                  class="add-photo-card"
                  disabled={disabled || photos.length >= 20}
                  aria-controls={uploadId}
                  onclick={() => fileInput.click()}
                >
                  <Plus size={34} strokeWidth={1.6} aria-hidden="true" />
                  <strong>Adicionar fotografias</strong>
                </button>
              {/if}
            {/snippet}
          </PublicPhotoPicker>
          <p class="sr-only" role="status" aria-atomic="true">
            {#if preparingPaths.size}
              {preparingPaths.size === 1 ? 'A preparar uma fotografia.' : `A preparar ${preparingPaths.size} fotografias.`}
            {/if}
          </p>
          {#if failedCount}
            <p class="preparation-status" role="status" aria-atomic="true">
              <TriangleAlert size={15} aria-hidden="true" />
              <span>{failedCount === 1 ? 'Uma fotografia precisa de revisão' : `${failedCount} fotografias precisam de revisão`}</span>
            </p>
          {/if}
          {#if photos.length >= 20}<p class="photo-capacity" role="status">
              <strong>Limite de 20 fotografias atingido.</strong>
              {#if capacitySkipped === 1}Ficou uma fotografia por adicionar.
              {:else if capacitySkipped > 1}Ficaram {capacitySkipped} fotografias por adicionar.
              {:else}Remova uma fotografia para adicionar outra.{/if}
            </p>{/if}
        </div>
      </div>
    {/if}
  </div>
</section>

<style>
  .preparation-status {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 12px 0 0;
    color: var(--color-danger);
    font-size: 12px;
    line-height: 1.45;
  }
  .preparation-status :global(svg) { flex-shrink: 0; }
  .preparation-error {
    padding: 12px;
    margin-bottom: 12px;
    border: 1px solid var(--color-red);
    border-radius: var(--radius-card);
  }
  .preparation-error button {
    font-size: 12px;
    text-decoration: underline;
    margin: 8px 16px 0 0;
    min-height: 32px;
  }
  .photo-draft {
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    overflow: hidden;
  }
  .draft-content {
    padding: 28px 24px 24px;
    container-type: inline-size;
    container-name: vehicle-photos;
  }
  .photo-workbench {
    display: grid;
    grid-template-columns: clamp(240px, 26%, 320px) minmax(0, 1fr);
    gap: 20px;
    align-items: start;
  }
  .cover-slot {
    min-width: 0;
  }
  .cover-preview {
    display: block;
    margin: 0;
    width: 100%;
    min-width: 0;
    border: 1px solid var(--color-border);
    border-radius: 6px;
    overflow: hidden;
  }
  .cover-image {
    position: relative;
    aspect-ratio: 1.4;
    background: var(--color-bg-0);
    display: grid;
    place-items: center;
    overflow: hidden;
  }
  .cover-frame { position: absolute; inset: 0; display: grid; }
  @media (prefers-reduced-motion: no-preference) {
    .cover-frame { animation: reveal-cover 240ms var(--ease-brand); }
    @keyframes reveal-cover { from { opacity: .52; transform: translateY(3px); } }
  }
  .cover-image img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: var(--photo-desktop, 50% 50%);
  }
  @media (max-width: 700px) {
    .cover-image {
      aspect-ratio: 4/3;
    }
    .cover-image img {
      object-position: var(--photo-mobile, 50% 50%);
    }
  }
  .cover-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 8px;
    color: var(--color-text-faint);
    font-size: 11px;
    text-align: center;
  }
  figcaption {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    padding: 12px 16px;
    border-top: 1px solid var(--color-border);
  }
  figcaption strong {
    font-size: 13px;
  }
  figcaption span {
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .organize-heading .upload-button { margin-inline-start: auto; }
  .organize-panel {
    min-width: 0;
  }
  h3 {
    font-size: 17px;
    font-weight: 600;
    margin: 0 0 8px;
    color: var(--color-text);
  }
  p {
    font-size: 13px;
    color: var(--color-text-muted);
    line-height: 1.6;
    margin: 0;
  }
  .upload-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    min-height: 44px;
    padding: 10px 14px;
    flex-shrink: 0;
    border: 1px solid var(--color-red);
    border-radius: var(--radius-btn);
    background: var(--color-red);
    color: white;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
  .upload-button:hover {
    background: var(--color-red-soft);
    border-color: var(--color-red-soft);
  }
  .add-photo-card {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: 100%;
    min-height: 76px;
    padding: 14px 8px;
    border: 1px dashed var(--color-border-strong);
    border-radius: var(--radius-card);
    background: var(--color-bg-2);
    color: var(--color-text-muted);
    cursor: pointer;
  }
  .add-photo-card strong {
    font-size: clamp(14px, 2.7cqi, 17px);
    line-height: 1.25;
    color: var(--color-text);
  }
  .add-photo-card :global(svg) {
    flex: none;
    width: clamp(27px, 5cqi, 35px);
    height: clamp(27px, 5cqi, 35px);
    color: var(--color-red);
  }
  .add-photo-card:hover {
    border-color: var(--color-red);
    color: var(--color-text);
  }
  .upload-button:disabled,
  .add-photo-card:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  :is(.upload-button, .add-photo-card):focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 4px;
  }
  .photo-notice {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 16px;
    margin-bottom: 20px;
    border: 1px solid var(--color-border-strong);
    border-left: 3px solid var(--color-warning);
    border-radius: var(--radius-card);
    background: var(--color-bg-2);
  }
  .photo-notice > :global(svg) { color: var(--color-warning); flex-shrink: 0; }
  .notice-copy {
    flex: 1;
    min-width: 0;
  }
  .notice-copy h3 {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    line-height: 1.5;
    margin-bottom: 4px;
  }
  .photo-capacity {
    padding: 10px 13px;
    margin-top: 10px;
    border: 1px solid color-mix(in srgb, var(--color-warning) 48%, var(--color-border));
    border-radius: var(--radius-btn);
    background: color-mix(in srgb, var(--color-warning) 10%, var(--color-bg-1));
    color: var(--color-text);
  }
  .notice-reasons {
    overflow-wrap: anywhere;
    margin-top: 5px;
    font-size: 12px;
    color: var(--color-text);
    padding-left: 18px;
    list-style: disc;
    overflow-wrap: anywhere;
  }
  .notice-close {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border: 1px solid var(--color-border);
    border-radius: 4px;
    color: var(--color-text-muted);
    cursor: pointer;
  }
  .notice-close:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  .organize-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    margin-bottom: 18px;
  }
  @media (max-width: 760px) {
    .draft-content {
      padding: 16px;
    }
    .photo-workbench {
      grid-template-columns: 1fr;
      gap: 20px;
    }
    .upload-button {
      font-size: 12px;
      padding-inline: 10px;
    }
  }
  @container vehicle-photos (max-width:800px) {
    .photo-workbench {
      grid-template-columns: 1fr;
    }
    .cover-slot {
      width: min(320px, 100%);
    }
  }
  @media (max-width: 480px) {
    .cover-slot {
      width: min(240px, 100%);
    }
    figcaption {
      padding: 8px 10px;
    }
    figcaption span {
      font-size: 11px;
    }
  }
  @media (max-width: 480px) {
    .photo-notice {
      gap: 10px;
      padding: 12px;
    }
  }
</style>
