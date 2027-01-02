<script lang="ts">
  import { brand } from '$lib/brand/config';
  let {
    size = 'md',
    showCaption = false,
    surface = 'auto',
  }: {
    size?: 'sm' | 'md' | 'lg';
    showCaption?: boolean;
    surface?: 'auto' | 'dark' | 'light';
  } = $props();
</script>

<div class="wordmark" data-size={size} data-surface={surface}>
  <img
    class="light-logo"
    src={brand.light.logo}
    srcset={brand.light.srcset}
    sizes={size === 'lg' ? '240px' : size === 'sm' ? '146px' : '190px'}
    alt={brand.name}
    width="1881"
    height="836"
  />
  <img
    class="dark-logo"
    src={brand.dark.logo}
    srcset={brand.dark.srcset}
    sizes={size === 'lg' ? '240px' : size === 'sm' ? '146px' : '190px'}
    alt={brand.name}
    width="1881"
    height="836"
  />
  {#if showCaption && brand.caption}<span>{brand.caption}</span>{/if}
</div>

<style>
  .wordmark {
    width: 190px;
    max-width: 100%;
  }
  .wordmark[data-size='sm'] {
    width: 146px;
  }
  .wordmark[data-size='lg'] {
    width: 240px;
  }
  img {
    display: block;
    width: 100%;
    height: auto;
    /* Preserve the header's slot with square, wide or tall artwork. */
    aspect-ratio: 1881 / 836;
    object-fit: contain;
  }
  .dark-logo {
    display: none;
  }
  .wordmark[data-surface='dark'] .light-logo,
  :global(html[data-theme='dark']) .wordmark[data-surface='auto'] .light-logo {
    display: none;
  }
  .wordmark[data-surface='dark'] .dark-logo,
  :global(html[data-theme='dark']) .wordmark[data-surface='auto'] .dark-logo {
    display: block;
  }
  span {
    display: block;
    font-size: 9px;
    letter-spacing: 0.15em;
    margin-top: 6px;
    color: var(--color-text-muted);
  }
</style>
