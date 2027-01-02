<script lang="ts">
  import NewCustomer from './NewCustomer.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
</script>

{#key data.currentUser.id}
  <NewCustomer {data} />
{/key}
