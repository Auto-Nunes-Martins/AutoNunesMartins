<script>
  let { children } = $props();
</script>

<button type="button" disabled>{@render children?.()}</button>
