<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Monitor, Smartphone, RotateCcw, Scan, Shrink } from 'lucide-svelte';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import { reusablePhoto } from '$lib/photos/reusablePhoto';
  import {
    featuredFramingPosition,
    featuredFramingRatio,
  } from '$lib/highlights/homepageHighlights';
  import { photoFraming, photoGeometry, type PhotoFraming, type PhotoPosition } from '@anm/types';
  let {
    src,
    photo,
    value,
    context,
    destinations,
    actions,
    disabled = false,
    loading = false,
    onchange,
  }: {
    src: string;
    photo?: {
      url: string | null;
      width?: number;
      height?: number;
      variants?: { url: string; width: number; height?: number }[];
    };
    value?: PhotoFraming;
    context: 'gallery' | 'featured' | 'card' | 'campaign';
    destinations?: Snippet;
    actions?: Snippet;
    disabled?: boolean;
    loading?: boolean;
    onchange: (value: PhotoFraming | undefined) => void;
  } = $props();
  const hintId = $props.id();
  let device = $state<'desktop' | 'mobile'>('desktop');
  const position: PhotoPosition = $derived(
    context === 'featured'
      ? featuredFramingPosition(value, device)
      : (value?.[device] ?? { x: 50, y: 50 }),
  );
  const ratio = $derived(
    context === 'campaign'
      ? device === 'desktop'
        ? 1.8
        : 1.4
      : context === 'featured'
        ? featuredFramingRatio[device]
        : device === 'desktop'
          ? 1.4
          : 4 / 3,
  );
  let image: HTMLImageElement;
  let naturalSize = $state({ width: 0, height: 0 });
  const defaultFit = 'cover';
  const fit = $derived(
    position.fit === 'auto'
      ? naturalSize.height > naturalSize.width
        ? 'contain'
        : 'cover'
      : (position.fit ?? defaultFit),
  );
  const horizontalLocked = $derived(fit === 'contain' && naturalSize.height > naturalSize.width);
  const verticalLocked = $derived(fit === 'contain' && naturalSize.width > naturalSize.height);
  const horizontalPosition = $derived(horizontalLocked ? 50 : position.x);
  const verticalPosition = $derived(verticalLocked ? 50 : position.y);
  const zoom = $derived(position.zoom ?? 1);
  const title = $derived(
    context === 'featured'
      ? 'Foto em destaque'
      : context === 'card'
        ? 'Cartão da viatura'
        : context === 'campaign'
          ? 'Foto da campanha'
          : 'Imagem na galeria',
  );
  let start:
    | {
        id: number;
        original?: PhotoFraming;
        x: number;
        y: number;
        position: { x: number; y: number };
        overflowY: number;
        overflowX: number;
      }
    | undefined;
  const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)) * 100) / 100;
  function set(x: number, y: number, changes: Partial<PhotoPosition> = {}) {
    if (disabled) return;
    const fallback = { x: 50, y: context === 'featured' ? 53 : 50 };
    const next = { ...position, fit, x: clamp(x), y: clamp(y), ...changes };
    if (next.fit === 'contain' && naturalSize.height > naturalSize.width) next.x = 50;
    if (next.fit === 'contain' && naturalSize.width > naturalSize.height) next.y = 50;
    onchange({
      desktop: value?.desktop ?? { ...fallback },
      mobile: value?.mobile ?? { ...fallback },
      [device]: next,
    });
  }
  function begin(event: PointerEvent) {
    if (disabled || start || !image?.naturalWidth || event.button !== 0) return;
    const frame = event.currentTarget as HTMLElement;
    const geometry = photoGeometry(
      { width: image.naturalWidth, height: image.naturalHeight },
      { width: frame.clientWidth, height: frame.clientHeight },
      position,
      defaultFit,
    );
    if (!geometry) return;
    start = {
      id: event.pointerId,
      original: $state.snapshot(value),
      x: event.clientX,
      y: event.clientY,
      position: { ...position },
      overflowY: geometry.height - frame.clientHeight,
      overflowX: geometry.width - frame.clientWidth,
    };
    frame.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent) {
    if (!start || disabled || event.pointerId !== start.id) return;
    set(
      start.position.x -
        (Math.abs(start.overflowX) > 0.5 ? ((event.clientX - start.x) / start.overflowX) * 100 : 0),
      start.position.y -
        (Math.abs(start.overflowY) > 0.5 ? ((event.clientY - start.y) / start.overflowY) * 100 : 0),
    );
  }
  function cancelDrag() {
    if (!start) return;
    const original = start.original;
    start = undefined;
    if (!disabled) onchange(original);
  }
  function keydown(event: KeyboardEvent) {
    if (disabled) return;
    if (start && event.key === 'Escape') {
      event.preventDefault();
      cancelDrag();
      return;
    }
    const step = event.shiftKey ? 10 : 2;
    const geometry =
      image &&
      photoGeometry(
        { width: image.naturalWidth, height: image.naturalHeight },
        { width: image.clientWidth, height: image.clientHeight },
        position,
        defaultFit,
      );
    const horizontalSign = geometry && geometry.width < image.clientWidth ? -1 : 1;
    const verticalSign = geometry && geometry.height < image.clientHeight ? -1 : 1;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      set(position.x + (event.key === 'ArrowLeft' ? step : -step) * horizontalSign, position.y);
      return;
    }
    const y =
      event.key === 'ArrowUp'
        ? position.y + step * verticalSign
        : event.key === 'ArrowDown'
          ? position.y - step * verticalSign
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? 100
              : undefined;
    if (y !== undefined) {
      event.preventDefault();
      set(position.x, y);
    }
  }
