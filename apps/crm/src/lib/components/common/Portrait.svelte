<script lang="ts">
  import { useMedia } from '$lib/media/presentation';
  const { portrait } = useMedia();
  let {
    name,
    src = null,
    size = 40,
    priority = false,
  }: { name?: string | null; src?: string | null; size?: number; priority?: boolean } = $props();
  const image = $derived(portrait(name, src));
  const parts = $derived(name?.trim().split(/\s+/).filter(Boolean) ?? []);
  const letters = $derived(
    (parts.length > 1 ? [parts[0], parts.at(-1)] : parts)
      .map((w) => w?.[0] ?? '')
      .join('')
      .toLocaleUpperCase('pt-PT'),
  );
  const tone = $derived((letters.charCodeAt(0) || 0) % 4);
  let failed = $state('');
</script>

<span class="portrait" data-tone={tone} aria-hidden="true" style:--size={size + 'px'}>
  {#if image && failed !== image}
    <img
      src={image}
      referrerpolicy="no-referrer"
      alt=""
      width={size}
      height={size}
      loading={priority ? 'eager' : 'lazy'}
      onerror={() => (failed = image ?? '')}
    />
  {:else}{letters || '?'}{/if}
</span>

<style>
  .portrait {
    aspect-ratio: 1;
    inline-size: var(--size);
    flex: 0 0 var(--size);
    display: inline-grid;
    place-items: center;
    overflow: hidden;
    border-radius: 50%;
    background: var(--brand-faint);
    color: var(--brand-text);
    font: 730 calc(var(--size) * 0.36)/1 var(--font-display);
    letter-spacing: -0.03em;
    vertical-align: middle;
  }
  .portrait[data-tone='0'] {
    color: var(--color-info);
    background: color-mix(in srgb, var(--color-info) 10%, var(--color-bg-1));
  }
  .portrait[data-tone='1'] {
    color: var(--color-website);
    background: color-mix(in srgb, var(--color-website) 9%, var(--color-bg-1));
  }
  .portrait[data-tone='2'] {
    color: var(--color-text-muted);
    background: var(--color-bg-3);
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
