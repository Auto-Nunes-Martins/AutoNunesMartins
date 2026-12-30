<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { useFavorites } from '$lib/favorites';
  import { COMPARISON_LIMIT, useComparison } from '$lib/comparison';
  import { roadScenes } from '../home/roadScenes';
  import interiorSmall from '$lib/assets/optimized/cabin/interior-crop-480.webp';
  import interior from '$lib/assets/optimized/cabin/interior-crop-960.webp';
  import interiorAvif from '$lib/assets/optimized/cabin/interior-crop-960.avif';
  import interiorSmallAvif from '$lib/assets/optimized/cabin/interior-crop-480.avif';

  let { compare = false, ready, children }: { compare?: boolean; ready: boolean; children: Snippet } = $props();
  const scene = roadScenes.hero[2]!;
  const { ids: saved } = useFavorites();
  const selection = useComparison();
  async function compareSaved() {
    if (!selection.addSelection($saved)) return;
    await tick();
    document.querySelector<HTMLElement>('.comparison-page h1')?.focus({ preventScroll: true });
  }
</script>

<div class="empty">
  <div class="scene">
    {#if ready}
      {#if compare}
        <picture>
          <source type="image/avif" srcset={interiorSmallAvif + ' 480w, ' + interiorAvif + ' 960w'} sizes="(max-width: 760px) 90vw, 46vw" />
          <img alt="" width="960" height="540" src={interior}
            srcset={interiorSmall + ' 480w, ' + interior + ' 960w'} sizes="(max-width: 760px) 90vw, 46vw" />
        </picture>
      {:else}
        <picture>
          <source type="image/avif" srcset={scene.avifDesktop} />
          <img alt="" width={scene.width} height={scene.height} src={scene.src} />
        </picture>
      {/if}
    {/if}
  </div>
  {#if !ready}
    <p role="status">A consultar as suas escolhas…</p>
    <noscript>Ative o JavaScript para consultar as suas escolhas neste navegador.</noscript>
  {:else}
    <p>{compare
      ? 'Escolha «Comparar» em duas ou três viaturas do catálogo para ver os preços e as características lado a lado.'
      : 'Toque no coração da fotografia para guardar uma viatura. Volte aqui para a consultar ou comparar com outras.'}</p>
  {/if}
  <div class="paths">
    {@render children()}
    {#if compare && $saved.length}
      {#if $saved.length >= 2 && $saved.length <= COMPARISON_LIMIT}
        <button type="button" onclick={compareSaved}>
          Comparar {$saved.length} viaturas guardadas
        </button>
      {:else}
        <a href="/favoritos">Ver guardados ({$saved.length})</a>
      {/if}
    {/if}
  </div>
</div>

<style>
  .scene {
    border-radius: 9px;
    background: var(--line);
    overflow: hidden;
    height: clamp(114px, 36vw, 218px);
    margin-bottom: 20px;
  }
  .scene img { width: 100%; height: 100%; object-fit: cover; object-position: center 64%; }
  p {
    color: color-mix(in srgb, var(--text) 38%, var(--muted));
    max-width: 46ch;
    margin: 0;
    font: 430 clamp(16px,1.25vw,19px)/1.52 var(--site-font);
    letter-spacing: -.015em;
    text-wrap: pretty;
  }
  .paths { display: flex; flex-wrap: wrap; gap: 6px 20px; align-items: center; margin-top: 21px; }
  button, a {
    padding: 0;
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    font: 530 14px/1.35 var(--site-font);
    background: none;
    color: var(--text);
    text-underline-offset: 4px;
    text-decoration: underline;
    text-decoration-color: var(--line);
    border: 0;
    cursor: pointer;
  }
  button:focus-visible, a:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
  button:hover, a:hover { text-decoration-color: var(--red); }
  @media (min-width: 761px) {
    .scene { position: absolute; right: 0; top: 78px; bottom: 60px; width: 48%; height: auto; margin: 0; }
  }
  @media (scripting: none) { .scene, p[role="status"] { display: none; } }
</style>
