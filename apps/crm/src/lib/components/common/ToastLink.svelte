<script lang="ts">
  import { ArrowUpRight } from 'lucide-svelte';

  let {
    title,
    href,
    linkLabel,
    onfollow,
  }: {
    title: string;
    href: string;
    linkLabel: string;
    onfollow: () => void;
  } = $props();
</script>

<a
  {href}
  class="toast-link"
  aria-label={`${title} · ${linkLabel}`}
  onclick={(event) => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) onfollow();
  }}
>
  {title}<ArrowUpRight size={14} aria-hidden="true" />
</a>

<style>
  .toast-link {
    color: inherit;
    text-decoration: none;
  }
  .toast-link :global(svg) {
    display: inline-block;
    margin-inline-start: 4px;
    vertical-align: middle;
  }
  .toast-link::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    border-radius: var(--radius-card);
    cursor: pointer;
  }
  .toast-link:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .toast-link:focus-visible {
    outline: none;
  }
  .toast-link:focus-visible::after {
    outline: 2px solid currentColor;
    outline-offset: -2px;
  }
</style>
