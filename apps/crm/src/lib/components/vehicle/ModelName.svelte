<script lang="ts">
  let { value }: { value: string } = $props();
</script>

<!-- Keep model designations such as CX-30 and Skyactiv-G in one piece when they fit. -->
{#each value.split(/\s+/) as word, index}{index
    ? ' '
    : ''}{#if word.includes('-') && word.length < 16}<span class="term">{word}</span
    >{:else}{word}{/if}{/each}

<style>
  .term {
    display: inline-block;
    max-width: 100%;
    overflow-wrap: anywhere;
    vertical-align: baseline;
  }
</style>
