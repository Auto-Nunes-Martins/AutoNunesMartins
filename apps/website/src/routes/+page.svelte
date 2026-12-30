<script lang="ts">
  import { page } from '$app/state';
  import { standSocialImage } from '$lib/socialImages';
  import PreferredBrandImage from '$lib/components/PreferredBrandImage.svelte';
  import SitePage from '$lib/features/layout/SitePage.svelte';
  import { readingPosition } from '$lib/features/home/readingPosition';
  import type { PageData } from './$types';

  export const snapshot = readingPosition;
  let { data }: { data: PageData } = $props();
</script>

<PreferredBrandImage canonical={new URL('/', page.url.origin).href} image={standSocialImage.image} />

<SitePage
  brandDirectory={data.brandDirectory}
  homeHighlights={data.highlights}
  stock={data.stock}
  reviews={data.reviews}
  campaigns={data.campaigns.items}
  standSelection={data.campaigns.selection}
/>
