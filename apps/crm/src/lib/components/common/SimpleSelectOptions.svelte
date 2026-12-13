<script lang="ts">
  import SaleOriginIcon from '$lib/components/sale/SaleOriginIcon.svelte';
  let { options, listId }: {
    options: HTMLOptionElement[];
    listId: string;
  } = $props();
</script>

{#each options as option, i}
  <div id={listId + '-' + i} role="option" aria-selected={option.selected} aria-disabled={option.matches(':disabled')}>
    {#if option.hasAttribute('data-sale-origin')}
      <SaleOriginIcon value={option.value} />
    {/if}
    <span class="option-label">{option.label}</span>
  </div>
{/each}
