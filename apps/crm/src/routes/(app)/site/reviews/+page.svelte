<script lang="ts">
  import { page } from '$app/stores';
  import { brand } from '$lib/brand/config';
  import ReviewsEditor from '$lib/components/site/ReviewsEditor.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
</script>

<svelte:head><title>Avaliações · {brand.name}</title></svelte:head>
<ReviewsEditor localOnly={!!$page.data.accountNotice} initialItems={data.items} />
