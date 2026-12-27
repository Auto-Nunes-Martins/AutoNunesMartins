<script lang="ts">
  import { jsonLdScript } from '$lib/jsonLdScript';

  let {
    canonical,
    image = '/images/auto-nunes-martins-miniatura.png',
  }: { canonical: string; image?: string } = $props();
</script>

<svelte:head>
  {@html jsonLdScript({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    url: canonical,
    primaryImageOfPage: new URL(image, canonical).href,
  })}
</svelte:head>
