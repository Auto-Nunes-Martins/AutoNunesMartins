<script lang="ts">
  import { coverImageSizes } from '$lib/coverImageSizes';
  import { roadScenes } from './roadScenes';

  const { catalog } = roadScenes;
  const ratio = catalog.width / catalog.height;
</script>

<picture use:coverImageSizes={{ desktop: ratio, portrait: ratio }}>
  <img
    src={catalog.src}
    srcset={catalog.portrait}
    style:object-position={catalog.mobileFocus}
    style:filter={`saturate(${catalog.saturation}) brightness(${catalog.exposure ?? 1})`}
    sizes="(max-width: 700px) calc(116.25vw - 46.5px), max(25.5vw, 450px)"
    width={catalog.width}
    height={catalog.height}
    alt=""
    loading="lazy"
    decoding="async"
  />
</picture>

<style>
  img {
    position: absolute;
    inset: -4px;
    display: block;
    width: calc(100% + 8px);
    max-width: none;
    height: calc(100% + 8px);
    max-height: none;
    object-fit: cover;
  }
</style>
