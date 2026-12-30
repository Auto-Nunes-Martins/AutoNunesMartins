<script lang="ts">
  import JsonLd from './JsonLd.svelte';

  let {
    canonical,
    image = '/images/auto-nunes-martins-miniatura.png',
  }: { canonical: string; image?: string } = $props();
</script>

<JsonLd
  data={{
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    url: canonical,
    primaryImageOfPage: new URL(image, canonical).href,
  }}
/>
