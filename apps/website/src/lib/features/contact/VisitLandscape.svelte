<script lang="ts">
  import { roadScenes } from '../home/roadScenes';

  let { scene }: { scene?: number } = $props();
  const images = roadScenes.visit;
  let frame: HTMLDivElement;
  let local = $state(0);
  let current = $state<number>();
  const target = $derived(scene ?? local);

  // The homepage owns the theme. Elsewhere rotate only while the photograph is visible.
  $effect(() => {
    if (scene !== undefined) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    function schedule() {
      clearInterval(timer);
      if (visible && !document.hidden && !reduced.matches) {
        timer = setInterval(() => (local = (local + 1) % images.length), 12_000);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      schedule();
    });
    observer.observe(frame);
    reduced.addEventListener('change', schedule);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clearInterval(timer);
      observer.disconnect();
      reduced.removeEventListener('change', schedule);
      document.removeEventListener('visibilitychange', schedule);
    };
  });

  async function reveal(image: Element, index: number) {
    if (!(image instanceof HTMLImageElement)) return;
    try {
      await image.decode();
      if (index !== target || !image.isConnected) return;
      if (current !== undefined && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const fade = image.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 900, easing: 'ease-in-out', fill: 'forwards',
        });
        await fade.finished;
        fade.cancel();
      }
      if (index === target && image.isConnected) current = index;
    } catch {
      // Keep the last working photograph if the next one fails to decode.
    }
  }
</script>

<div class="landscape" bind:this={frame} aria-hidden="true">
  {#each images as image, index (image.src)}
    {#if index === target || index === current}
      <img
        src={image.src}
        alt=""
        width={image.width}
        height={image.height}
        loading="lazy"
        decoding="async"
        class:incoming={current !== undefined && index !== current}
        style:--focus={image.focus}
        style:--mobile-focus={image.mobileFocus}
        style:filter={`saturate(${image.saturation}) brightness(${image.exposure}) sepia(${image.warmth ?? 0})`}
        onload={(event) => reveal(event.currentTarget, index)}
      />
    {/if}
  {/each}
</div>

<style>
  .landscape {
    position: absolute;
    inset: 0;
    z-index: -2;
    overflow: hidden;
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: var(--focus);
  }
  .incoming {
    z-index: 1;
    opacity: 0;
  }
  @media (max-width: 800px) {
    img {
      object-position: var(--mobile-focus);
    }
  }
</style>
