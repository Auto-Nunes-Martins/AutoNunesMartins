<script lang="ts">
  import { brand } from '$lib/brand/config';
  import { theme } from '$lib/stores/theme';
</script>

<svelte:head>
  <link rel="icon" href={brand[$theme].symbol ?? brand[$theme].logo} />
  <meta name="application-name" content={brand.name} />
</svelte:head>
