<script lang="ts">
  import { LoaderCircle, Check } from 'lucide-svelte';
  let {
    phase = 0,
    completed = 0,
    total = 0,
    label,
    finished = false,
    showPhotoSteps = true,
    destinations = [],
  }: {
    phase?: number;
    completed?: number;
    total?: number;
    label: string;
    finished?: boolean;
    showPhotoSteps?: boolean;
    destinations?: { label: string; status: string }[];
  } = $props();
  const stages = [
    'Verificar ficha',
    'Preparar no dispositivo',
    'Enviar fotografias',
    'Guardar alterações',
  ];
</script>

<aside data-save-progress class="save-progress" class:finished role="status" aria-live="polite" aria-atomic="true">
  <div class="save-heading">
    {#if finished}<Check size={20} aria-hidden="true" />{:else}<LoaderCircle size={20} class="save-spinner" aria-hidden="true" />{/if}
    <div>
      <strong>{label}</strong>
      {#if !finished}<p>{(phase === 1 || phase === 2) && total ? `${completed} de ${total} fotografias ${phase === 1 ? 'preparadas no dispositivo' : 'enviadas'}.` : phase === 0 ? 'A confirmar a versão mais recente da viatura.' : 'A guardar e a confirmar os dados.'}</p>{/if}
    </div>
  </div>
  <ol aria-label="Etapas da gravação">
    {#each stages as stage, index}
      {#if showPhotoSteps || (index !== 1 && index !== 2)}
        <li class:current={!finished && phase === index} class:done={finished || phase > index} aria-current={!finished && phase === index ? 'step' : undefined}>
          <span>{#if finished || phase > index}<Check size={12} aria-hidden="true" />{:else}{showPhotoSteps || index === 0 ? index + 1 : 2}{/if}</span>{stage}
        </li>
      {/if}
    {/each}
  </ol>
  {#if destinations.length}
    <dl class="save-destinations" aria-label="Estado por destino">
      {#each destinations as destination (destination.label)}
        <div><dt>{destination.label}</dt><dd>{destination.status}</dd></div>
      {/each}
    </dl>
  {/if}
  {#if (phase === 1 || phase === 2) && total}<progress max={total} value={completed} aria-label="Fotografias preparadas"></progress>{/if}
</aside>

<style>
  .save-progress {
    scroll-margin-top: 96px;
    padding: 20px;
    background: var(--color-bg-elevated);
    border: 1px solid var(--color-border);
    border-left: 3px solid var(--color-red);
    border-radius: var(--radius-card);
  }
  .save-heading {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }
  .save-heading :global(svg) {
    flex-shrink: 0;
    margin-top: 2px;
    color: var(--color-red);
  }
  .finished { border-left-color: var(--color-border-strong); }
  .finished .save-heading :global(svg) { color: var(--color-success); }
  .save-destinations {
    display: grid;
    gap: 10px;
    margin: 16px 0 0;
    padding-top: 14px;
    border-top: 1px solid var(--color-border);
    font-size: 13px;
  }
  .save-destinations > div {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px 16px;
  }
  dt { font-weight: 600; }
  dd { color: var(--color-text-muted); }
  .save-heading strong {
    font-size: 15px;
    font-weight: 600;
  }
  p {
    margin-top: 4px;
    font-size: 12px;
    color: var(--color-text-muted);
    line-height: 1.5;
  }
  ol {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 20px;
    padding: 0;
    margin: 18px 0 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 11px;
    color: var(--color-text-muted);
  }
  li > span {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border: 1px solid var(--color-border);
    border-radius: 50%;
  }
  li.current {
    color: var(--color-text);
    font-weight: 600;
  }
  li.current > span {
    border-color: var(--color-red);
  }
  li.done > span {
    background: var(--color-bg-3);
    color: var(--color-text);
  }
  progress {
    display: block;
    width: 100%;
    height: 5px;
    margin-top: 16px;
    accent-color: var(--color-red);
  }
  :global(.save-spinner) {
    animation: rotate 1s linear infinite;
  }
  @keyframes rotate {
    to {
      transform: rotate(360deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.save-spinner) {
      animation: none;
    }
  }
</style>
