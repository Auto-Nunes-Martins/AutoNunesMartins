<script lang="ts">
  import { brand } from '$lib/brand/config';
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import RoleAccess from './RoleAccess.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Permissões por perfil · {brand.name}</title></svelte:head>
<div class="policies">
  <CollectionTitle title="Permissões" />
  {#each data.items as item (item.role)}
    <RoleAccess
      {item}
      result={form && 'role' in form && form.role === item.role ? form.message : ''}
    />
  {/each}
</div>

<style>
  .policies {
    max-width: 1070px;
    margin-inline: auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 22px;
    padding-block: 20px 56px;
  }
  @media (max-width: 767px) {
    .policies {
      gap: 14px;
      padding-block: 10px 24px;
    }
  }
</style>
