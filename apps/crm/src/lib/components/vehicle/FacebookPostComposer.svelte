<script lang="ts">
  import { ArrowLeft, ArrowRight, Check, Images, RotateCcw } from 'lucide-svelte';
  import type { FacebookKind } from '@anm/types';
  import { reusablePhoto } from '$lib/photos/reusablePhoto';
  import type { SignedVariantPhoto } from '$lib/photos/vehicleImage';

  let {
    kind,
    pageName,
    photos,
    paths,
    caption,
    manual,
    disabled,
    photosEditable = true,
    oncaption,
    onreset,
    onpaths,
  }: {
    kind: FacebookKind;
    pageName?: string;
    photos: SignedVariantPhoto[];
    paths: string[];
    caption: string;
    manual: boolean;
    disabled: boolean;
    photosEditable?: boolean;
    oncaption: (text: string) => void;
    onreset: () => void;
    onpaths: (paths: string[]) => void;
  } = $props();
  const byPath = $derived(new Map(photos.map((photo) => [photo.path, photo])));
  const picked = $derived(
    kind === 'arrival' ? photos.slice(0, 1) : paths.flatMap((path) => byPath.get(path) ?? []),
  );
  const tiles = $derived(picked.slice(0, 5));
  const additional = $derived(picked.length > tiles.length ? picked.length - (tiles.length - 1) : 0);
  let active = $state('');
  let fullCaption = $state(false);
  let captionHeight = $state(0);
  const excerptId = $props.id();
  let measured = $state<{ path: string; ratio: number }>();
  const firstRatio = $derived(
    picked[0]?.width && picked[0]?.height
      ? picked[0].width / picked[0].height
      : measured?.path === picked[0]?.path
        ? measured?.ratio
        : undefined,
  );
  const portrait = $derived((firstRatio ?? 1) < 0.96);
  const target = $derived(paths.includes(active) ? active : (paths[0] ?? ''));
  const position = $derived(paths.indexOf(target));
  const missing = $derived(paths.filter((path) => !byPath.has(path)));
  function togglePhoto(path: string) {
    if (paths.includes(path)) onpaths(paths.filter((p) => p !== path));
    else {
      onpaths([...paths, path]);
      active = path;
    }
  }
  function move(by: number) {
    const next = [...paths];
    if (position < 0 || position + by < 0 || position + by >= next.length) return;
    [next[position], next[position + by]] = [next[position + by]!, next[position]!];
    active = target;
    onpaths(next);
  }
</script>

