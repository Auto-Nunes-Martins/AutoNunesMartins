<script lang="ts">
  import type { Snippet } from 'svelte';
  let { open, id, children }: { open: boolean; id?: string; children: Snippet } = $props();
</script>

<div class="reveal" class:open {id} inert={!open} aria-hidden={!open}>
  <div class="clip">{@render children()}</div>
</div>

<style>
  .reveal {
    display: grid;
    grid-template-rows: 0fr;
    min-width: 0;
    visibility: hidden;
  }
  .clip {
    min-width: 0;
    min-height: 0;
    overflow: clip;
  }
  .open {
    grid-template-rows: 1fr;
    visibility: visible;
  }
  @media (prefers-reduced-motion: no-preference) {
    .reveal {
      transition:
        grid-template-rows 235ms var(--ease-brand),
        visibility 0s 235ms;
    }
    .open {
      transition:
        grid-template-rows 275ms var(--ease-brand),
        visibility 0s;
    }
    .clip {
      opacity: 0;
      translate: 0 -4px;
      transition:
        translate 175ms var(--ease-brand),
        opacity 120ms;
    }
    .open .clip {
      opacity: 1;
      translate: none;
      transition-duration: 240ms, 190ms;
    }
  }
</style>
