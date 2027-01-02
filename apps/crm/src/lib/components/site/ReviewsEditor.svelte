<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import { fade, slide } from 'svelte/transition';
  import { cubicInOut, cubicOut } from 'svelte/easing';
  import { Plus, ImagePlus, X, Pencil, Trash2, Check, LoaderCircle } from 'lucide-svelte';
  import { PUBLIC_BACKEND_URL } from '$env/static/public';
  import {
    reviewInitials,
    reviewAvatarUrl,
    reviewInputSchema,
    type PublicReview,
  } from '@anm/types';
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { formFeedback, markFormSaved, refreshFormFeedback } from '$lib/forms/formFeedback';
  import { toast } from 'svelte-sonner';
  import { siteSavedFeedback } from './siteSaveFeedback';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';

  let { initialItems, localOnly = false }: { initialItems: PublicReview[]; localOnly?: boolean } =
    $props();
  let items = $state<PublicReview[]>(untrack(() => [...initialItems]));
  let open = $state(false),
    closing = $state(false),
    editingId = $state<string | null>(null),
    name = $state(''),
    text = $state('');
  let rating = $state(5),
    hoverRating = $state(0),
    saving = $state(false),
    deleting = $state(false);
  let message = $state(''),
    error = $state(''),
    confirmDelete = $state<string | null>(null);
  let photo = $state<File | null>(null),
    preview = $state(''),
    removePhoto = $state(false);
  let previewFailed = $state(false);
  let failedImages = $state<string[]>([]);
  let nameInput = $state<HTMLInputElement>();
  let photoInput = $state<HTMLInputElement>();
  let editorForm = $state<HTMLFormElement>();
  let savedReviewId = $state<string>();
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dirty = $state(false);
  const saveState = $derived(saving ? 'saving' : error ? 'error' : dirty ? 'dirty' : 'saved');
  const displayedRating = $derived(hoverRating || rating);
  let sparkleVersion = $state(0);
  let sparkleActive = $state(false);
  let sparkleTimer: ReturnType<typeof setTimeout> | undefined;
  function stopSparkle() {
    clearTimeout(sparkleTimer);
    sparkleActive = false;
  }
  function sparkle() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    clearTimeout(sparkleTimer);
    sparkleVersion += 1;
    sparkleActive = true;
    sparkleTimer = setTimeout(() => (sparkleActive = false), 760);
  }
  const starPath =
    'M12 1.5 15.05 8.05 22.25 8.95 16.9 13.85 18.35 21 12 17.35 5.65 21 7.1 13.85 1.75 8.95 8.95 8.05Z';
  const ratingLabel = (value: number) => `${value.toLocaleString('pt-PT')} de 5 estrelas`;
  function pointerRating(event: PointerEvent) {
    const stars = Array.from((event.currentTarget as HTMLElement).querySelectorAll('[data-star]'));
    const index = stars.findIndex((star) => event.clientX <= star.getBoundingClientRect().right);
    if (index < 0) return 5;
    const rect = stars[index]!.getBoundingClientRect();
    return index + (event.clientX < (rect.left + rect.right) / 2 ? 0.5 : 1);
  }
  let pointer = $state<number | null>(null);
  function insideRating(event: PointerEvent) {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return (
      event.clientX >= rect.left &&
      event.clientX < rect.right &&
      event.clientY >= rect.top &&
      event.clientY < rect.bottom
    );
  }
  function chooseRating(event: PointerEvent) {
    if (saving || event.button !== 0 || pointer !== null) return;
    const track = event.currentTarget as HTMLElement;
    track.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    hoverRating = pointerRating(event);
  }
  function previewRating(event: PointerEvent) {
    if (saving || (pointer !== null && pointer !== event.pointerId)) return;
    if (pointer === event.pointerId || event.pointerType !== 'touch') {
      hoverRating = insideRating(event) ? pointerRating(event) : 0;
    }
  }
  function cancelRating() {
    hoverRating = 0;
    pointer = null;
    stopSparkle();
  }
  function commitRating(event: PointerEvent) {
    if (pointer !== event.pointerId) return;
    const next = insideRating(event) && !saving ? pointerRating(event) : rating;
    cancelRating();
    if (next !== rating) {
      rating = next;
      sparkle();
    }
  }
  function ratingKey(event: KeyboardEvent) {
    if (saving || pointer !== null) return;
    const step = ['ArrowRight', 'ArrowUp'].includes(event.key)
      ? 0.5
      : ['ArrowLeft', 'ArrowDown'].includes(event.key)
        ? -0.5
        : 0;
    if (!step && !['Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const before = rating;
    hoverRating = 0;
    rating =
      event.key === 'Home'
        ? 0.5
        : event.key === 'End'
          ? 5
          : Math.max(0.5, Math.min(5, rating + step));
    if (rating !== before) sparkle();
  }
  $effect(() => {
    rating;
    removePhoto;
    photo;
    if (editorForm) refreshFormFeedback(editorForm);
  });
  const selected = $derived(items.find((item) => item.id === editingId));
  const previewPhoto = $derived(
    !previewFailed
      ? preview ||
          (!removePhoto && selected ? reviewAvatarUrl(PUBLIC_BACKEND_URL, selected) : undefined)
      : undefined,
  );
  function clearPreview() {
    if (preview) URL.revokeObjectURL(preview);
    preview = '';
    photo = null;
    previewFailed = false;
  }
  onDestroy(() => {
    clearPreview();
    stopSparkle();
  });
  let discard = $state(false);
  let returnTo: HTMLElement | null = null;
  const initials = (label: string) =>
    reviewInitials(
      label
        .trim()
        .split(/\s+/)
        .filter((token) => /[\p{L}\p{N}]/u.test(token))
        .join(' '),
    );
  function cancel() {
    if (saving || closing) return;
    if (dirty) discard = true;
    else leave();
  }
  function leave() {
    discard = false;
    savedReviewId = undefined;
    error = '';
    dirty = false;
    closing = true;
    open = false;
    cancelRating();
  }
  function edit(review?: PublicReview, trigger?: HTMLElement) {
    if (closing || saving || open || deleting) return;
    returnTo = trigger ?? null;
    confirmDelete = null;
    savedReviewId = undefined;
    dirty = false;
    stopSparkle();
    clearPreview();
    editingId = review?.id ?? null;
    name = review?.authorName ?? '';
    text = review?.text ?? '';
    rating = review?.rating ?? 5;
    hoverRating = 0;
    removePhoto = false;
    error = '';
    message = '';
    open = true;
    requestAnimationFrame(() => {
      if (!open) return;
      nameInput?.focus({ preventScroll: true });
      editorForm?.scrollIntoView({ block: 'nearest' });
    });
  }
  function choosePhoto(event: Event) {
    const input = event.currentTarget as HTMLInputElement,
      file = input.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      error = 'Escolha uma fotografia até 5 MB.';
      input.value = '';
      return;
    }
    clearPreview();
    photo = file;
    preview = URL.createObjectURL(file);
    removePhoto = false;
    error = '';
    input.value = '';
  }
  async function request(path: string, method: string, body?: BodyInit, type = 'application/json') {
    const response = await sessionFetch(crmPath('/site/reviews/api') + path, {
      method,
      body,
      headers: { 'content-type': type },
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new Error(data?.error ?? 'Não foi possível guardar. Tente novamente.');
    }
    return response.status === 204 ? null : ((await response.json()) as PublicReview);
  }
  function upsert(review: PublicReview) {
    items = [review, ...items.filter((item) => item.id !== review.id)];
  }
  async function finishClosing(event: Event) {
    if (!closing) return;
    const form = event.currentTarget as HTMLFormElement;
    clearPreview();
    closing = false;
    const id = savedReviewId;
    await tick();
    if (document.activeElement === document.body || form.contains(document.activeElement)) {
      const row = id ? document.getElementById('saved-review-' + id) : null;
      const back = returnTo?.isConnected ? returnTo : document.getElementById('selection-reviews');
      const target = row ?? back;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    }
    returnTo = null;
  }
  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving || discard || closing || !open || pointer !== null) return;
    const parsed = reviewInputSchema.safeParse({ authorName: name, rating, text });
    if (!parsed.success) {
      error = 'Preencha o nome, escolha as estrelas e escreva a avaliação (até 5000 caracteres).';
      return;
    }
    saving = true;
    error = '';
    message = '';
    let saved: PublicReview | null = null;
    const wasEditing = !!editingId;
    try {
      const review = await request(
        editingId ? '/' + editingId : '',
        editingId ? 'PUT' : 'POST',
        JSON.stringify(parsed.data),
      );
      if (!review) throw new Error('Resposta inválida.');
      editingId = review.id;
      saved = review;
      if (photo) {
        const updated = await request(
          '/' + review.id + '/avatar',
          'PUT',
          photo,
          photo.type || 'application/octet-stream',
        );
        if (updated) saved = updated;
      } else if (removePhoto && review.avatarVersion) {
        const updated = await request('/' + review.id + '/avatar', 'DELETE');
        if (updated) saved = updated;
      }
      if (editorForm) markFormSaved(editorForm);
      upsert(saved);
      savedReviewId = saved.id;
      closing = true;
      open = false;
      message = localOnly
        ? 'Avaliação guardada nesta demonstração.'
        : 'Avaliação guardada. Já está disponível na secção do site público.';
      siteSavedFeedback({
        kind: 'review',
        title: wasEditing ? 'Avaliação atualizada' : 'Avaliação adicionada',
        label: saved.authorName,
        rating: saved.rating,
        excerpt: saved.text,
        imageUrl: reviewAvatarUrl(PUBLIC_BACKEND_URL, saved) ?? undefined,
        detail: localOnly ? 'Guardada na demonstração.' : 'Guardada no site público.',
      });
    } catch (err) {
      if (saved) upsert(saved);
      error =
        (saved
          ? 'O nome, as estrelas e o texto foram guardados. Falta guardar a fotografia: '
          : '') + (err instanceof Error ? err.message : 'Tente novamente.');
      if (saved) toast.warning('Avaliação parcialmente guardada', { description: error });
      else toast.error(error);
    } finally {
      saving = false;
    }
  }
  async function remove(id: string) {
    if (deleting) return;
    deleting = true;
    error = '';
    message = '';
    const removed = items.find((item) => item.id === id);
    try {
      await request('/' + id, 'DELETE');
      items = items.filter((item) => item.id !== id);
      confirmDelete = null;
      message = localOnly
        ? 'Avaliação retirada da demonstração.'
        : 'Avaliação removida do site público.';
      siteSavedFeedback({
        kind: 'review',
        title: 'Avaliação removida',
        label: removed?.authorName ?? 'Avaliação',
        detail: localOnly ? 'Retirada da demonstração.' : 'Retirada do site público.',
      });
    } catch (err) {
      error = err instanceof Error ? err.message : 'Não foi possível remover.';
      toast.error(error);
    } finally {
      deleting = false;
    }
  }
