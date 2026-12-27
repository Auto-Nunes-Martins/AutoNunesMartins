import { homeScenes, type SceneBackground } from './homeScenes';
import cordilheira from '$lib/assets/optimized/curvas-v2/cordilheira.webp';
import espelho from '$lib/assets/optimized/curvas-v2/espelho.webp';
import sombra from '$lib/assets/optimized/curvas-v2/sombra.webp';
import cordilheiraAvif from '$lib/assets/optimized/curvas-v2/cordilheira.avif';
import espelhoAvif from '$lib/assets/optimized/curvas-v2/espelho.avif';
import sombraAvif from '$lib/assets/optimized/curvas-v2/sombra.avif';
import catalogoSerra from '$lib/assets/optimized/paisagens-v2/catalogo-serra.webp';
import catalogoPonte from '$lib/assets/optimized/paisagens-v2/catalogo-ponte-rev.webp';
import catalogoLuz from '$lib/assets/optimized/paisagens-v2/catalogo-luz-e-sombra-rev.webp';
import passoSerra from '$lib/assets/optimized/paisagens-v2/passo-serra-rev.webp';
import passoPonte from '$lib/assets/optimized/paisagens-v2/passo-ponte-rev.webp';
import passoLuz from '$lib/assets/optimized/paisagens-v2/passo-luz-e-sombra-rev.webp';
import contactosSerra from '$lib/assets/optimized/paisagens-v2/contactos-serra-rev.webp';
import contactosPonte from '$lib/assets/optimized/paisagens-v2/contactos-ponte-rev.webp';
import contactosLuz from '$lib/assets/optimized/paisagens-v2/contactos-luz-e-sombra-rev.webp';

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

function visit(
  name: string, src: string, mobileFocus: string, grade: Partial<Frame>, width: number = wide[0],
): Option {
  return { ...photo(name, src, [width, wide[1]], mobileFocus, grade), theme: homeScenes.visit.theme };
}

// Each column in a theme has a different crop, light level and space reserved for copy.
export const roadScenes = {
  hero: [
    hero('Serra', cordilheira, cordilheiraAvif, '43% 50%', '50% 42%'),
    hero('Ponte', espelho, espelhoAvif, '25% 50%', '50% 65%'),
    hero('Luz e sombra', sombra, sombraAvif, '45% 50%', '50% 62%'),
  ],
  catalog: [
    photo('Serra', catalogoSerra, portrait, '57% 35%', { saturation: 0.55 }),
    photo('Ponte', catalogoPonte, portrait, '55% 14%', { focus: '50% 9%', saturation: 0.52 }),
    photo('Luz e sombra', catalogoLuz, portrait, '66% 40%', { saturation: 0.57, exposure: 1.08 }),
  ],
  pause: [
    photo('Serra', passoSerra, panorama, '53% 50%', { saturation: 0.56, exposure: 0.99 }),
    photo('Ponte', passoPonte, panorama, '59% 50%', { saturation: 0.55, exposure: 1.03 }),
    photo('Luz e sombra', passoLuz, panorama, '59% 50%', { saturation: 0.59, exposure: 1.04 }),
  ],
  visit: [
    visit('Serra', contactosSerra, '74% 14%', { focus: '67% 12%', saturation: 0.5, exposure: 1.06 }, 1671),
    visit('Ponte', contactosPonte, '25% 54%', { focus: '16% 53%', saturation: 0.54, exposure: 1.06 }),
    {
      ...visit('Luz e sombra', contactosLuz, '86.4% 45%', { focus: '86.4% 45%', saturation: 0.55, exposure: 1.13 }),
      rightEdgeSubject: true,
    },
  ],
} satisfies Record<'hero' | 'catalog' | 'pause' | 'visit', Option[]>;
