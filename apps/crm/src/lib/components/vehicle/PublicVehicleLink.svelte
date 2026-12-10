<script lang="ts">
  import { ArrowUpRight } from 'lucide-svelte';

  let { href }: { href: string } = $props();
</script>

<a class="public-view-link" {href} target="_blank" rel="noopener noreferrer">
  <span>Ver ficha pública</span>
  <ArrowUpRight size={16} aria-hidden="true" />
</a>

<style>
  .public-view-link {
    display: inline-flex;
    align-self: center;
    align-items: center;
    min-height: 44px;
    gap: 8px;
    color: var(--color-text-muted);
    font-weight: 550;
    text-decoration: none;
    white-space: nowrap;
    border-radius: var(--radius-btn);
  }
  span {
    position: relative;
  }
  span::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    inset-block-end: 0;
    height: 1px;
    background: currentColor;
    transform: scaleX(0);
    transform-origin: left center;
  }
  .public-view-link :global(svg) {
    position: relative;
    top: -1px;
  }
  .public-view-link:focus-visible {
    color: var(--color-text);
  }
  .public-view-link:focus-visible span::after {
    transform: scaleX(1);
  }
  @media (hover: hover) {
    .public-view-link:hover {
      color: var(--color-text);
    }
    .public-view-link:hover span::after {
      transform: scaleX(1);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    span::after,
    .public-view-link :global(svg) {
      transition: transform 290ms ease;
    }
    .public-view-link:focus-visible :global(svg) {
      transform: translate(3px, -3px);
    }
    @media (hover: hover) {
      .public-view-link:hover :global(svg) {
        transform: translate(3px, -3px);
      }
    }
  }
</style>
