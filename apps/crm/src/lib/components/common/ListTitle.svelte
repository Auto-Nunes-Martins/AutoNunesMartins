<script lang="ts">
  let { title }: { title: string } = $props();
</script>

<h1>{title}</h1>

<style>
  h1 {
    font: 800 clamp(26px, 2.3vw, 34px)/1.12 var(--font-display);
    letter-spacing: -0.02em;
    color: var(--color-text);
  }
</style>
