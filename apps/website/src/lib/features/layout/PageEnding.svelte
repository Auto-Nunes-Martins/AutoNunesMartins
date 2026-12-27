<script lang="ts">
  import VisitSection from '../contact/VisitSection.svelte';
  import CompactFooter from './CompactFooter.svelte';

  let { onContact, showVisit, visitId }: {
    onContact: (event: MouseEvent) => void;
    showVisit: boolean;
    visitId?: string;
  } = $props();
</script>

{#if showVisit}
  <VisitSection id={visitId} {onContact} />
{/if}
<CompactFooter compact {onContact} />