</script>

<section
  class="framing"
  aria-label={context === 'featured'
    ? 'Enquadramento do destaque'
    : context === 'card'
      ? 'Enquadramento do cartão'
      : context === 'campaign'
        ? 'Enquadramento da oferta'
        : 'Enquadramento da imagem na galeria'}
>
  {#if destinations}<div class="destination-selector">{@render destinations()}</div>{/if}
  <div class="top-tools">
    <strong>{title}</strong>
    <button
      class="reset"
      type="button"
      aria-label="Repor original"
      title="Repor original"
      {disabled}
      onclick={() => onchange(undefined)}
      ><RotateCcw size={16} aria-hidden="true" /> Original</button
    >
    <div
      class="devices crm-switch crm-mode"
      use:selectionTrack
      role="group"
      aria-label="Pré-visualização por dispositivo"
    >
      <button type="button" aria-pressed={device === 'desktop'} onclick={() => (device = 'desktop')}
        ><Monitor size={15} aria-hidden="true" /> Computador</button
      >
      <button type="button" aria-pressed={device === 'mobile'} onclick={() => (device = 'mobile')}
        ><Smartphone size={15} aria-hidden="true" /> Telemóvel</button
      >
    </div>
  </div>
  <div class="preview-shell" class:mobile={device === 'mobile'}>
    <div
      class="preview"
      class:card={context === 'card'}
      style:aspect-ratio={context === 'card' ? undefined : ratio}
      class:mobile={device === 'mobile'}
      role="slider"
      tabindex={disabled ? -1 : 0}
      aria-label="Posição da fotografia"
      aria-describedby={hintId}
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow={verticalPosition}
      aria-valuetext={`Horizontal ${Math.round(horizontalPosition)}%, vertical ${Math.round(verticalPosition)}%, zoom ${Math.round(zoom * 100)}%`}
      aria-disabled={disabled}
      onkeydown={keydown}
      onpointerdown={begin}
      onpointermove={move}
      onpointerup={(event) => {
        if (event.pointerId === start?.id) start = undefined;
      }}
      onpointercancel={(event) => {
        if (event.pointerId === start?.id) cancelDrag();
      }}
      onlostpointercapture={(event) => {
        if (event.pointerId === start?.id) cancelDrag();
      }}
    >
      <img
        bind:this={image}
        src={photo ? undefined : src}
        use:reusablePhoto={{ photo: photo ?? { url: src } }}
        use:photoFraming={{
          framing: value,
          defaultFit,
          defaultY: context === 'featured' ? 53 : 50,
          device,
        }}
        onload={() => (naturalSize = { width: image.naturalWidth, height: image.naturalHeight })}
        alt=""
        draggable="false"
      />
      {#if loading}<span class="loading-photo" role="status">A carregar fotografias…</span>{/if}
    </div>
  </div>
  <div class="zoom-control">
    <label class="range-label">
      Zoom
      <input
        type="range"
        min="1"
        max="3"
        step="0.01"
        value={zoom}
        aria-label="Zoom"
        aria-valuetext={Math.round(zoom * 100) + '%'}
        style:--filled={(zoom - 1) * 50 + '%'}
        {disabled}
        oninput={(event) =>
          set(position.x, position.y, { zoom: Number(event.currentTarget.value) })}
      />
      <output>{Math.round(zoom * 100)}%</output>
    </label>
    <div class="modes" role="group" aria-label="Apresentação">
      <button
        type="button"
        {disabled}
        aria-pressed={fit === 'cover'}
        onclick={() => set(position.x, position.y, { fit: 'cover' })}
      >
        <Scan size={16} aria-hidden="true" />Preencher
      </button>
      <button
        type="button"
        {disabled}
        aria-pressed={fit === 'contain'}
        onclick={() => set(position.x, position.y, { fit: 'contain', zoom: 1 })}
      >
        <Shrink size={16} aria-hidden="true" />Foto inteira
      </button>
    </div>
  </div>
  <p class="hint" id={hintId}>
    <span class="drag-help">
      {horizontalLocked
        ? 'Centrada na horizontal. Arraste na vertical.'
        : verticalLocked
          ? 'Centrada na vertical. Arraste para os lados.'
          : 'Arraste para ajustar a posição.'}
    </span>
    <span class="keys-help">Use as setas para mover e Shift para avançar mais.</span>
    <span class="detail">O recorte final depende do ecrã.</span>
  </p>
  {#if actions}<div class="editor-actions">{@render actions()}</div>{/if}
</section>

<style>
  .framing {
    container: photo-tool / inline-size;
    min-width: 0;
    color: var(--color-text);
    margin: 4px 0 16px;
  }
  .destination-selector {
    margin-bottom: 10px;
  }
  .top-tools,
  .reset,
  .zoom-control,
  .modes,
  .modes button {
    display: flex;
    align-items: center;
  }
  .top-tools {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px;
  }
  .top-tools .devices {
    grid-column: 1/-1;
    width: 100%;
  }
  .top-tools strong {
    font: 685 17px/1.26 var(--font-sans);
    letter-spacing: -0.01em;
  }
  .reset,
  .modes button {
    min-height: 44px;
    gap: 7px;
    justify-content: center;
    padding-inline: 12px;
    border-radius: 26px;
    font: 620 14px/1.2 var(--font-sans);
    color: var(--color-text-muted);
  }
  .reset {
    margin-right: -8px;
    flex-shrink: 0;
  }
  .devices {
    max-width: 392px;
    margin: 0 auto 12px;
  }
  .devices > button {
    flex: 1 1 50%;
    min-width: 0;
    padding-inline: 8px;
  }
  .preview-shell {
    container-type: inline-size;
    min-width: 0;
    max-width: 680px;
    margin-inline: auto;
  }
  .preview-shell.mobile {
    max-width: 390px;
  }
  .preview {
    position: relative;
    width: 100%;
    overflow: hidden;
    border-radius: 16px;
    background: var(--night);
    touch-action: none;
    cursor: grab;
    user-select: none;
    isolation: isolate;
    scroll-margin-block: 98px 172px;
  }
  .preview[aria-disabled='true'] {
    cursor: default;
  }
  .preview[aria-disabled='false']:active {
    cursor: grabbing;
  }
  .preview::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
    background-image:
      linear-gradient(to right, transparent calc(100% - 1px), #ffffff85 0),
      linear-gradient(to bottom, transparent calc(100% - 1px), #ffffff85 0);
    background-size: calc(100% / 3) calc(100% / 3);
    background-position: 1px 1px;
  }
  .preview[aria-disabled='false']:is(:focus-visible, :active)::after {
    opacity: 0.68;
  }
  .preview.card {
    height: calc(100cqw / 1.4 + 60px);
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
  }
  .loading-photo {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--night) 78%, transparent);
    color: var(--night-text);
    font-size: 14px;
    pointer-events: none;
  }
  .zoom-control {
    justify-content: space-between;
    gap: 22px;
    margin-top: 12px;
  }
  .modes {
    gap: 2px;
    flex-shrink: 0;
  }
  .modes button[aria-pressed='true'] {
    color: var(--brand-text);
    background: var(--brand-faint);
  }
  .range-label {
    display: grid;
    align-items: center;
    grid-template-columns: auto minmax(0, 1fr) 4ch;
    gap: 12px;
    font: 625 14px/1.3 var(--font-sans);
    flex: 1 1 auto;
    padding-right: 6px;
  }
  output {
    text-align: right;
    font: 605 15px/1.25 var(--font-numeric);
    font-variant-numeric: tabular-nums;
  }
  input {
    --track: linear-gradient(
      to right,
      var(--action) 0 var(--filled),
      var(--color-border-strong) var(--filled) 100%
    );
    display: block;
    appearance: none;
    width: 100%;
    min-width: 0;
    height: 44px;
    background: transparent;
    margin: 0;
    padding: 0;
    border: 0;
    cursor: pointer;
    accent-color: var(--action);
    border-radius: 8px;
    scroll-margin-block: 110px 195px;
  }
  input::-webkit-slider-runnable-track {
    height: 5px;
    border-radius: 5px;
    background: var(--track);
  }
  input::-moz-range-track {
    height: 5px;
    border-radius: 5px;
    background: var(--track);
  }
  input::-webkit-slider-thumb {
    appearance: none;
    height: 20px;
    width: 20px;
    border-radius: 50%;
    margin-top: -7.5px;
    border: 3px solid var(--color-bg-1);
    background: var(--action);
    box-shadow:
      0 0 0 1px var(--color-border),
      0 2px 6px #0001;
  }
  input::-moz-range-thumb {
    height: 15px;
    width: 15px;
    border-radius: 50%;
    border: 3px solid var(--color-bg-1);
    background: var(--action);
    box-shadow: 0 0 0 1px var(--color-border);
  }
  input:active::-webkit-slider-thumb {
    border-width: 1px;
  }
  .hint {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    text-align: center;
    gap: 2px 0.4em;
    margin: 8px auto 0;
    color: var(--color-text-muted);
    font: 500 13px/1.5 var(--font-sans);
  }
  .keys-help,
  .framing:has(.preview:focus-visible) .drag-help {
    display: none;
  }
  .framing:has(.preview:focus-visible) .keys-help {
    display: inline;
  }
  .editor-actions {
    margin-top: 12px;
  }
  :is(button, input, .preview):focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  button:disabled,
  input:disabled {
    opacity: 0.55;
  }
  @media (hover: hover) {
    .reset:enabled:hover,
    .modes button[aria-pressed='false']:enabled:hover {
      color: var(--color-text);
      background: var(--color-interaction-hover);
    }
  }
  :is(.reset, .modes button):enabled:global([data-crm-press]) {
    box-shadow: inset 0 0 0 35px var(--color-interaction-active);
  }
  @media (prefers-reduced-motion: no-preference) {
    .preview {
      transition: aspect-ratio 0.3s var(--ease-brand);
    }
    .preview-shell {
      transition: max-width 0.3s var(--ease-brand);
    }
    .preview::after,
    button {
      transition:
        opacity 0.15s,
        background 0.17s,
        color 0.17s,
        box-shadow 0.12s;
    }
  }
  @container photo-tool (min-width:570px) {
    .top-tools {
      grid-template-columns: minmax(0, 1fr) 274px auto;
      gap: 12px;
      margin-bottom: 14px;
    }
    .top-tools .reset {
      grid-column: 3;
      grid-row: 1;
    }
    .top-tools .devices {
      grid-column: 2;
      grid-row: 1;
      margin: 0;
    }
    .devices > button {
      font-size: 13px;
    }
  }
  @container photo-tool (max-width:525px) {
    .zoom-control {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 2px;
      margin-top: 4px;
    }
    .modes button {
      flex: 1 1 50%;
      padding-inline: 6px;
    }
    .modes {
      align-self: center;
      width: 100%;
      max-width: 334px;
    }
    .hint {
      font-size: 12px;
      gap: 0 4px;
    }
  }
  @container photo-tool (max-width:340px) {
    .devices > button,
    .modes button,
    .reset {
      font-size: 13px;
      padding-inline: 5px;
      gap: 5px;
    }
    .top-tools {
      gap: 6px;
    }
    .top-tools strong {
      font-size: 16px;
    }
    .reset {
      margin-right: -2px;
    }
  }
  @media (forced-colors: active) {
    .modes button[aria-pressed='true'] {
      outline: 2px solid Highlight;
      outline-offset: -3px;
    }
    input {
      appearance: auto;
    }
  }
</style>
