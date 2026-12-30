<script lang="ts">
  import tail from '$lib/assets/optimized/curvas-v2/linha.webp?url&no-inline';
  import mirror from '$lib/assets/optimized/curvas-v2/retrovisor.webp?url&no-inline';
  import drive from '$lib/assets/optimized/curvas-v2/regresso.webp?url&no-inline';
  import hills from '$lib/assets/optimized/curvas-v2/horizonte.webp?url&no-inline';
  let { layout }: { layout: number } = $props();
</script>

{#key layout}
  {#if layout <= 3 || layout === 5}
    <div class="art" aria-hidden="true">
      {#if layout === 5}
        <img class="hills" src={hills} alt="" loading="lazy" decoding="async" />
      {:else if layout === 3}
        <img class="slice" src={drive} alt="" loading="lazy" decoding="async" />
      {:else}
        <img class="scene" class:mirror={layout === 2} src={layout === 1 ? tail : mirror} alt=""
          loading="lazy" decoding="async" />
      {/if}
    </div>
  {/if}
{/key}

<style>
  .art { position: absolute; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
  img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .hills {
    object-position: center 63%;
    filter: grayscale(1);
    mix-blend-mode: multiply;
    opacity: .21;
    mask-image: linear-gradient(90deg,black,transparent 37%,transparent 63%,black);
  }
  .scene {
    object-position: 79% 53%;
    mask-image: linear-gradient(90deg, #0002, #0006 30%, #000 65%);
  }
  .mirror { transform: scaleX(-1); object-position: 70% center; }
  .slice { width: 22%; object-position: 60% center; clip-path: polygon(0 0,100% 0,80% 100%,0 100%); }
  @media (max-width: 1050px) {
    .slice { width: 16%; }
  }
  @media (min-width: 761px) and (max-width: 1160px) {
    .mirror { object-position: 51% center; mask-image: linear-gradient(90deg,transparent 30%, #000 56%); }
  }
  @media (max-width: 760px) {
    .scene { height: calc(var(--banner-art) + 77px); object-position: 84% center; mask-image: linear-gradient(#000 43%,transparent 100%); }
    .mirror { object-position: 69% center; height: calc(var(--banner-art) + 44px); }
    .slice { width: 100%; height: calc(var(--banner-art) - 25px); clip-path: polygon(0 0,100% 0,100% 80%,0 100%); }
    .hills { mask-image: linear-gradient(transparent 15%, black); opacity: .13; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .art { animation: expose 430ms ease-out; }
    @keyframes expose { from { opacity: 0; } }
    img { transition: scale 900ms cubic-bezier(.22,.7,.25,1); }
    :global(#newsletter:focus-within) .scene { scale: 1.025; }
  }
</style>
