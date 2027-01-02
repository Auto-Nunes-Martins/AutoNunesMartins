<script lang="ts">
  import { PHOTO_ACCEPT, preparePhoto } from '$lib/photos/photoPreparation';
  import { reusablePhoto } from '$lib/photos/reusablePhoto';
  import { photoFraming, type GalleryPhotoFraming } from '@anm/types';
  import { onDestroy, onMount, tick, untrack, type Snippet } from 'svelte';
  import { sessionFetch } from '$lib/auth/session';
  import { photoAttrs, type SignedVariantPhoto } from '$lib/photos/vehicleImage';
  import { crmPath } from '$lib/paths';
  import { trapDialogTab } from '../../../../../../shared/ui/dialogFocus';
  import { photoSwipe } from '../../../../../../shared/ui/photoSwipe';
  import { photoRail } from '../../../../../../shared/ui/photoRail';
  import { followThumbnail } from '../../../../../../shared/ui/thumbnailFollow';
  import { dragThumbnailStrip } from '../../../../../../shared/ui/dragThumbnailStrip';
  import { thumbnailNavigation } from '../../../../../../shared/ui/thumbnailNavigation';
  import { fullscreenGallery } from '../../../../../../shared/ui/fullscreenGallery';
  import {
    animateGalleryClosing,
    animateGalleryOpening,
    captureOpeningPhoto,
  } from '../../../../../../shared/ui/galleryOpening';
  import {
    Camera,
    Plus,
    Star,
    Trash2,
    Upload,
    ArrowLeft,
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    X,
  } from 'lucide-svelte';
  import { invalidateAll } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';

  interface SignedPhoto extends SignedVariantPhoto {
    path: string;
    url: string;
  }

  interface Props {
    framing?: Record<string, GalleryPhotoFraming>;
    vehicleId: string;
    vehicleName?: string;
    addPhotosHref?: string;
    photos: SignedPhoto[];
    busy?: boolean;
    disabled?: boolean;
    dragging?: boolean;
    editable?: boolean;
    principalPath?: string | null;
    editor?: Snippet<
      [
        {
          setPrimary: (path: string) => Promise<void>;
          reorder: (paths: string[]) => Promise<boolean>;
          deletePhoto: (path: string) => Promise<void>;
          preview: (path: string) => void;
          primaryPath: string | undefined;
          busy: boolean;
        },
      ]
    >;
  }

  let {
    vehicleId,
    vehicleName,
    addPhotosHref,
    photos,
    editor,
    framing = {},
    disabled = false,
    dragging = false,
    editable = true,
    principalPath,
    busy = $bindable(false),
    loading = false,
    photoCount = photos.length,
    loadError = false,
  }: Props & { loading?: boolean; photoCount?: number; loadError?: boolean } = $props();
  // All photo ops go through SvelteKit proxy endpoints so the user's Clerk
  // session is forwarded server-side as a Bearer token to the Express backend.
  const apiBase = $derived(crmPath(`/viaturas/${vehicleId}/photos`));

  let uploading = $state(false);
  let uploadProgress = $state('');
  const photoController = new AbortController();
  onDestroy(() => photoController.abort());
  let activeIndex = $state(
    untrack(() =>
      principalPath === null
        ? -1
        : Math.max(
            0,
            photos.findIndex((photo) => photo.path === principalPath),
          ),
    ),
  );
  let loadedPrincipal = '';
  $effect(() => {
    const key = vehicleId + '|' + principalPath;
    if (key !== loadedPrincipal) {
      loadedPrincipal = key;
      if (principalPath !== undefined)
        activeIndex =
          principalPath === null
            ? -1
            : Math.max(
                0,
                photos.findIndex((photo) => photo.path === principalPath),
              );
    }
  });
  let viewer = $state<HTMLDialogElement>(undefined!),
    opener = $state<HTMLButtonElement>(undefined!);
  let viewerOpen = $state(false);
  let closingViewer = $state(false);
  let narrowViewport = $state(false);
  const mobileViewer = $derived(!editable && narrowViewport);
  let viewerPhotoDrag = $state<number>();
  let stopViewerAnimation: (() => void) | undefined;
  let returnScroll: { left: number; top: number } | undefined;
  let imageFailed = $state(false);
  let failedRailUrls = $state<string[]>([]);
  let failedThumbnailUrls = $state<string[]>([]);
  let mainPhotoDrag = $state<number>();
  const uid = $props.id();
  const captionId = uid + '-photo-caption';
  onMount(() => {
    const mobile = matchMedia('(max-width: 767px)');
    const sync = () => (narrowViewport = mobile.matches);
    sync();
    mobile.addEventListener('change', sync);
    return () => mobile.removeEventListener('change', sync);
  });
  onDestroy(() => stopViewerAnimation?.());
  $effect(() => {
    if (mobileViewer && viewer)
      return fullscreenGallery(viewer, { close: closeMobileViewer }).destroy;
  });
  $effect(() => {
    if (activeIndex >= photos.length) activeIndex = Math.max(0, photos.length - 1);
    if (!photos.length) viewer?.close();
  });
  $effect(() => {
    photos[activeIndex]?.path;
    photos[activeIndex]?.url;
    imageFailed = false;
  });
  function photoKey(event: KeyboardEvent) {
    if (closingViewer) {
      event.preventDefault();
      return;
    }
    if (viewerOpen) trapDialogTab(event, viewer);
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    step(event.key === 'ArrowRight' ? 1 : -1);
  }
  function step(direction: number) {
    activeIndex = Math.max(0, Math.min(photos.length - 1, activeIndex + direction));
  }
  const swipeOptions = $derived({
    enabled: !editable && photos.length > 1,
    previous: () => step(-1),
    next: () => step(1),
    edgeInset: 24,
  });
  const inlineSwipeOptions = $derived({
    ...swipeOptions,
    mouse: true,
    commitDistance: 24,
    drag: (offset: number | undefined) => (mainPhotoDrag = offset),
  });
  const viewerSwipeOptions = $derived({
    ...swipeOptions,
    mouse: true,
    commitDistance: 24,
    edgeInset: 0,
    drag: (offset: number | undefined) => (viewerPhotoDrag = offset),
  });
  function inlinePhoto() {
    return opener?.querySelector<HTMLImageElement>('.photo-slide[aria-hidden="false"] img') ?? null;
  }
  async function openViewer(event: MouseEvent) {
    if (viewerOpen || (event.detail && opener.querySelector('.photo-track[data-moving="true"]')))
      return;
    if (!mobileViewer) {
      viewerOpen = true;
      viewer.showModal();
      return;
    }
    const opening = captureOpeningPhoto(inlinePhoto());
    returnScroll = { left: window.scrollX, top: window.scrollY };
    viewerOpen = true;
    await tick();
    if (!viewerOpen || !viewer?.isConnected || !photos.length) {
      viewerOpen = false;
      returnScroll = undefined;
      return;
    }
    viewer.showModal();
    window.scrollTo({ ...returnScroll, behavior: 'instant' });
    stopViewerAnimation = animateGalleryOpening(viewer, opening);
  }
  function closeMobileViewer() {
    if (!viewer.open || closingViewer) return;
    stopViewerAnimation?.();
    closingViewer = true;
    stopViewerAnimation = animateGalleryClosing(viewer, inlinePhoto(), () => viewer.close());
  }
  async function closeDesktopViewer() {
    if (!viewer.open || closingViewer) return;
    if (!editable) {
      closingViewer = true;
      await tick();
      // Keep the decoded image in place until the fade finishes.
      await Promise.allSettled(viewer.getAnimations().map(motion => motion.finished));
    }
    viewer.close();
  }
  function viewerClosed() {
    stopViewerAnimation?.();
    stopViewerAnimation = undefined;
    viewerOpen = false;
    closingViewer = false;
    if (returnScroll) window.scrollTo({ ...returnScroll, behavior: 'instant' });
    returnScroll = undefined;
    opener?.focus({ preventScroll: true });
  }

  async function uploadFiles(files: FileList) {
    if (disabled || dragging || busy || files.length === 0) return;
    busy = true;
    uploading = true;
    let uploaded = 0;
    try {
      const selected = Array.from(files).slice(0, Math.max(0, 20 - photos.length));
      if (selected.length < files.length) toast.error('Máximo de 20 fotografias por viatura.');
      for (const [index, original] of selected.entries()) {
        uploadProgress = `A preparar fotografias: ${index} de ${selected.length}…`;
        let file: File;
        try {
          file = await preparePhoto(original, photoController.signal);
        } catch (error) {
          if (photoController.signal.aborted) return;
          toast.error(`${original.name}: ${(error as Error).message}`);
          continue;
        }
        uploadProgress = `A enviar fotografias: ${index + 1} de ${selected.length}…`;
        const persistRes = await sessionFetch(apiBase, {
          method: 'POST',
          headers: { 'content-type': file.type, 'x-upload-id': crypto.randomUUID() },
          body: file,
          signal: photoController.signal,
        });
        if (!persistRes.ok) {
          const error = await persistRes.json().catch(() => ({}));
          toast.error(error.error || 'Falha ao guardar fotografia.');
          continue;
        }
        uploaded++;
      }
      if (uploaded)
        toast.success(
          `${uploaded} fotografia(s) guardada(s) no CRM. Se a viatura estiver publicada, ficam também visíveis no site.`,
        );
      await invalidateAll();
    } catch {
      toast.error(
        'Não foi possível concluir o carregamento. Verifique as fotografias já guardadas antes de repetir.',
      );
      if (uploaded)
        await invalidateAll().catch(() =>
          toast.error('Atualize a página para confirmar as fotografias guardadas.'),
        );
    } finally {
      uploading = false;
      busy = false;
    }
  }

  async function setPrimary(path: string) {
    await reorder([path, ...photos.filter((p) => p.path !== path).map((p) => p.path)]);
  }

  async function reorder(next: string[]) {
    if (disabled || busy) return false;
    if (next.length === photos.length && next.every((path, index) => path === photos[index]?.path))
      return true;
    busy = true;
    try {
      const res = await sessionFetch(`${apiBase}/reorder`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ photos: next }),
      });
      if (res.ok) {
        activeIndex = 0;
        await invalidateAll();
        toast.success('Capa e ordem guardadas. A ordem é a mesma no CRM e no site.');
        return true;
      } else {
        toast.error('Falha ao reordenar.');
      }
    } catch {
      toast.error('Não foi possível definir a fotografia principal.');
    } finally {
      busy = false;
    }
    return false;
  }

  async function deletePhoto(path: string) {
    if (
      disabled ||
      busy ||
      !window.confirm(
        'Eliminar esta foto? A eliminação é imediata e também a retira do site, caso esteja publicada.',
      )
    )
      return;
    busy = true;
    try {
      const res = await sessionFetch(`${apiBase}/${encodeURIComponent(path)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await invalidateAll();
        const result = await res.json().catch(() => ({}));
        toast.success(
          result.cleanupPending
            ? 'Foto retirada da galeria. A eliminação do ficheiro será repetida automaticamente.'
            : 'Foto eliminada.',
        );
      } else {
        toast.error('Falha ao eliminar.');
      }
    } catch {
      toast.error('Não foi possível eliminar a fotografia.');
    } finally {
      busy = false;
    }
  }

  function pickFile(e: Event) {
    const target = e.target as HTMLInputElement;
    if (target.files) {
      void uploadFiles(target.files);
      target.value = '';
    }
  }

  const primary = $derived(activeIndex < 0 ? null : (photos[activeIndex] ?? photos[0] ?? null));
</script>

<section
  data-photo-resolution-group
  class:with-editor={!!editor}
  class:detail-gallery={!editable}
  class="overflow-hidden border border-[var(--color-border)] bg-[var(--color-bg-1)]"
  style="border-radius: var(--radius-card);"
>
  <PanelHeader icon={Camera} title="Fotografias" metaCount meta={editable ? `${photoCount} / 20` : undefined}>
    {#snippet actions()}
      {#if !editable && primary}
        <div class="gallery-tools">
          <span aria-live="polite" aria-atomic="true">
            {#key activeIndex}<b>{activeIndex + 1}</b>{/key} / {photos.length}
          </span>
        </div>
      {:else if editable}
        <label
          class="inline-flex items-center gap-1.5 px-3 h-8 border border-[var(--color-border)] hover:border-[var(--color-border-strong)] font-mono text-[10px] uppercase tracking-[0.2em] cursor-pointer transition-colors {uploading
            ? 'opacity-50 pointer-events-none'
            : ''}"
          style="border-radius: var(--radius-btn);"
        >
          {#if uploading}
            <span
              class="inline-block h-3 w-3 rounded-full border-2 border-current border-r-transparent animate-spin"
            ></span>
          {:else}
            <Upload class="h-3.5 w-3.5" />
          {/if}
          Carregar
          <input
            type="file"
            accept={PHOTO_ACCEPT}
            multiple
            disabled={disabled || dragging || busy}
            onchange={pickFile}
            class="hidden"
          />
        </label>
      {/if}
    {/snippet}
  </PanelHeader>
  {#if editable && uploading}
    <p class="px-4 py-3 text-xs text-[var(--color-text-muted)]" role="status" aria-live="polite">{uploadProgress}</p>
  {/if}

  <div class:photo-workspace={!!editor}>
    <div>
      {#if loading || loadError}
        <div
          class="photo-empty aspect-[16/10] grid place-items-center bg-[var(--color-bg-2)]"
          class:public-crop={!editable && photoCount > 0}
          class:gallery-placeholder={!editable && !photoCount}
          role={loadError ? 'alert' : 'status'}
          aria-busy={loading}
        >
          <span class="p-5 text-center text-sm text-[var(--color-text-muted)]"
            >{loadError
              ? 'Não foi possível carregar as fotografias. Verifique a sessão e atualize a página.'
              : 'A carregar fotografias…'}</span
          >
        </div>
        {#if photoCount > 0 && (editable || photoCount > 1)}
          {#if !editor}<div
              class="flex gap-2 p-3 overflow-x-auto border-t border-[var(--color-border)]"
              aria-hidden="true"
            >
              {#each Array(photoCount) as _}<span
                  class="block h-16 w-24 flex-shrink-0 bg-[var(--color-bg-2)] rounded"
                ></span>{/each}
            </div>{/if}
        {/if}
      {:else if !editable && !photos.length}
        <div class="gallery-placeholder">
          <Camera size={25} aria-hidden="true" />
          <span>Sem fotografias</span>
          {#if addPhotosHref}<a href={addPhotosHref}>Adicionar fotografias</a>{/if}
        </div>
      {:else if photos.length === 0}
        <div
          class="photo-empty aspect-[16/10] flex flex-col items-center justify-center gap-3 bg-[var(--color-bg-2)]"
        >
          <Camera class="h-8 w-8 text-[var(--color-text-faint)]" />
          <span
            class="font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--color-text-faint)]"
          >
            {editable ? 'Sem fotografias · carregar acima' : 'Sem fotografias'}
          </span>
        </div>
      {:else}
        <!-- Primary photo -->
        <div
          class="photo-preview aspect-[16/10] bg-[var(--color-bg-2)] overflow-hidden"
          class:public-crop={!editable}
          use:photoSwipe={inlineSwipeOptions}
        >
          {#if primary}
            <button
              bind:this={opener}
              type="button"
              class="photo-open"
              data-swipe-surface
              aria-label={`Ampliar fotografia ${activeIndex + 1} de ${photos.length}`}
              onclick={openViewer}
              onkeydown={photoKey}
            >
              {#if !editable}
                <span
                  class="photo-track"
                  style:--photo-start={activeIndex}
                  use:photoRail={{
                    index: activeIndex,
                    count: photos.length,
                    drag: mainPhotoDrag,
                    instant: viewerOpen,
                  }}
                >
                  {#each photos as photo, index (photo.path)}
                    <span class="photo-slide" aria-hidden={index !== activeIndex}>
                      {#if failedRailUrls.includes(photo.url)}
                        <span class="photo-unavailable">Fotografia indisponível</span>
                      {:else}
                        <img
                          {...photoAttrs(photo, 1600, '(max-width:700px) 100vw, 1100px')}
                          use:reusablePhoto={{ photo }}
                          use:photoFraming={{ framing: framing[photo.path], active: index === activeIndex }}
                          alt=""
                          class="h-full w-full object-cover"
                          loading={index === activeIndex ? 'eager' : 'lazy'}
                          draggable={false}
                          onerror={() => {
                            if (!failedRailUrls.includes(photo.url))
                              failedRailUrls = [...failedRailUrls, photo.url];
                          }}
                        />
                      {/if}
                    </span>
                  {/each}
                </span>
              {:else if imageFailed}<span class="photo-unavailable">Fotografia indisponível</span
                >{:else}
                {#key primary.path}<img
                    {...photoAttrs(primary, 1600, '(max-width:700px) 100vw, 1100px')}
                    use:reusablePhoto={{ photo: primary }}
                    alt={`Fotografia ${activeIndex + 1} da viatura`}
                    class="h-full w-full object-cover"
                    loading="eager"
                    draggable={false}
                    onerror={() => (imageFailed = true)}
                  />{/key}
              {/if}
            </button>
            {#if photos.length > 1}
              <button
                type="button"
                class="photo-step previous"
                aria-label="Fotografia anterior"
                aria-disabled={activeIndex === 0}
                onclick={() => step(-1)}
                onkeydown={photoKey}><ArrowLeft size={26} strokeWidth={2} aria-hidden="true" /></button
              >
              <button
                type="button"
                class="photo-step next"
                aria-label="Fotografia seguinte"
                aria-disabled={activeIndex === photos.length - 1}
                onclick={() => step(1)}
                onkeydown={photoKey}><ArrowRight size={26} strokeWidth={2} aria-hidden="true" /></button
              >
            {/if}
            {#if editable}<span class="photo-count" aria-hidden="true">{activeIndex + 1} / {photos.length}</span>{/if}
          {:else}<span class="photo-unavailable">Sem fotografia principal disponível.</span>{/if}
        </div>

        {#if !editor}
          {#snippet thumbnailItems()}
            {#each photos as p, i (p.path)}
              {@const isActive = i === activeIndex}
              {@const isPrimary = principalPath === undefined ? i === 0 : p.path === principalPath}
              <div class="relative flex-shrink-0">
                <button
                  type="button"
                  onclick={() => (activeIndex = i)}
                  onkeydown={editable ? undefined : photoKey}
                  aria-label={`Selecionar fotografia ${i + 1}`}
                  aria-pressed={isActive}
                  class="block h-16 w-24 overflow-hidden border-2 transition-colors {isActive
                    ? 'border-[var(--color-red)]'
                    : 'border-transparent hover:border-[var(--color-border-strong)]'}"
                  style="border-radius: 4px;"
                >
                  {#if failedThumbnailUrls.includes(p.url)}<span
                      class="flex h-full w-full items-center justify-center bg-[var(--color-bg-2)] text-[10px] text-[var(--color-text-muted)]"
                      >Indisponível</span
                    >{:else}<img
                      {...photoAttrs(p, 320, '96px')}
                      use:reusablePhoto={{ photo: p }}
                      alt=""
                      class="h-full w-full object-cover"
                      loading="eager"
                      onerror={() => {
                        if (!failedThumbnailUrls.includes(p.url))
                          failedThumbnailUrls = [...failedThumbnailUrls, p.url];
                      }}
                    />{/if}
                </button>
                {#if isPrimary && !editable}
                  <span class="cover-marker" title="Foto principal">
                    <Star size={12} fill="currentColor" aria-hidden="true" />
                    <span class="sr-only">Foto principal</span>
                  </span>
                {:else if isPrimary}
                  <span
                    class="absolute top-0.5 left-0.5 px-1 py-0.5 bg-[var(--action)] text-[color:var(--action-ink)] font-mono text-[8px] uppercase tracking-[0.15em]"
                    style="border-radius: 2px;"
                  >
                    Foto principal
                  </span>
                {/if}
                {#if editable}<div class="absolute bottom-0.5 right-0.5 flex gap-0.5">
                    {#if !isPrimary}
                      <button
                        type="button"
                        disabled={disabled || busy}
                        onclick={() => setPrimary(p.path)}
                        title="Definir como principal"
                        class="bg-black/60 hover:bg-[var(--action)] text-white hover:text-[color:var(--action-ink)] p-1"
                        style="border-radius: 2px;"
                      >
                        <Star class="h-3 w-3" />
                      </button>
                    {/if}
                    <button
                      type="button"
                      disabled={disabled || busy}
                      onclick={() => deletePhoto(p.path)}
                      title="Eliminar"
                      class="bg-black/60 hover:bg-[var(--action)] text-white hover:text-[color:var(--action-ink)] p-1"
                      style="border-radius: 2px;"
                    >
                      <Trash2 class="h-3 w-3" />
                    </button>
                  </div>{/if}
              </div>
            {/each}
            {#if editable}<label
                class="flex-shrink-0 flex items-center justify-center h-16 w-24 border-2 border-dashed border-[var(--color-border)] hover:border-[var(--color-red)] hover:bg-[color-mix(in_oklab,var(--color-red)_5%,transparent)] cursor-pointer transition-colors {uploading
                  ? 'opacity-50 pointer-events-none'
                  : ''}"
                style="border-radius: 4px;"
              >
                <Plus class="h-5 w-5 text-[var(--color-text-faint)]" />
                <input
                  type="file"
                  accept={PHOTO_ACCEPT}
                  multiple
                  disabled={disabled || dragging || busy}
                  onchange={pickFile}
                  class="hidden"
                />
              </label>{/if}
          {/snippet}
          {#if editable}
            <div class="flex gap-2 p-3 overflow-x-auto border-t border-[var(--color-border)]">
              {@render thumbnailItems()}
            </div>
          {:else if photos.length > 1 || !primary}
            <div class="thumbnail-frame" use:thumbnailNavigation>
              <div
                class="detail-thumbnails flex gap-2 p-3 overflow-x-auto border-t border-[var(--color-border)]"
                use:followThumbnail={activeIndex}
                use:dragThumbnailStrip
                role="group"
                aria-label="Fotografias da viatura"
              >
                {@render thumbnailItems()}
              </div>
              <button
                type="button"
                class="thumbnail-step thumbnail-previous"
                aria-label="Recuar duas miniaturas"
              >
                <ChevronLeft size={22} aria-hidden="true" />
              </button>
              <button
                type="button"
                class="thumbnail-step thumbnail-next"
                aria-label="Avançar duas miniaturas"
              >
                <ChevronRight size={22} aria-hidden="true" />
              </button>
            </div>
          {:else}
            <span class="sr-only">Foto principal</span>
          {/if}
        {/if}
      {/if}
    </div>
    {#if editor}<div class="photo-editor">
        {@render editor({
          setPrimary,
          reorder,
          deletePhoto,
          preview: (path) =>
            (activeIndex = Math.max(
              0,
              photos.findIndex((photo) => photo.path === path),
            )),
          primaryPath: photos[0]?.path,
          busy,
        })}
      </div>{/if}
  </div>
</section>

<dialog
  class="crm-photo-viewer"
  class:mobile-viewer={mobileViewer}
  class:desktop-detail={!editable && !mobileViewer}
  data-closing={closingViewer || undefined}
  bind:this={viewer}
  use:photoSwipe={{ ...swipeOptions, enabled: swipeOptions.enabled && !mobileViewer }}
  aria-labelledby={captionId}
  onkeydown={photoKey}
  onclose={viewerClosed}
  oncancel={(event) => {
    event.preventDefault();
    if (mobileViewer) closeMobileViewer();
    else void closeDesktopViewer();
  }}
  onclick={(event) => {
    if (!mobileViewer && event.target === viewer) void closeDesktopViewer();
  }}
>
  {#if mobileViewer}
    {#if viewerOpen && primary}
      <div class="viewer-heading">
        <p id={captionId} data-viewer-caption>
          <span class="viewer-vehicle-name">{vehicleName || 'Fotografias da viatura'}</span>
          <span class="viewer-photo-position" aria-live="polite"
            >{activeIndex + 1} / {photos.length}</span
          >
        </p>
        <div class="viewer-controls">
          <button
            type="button"
            class="viewer-close"
            aria-label="Fechar fotografia"
            onclick={closeMobileViewer}
          >
            <X size={25} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        class="viewer-stage"
        role="group"
        aria-label="Fotografias em ecrã inteiro"
        use:photoSwipe={viewerSwipeOptions}
      >
        <div class="viewer-mobile-rail">
          <div
            class="photo-track photo-rail-track"
            style:--photo-start={activeIndex}
            use:photoRail={{
              index: activeIndex,
              count: photos.length,
              drag: viewerPhotoDrag,
              fullscreen: true,
              fullscreenFadeDuration: 180,
            }}
          >
            {#each photos as photo, index (photo.path)}
              <div
                class="photo-slide photo-rail-slide"
                inert={index !== activeIndex}
                aria-hidden={index !== activeIndex}
              >
                {#if index === activeIndex && imageFailed}
                  <p class="photo-unavailable" role="status">
                    Fotografia indisponível. Pode navegar para outra fotografia.
                  </p>
                {:else}
                  <img
                    use:reusablePhoto={{ photo, fullscreen: index === activeIndex }}
                    alt={`Fotografia ${index + 1} da viatura`}
                    draggable={false}
                    onerror={() => {
                      if (index === activeIndex) imageFailed = true;
                    }}
                  />
                {/if}
              </div>
            {/each}
          </div>
        </div>
      </div>
      <div
        class="viewer-thumbnails"
        use:followThumbnail={activeIndex}
        role="group"
        aria-label="Fotografias da viatura"
      >
        {#each photos as photo, index (photo.path)}
          <button
            type="button"
            aria-label={`Ver fotografia ${index + 1}`}
            aria-pressed={index === activeIndex}
            onclick={() => (activeIndex = index)}
          >
            <img use:reusablePhoto={{ photo }} alt="" draggable={false} />
          </button>
        {/each}
      </div>
    {/if}
  {:else}
    <button
      type="button"
      class="viewer-close"
      aria-label="Fechar fotografia"
      onclick={closeDesktopViewer}><X size={22} aria-hidden="true" /></button
    >
    <div class="viewer-desktop-stage">
      {#if viewerOpen && primary}
        {#if imageFailed}<p class="photo-unavailable" role="status">
            Fotografia indisponível. Pode navegar para outra fotografia.
          </p>{:else}<img
            use:reusablePhoto={{ photo: primary, fullscreen: true, crossfade: true }}
            alt={`Fotografia ${activeIndex + 1} da viatura`}
            draggable={false}
            onerror={() => (imageFailed = true)}
          />{/if}
      {/if}
    </div>
    <footer class="viewer-footer">
      {#if !editable && vehicleName}<strong>{vehicleName}</strong>{/if}
      <p id={captionId} aria-live="polite" aria-atomic="true">
        Fotografia {#key activeIndex}<b>{activeIndex + 1}</b>{/key} de {photos.length}
      </p>
    </footer>
    {#if photos.length > 1}
      <button
        type="button"
        class="viewer-step previous"
        aria-label="Fotografia anterior"
        aria-disabled={activeIndex === 0}
        onclick={() => {
          if (activeIndex > 0) activeIndex -= 1;
        }}><ArrowLeft size={28} strokeWidth={2} aria-hidden="true" /></button
      >
      <button
        type="button"
        class="viewer-step next"
        aria-label="Fotografia seguinte"
        aria-disabled={activeIndex === photos.length - 1}
        onclick={() => {
          if (activeIndex < photos.length - 1) activeIndex += 1;
        }}><ArrowRight size={28} strokeWidth={2} aria-hidden="true" /></button
      >
    {/if}
  {/if}
</dialog>

<style>
  .photo-preview {
    position: relative;
  }
  .public-crop {
    width: 100%;
    aspect-ratio: 1.4;
    max-height: 690px;
  }
  .public-crop img {
    object-fit: cover;
    object-position: var(--photo-desktop, 50% 50%);
  }
  @media (max-width: 700px) {
    .public-crop {
      aspect-ratio: 4/3;
      max-height: none;
    }
    .public-crop img {
      object-position: var(--photo-mobile, 50% 50%);
    }
  }
  /* Intrinsic image sizes must never grow the aspect-ratio frame after decoding. */
  .photo-open {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    padding: 0;
    background: transparent;
    cursor: zoom-in;
  }
  .photo-track {
    display: flex;
    width: 100%;
    height: 100%;
    transform: translate3d(calc(-100% * var(--photo-start)), 0, 0);
  }
  .photo-slide {
    position: relative;
    display: block;
    flex: 0 0 100%;
    min-width: 0;
    height: 100%;
    overflow: hidden;
  }
  /* At fractional widths the compositor can paint a sliver of an adjacent slide. */
  .photo-open > .photo-track:not([data-moving='true']) > .photo-slide[aria-hidden='true'] {
    visibility: hidden;
  }
  .photo-step,
  .viewer-step,
  .viewer-close {
    display: grid;
    place-items: center;
    position: absolute;
    min-width: 44px;
    min-height: 44px;
    background: #1119;
    color: white;
    border: 1px solid #ffffff70;
    border-radius: 50%;
    cursor: pointer;
    z-index: 2;
  }
  .photo-step,
  .viewer-step {
    top: 50%;
    transform: translateY(-50%);
  }
  .previous {
    left: 8px;
  }
  .next {
    right: 8px;
  }
  .public-crop .photo-step {
    background: #111d;
    box-shadow: 0 2px 10px #0007;
    width: 48px;
    height: 48px;
  }
  .public-crop .previous {
    left: 16px;
  }
  .public-crop .next {
    right: 16px;
  }
  .thumbnail-frame {
    position: relative;
  }
  .detail-thumbnails:global(.is-dragging) {
    cursor: grabbing;
    user-select: none;
  }
  .thumbnail-step {
    display: none;
    position: absolute;
    inset-block: 0;
    margin-block: auto;
    place-items: center;
    width: 36px;
    height: 44px;
    color: white;
    background: #111d;
    border: 1px solid #ffffff70;
    border-radius: var(--radius-btn);
  }
  .thumbnail-previous {
    left: 4px;
  }
  .thumbnail-next {
    right: 4px;
  }
  .thumbnail-step:disabled {
    visibility: hidden;
  }
  @media (hover: hover) and (pointer: fine) {
    .thumbnail-step {
      display: grid;
    }
    .public-crop .photo-step {
      width: 48px;
      height: 48px;
      transition: opacity 220ms ease;
    }
    .public-crop:not(:hover):not(:focus-within) .photo-step {
      opacity: 0;
      pointer-events: none;
    }
  }
  .viewer-close {
    top: 4px;
    right: 4px;
  }
  .photo-step[aria-disabled='true'],
  .viewer-step[aria-disabled='true'] {
    opacity: 0.35;
    cursor: default;
  }
  .photo-count {
    position: absolute;
    bottom: 10px;
    left: 50%;
    transform: translateX(-50%);
    padding: 4px 10px;
    background: #1119;
    color: white;
    border-radius: 12px;
    font-size: 12px;
    pointer-events: none;
  }
  .photo-unavailable {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    min-height: 150px;
    color: var(--color-text-muted);
    font-size: 14px;
  }
  :global(html:has(dialog.crm-photo-viewer[open])) {
    overflow: hidden;
  }
  .crm-photo-viewer {
    position: fixed;
    inset: auto;
    left: 50vw;
    top: 50dvh;
    transform: translate(-50%, -50%);
    margin: 0;
    width: min(1500px, calc(100vw - 24px));
    height: min(1000px, calc(100dvh - 24px));
    max-width: calc(100vw - 24px);
    max-height: calc(100dvh - 24px);
    padding: 56px 60px 16px;
    background: transparent;
    border: 0;
    overflow: hidden;
    box-sizing: border-box;
    color: white;
  }
  .crm-photo-viewer[open] {
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    gap: 10px;
  }
  .crm-photo-viewer::backdrop {
    background: rgb(8 8 12 / 62%);
    backdrop-filter: blur(4px);
  }
  .viewer-desktop-stage {
    position: relative;
    min-height: 0;
    overflow: hidden;
  }
  .viewer-desktop-stage > img {
    display: block;
    width: 100%;
    height: 100%;
    min-height: 0;
    object-fit: contain;
  }
  .viewer-footer > p {
    text-align: center;
    font-size: 13px;
    margin: 0;
    padding: 6px;
  }
  @media (max-width: 767px) {
    .public-crop .photo-step {
      display: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .public-crop .photo-step {
      transition: none;
    }
  }
  .crm-photo-viewer .photo-unavailable {
    min-height: 0;
  }
  .photo-open:focus-visible,
  .photo-step:focus-visible,
  .thumbnail-step:focus-visible,
  .crm-photo-viewer button:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  @media (max-width: 600px) {
    .crm-photo-viewer {
      width: calc(100vw - 8px);
      height: calc(100dvh - 8px);
      max-width: calc(100vw - 8px);
      max-height: calc(100dvh - 8px);
      padding: 54px 48px 10px;
    }
  }
  .crm-photo-viewer.mobile-viewer {
    inset: 0;
    transform: none;
    width: 100%;
    max-width: 100%;
    height: 100dvh;
    max-height: 100dvh;
    padding: max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right))
      max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
    background: rgb(18 18 20 / calc(0.32 * var(--viewer-dismiss-opacity, 1)));
    transition: background-color 180ms ease-out;
  }
  .mobile-viewer[open] {
    grid-template-rows: auto minmax(0, 1fr) auto;
    gap: 6px;
  }
  .mobile-viewer::backdrop {
    background: rgb(8 8 10 / calc(0.76 * var(--viewer-dismiss-opacity, 1)));
    backdrop-filter: blur(calc(4px * var(--viewer-dismiss-opacity, 1)));
    transition:
      background-color 180ms ease-out,
      backdrop-filter 180ms ease-out;
  }
  .mobile-viewer[data-closing] {
    pointer-events: none;
  }
  .viewer-heading {
    position: relative;
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }
  .viewer-heading > p {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-width: 0;
    margin: 0;
    padding: 2px 4px;
    font-size: 12px;
    line-height: 1.35;
    opacity: var(--viewer-dismiss-opacity, 1);
    transition: opacity 180ms ease-out;
  }
  .viewer-vehicle-name {
    min-width: 0;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
  .viewer-photo-position {
    flex: none;
    min-width: 6.5ch;
    text-align: right;
    white-space: nowrap;
    color: #ffffffb3;
    font-variant-numeric: tabular-nums;
  }
  .viewer-controls {
    display: contents;
  }
  .mobile-viewer .viewer-close {
    position: static;
    flex: none;
    width: 48px;
    height: 48px;
    opacity: var(--viewer-dismiss-opacity, 1);
  }
  .crm-photo-viewer.mobile-viewer button:focus-visible {
    outline: 2px solid white;
    outline-offset: 3px;
  }
  .mobile-viewer button {
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    -webkit-user-select: none;
  }
  .viewer-stage {
    width: 94%;
    justify-self: center;
    position: relative;
    min-height: 0;
    user-select: none;
    -webkit-user-select: none;
  }
  .viewer-mobile-rail {
    width: 100%;
    height: 100%;
    overflow: hidden;
    contain: layout paint;
    transform: translate3d(0, var(--viewer-dismiss-y, 0px), 0);
    opacity: var(--viewer-photo-opacity, 1);
    transition:
      transform 180ms cubic-bezier(0.2, 0.7, 0.2, 1),
      opacity 180ms ease-out;
  }
  .viewer-stage img,
  .viewer-thumbnails img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    -webkit-user-drag: none;
  }
  .viewer-thumbnails {
    position: relative;
    z-index: 2;
    display: flex;
    gap: 8px;
    overflow-x: auto;
    min-width: 0;
    max-width: 100%;
    padding: 2px;
    scrollbar-width: none;
    justify-self: center;
    align-self: start;
    overscroll-behavior: contain;
    opacity: var(--viewer-dismiss-opacity, 1);
    transition: opacity 180ms ease-out;
  }
  .viewer-thumbnails button {
    position: relative;
    flex: 0 0 76px;
    height: 56px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    overflow: hidden;
    background: #111;
    opacity: 0.5;
    box-shadow: none;
    transition:
      opacity 150ms ease,
      filter 150ms ease;
  }
  .viewer-thumbnails button[aria-pressed='true'],
  .viewer-thumbnails button:is(:active, :focus-visible) {
    opacity: 1;
  }
  .viewer-thumbnails button:active {
    filter: brightness(1.15);
  }
  .viewer-thumbnails button[aria-pressed='true']::after {
    content: '';
    position: absolute;
    inset: 0;
    border: 2px solid white;
    border-radius: inherit;
    pointer-events: none;
  }
  .viewer-thumbnails img {
    object-fit: cover;
  }
  .mobile-viewer:global([data-dismiss-dragging]),
  .mobile-viewer:global([data-dismiss-dragging])::backdrop,
  .mobile-viewer:global([data-dismiss-dragging])
    :global(:is(.viewer-mobile-rail, .viewer-close, .viewer-thumbnails, .viewer-heading > p)) {
    transition: none;
  }
  .gallery-tools {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--color-text-muted);
    font: 550 13px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .gallery-tools b { display: inline-block; color: var(--color-text); font-weight: 650; }
  .gallery-placeholder {
    aspect-ratio: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: 186px;
    padding: 18px;
    color: var(--color-text-muted);
    background: var(--color-control, var(--color-bg-0));
    font-size: 14px;
  }
  .gallery-placeholder a { text-decoration: none; padding: 10px; font-size: 13px; color: var(--color-text); }
  .gallery-placeholder a:hover { background: var(--color-bg-2); border-radius: var(--radius-btn); }
  .detail-thumbnails {
    background: var(--color-control, var(--color-bg-0));
    scrollbar-width: none;
    padding: 12px;
    gap: 9px;
  }
  .detail-thumbnails button {
    border-color: transparent;
    border-radius: 5px;
    opacity: .73;
  }
  .detail-thumbnails button:is(:hover, :focus-visible, [aria-pressed='true']) { opacity: 1; }
  .detail-thumbnails button[aria-pressed='true'] { border-color: var(--color-text); }
  .cover-marker {
    position: absolute;
    top: 5px;
    left: 5px;
    display: grid;
    place-items: center;
    width: 19px;
    height: 19px;
    border-radius: 4px;
    color: #ffd17a;
    background: rgb(12 12 14 / 85%);
    pointer-events: none;
  }
  .detail-gallery .photo-open { cursor: pointer; }
  .detail-gallery .photo-open:focus-visible { outline-offset: -4px; }
  .detail-gallery .thumbnail-step {
    border-color: #ffffff3d;
    background: rgb(12 12 14 / 80%);
    box-shadow: 0 2px 8px #0003;
    border-radius: 7px;
  }
  .detail-gallery .photo-step,
  .desktop-detail button,
  .mobile-viewer .viewer-close {
    border-radius: 50%;
    color: #fff;
    border: 1px solid rgb(255 255 255 / 20%);
    background-color: rgb(10 10 12 / 48%);
    background-image: linear-gradient(145deg, #ffffff10, transparent 70%);
    backdrop-filter: blur(14px) saturate(.72);
    box-shadow: inset 0 1px 0 #ffffff0d, 0 3px 14px #0002;
  }
  .detail-gallery .photo-step { width: 52px; height: 52px; }
  .desktop-detail button, .mobile-viewer .viewer-close {
    background-color: rgb(255 255 255 / 5%);
    border-color: rgb(255 255 255 / 12%);
  }
  .desktop-detail .viewer-step { width: 58px; height: 58px; }
  .desktop-detail .previous { left: 16px; }
  .desktop-detail .next { right: 16px; }
  .desktop-detail .viewer-close { top: 16px; right: 22px; width: 46px; height: 46px; }
  .desktop-detail button[aria-disabled='true'] { opacity: .38; }
  .detail-gallery .thumbnail-step:hover { background: rgb(46 46 49 / 94%); border-color: #ffffff75; }
  .detail-gallery .photo-step:is(:hover, :focus-visible):not([aria-disabled='true']),
  .desktop-detail button:is(:hover, :focus-visible):not([aria-disabled='true']),
  .mobile-viewer .viewer-close:focus-visible {
    background-color: rgb(28 28 31 / 62%);
    border-color: rgb(255 255 255 / 36%);
    box-shadow: inset 0 1px 0 #ffffff17, 0 5px 16px #0004;
  }
  .desktop-detail button:is(:hover, :focus-visible):not([aria-disabled='true']) {
    background-color: rgb(255 255 255 / 13%);
  }
  .mobile-viewer .viewer-close:active { background-color: rgb(255 255 255 / 18%); }
  .desktop-detail {
    width: min(1820px, calc(100vw - 24px));
    height: min(1180px, calc(100dvh - 24px));
    padding: 44px 82px 0;
    background: transparent;
  }
  .desktop-detail::backdrop {
    background-color: rgb(6 6 8 / 92%);
    backdrop-filter: blur(7px);
  }
  .desktop-detail .viewer-desktop-stage {
    width: 94%;
    height: 94%;
    place-self: center;
  }
  .desktop-detail .viewer-desktop-stage > img {
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 100%;
    position: absolute;
    inset: 0;
    margin: auto;
    border-radius: 8px;
  }
  .desktop-detail[open] { grid-template-rows: minmax(0, 1fr) 44px; gap: 0; }
  .desktop-detail .viewer-footer {
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    translate: 0 -12px;
    font: 600 14px/1.45 var(--font-sans);
  }
  .desktop-detail .viewer-footer strong {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .desktop-detail .viewer-footer p {
    flex: none;
    color: #ffffffbf;
    padding: 0 0 0 14px;
    border-left: 1px solid #ffffff36;
    font-variant-numeric: tabular-nums;
  }
  .desktop-detail .viewer-footer b { color: white; display: inline-block; font-weight: 650; }
  .desktop-detail[data-closing] { pointer-events: none; }
  @media (prefers-reduced-motion: no-preference) {
    .detail-thumbnails button, .thumbnail-step {
      transition: opacity 180ms ease, border-color 180ms ease, background-color 180ms ease;
    }
    .detail-gallery .photo-step, .desktop-detail button, .mobile-viewer .viewer-close {
      transition: opacity 190ms ease, translate 290ms var(--ease-brand), scale 180ms var(--ease-brand),
        background-color 175ms ease, box-shadow 180ms ease, border-color 175ms ease;
    }
    .desktop-detail button :global(svg), .detail-gallery .photo-step :global(svg) {
      transition: translate 220ms var(--ease-brand), rotate 240ms var(--ease-brand);
    }
    @media (hover: hover) and (pointer: fine) {
      .detail-gallery .public-crop:not(:hover):not(:focus-within) .previous { translate: -8px 0; }
      .detail-gallery .public-crop:not(:hover):not(:focus-within) .next { translate: 8px 0; }
      .desktop-detail .previous:hover:not([aria-disabled='true']) :global(svg),
      .detail-gallery .photo-step.previous:hover:not([aria-disabled='true']) :global(svg) { translate: -2px 0; }
      .desktop-detail .next:hover:not([aria-disabled='true']) :global(svg),
      .detail-gallery .photo-step.next:hover:not([aria-disabled='true']) :global(svg) { translate: 2px 0; }
      .desktop-detail .viewer-close:hover :global(svg) { rotate: 90deg; }
    }
    .desktop-detail button:active:not([aria-disabled='true']),
    .detail-gallery .photo-step:active:not([aria-disabled='true']),
    .mobile-viewer .viewer-close:active {
      scale: .94;
      transition-duration: 85ms;
    }
    .desktop-detail .viewer-footer b, .gallery-tools b { animation: count-in 200ms var(--ease-brand); }
    @keyframes count-in { from { opacity: .4; transform: translateY(3px); } }
    .desktop-detail[open] {
      transition: opacity 240ms ease-out, translate 290ms var(--ease-brand);
    }
    .desktop-detail[open]::backdrop { transition: opacity 215ms ease; }
    @starting-style {
      .desktop-detail[open] { opacity: 0; translate: 0 8px; }
      .desktop-detail[open]::backdrop { opacity: 0; }
    }
    .desktop-detail[open][data-closing] { opacity: 0; translate: 0 5px; transition-duration: 190ms; }
    .desktop-detail[open][data-closing]::backdrop { opacity: 0; transition-duration: 190ms; }
  }
  .photo-workspace {
    display: grid;
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  }
  .photo-editor {
    padding: 18px;
    border-left: 1px solid var(--color-border);
    max-height: 700px;
    overflow: auto;
  }
  .with-editor .photo-preview {
    max-height: 560px;
  }
  .with-editor .photo-preview img {
    object-fit: contain;
  }
  .with-editor .photo-empty {
    aspect-ratio: auto;
    min-height: 260px;
    height: 100%;
  }
  @media (max-width: 1050px) {
    .photo-workspace {
      grid-template-columns: 1fr;
    }
    .photo-editor {
      border-left: 0;
      border-top: 1px solid var(--color-border);
      max-height: none;
    }
    .with-editor .photo-preview {
      max-height: 440px;
    }
  }
</style>
