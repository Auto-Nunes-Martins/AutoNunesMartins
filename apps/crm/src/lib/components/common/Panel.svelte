<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    children?: Snippet;
    header?: Snippet;
    id?: string;
    class?: string;
    busy?: boolean;
    results?: boolean;
    switching?: boolean;
    validationSection?: string;
  }

  let {
    children,
    header,
    id,
    class: className = '',
    busy,
    results,
    switching,
    validationSection,
  }: Props = $props();
</script>

<section
  data-validation-section={validationSection}
  {id}
  class:results
  aria-busy={!header && busy ? true : undefined}
  class="panel-surface overflow-hidden border border-[var(--color-border)] {className}"
  style="border-radius: var(--radius-card);"
>
  {#if header}
    {@render header()}
    {#if results}
      <div class="result-state" role="status" aria-atomic="true">
        {#if busy}<span class:refresh={!switching}
            >{switching ? 'A obter os resultados…' : 'A atualizar…'}</span
          >{/if}
      </div>
    {/if}
    <div aria-busy={busy || undefined} inert={switching} class:obscured={switching}>
      {@render children?.()}
    </div>
  {:else}
    {@render children?.()}
  {/if}
</section>

<style>
  /* Match prototype line 714: subtle 180deg gradient gives panels depth.
     Dark theme uses the prototype's exact colors; light theme falls back to flat bg-1. */
  :global([data-theme='dark']) .panel-surface,
  :global(html:not([data-theme='light'])) .panel-surface {
    background: linear-gradient(180deg, #131316 0%, #101012 100%);
  }
  :global([data-theme='light']) .panel-surface {
    background: var(--color-bg-1);
    box-shadow: var(--shadow-panel);
  }
  .panel-surface.results {
    overflow: clip;
    position: relative;
  }
  .result-state {
    position: sticky;
    top: calc(var(--crm-sticky-offset, 0px) + 32px);
    height: 0;
    z-index: 2;
    pointer-events: none;
    display: flex;
    justify-content: center;
  }
  .result-state span {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 40px;
    margin-top: 12px;
    padding: 0 16px;
    background: var(--color-bg-1);
    color: var(--color-text);
    border-radius: 8px;
    font: 600 14px/1.3 var(--font-sans);
    animation: announce 120ms 90ms backwards;
  }
  .result-state .refresh {
    animation-delay: 450ms;
    box-shadow: var(--shadow-panel);
  }
  .result-state span::before {
    content: '';
    width: 14px;
    height: 14px;
    border: 2px solid var(--color-border-strong);
    border-top-color: var(--color-red-soft);
    border-radius: 50%;
  }
  .obscured {
    opacity: 0.135;
    filter: blur(4px);
    pointer-events: none;
    user-select: none;
  }
  @keyframes announce {
    from {
      opacity: 0;
    }
  }
  @keyframes refreshing {
    to {
      rotate: 1turn;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .result-state span::before {
      animation: refreshing 0.7s linear infinite;
    }
    .obscured {
      animation: mask-results 130ms ease-out;
    }
    @keyframes mask-results {
      from {
        opacity: 0.42;
        filter: blur(1.5px);
      }
    }
  }
</style>
