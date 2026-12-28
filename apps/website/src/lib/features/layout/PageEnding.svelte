<script lang="ts">
  import VisitSection from '../contact/VisitSection.svelte';
  import CompactFooter from './CompactFooter.svelte';

  let { onContact, showVisit, visitId, visitScene }: {
    onContact: (event: MouseEvent) => void;
    showVisit: boolean;
    visitId?: string;
    visitScene?: number;
  } = $props();
</script>

{#if showVisit}
  <VisitSection id={visitId} scene={visitScene} {onContact} />
{/if}
<CompactFooter compact {onContact} />
