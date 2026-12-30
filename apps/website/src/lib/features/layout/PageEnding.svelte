<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import view from '../contact/visitMapView.json';
  import VisitSection from '../contact/VisitSection.svelte';
  import CompactFooter from './CompactFooter.svelte';

  let { onContact, showVisit, visitId }: {
    onContact: (event: MouseEvent) => void;
    showVisit: boolean;
    visitId?: string;
  } = $props();
  const desktop = new MediaQuery(view.media);
  const showMaps = $derived(showVisit && desktop.current);
</script>

{#if showVisit}
  <VisitSection id={visitId} {onContact} {showMaps} />
{/if}
<CompactFooter compact {onContact} showMaps={showVisit} />
