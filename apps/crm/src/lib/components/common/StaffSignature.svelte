<script lang="ts">
  import StaffAvatar from './StaffAvatar.svelte';

  let {
    person,
    size = 22,
  }: {
    person?: { name: string; imageUrl?: string | null } | null;
    size?: number;
  } = $props();
</script>

{#if person?.name}
  <span class="staff-signature">
    {#key person.imageUrl}
      <StaffAvatar name={person.name} imageUrl={person.imageUrl} {size} />
    {/key}
    <span>{person.name}</span>
  </span>
{:else}
  Sistema
{/if}

<style>
  .staff-signature {
    display: inline-flex;
    align-items: center;
    vertical-align: middle;
    gap: var(--staff-gap, 7px);
    min-width: 0;
    max-width: 100%;
    overflow-wrap: anywhere;
    white-space: normal;
  }
</style>
