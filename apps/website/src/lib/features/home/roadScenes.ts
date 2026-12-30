import type { SceneBackground } from './homeScenes';
import cordilheira from '$lib/assets/optimized/curvas-v2/cordilheira.webp';
import espelho from '$lib/assets/optimized/curvas-v2/espelho.webp';
import sombra from '$lib/assets/optimized/curvas-v2/sombra.webp';
import cordilheiraAvif from '$lib/assets/optimized/curvas-v2/cordilheira.avif';
import espelhoAvif from '$lib/assets/optimized/curvas-v2/espelho.avif';
import sombraAvif from '$lib/assets/optimized/curvas-v2/sombra.avif';
import catalogoSerra from '$lib/assets/optimized/paisagens-v2/catalogo-serra.webp';
import passoSerra from '$lib/assets/optimized/paisagens-v2/passo-serra-rev.webp';
import passoPonte from '$lib/assets/optimized/paisagens-v2/passo-ponte-rev.webp';
import passoLuz from '$lib/assets/optimized/paisagens-v2/passo-luz-e-sombra-rev.webp';

type Option = SceneBackground & { name: string };
type Frame = Pick<SceneBackground, 'focus' | 'exposure' | 'saturation'>;
const wide = [1672, 941] as const;
const portrait = [1024, 1536] as const;
const panorama = [2172, 724] as const;

function photo(
  name: string,
  src: string,
  [width, height]: readonly [number, number],
  mobileFocus: string,
  { focus = '50% 50%', exposure = 1, saturation = 0.62 }: Partial<Frame> = {},
): Option {
  return {
    name, src, width, height, focus, mobileFocus, desktop: src, portrait: src,
    portraitAspectRatio: width / height, saturation, exposure,
  };
}

function hero(name: string, src: string, avif: string, mobileFocus: string, focus: string): Option {
  return { ...photo(name, src, wide, mobileFocus, { focus }), avifDesktop: avif, avifPortrait: avif };
}

// Fixed photos for the service guides, catalogue link and stand layouts.
export const roadScenes = {
  hero: [
    hero('Serra', cordilheira, cordilheiraAvif, '43% 50%', '50% 42%'),
    hero('Ponte', espelho, espelhoAvif, '25% 50%', '50% 65%'),
    hero('Luz e sombra', sombra, sombraAvif, '45% 50%', '50% 62%'),
  ],
  catalog: photo('Serra', catalogoSerra, portrait, '57% 35%', { saturation: 0.55 }),
  pause: [
    photo('Serra', passoSerra, panorama, '53% 50%', { saturation: 0.56, exposure: 0.99 }),
    photo('Ponte', passoPonte, panorama, '59% 50%', { saturation: 0.55, exposure: 1.03 }),
    photo('Luz e sombra', passoLuz, panorama, '59% 50%', { saturation: 0.59, exposure: 1.04 }),
  ],
};
