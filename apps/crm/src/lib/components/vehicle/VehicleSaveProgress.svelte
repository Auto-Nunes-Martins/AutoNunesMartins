<script lang="ts">
  import {
    BadgeCheck, Camera, Check, ClipboardList, Facebook, Globe, Images, Instagram,
    LoaderCircle, Save, Tag, TriangleAlert, Upload,
  } from 'lucide-svelte';
  let {
    phase = 0,
    completed = 0,
    total = 0,
    label,
    finished = false,
    showPhotoSteps = true,
    destinations = [],
    galleryChanged = false,
    removedPhotos = 0,
    verifyAfterSave = false,
    activity = '',
    problem = '',
    galleryResult = '',
    live = true,
    framed = true,
  }: {
    phase?: number;
    completed?: number;
    total?: number;
    label: string;
    finished?: boolean;
    showPhotoSteps?: boolean;
    destinations?: { channel: string; label: string; note?: string; tone?: 'done' | 'warning' }[];
    galleryChanged?: boolean;
    removedPhotos?: number;
    verifyAfterSave?: boolean;
    activity?: string;
    problem?: string;
    galleryResult?: string;
    live?: boolean;
    framed?: boolean;
  } = $props();
  const destinationIcons: Partial<Record<string, typeof Globe>> = {
    Website: Globe,
    Facebook,
    Instagram,
    OLX: Tag,
  };
  const stages = $derived([
    { text: 'Verificar ficha', icon: ClipboardList },
    { text: 'Preparar fotografias', icon: Camera },
    { text: 'Enviar fotografias', icon: Upload },
    galleryChanged ? { text: 'Atualizar galeria', icon: Images } : { text: 'Guardar alterações', icon: Save },
    ...(verifyAfterSave ? [{ text: 'Confirmar gravação', icon: BadgeCheck }] : []),
  ].map((stage, phase) => ({ ...stage, phase }))
    .filter(({ phase }) => showPhotoSteps || (phase !== 1 && phase !== 2)));
  const counting = $derived(showPhotoSteps && total > 0 && !finished && !problem && (phase === 1 || phase === 2));
  const singlePhotoPending = $derived(total === 1 && completed === 0);
  const detail = $derived(
    counting
      ? phase === 1
        ? 'O navegador verifica as fotografias e reduz o tamanho quando é preciso.'
        : 'O CRM recebe os ficheiros e prepara os tamanhos da galeria. As fotografias ficam privadas até serem guardadas na ficha.'
      : phase === 0
        ? 'A confirmar a versão mais recente da viatura.'
        : phase === 3 && removedPhotos
          ? removedPhotos === 1
            ? 'A retirar uma fotografia da ficha.'
            : `A retirar ${removedPhotos} fotografias da ficha.`
          : phase === 4
            ? 'A conferir os dados guardados na ficha.'
            : 'A aplicar as alterações à ficha.',
  );
</script>