</script>

<div class="reviews-manager" class:editing={open || closing}>
  {#if !open && !closing}
    <div class="intro">
      <h2 tabindex="-1" id="selection-reviews">Na montra<span>{items.length}</span></h2>
      <button
        class="add primary"
        aria-label="Adicionar avaliação"
        disabled={saving || deleting}
        onclick={(event) => edit(undefined, event.currentTarget)}
        ><Plus size={18} aria-hidden="true" />Adicionar<span class="extra">avaliação</span></button
      >
    </div>
    <p class="source-note">
      {localOnly
        ? 'Avaliações fictícias. As alterações ficam nesta demonstração.'
        : 'O stand escolhe e transcreve as avaliações. Sem importação ou verificação automática pelo Google.'}
    </p>
  {/if}
  {#if error && !open}<p class="notice" role="alert">{error}</p>{/if}
  {#if open}
    <form
      class="editor"
      inert={closing}
      out:slide={{ duration: reducedMotion() ? 0 : 360, easing: cubicInOut }}
      onoutroend={finishClosing}
      bind:this={editorForm}
      use:formFeedback={{ onstatechange: (state) => (dirty = state.dirty) }}
      onsubmit={save}
      aria-label={editingId ? 'Editar avaliação' : 'Adicionar avaliação'}
    >
      <div class="editor-heading">
        <h2>{editingId ? 'Editar avaliação' : 'Nova avaliação'}</h2>
        <button
          type="button"
          class="icon"
          aria-label="Cancelar edição"
          disabled={saving}
          onclick={cancel}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <fieldset data-save-lock disabled={saving}>
        <input type="hidden" name="rating" value={rating} />
        <input type="hidden" name="photoChanged" value={photo ? 'true' : 'false'} />
        <input type="hidden" name="removePhoto" value={removePhoto ? 'true' : 'false'} />
        <div class="edit-card">
          <div class="card-top">
            <div class="avatar-editor">
              <button
                type="button"
                class="avatar-upload"
                aria-label={previewPhoto || photo
                  ? 'Alterar fotografia do autor'
                  : 'Adicionar fotografia do autor'}
                aria-describedby="review-photo-help"
                onclick={() => photoInput?.click()}
              >
                <span class="avatar large"
                  >{#if previewPhoto}<img
                      src={previewPhoto}
                      alt="Pré-visualização da fotografia do autor"
                      onerror={() => (previewFailed = true)}
                    />{:else}{initials(name) || '?'}{/if}</span
                >
                <span class="camera-badge" aria-hidden="true"><ImagePlus size={12} /></span>
              </button>
              <input
                class="photo-input"
                bind:this={photoInput}
                type="file"
                tabindex="-1"
                aria-label="Fotografia do autor"
                accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
                onchange={choosePhoto}
              />
              {#if previewPhoto || photo || (selected?.avatarVersion && !removePhoto)}<button
                  type="button"
                  class="photo-remove"
                  aria-label="Usar iniciais"
                  title="Remover fotografia e usar iniciais"
                  onclick={() => {
                    clearPreview();
                    removePhoto = true;
                  }}><X size={17} aria-hidden="true" /></button
                >{/if}
            </div>
            <div class="author">
              <label class="sr-only" for="review-name">Nome público do autor</label><input
                data-inline-edit
                name="authorName"
                id="review-name"
                bind:this={nameInput}
                bind:value={name}
                maxlength="100"
                placeholder="Nome do cliente"
                required
                autocomplete="off"
              /><small class="client-label">Nome público</small>
            </div>
            <div class="rating">
              <div
                class="rating-track"
                role="slider"
                aria-disabled={saving}
                tabindex={saving ? -1 : 0}
                aria-label="Avaliação em estrelas"
                aria-valuemin="0.5"
                aria-valuemax="5"
                aria-valuenow={rating}
                aria-valuetext={ratingLabel(rating)}
                aria-describedby="review-rating-help"
                onkeydown={ratingKey}
                onpointerdown={chooseRating}
                onpointermove={previewRating}
                onpointerup={commitRating}
                onpointercancel={cancelRating}
                onlostpointercapture={() => {
                  if (pointer !== null) cancelRating();
                }}
                onpointerleave={() => {
                  if (pointer === null) hoverRating = 0;
                }}
                onblur={cancelRating}
              >
                {#each [1, 2, 3, 4, 5] as value}
                  <span class="rating-star" data-star={value} aria-hidden="true"
                    ><span class="star-icon"
                      ><svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.1"
                        stroke-linejoin="miter"><path d={starPath} /></svg
                      ><span
                        class="star-fill"
                        style:width={`${Math.max(0, Math.min(1, (hoverRating || rating) - value + 1)) * 100}%`}
                        ><svg viewBox="0 0 24 24" fill="currentColor"><path d={starPath} /></svg
                        ></span
                      >
                      {#if sparkleActive && value === Math.ceil(displayedRating)}
                        {#key sparkleVersion}
                          <span class="star-sparks" aria-hidden="true">
                            {#each ['one', 'two', 'three'] as spark}
                              <svg class={`spark-${spark}`} viewBox="0 0 12 12" fill="currentColor"
                                ><path
                                  d="M6 0 7.4 4.6 12 6 7.4 7.4 6 12 4.6 7.4 0 6 4.6 4.6Z"
                                /></svg
                              >
                            {/each}
                          </span>
                        {/key}
                      {/if}</span
                    ></span
                  >
                {/each}
              </div>
              <span class="rating-value" aria-live="polite"
                >{(hoverRating || rating).toLocaleString('pt-PT')} de 5</span
              >
            </div>
          </div>
          <label class="sr-only" for="review-text">Texto da avaliação</label>
          <textarea
            data-inline-edit
            name="text"
            id="review-text"
            bind:value={text}
            maxlength="5000"
            rows="5"
            placeholder="Cole aqui o texto da avaliação…"
            required
          ></textarea>
          <div class="card-bottom">
            <span>{localOnly ? 'Exemplo local' : 'Seleção do stand'}</span><span
              >{text.length} / 5000</span
            >
          </div>
        </div>
        <p id="review-rating-help" class="editor-help">
          Escolha estrelas inteiras ou meias estrelas por toque ou com as setas.
        </p>
        <p id="review-photo-help" class="photo-help">
          A fotografia é opcional (até 5 MB). Sem fotografia, aparecem as iniciais.
        </p>
      </fieldset>
      {#if error}<p class="notice" role="alert">{error}</p>{/if}
      <div class="editor-actions" data-state={saveState}>
        <p class="editor-action-status" role="status">
          {saving
            ? 'A guardar…'
            : error
              ? 'Rever alterações'
              : dirty
                ? 'Alterações por guardar'
                : editingId
                  ? 'Sem alterações'
                  : ''}
        </p>
        <div class="editor-action-buttons">
          <button type="button" class="quiet" disabled={saving} onclick={cancel}>Cancelar</button>
          <button
            class="primary"
            type="submit"
            disabled={saving || closing || (!dirty && !!editingId)}
            aria-label={saving ? 'A guardar…' : 'Guardar avaliação'}
          >
            {#if saving}<LoaderCircle size={16} aria-hidden="true" class="spin" />A guardar…
            {:else}Guardar<span class="extra">avaliação</span>{/if}
          </button>
        </div>
      </div>
    </form>
  {/if}

  {#if message}<p
      in:slide={{ duration: reducedMotion() ? 0 : 360, easing: cubicInOut }}
      class="notice status-surface"
      data-tone="success"
      role="status"
    >
      <Check size={16} aria-hidden="true" />{message}
    </p>{/if}

  {#if !items.length && !open && !closing}
    <section class="empty">
      <h3>Ainda não há avaliações</h3>
      <p>
        Adicione o nome, a classificação e o texto original da primeira avaliação.{#if !localOnly}
          Esta secção só aparece no site quando tem avaliações.{/if}
      </p>
    </section>
  {:else if items.length}
    <div class="cards">
      {#each items as review (review.id)}
        <article
          id={'saved-review-' + review.id}
          tabindex="-1"
          class="saved-card"
          class:current={open && editingId === review.id}
          in:fade={{
            duration: !reducedMotion() && review.id === savedReviewId ? 240 : 0,
            easing: cubicOut,
          }}
        >
          <header class="card-top">
            <span class="avatar" aria-hidden="true">
              {#if review.avatarVersion && !failedImages.includes(review.id)}
                <img
                  src={reviewAvatarUrl(PUBLIC_BACKEND_URL, review)}
                  alt=""
                  onerror={() => (failedImages = [...failedImages, review.id])}
                />
              {:else}{initials(review.authorName)}{/if}
            </span>
            <div class="author">
              <h3>{review.authorName}</h3>
              <span class="saved-stars" role="img" aria-label={ratingLabel(review.rating)}>
                {#each [1, 2, 3, 4, 5] as n}
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.55"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d={starPath} />
                    {#if review.rating > n - 1}
                      <path
                        d={starPath}
                        stroke="none"
                        fill="currentColor"
                        style:clip-path={review.rating < n ? 'inset(0 50% 0 0)' : undefined}
                      />
                    {/if}
                  </svg>
                {/each}
                <b>{review.rating.toLocaleString('pt-PT')}</b>
              </span>
            </div>
          </header>
          <p class="review-text">{review.text}</p>
          {#if !open && !closing}
            {#if confirmDelete === review.id}
              <div class="delete-confirm" role="alert">
                <p>
                  {localOnly
                    ? 'Retirar esta avaliação e a fotografia da demonstração?'
                    : 'Remover esta avaliação e a fotografia do site?'}
                </p>
                <div>
                  <button disabled={deleting} onclick={() => (confirmDelete = null)}
                    >Cancelar</button
                  >
                  <button class="remove" disabled={deleting} onclick={() => remove(review.id)}
                    >{deleting ? 'A remover…' : 'Remover avaliação'}</button
                  >
                </div>
              </div>
            {:else}
              <div class="saved-actions">
                <button disabled={deleting} onclick={(e) => edit(review, e.currentTarget)}
                  ><Pencil size={16} aria-hidden="true" />Editar</button
                >
                <button
                  class="remove"
                  disabled={deleting}
                  onclick={() => (confirmDelete = review.id)}
                  ><Trash2 size={16} aria-hidden="true" />Remover</button
                >
              </div>
            {/if}
          {:else if editingId === review.id}
            <p class="editing-label">Em edição</p>
          {/if}
        </article>
      {/each}
    </div>
  {/if}
</div>
<ConfirmDialog
  protectEdits
  bind:open={discard}
  title="Descartar as alterações?"
  message="Se sair, perde as alterações a esta avaliação."
  cancelLabel="Continuar a editar"
  confirmLabel="Descartar"
  onconfirm={leave}
/>

<style>
  .reviews-manager {
    --rating-ink: color-mix(in srgb, var(--color-warning) 86%, var(--color-text));
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px 24px;
    align-items: start;
    max-width: 1390px;
    min-width: 0;
    font: 505 14px/1.53 var(--font-sans);
  }
  .intro,
  .editor-heading,
  .editor-actions,
  .editor-action-buttons,
  .card-top,
  .saved-actions,
  .delete-confirm > div,
  .card-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
  }
  .intro,
  .editor-heading,
  .editor-actions,
  .card-bottom {
    flex-wrap: wrap;
  }
  .intro h2,
  .editor-heading h2 {
    display: flex;
    align-items: baseline;
    gap: 10px;
    font: 700 21px/1.27 var(--font-display);
    letter-spacing: -0.02em;
  }
  .intro h2 span,
  .card-bottom {
    color: var(--color-text-muted);
    font: 560 14px/1.25 var(--font-numeric);
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    position: relative;
    isolation: isolate;
    min-width: 44px;
    min-height: 44px;
    border-radius: 26px;
    color: var(--color-text);
    font: 620 14px/1.25 var(--font-sans);
    cursor: pointer;
    padding: 0 12px;
  }
  button:not(.avatar-upload)::before {
    content: '';
    position: absolute;
    inset: 2px;
    z-index: -1;
    background: transparent;
    border-radius: inherit;
    pointer-events: none;
  }
  button.primary {
    color: var(--action-ink);
    padding-inline: 18px;
    gap: 0;
  }
  button.primary :global(svg) {
    margin-right: 7px;
    flex-shrink: 0;
  }
  button.primary .extra {
    margin-left: 0.27em;
  }
  .primary:enabled::before {
    background: var(--action);
    inset: 0;
  }
  .icon {
    width: 44px;
    padding: 0;
    margin-right: -5px;
  }
  button:disabled {
    color: var(--color-text-muted);
    cursor: default;
  }
  .primary:disabled::before {
    background: var(--color-bg-3);
  }
  button:focus-visible,
  .saved-card:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 1px;
  }
  button:enabled:global([data-crm-press])::before {
    background: var(--color-interaction-active);
    transform: scale(0.94);
  }
  .primary:enabled:global([data-crm-press])::before {
    background: var(--action);
    filter: brightness(0.93);
  }
  @media (hover: hover) {
    button:enabled:not(.primary):hover::before {
      background: var(--color-interaction-hover);
    }
    .primary:enabled:hover::before {
      filter: brightness(0.94);
    }
    .remove:enabled:hover {
      color: var(--color-danger);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button::before {
      transition:
        transform 0.12s var(--ease-brand),
        filter 0.17s ease,
        background 0.17s ease;
    }
  }
  .source-note,
  .notice {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--color-text-muted);
    max-width: 72ch;
    margin: 0;
  }
  .notice[role='alert'] {
    color: var(--color-danger);
    margin: 8px 0;
  }
  .notice[role='status'] {
    color: var(--color-success);
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(345px, 100%), 1fr));
    align-items: start;
    gap: 0 42px;
    min-width: 0;
    margin-top: 8px;
  }
  .saved-card {
    min-width: 0;
    padding: 20px 0 12px;
    border-top: 1px solid var(--color-border);
    scroll-margin-block: 110px 120px;
  }
  .saved-card.current {
    border-top-color: var(--brand-text);
  }
  .author {
    flex: auto;
    min-width: 0;
  }
  .author h3,
  .empty h3 {
    font: 670 17px/1.36 var(--font-sans);
    overflow-wrap: anywhere;
    letter-spacing: -0.013em;
  }
  .avatar {
    display: grid;
    place-items: center;
    flex: none;
    width: 49px;
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--color-bg-3);
    color: var(--color-text);
    font: 680 16px/1.12 var(--font-display);
    overflow: hidden;
  }
  .avatar img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .saved-stars {
    display: flex;
    align-items: center;
    gap: 1px;
    color: var(--rating-ink);
    margin-top: 4px;
  }
  .saved-stars svg {
    width: 16px;
    height: 16px;
  }
  .saved-stars b {
    color: var(--color-text);
    margin-left: 7px;
    font: 570 14px/1.33 var(--font-numeric);
  }
  .review-text {
    font: 495 15px/1.56 var(--font-sans);
    max-width: 68ch;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
    margin: 13px 0 6px;
  }
  .saved-actions,
  .delete-confirm > div {
    justify-content: flex-start;
    gap: 4px;
    margin-left: -11px;
    flex-wrap: wrap;
  }
  .remove {
    color: var(--color-text-muted);
  }
  .delete-confirm,
  .editing-label,
  .empty {
    padding: 10px 0;
    color: var(--color-text-muted);
  }
  .delete-confirm .remove {
    color: var(--color-danger);
  }
  .empty {
    border-top: 1px solid var(--color-border);
    padding-block: 26px;
    max-width: 56ch;
  }
  .empty h3 {
    color: var(--color-text);
    margin-bottom: 6px;
  }
  .editor {
    scroll-margin-block: 82px 20px;
    display: block;
    min-width: 0;
    max-width: 720px;
  }
  fieldset {
    margin: 0;
    padding: 0;
    min-width: 0;
    border: 0;
  }
  .edit-card {
    margin: 12px 0;
    background: var(--color-bg-1);
    padding: clamp(16px, 2.1vw, 24px);
    border-radius: 24px;
    container: review / inline-size;
  }
  .edit-card .card-top {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 10px 16px;
  }
  .avatar-editor {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .avatar-upload {
    padding: 0;
    width: 58px;
    height: 58px;
    position: relative;
  }
  .avatar.large {
    width: 100%;
    height: 100%;
  }
  .camera-badge {
    position: absolute;
    right: -3px;
    bottom: -3px;
    width: 25px;
    height: 25px;
    display: grid;
    place-items: center;
    border: 2px solid var(--color-bg-1);
    background: var(--color-text);
    color: var(--color-bg-1);
    border-radius: 50%;
    pointer-events: none;
  }
  .avatar-upload:enabled:is(:hover, :focus-visible, :global([data-crm-press])) .camera-badge {
    background: var(--action);
    color: var(--action-ink);
  }
  .avatar-upload:enabled:global([data-crm-press]) .avatar {
    outline: 2px solid var(--brand-focus);
  }
  .photo-remove {
    width: 44px;
    padding: 0;
  }
  .photo-input {
    display: none;
  }
  .author input,
  textarea {
    font: 600 17px/1.42 var(--font-sans);
    color: var(--color-text);
    padding: 7px 0;
    background: transparent;
    border: 0;
    border-bottom: 1px solid var(--color-border-strong);
    border-radius: 0;
    width: 100%;
    min-width: 0;
    outline: none;
    box-shadow: none;
    scroll-margin-block: 112px 188px;
  }
  .edit-card input::placeholder,
  .edit-card textarea::placeholder {
    font-size: 15px;
    font-weight: 490;
    color: var(--color-text-muted);
  }
  .edit-card input:focus,
  .edit-card textarea:focus {
    border-bottom-color: var(--color-text);
    outline: none;
    box-shadow: none;
  }
  .client-label {
    display: block;
    font: 530 13px/1.42 var(--font-sans);
    color: var(--color-text-muted);
    margin-top: 6px;
  }
  textarea {
    display: block;
    margin: 4px 0 8px;
    min-height: 112px;
    max-height: min(350px, 50dvh);
    font: 480 16px/1.5 var(--font-sans);
    resize: vertical;
    overflow: auto;
  }
  .card-bottom {
    min-height: 24px;
    font-family: var(--font-sans);
    font-size: 13px;
  }
  .editor-help,
  .photo-help {
    font-size: 13px;
    color: var(--color-text-muted);
    margin: 5px 0;
  }
  .editor-actions {
    margin-top: 12px;
    min-width: 0;
  }
  .editor-action-status {
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .editor-action-status:empty {
    display: none;
  }
  .editor-action-buttons {
    margin-left: auto;
    gap: 5px;
  }
  .rating {
    grid-column: 1/-1;
    display: flex;
    align-items: center;
    gap: 8px 12px;
    flex-wrap: wrap;
  }
  .rating-track {
    display: flex;
    align-items: center;
    gap: 0;
    cursor: pointer;
    touch-action: pan-y;
    outline: none;
    border-radius: 12px;
    scroll-margin-block: 86px 136px;
  }
  .rating-star {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
  }
  .rating-value {
    color: var(--color-text-muted);
    font: 590 15px/1.35 var(--font-numeric);
    font-variant-numeric: tabular-nums;
  }
  .rating-track:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .star-icon {
    position: relative;
    display: block;
    width: 26px;
    height: 26px;
    color: var(--color-text-faint);
  }
  .star-icon svg {
    display: block;
    width: 26px;
    height: 26px;
  }
  .star-fill {
    position: absolute;
    inset: 0 auto 0 0;
    overflow: hidden;
    color: var(--rating-ink);
    pointer-events: none;
  }
  .rating-track:active {
    background: var(--color-bg-0);
  }
  .star-sparks {
    position: absolute;
    inset: 0;
    pointer-events: none;
    color: var(--rating-ink);
  }
  .star-icon .star-sparks svg {
    position: absolute;
    pointer-events: none;
    opacity: 0;
    animation: star-twinkle 560ms ease-out both;
  }
  .star-icon .star-sparks .spark-one {
    width: 8px;
    height: 8px;
    left: -7px;
    top: -7px;
  }
  .star-icon .star-sparks .spark-two {
    width: 6px;
    height: 6px;
    right: -7px;
    top: 2px;
    animation-delay: 90ms;
  }
  .star-icon .star-sparks .spark-three {
    width: 4px;
    height: 4px;
    left: 4px;
    bottom: -7px;
    animation-delay: 160ms;
  }
  @keyframes star-twinkle {
    0% {
      opacity: 0;
      transform: translateY(3px) scale(0.25);
    }
    25% {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
    65% {
      opacity: 0.85;
    }
    100% {
      opacity: 0;
      transform: translateY(-4px) scale(0.35);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .star-sparks {
      display: none;
    }
    .star-icon .star-sparks svg {
      animation: none;
    }
  }
  .reviews-manager :global(.spin) {
    animation: spin 0.85s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .reviews-manager :global(.spin) {
      animation: none;
    }
  }
  @media (min-width: 940px) {
    .reviews-manager.editing {
      grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
      column-gap: clamp(35px, 5.5vw, 86px);
    }
    .reviews-manager.editing .cards {
      grid-column: 2;
      grid-row: 1;
      grid-template-columns: minmax(0, 1fr);
      margin: 0;
    }
    .editing .saved-card:first-child {
      padding-top: 8px;
    }
    .editing .review-text {
      font-size: 14px;
    }
  }
  @container review (max-width:304px) {
    .edit-card .card-top {
      gap: 9px 10px;
    }
    .avatar-editor {
      gap: 1px;
    }
    .avatar-upload {
      width: 46px;
      height: 46px;
    }
    .rating {
      gap: 4px;
      justify-content: space-between;
    }
    .rating-track {
      flex: 1;
    }
    .rating-star {
      width: 20%;
      max-width: 44px;
    }
    .star-icon,
    .star-icon svg {
      width: 24px;
      height: 24px;
    }
    .rating-value {
      font-size: 14px;
    }
  }
  @media (max-width: 767px) {
    .intro h2,
    .editor-heading h2 {
      font-size: 19px;
    }
    .editor {
      scroll-margin-bottom: 96px;
    }
    .source-note {
      font-size: 13px;
    }
    .edit-card {
      border-radius: 20px;
    }
    .saved-card {
      padding: 16px 0 10px;
    }
    .intro,
    .editor-actions {
      gap: 4px;
    }
    .editor-action-status {
      width: 100%;
      text-align: right;
    }
    .editor-action-buttons {
      justify-content: flex-end;
    }
    .editor-action-buttons button {
      padding-inline: 13px;
    }
  }
  @media (max-width: 370px) {
    .intro .add .extra {
      display: none;
    }
    .intro .primary {
      padding-inline: 14px;
    }
    .intro h2 {
      font-size: 18px;
    }
    .avatar.large {
      font-size: 14px;
    }
    .review-text {
      font-size: 14px;
    }
    .editor-action-buttons button {
      font-size: 13px;
    }
    .edit-card input::placeholder {
      font-size: 14px;
    }
  }
</style>
