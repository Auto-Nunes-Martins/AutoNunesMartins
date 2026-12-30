<script lang="ts">
  import { jsonLdText } from '$lib/jsonLdScript';

  let { data }: { data: unknown } = $props();
</script>

<svelte:head>
  {#if data}
    <svelte:element this={'script'} type="application/ld+json">{jsonLdText(data)}</svelte:element>
  {/if}
</svelte:head>