<div class="editor">
  <section class="preview" aria-label="Pré-visualização aproximada do post">
    <div class="preview-heading">
      <strong>{pageName || 'Página de Facebook'}</strong><span>Pré-visualização aproximada</span>
    </div>
    <div class="post-copy">
      <div id={excerptId} class="excerpt" class:full={fullCaption}>
        <p class="post-text" bind:clientHeight={captionHeight}>{caption}</p>
      </div>
      {#if captionHeight > 60}<button
          class="read-more"
          type="button"
          aria-controls={excerptId}
          aria-expanded={fullCaption}
          onclick={() => (fullCaption = !fullCaption)}
          >{fullCaption ? 'Mostrar menos' : 'Ver mais'}</button
        >{/if}
    </div>
    <div
      class="mosaic"
      data-count={tiles.length}
      class:portrait
      style:--photo-ratio={firstRatio ?? 1.5}
      aria-label="Fotografias por ordem de publicação"
      role="group"
    >
      {#each tiles as photo, i (photo.path)}
        <div class="tile">
          {#if photo.url}<img
              use:reusablePhoto={{ photo }}
              onload={(event) => {
                if (i === 0 && event.currentTarget instanceof HTMLImageElement)
                  measured = {
                    path: photo.path,
                    ratio: event.currentTarget.naturalWidth / event.currentTarget.naturalHeight,
                  };
              }}
              alt={'Fotografia ' +
                (i + 1) +
                (photo.path === photos[0]?.path ? ' · principal da ficha' : '')}
            />{:else}<Images aria-label="Sem pré-visualização" />{/if}
          {#if additional && i === tiles.length - 1}
            <span class="more">
              <span class="more-count" aria-hidden="true">Mais {additional}</span>
              <span class="sr-only">Mais {additional} fotografias, incluindo esta</span>
            </span>
          {/if}
        </div>
      {:else}<span class="empty"><Images size={26} />Escolha fotografias para a galeria.</span
        >{/each}
    </div>
  </section>
  <div class="tools">
    <div class="caption-heading">
      <label for={'caption-' + kind}
        >Descrição do {kind === 'gallery' ? 'post de galeria' : 'anúncio'}</label
      >
      <button
        type="button"
        class="utility"
        aria-label="Repor proposta automática"
        title="Repor proposta automática"
        disabled={disabled || !manual}
        onclick={onreset}><RotateCcw size={14} />Repor</button
      >
    </div>
    <div class="caption-input" data-value={caption}>
      <textarea
        id={'caption-' + kind}
        rows="3"
        maxlength="6000"
        {disabled}
        value={caption}
        oninput={(e) => oncaption(e.currentTarget.value)}
      ></textarea>
    </div>
    {#if kind === 'gallery' && photosEditable}
      <details class="picker" open>
        <summary class="crm-text-disclosure"
          ><Images size={16} />Escolher fotografias
          <span>{picked.length} de {photos.length}</span></summary
        >
        <div class="picker-body">
          <div class="picker-actions">
            <p>Ordem de publicação</p>
            <button
              type="button"
              class="utility"
              aria-label="Selecionar todas pela ordem da ficha"
              {disabled}
              onclick={() => onpaths(photos.map((photo) => photo.path))}>Todas</button
            >
            <button
              type="button"
              class="utility"
              aria-label="Limpar seleção de fotografias"
              disabled={disabled || !paths.length}
              onclick={() => onpaths([])}>Limpar</button
            >
          </div>
          <div class="choices" role="group" aria-label="Fotografias da ficha">
            {#each photos as photo, i (photo.path)}
              {@const order = paths.indexOf(photo.path)}
              <button
                type="button"
                class="choice"
                class:selected={order >= 0}
                aria-pressed={order >= 0}
                aria-label={'Fotografia da ficha ' +
                  (i + 1) +
                  (i === 0 ? ', principal' : '') +
                  (order >= 0 ? ', posição ' + (order + 1) : ', excluída')}
                {disabled}
                onclick={() => togglePhoto(photo.path)}
              >
                {#if photo.url}<img use:reusablePhoto={{ photo }} alt="" />{:else}<Images
                    size={16}
                  />{/if}
                <span class="mark"
                  >{#if order >= 0}<Check size={10} />{order + 1}{/if}</span
                >
              </button>
            {/each}
          </div>
          {#if missing.length}
            <button
              type="button"
              class="utility"
              {disabled}
              onclick={() => onpaths(paths.filter((path) => byPath.has(path)))}
              >Retirar da seleção as fotos indisponíveis ({missing.length})</button
            >
          {/if}
          {#if picked.length > 1}
            <div class="order">
              <label
                >Ordenar<select
                  aria-label="Fotografia a mover"
                  {disabled}
                  value={target}
                  onchange={(e) => (active = e.currentTarget.value)}
                >
                  {#each paths as path, i (path)}<option value={path}
                      >{i + 1} · {byPath.has(path)
                        ? 'Foto ' + (photos.findIndex((p) => p.path === path) + 1)
                        : 'Indisponível'}</option
                    >{/each}
                </select></label
              >
              <button
                type="button"
                class="utility"
                aria-label="Mover fotografia para antes"
                title="Mover para antes"
                disabled={disabled || position <= 0}
                onclick={() => move(-1)}><ArrowLeft size={16} /></button
              >
              <button
                type="button"
                class="utility"
                aria-label="Mover fotografia para depois"
                title="Mover para depois"
                disabled={disabled || position >= paths.length - 1}
                onclick={() => move(1)}><ArrowRight size={16} /></button
              >
            </div>
          {/if}
        </div>
      </details>
    {/if}
  </div>
</div>

<style>
  .editor {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    align-items: start;
    gap: clamp(14px, 2cqi, 30px);
    margin: 0;
    padding: clamp(12px, 1.7cqi, 22px);
    background: var(--color-bg-0);
    border-top: 1px solid var(--color-border);
    border-radius: 0 0 var(--radius-card) var(--radius-card);
  }
  .preview {
    min-width: 0;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    overflow: hidden;
    background: var(--color-bg-1);
  }
  .preview-heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 2px 10px;
    padding: 12px 14px 0;
  }
  .preview-heading strong {
    font: 600 16px/1.3 var(--font-display);
    overflow-wrap: anywhere;
  }
  .preview-heading span,
  .picker-body p {
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .post-text {
    white-space: pre-line;
    overflow-wrap: anywhere;
    font-size: 13px;
    line-height: 1.45;
    margin: 0;
    line-height: 20px;
  }
  .post-copy {
    padding: 8px 14px 12px;
  }
  .excerpt {
    max-height: 60px;
    overflow: hidden;
  }
  .excerpt.full {
    max-height: none;
  }
  .read-more {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-info);
    padding: 2px 0;
    min-height: 28px;
  }
  .read-more:hover {
    text-decoration: underline;
  }
  .mosaic {
    display: grid;
    gap: 3px;
    aspect-ratio: 1;
    grid-template: repeat(2, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr));
    background: var(--color-bg-1);
  }
  .tile {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    display: grid;
    place-items: center;
    background: var(--color-bg-2);
  }
  .tile img,
  .choice img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .mosaic[data-count='1'] .tile,
  .empty {
    grid-area: 1 / 1 / -1 / -1;
  }
  .mosaic[data-count='1'] {
    aspect-ratio: clamp(0.68, var(--photo-ratio), 2.2);
  }
  .mosaic[data-count='1'] img {
    object-fit: contain;
  }
  .mosaic.portrait[data-count='1'] {
    aspect-ratio: 1;
    max-block-size: min(420px, 60svh);
  }
  .mosaic[data-count='3']:not(.portrait),
  .mosaic[data-count='4'] {
    grid-template-rows: minmax(0, 2fr) minmax(0, 1fr);
  }
  .mosaic[data-count='2'] .tile,
  .mosaic[data-count='3'] .tile:first-child {
    grid-column: span 2;
  }
  .mosaic[data-count='4'] {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .mosaic[data-count='4'] .tile:first-child {
    grid-column: 1 / -1;
  }
  .mosaic.portrait[data-count='3'] .tile:first-child {
    grid-column: span 1;
    grid-row: span 2;
  }
  .mosaic[data-count='5'] {
    grid-template-areas:
      'photo1 photo3'
      'photo1 photo3'
      'photo1 photo4'
      'photo2 photo4'
      'photo2 photo5'
      'photo2 photo5';
    grid-template-rows: repeat(6, minmax(0, 1fr));
  }
  .mosaic[data-count='5'] .tile:nth-child(1) { grid-area: photo1; }
  .mosaic[data-count='5'] .tile:nth-child(2) { grid-area: photo2; }
  .mosaic[data-count='5'] .tile:nth-child(3) { grid-area: photo3; }
  .mosaic[data-count='5'] .tile:nth-child(4) { grid-area: photo4; }
  .mosaic[data-count='5'] .tile:nth-child(5) { grid-area: photo5; }
  .empty,
  .more {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 8px;
  }
  .empty {
    color: var(--color-text-muted);
    background: var(--color-bg-2);
  }
  .more {
    position: absolute;
    inset: 0;
    background: #10141c73;
  }
  .more-count {
    max-inline-size: 100%;
    padding: 5px 9px;
    border: 1px solid #fff4;
    border-radius: var(--radius-btn);
    background: #10141cdb;
    color: white;
    font: 700 clamp(14px, 1.8cqi, 22px)/1.2 var(--font-display);
  }
  .tools {
    display: grid;
    gap: 8px;
    min-width: 0;
  }
  .caption-heading,
  .order {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .caption-heading {
    justify-content: space-between;
  }
  .caption-heading label,
  .order label {
    font: 600 14px/1.4 var(--font-sans);
    letter-spacing: normal;
    text-transform: none;
  }
  textarea,
  select {
    font: 400 13px/1.45 var(--font-sans);
    color: var(--color-text);
    background: var(--color-bg-1);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn);
    padding: 8px;
  }
  .caption-input {
    display: grid;
    min-width: 0;
  }
  .caption-input::after,
  .caption-input textarea {
    grid-area: 1/1;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    /* The invisible grid twin measures the same lines as the editor, including
       the larger type used by touch devices. */
    padding: 8px 12px;
    margin: 0;
    border: 1px solid var(--crm-field-edge);
    font: var(--crm-value-weight, 400) var(--crm-field-text-size)/1.5 var(--font-sans);
    letter-spacing: normal;
    text-transform: none;
    min-height: 6.5em;
  }
  .caption-input::after {
    content: attr(data-value) ' ';
    visibility: hidden;
    pointer-events: none;
  }
  textarea {
    resize: none;
    min-width: 0;
    width: 100%;
    overflow: hidden;
  }
  textarea:hover {
    border-color: var(--color-text-muted);
  }

  .utility {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    min-height: 34px;
    min-width: 34px;
    padding: 4px 8px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    color: var(--color-text);
    font-size: 12px;
    background: var(--color-bg-1);
  }
  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .utility:enabled:hover {
    background: color-mix(in srgb, var(--color-info) 9%, var(--color-bg-1));
    color: var(--color-text);
  }
  .picker {
    margin-top: 8px;
    background: var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
  }
  summary {
    width: 100%;
    cursor: pointer;
    min-height: 44px;
    list-style: none;
    padding: 8px 10px;
    border-radius: inherit;
    display: flex;
    gap: 8px;
    align-items: center;
    font-weight: 600;
    font-size: 13px;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary span {
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    color: var(--color-text-muted);
    margin-left: auto;
  }
  .picker-body {
    padding: 0 10px 10px;
    display: grid;
    gap: 10px;
  }
  .picker-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }
  .picker-actions p {
    flex: 1;
  }
  .picker-body p {
    margin: 0;
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(52px, 1fr));
    gap: 6px;
    max-height: 230px;
    overflow: auto;
    padding: 3px;
  }
  .choice {
    position: relative;
    width: 100%;
    min-width: 0;
    aspect-ratio: 1.35;
    min-height: 44px;
    border: 2px solid transparent;
    padding: 1px;
    border-radius: var(--radius-btn);
    overflow: hidden;
    background: var(--color-bg-1);
  }
  .choice.selected {
    border-color: var(--color-info);
  }
  .choice:not(.selected) img {
    opacity: 0.65;
  }
  .choice:enabled:hover {
    border-color: var(--color-text);
  }
  .choice:enabled:hover img {
    opacity: 1;
  }
  .choice:enabled:hover .mark {
    outline: 1px solid white;
  }
  .mark {
    position: absolute;
    bottom: 3px;
    right: 3px;
    display: flex;
    gap: 2px;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 17px;
    border-radius: 3px;
    background: #111b;
    border: 1px solid #fffb;
  }
  .selected .mark {
    background: var(--color-info);
    color: var(--color-bg-0);
    border: none;
    font: 700 11px var(--font-sans);
    padding: 0 3px;
  }
  .order {
    padding-top: 2px;
  }
  .order label {
    display: flex;
    gap: 6px;
    align-items: center;
    flex: 1;
    font-size: 12px;
    flex-wrap: wrap;
  }
  :is(button, summary, textarea, select):focus-visible {
    outline: 2px solid var(--color-text-muted);
    outline-offset: 2px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .utility,
    .choice {
      transition:
        background-color 0.16s,
        border-color 0.16s,
        transform 0.16s;
    }
    .choice img {
      transition: opacity 180ms;
    }
  }
  @container publication (max-width:720px) {
    .editor {
      grid-template-columns: minmax(0, 1fr);
    }
    .utility {
      min-height: 44px;
    }
    .choices {
      grid-template-columns: repeat(auto-fill, minmax(46px, 1fr));
    }
  }
</style>
