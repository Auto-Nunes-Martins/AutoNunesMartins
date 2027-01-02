<script>
  import { setContext } from 'svelte';
  import { portrait, vehicleImage } from './presentation.js';
  // Older stand previews do not serve the additional demonstration assets.
  if (import.meta.env.VITE_STAND_PROFILE_KEY) setContext('crm:media', { portrait, vehicleImage });
  let { children } = $props();
</script>

{@render children?.()}
