<script lang="ts">
  let {
    name,
    imageUrl = null,
    size = 28,
  }: {
    name: string;
    imageUrl?: string | null;
    size?: number;
  } = $props();

  let failedSource = $state<string>();
  const initials = $derived(
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => Array.from(word)[0]?.toLocaleUpperCase('pt-PT'))
      .join('') || '?',
  );
</script>

<span class="avatar" style:--avatar-size={size + 'px'} aria-hidden="true">
  {#if imageUrl && imageUrl !== failedSource}
    <img
      src={imageUrl}
      alt=""
      referrerpolicy="no-referrer"
      loading="lazy"
      onerror={() => (failedSource = imageUrl ?? undefined)}
    />
  {:else}
    <span class="initials">{initials}</span>
  {/if}
</span>

<style>
  .avatar {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: var(--avatar-size);
    height: var(--avatar-size);
    border: 1px solid var(--color-border-strong);
    border-radius: 50%;
    overflow: hidden;
    background: var(--color-bg-3);
    color: var(--color-text);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .initials {
    font: 675 clamp(10px, calc(var(--avatar-size) * 0.34), 15px)/1 var(--font-sans);
  }
</style>
