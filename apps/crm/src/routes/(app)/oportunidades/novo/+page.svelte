<script lang="ts">
  import IntakeForm from './IntakeForm.svelte';
  import type { PageData } from './$types';
  let { data }: { data: PageData } = $props();
</script>

{#key data.currentUser.id}
  <IntakeForm {data} />
{/key}