<aside data-save-progress class="save-progress" class:status-fade={framed} class:framed class:finished class:problem={!!problem} role={live ? 'status' : undefined}>
  <div class="save-top">
    <div class="save-heading">
      {#if framed}
        <span class="save-icon">
          {#if finished}<Check size={19} aria-hidden="true" />{:else if problem}<TriangleAlert size={19} aria-hidden="true" />{:else}<LoaderCircle size={19} class="save-spinner" aria-hidden="true" />{/if}
        </span>
      {/if}
      <div>
        <strong class:sr-only={!framed && !problem}>{label}</strong>
        <div class="save-detail">
          <p>{problem || (finished ? galleryResult || 'A ficha está atualizada.' : activity || detail)}</p>
        </div>
      </div>
    </div>
    {#if destinations.length}
      <div class="save-destinations" role="group" aria-label="Ações de publicação">
        {#each destinations as action (action.channel)}
          {@const Icon = destinationIcons[action.channel]}
          <div class="destination-action" data-tone={action.tone}>
            {#if Icon}
              <span class="destination-icon" data-channel={action.channel}><Icon size={16} aria-hidden="true" /></span>
            {/if}
            <div class="destination-copy">
              <span>{action.label}</span>
              {#if action.note}<small>{action.note}</small>{/if}
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
  <ol role="list" aria-label="Etapas da gravação" style:--links={stages.length - 1}>
    {#each stages as stage (stage.phase)}
      <li class:current={!finished && phase === stage.phase} class:done={finished || phase > stage.phase} aria-current={!finished && phase === stage.phase ? 'step' : undefined}>
        <span class="step-marker">
          {#if finished || phase > stage.phase}
            <Check size={17} strokeWidth={2.5} aria-hidden="true" /><span class="sr-only">Concluída</span>
          {:else}
            <stage.icon size={17} aria-hidden="true" />
          {/if}
        </span>
        <span class="step-label">{stage.text}</span>
      </li>
    {/each}
  </ol>
  {#if showPhotoSteps && total && !finished && !problem}
    <div class="save-meter" class:sending={phase === 2}>
      {#if counting}
        <span class="meter-label">
          {#if phase === 1}<Camera size={14} aria-hidden="true" />{:else}<Upload size={14} aria-hidden="true" />{/if}
          {phase === 1 ? 'No dispositivo' : 'Envio para o CRM'}
        </span>
        <span class="meter-track" role="progressbar" aria-valuemin={0} aria-valuemax={total}
          aria-valuenow={singlePhotoPending ? undefined : completed}
          aria-label={phase === 1 ? 'Fotografias preparadas' : 'Fotografias enviadas'}>
          <span class:indeterminate={singlePhotoPending}
            style:--photo-meter-fill={`${(completed / total) * 100}%`} aria-hidden="true"></span>
        </span>
        <span class="meter-count" aria-hidden="true">{singlePhotoPending ? 'Em curso' : `${completed} de ${total}`}</span>
      {/if}
    </div>
  {/if}
</aside>

<style>
  @property --vehicle-progress-confirmation {
    syntax: '<number>';
    inherits: false;
    initial-value: 0;
  }
  .save-progress {
    --progress-density: var(--vehicle-edit-dock, 0);
    --progress-accent: var(--save-progress-accent, var(--color-red));
    --progress-surface-accent: var(--progress-accent);
    --status-fade-accent: var(--progress-surface-accent);
    --progress-color-transition: var(--edit-color-transition, 180ms ease);
    padding: calc(clamp(14px, 2vw, 20px) - 6px * var(--progress-density));
  }
  .save-progress.framed {
    container: vehicle-save-layout / inline-size;
    border: 1px solid color-mix(in srgb, var(--progress-surface-accent) 32%, var(--color-border));
    border-inline-start: 3px solid var(--progress-surface-accent);
    border-radius: var(--radius-card);
  }
  .save-progress:not(.framed) { background: var(--color-bg-1); }
  .save-progress:not(.framed) .save-detail { margin: 0; min-block-size: 0; opacity: 1; grid-template-rows: 1fr; }
  .save-progress:not(.framed) .save-heading strong { font-size: 15px; }
  .save-progress:not(.framed) .destination-action {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font-weight: 500;
  }
  .save-progress:not(.framed) .save-destinations { gap: 8px 18px; }
  .save-progress:not(.framed) .destination-icon { color: inherit; background: none; }
  .save-progress:not(.framed) .destination-action[data-tone='done'] small { color: inherit; }
  .save-progress:not(.framed) .meter-track { background: var(--color-border-strong); }
  .save-progress:not(.framed) .meter-track > span { background: var(--color-text-muted); }
  .save-progress:not(.framed) .meter-label { color: inherit; }
  .save-progress:not(.framed) ol {
    --step-line-width: 1px;
    max-inline-size: none;
    margin-top: calc(16px - 4px * var(--progress-density));
  }
  .save-progress:not(.framed) li { font-size: 13px; font-weight: 500; }
  .save-progress:not(.framed) li.current { font-weight: 650; }
  .save-progress:not(.framed) li.done { color: var(--color-text-muted); }
  .save-progress:not(.framed) .step-marker { border-color: var(--color-border); background: transparent; box-shadow: none; }
  .save-progress:not(.framed) li.current .step-marker {
    background: var(--color-bg-3);
    border-color: var(--color-border-strong);
  }
  .save-progress:not(.framed) li.done .step-marker { color: var(--color-text); }
  @container vehicle-save-layout (min-width: 960px) {
    .save-progress:not(.framed) ol { grid-template-columns: repeat(var(--links), minmax(max-content, 1fr)) max-content; }
    .save-progress:not(.framed) li {
      grid-template-columns: var(--step-size) auto 1fr;
      grid-template-rows: auto;
      align-items: center;
      padding: 0;
      gap: 8px;
    }
    .save-progress:not(.framed) li:last-child { justify-self: end; grid-template-columns: var(--step-size) auto; }
    .save-progress:not(.framed) li:not(:last-child)::before,
    .save-progress:not(.framed) li:not(:last-child)::after {
      position: static;
      grid-area: 1 / 3;
      justify-self: stretch;
      margin-inline: 8px 16px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .save-progress:not(.framed) li.done .step-marker :global(svg) { animation: confirm-mark 220ms ease-out; }
    .save-progress:not(.framed) li { transition: color 190ms ease; }
  }
  .save-heading {
    display: flex;
    gap: calc(14px - 4px * var(--progress-density));
    align-items: flex-start;
  }
  .save-top { display: grid; align-items: start; gap: calc(10px - 3px * var(--progress-density)) 24px; }
  .save-icon {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: calc(42px - 10px * var(--progress-density));
    height: calc(42px - 10px * var(--progress-density));
    border-radius: calc(10px - 2px * var(--progress-density));
    border: 1px solid color-mix(in srgb, var(--progress-surface-accent) 28%, transparent);
    color: var(--progress-surface-accent);
    background: color-mix(in srgb, var(--progress-surface-accent) 11%, var(--color-bg-elevated));
  }
  .save-icon :global(svg) { width: calc(19px - 3px * var(--progress-density)); height: auto; }
  .finished { --progress-surface-accent: var(--color-success); }
  .problem { --progress-surface-accent: var(--color-warning); }
  .problem li.current { color: var(--color-warning); }
  .problem li.current .step-marker { border-color: var(--color-warning); }
  .save-destinations {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 6px;
  }
  .destination-action {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: calc(4px - 2px * var(--progress-density)) 9px calc(4px - 2px * var(--progress-density)) 5px;
    border: 1px solid color-mix(in srgb, var(--action-accent, var(--color-text-muted)) 34%, var(--color-border));
    border-radius: var(--radius-btn);
    background: color-mix(in srgb, var(--action-accent, var(--color-text-muted)) 9%, var(--color-bg-elevated));
    color: var(--color-text);
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
  }
  .destination-copy { display: grid; }
  .destination-icon {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: calc(26px - 4px * var(--progress-density));
    height: calc(26px - 4px * var(--progress-density));
    border-radius: 6px;
    color: var(--channel-accent, var(--color-text-muted));
    background: color-mix(in srgb, currentColor 12%, transparent);
  }
  .destination-icon[data-channel='Website'] { --channel-accent: var(--color-website); }
  .destination-icon[data-channel='Facebook'] { --channel-accent: var(--color-info); }
  .destination-action[data-tone='done'] { --action-accent: var(--color-success); }
  .destination-action[data-tone='warning'] { --action-accent: var(--color-warning); }
  .destination-action small {
    color: var(--action-accent, var(--color-text-muted));
    font-size: 11px;
    font-weight: 500;
  }
  @container vehicle-save-layout (min-width: 580px) {
    .save-top:has(.save-destinations) { grid-template-columns: minmax(0, 1fr) minmax(0, 44%); }
    .save-destinations { justify-content: flex-end; }
  }
  @container vehicle-save-layout (width < 580px) {
    .save-destinations {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 120px), 1fr));
      justify-items: start;
    }
    .destination-action { gap: 5px; padding-inline-end: 6px; font-size: 12px; }
    .destination-icon { width: calc(23px - 3px * var(--progress-density)); height: calc(23px - 3px * var(--progress-density)); }
  }
  .save-heading strong {
    font-size: calc(clamp(17px, 2cqi, 21px) - 2px * var(--progress-density));
    font-weight: 650;
    line-height: 1.3;
  }
  .save-detail {
    --detail-size: calc(1 - var(--progress-density) * var(--vehicle-progress-confirmation));
    display: grid;
    grid-template-rows: calc(var(--detail-size) * 1fr);
    margin-top: calc((4px - 2px * var(--progress-density)) * var(--detail-size));
    opacity: var(--detail-size);
    font-size: 13px;
  }
  .save-detail p {
    min-height: 0;
    overflow: hidden;
    color: var(--color-text-muted);
    line-height: 1.5;
  }
  .finished .save-detail { --vehicle-progress-confirmation: 1; }
  @media (max-width: 600px) {
    .save-detail {
      min-block-size: calc((3em - 1.5em * max(var(--progress-density), var(--vehicle-progress-confirmation))) * var(--detail-size));
    }
  }
  ol {
    --step-size: calc(34px - 6px * var(--progress-density));
    --step-gap: calc(14px - 5px * var(--progress-density));
    --step-line-width: 2px;
    display: grid;
    row-gap: var(--step-gap);
    max-inline-size: 64rem;
    padding: 0;
    margin: calc(20px - 8px * var(--progress-density)) 0 0;
    list-style: none;
  }
  li {
    position: relative;
    display: grid;
    grid-template-columns: var(--step-size) minmax(0, 1fr);
    align-items: center;
    gap: calc(10px - 4px * var(--progress-density));
    font-size: calc(14px - 1px * var(--progress-density));
    font-weight: 500;
    color: var(--color-text-muted);
  }
  .step-marker {
    display: grid;
    place-items: center;
    align-self: start;
    width: var(--step-size);
    height: var(--step-size);
    border: 1px solid var(--color-border-strong);
    border-radius: 50%;
    background: var(--color-bg-elevated);
  }
  .step-marker :global(svg) { width: calc(17px - 2px * var(--progress-density)); height: auto; }
  li:not(:last-child)::before,
  li:not(:last-child)::after {
    content: '';
    position: absolute;
    pointer-events: none;
    inset-inline-start: calc((var(--step-size) - var(--step-line-width)) / 2);
    inset-block: calc(var(--step-size) + 2px) calc(2px - var(--step-gap));
    width: var(--step-line-width);
    border-radius: 999px;
  }
  li:not(:last-child)::before { background: var(--color-border-strong); }
  li:not(:last-child)::after {
    background: var(--progress-accent);
    transform: scaleY(var(--step-line-fill, 0));
    transform-origin: top;
  }
  li.done { --step-line-fill: 1; }
  @media (prefers-reduced-motion: no-preference) {
    .save-progress,
    .save-icon,
    .destination-action {
      transition: background-color var(--progress-color-transition),
        border-color var(--progress-color-transition), color var(--progress-color-transition);
    }
    .destination-action small { transition: color var(--progress-color-transition); }
    .save-detail { transition: --vehicle-progress-confirmation var(--progress-color-transition); }
    .finished .save-icon :global(svg) { animation: confirm-mark var(--progress-color-transition) both; }
    li:not(:last-child)::after { transition: transform 420ms cubic-bezier(.22, .72, .24, 1); }
    .step-marker { transition: background-color 200ms ease, border-color 200ms ease, box-shadow 200ms ease; }
  }
  @container vehicle-save-layout (min-width: 580px) {
    ol { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
    li {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: var(--step-size) auto;
      align-items: start;
      justify-items: start;
      text-align: start;
      padding-inline-end: 12px;
    }
    li:not(:last-child)::before,
    li:not(:last-child)::after {
      inset-inline: calc(var(--step-size) + 6px) 6px;
      inset-block: calc((var(--step-size) - var(--step-line-width)) / 2) auto;
      width: auto;
      height: var(--step-line-width);
    }
    li:not(:last-child)::after {
      transform: scaleX(var(--step-line-fill, 0));
      transform-origin: left;
    }
  }
  li.current {
    color: var(--color-text);
    font-weight: 700;
  }
  li.current .step-marker {
    border-color: var(--progress-accent);
    background: color-mix(in srgb, var(--progress-surface-accent) 17%, var(--color-bg-elevated));
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--progress-surface-accent) 14%, transparent);
  }
  li.done { color: var(--color-text); }
  li.done .step-marker {
    border-color: color-mix(in srgb, var(--progress-accent) 65%, var(--color-border));
    background: color-mix(in srgb, var(--progress-accent) 14%, var(--color-bg-elevated));
    color: var(--progress-accent);
  }
  .save-meter {
    position: relative;
    display: grid;
    grid-template-columns: auto minmax(24px, 1fr) auto;
    align-items: center;
    gap: 8px;
    min-height: 18px;
    margin-top: 12px;
    color: var(--color-text-muted);
    font-size: 11px;
    line-height: 1.4;
  }
  .meter-label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-weight: 600;
  }
  .meter-label :global(svg) { flex-shrink: 0; }
  .sending .meter-label { color: var(--color-info); }
  .meter-count { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .meter-track {
    height: 4px;
    overflow: hidden;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-success) 14%, var(--color-bg-3));
  }
  .meter-track > span {
    display: block;
    width: var(--photo-meter-fill);
    height: 100%;
    border-radius: inherit;
    background: var(--color-success);
  }
  .meter-track > span.indeterminate {
    width: 36%;
    transform: translateX(89%);
  }
  @media (prefers-reduced-motion: no-preference) {
    .meter-track > span { transition: width 220ms var(--ease-brand); }
    .meter-track > span.indeterminate { animation: photo-meter-travel 1.15s ease-in-out infinite alternate; }
  }
  @keyframes photo-meter-travel {
    from { transform: translateX(0); }
    to { transform: translateX(177%); }
  }
  :global(.save-spinner) {
    animation: rotate 1s linear infinite;
  }
  @keyframes rotate {
    to {
      transform: rotate(360deg);
    }
  }
  @keyframes confirm-mark {
    0% { opacity: 0; transform: scale(.78); }
    65% { opacity: 1; transform: scale(1.09); }
    100% { opacity: 1; transform: scale(1); }
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.save-spinner) {
      animation: none;
    }
  }
</style>
