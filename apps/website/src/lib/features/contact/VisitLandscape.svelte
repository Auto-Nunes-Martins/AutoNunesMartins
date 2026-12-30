<script lang="ts">
  import { cornerFacade as photo } from '../home/sceneCombinations';

  const sizes = '(max-width: 800px) 100vw, 75vw';
</script>

<div class="landscape" data-backdrop={photo.slug} aria-hidden="true">
  <picture data-photo={photo.slug}>
    <source type="image/avif" srcset={photo.avifSrcset} {sizes} />
    <img src={photo.src} srcset={photo.srcset} {sizes}
      alt="" width={photo.width} height={photo.height} loading="lazy" decoding="async" />
  </picture>
</div>

<style>
  .landscape, picture {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
  .landscape { z-index: -2; }
  picture { background: #141517; }
  img {
    position: absolute;
    right: 0;
    top: 0;
    width: 72%;
    height: 100%;
    object-fit: cover;
    object-position: 50% 49%;
    filter: saturate(.53) brightness(.87);
    mask-image: linear-gradient(90deg, transparent, #0003 21%, black 47%);
  }
  @media (max-width: 800px) {
    img {
      width: 100%;
      object-position: 26% 50%;
      mask-image: linear-gradient(135deg,#0004 27%,#000 69%);
    }
  }
</style>
