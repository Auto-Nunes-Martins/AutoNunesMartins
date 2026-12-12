<script lang="ts">
  let { options, listId }: {
    options: HTMLOptionElement[];
    listId: string;
  } = $props();
</script>

{#each options as option, i}
  <div id={listId + '-' + i} role="option" aria-selected={option.selected} aria-disabled={option.matches(':disabled')}>
    <span class="option-label">{option.label}</span>
  </div>
{/each}
