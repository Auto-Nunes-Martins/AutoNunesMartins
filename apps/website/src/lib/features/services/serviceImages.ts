import { serviceBannerImage } from '$lib/serviceBannerImage';
import type { ServiceSlug } from './services';

// Five illustrative scenes made for the service guides, separate from the stock and staff.
// Each service shares its cover with the cards that link to it.
const files = import.meta.glob<string>('../../assets/optimized/servicos-reportagem/*.{avif,webp}', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});

function photograph(slug: Exclude<ServiceSlug, 'revisao-e-preparacao'>) {
  function url(width: number, ext: 'avif' | 'webp') {
    const file = files[`../../assets/optimized/servicos-reportagem/${slug}-${width}.${ext}`];
    if (!file) throw new Error(`Missing service photograph for ${slug} (${width}.${ext})`);
    return file;
  }
  const sources = (ext: 'avif' | 'webp') =>
    [640, 1080, 1536].map((width) => `${url(width, ext)} ${width}w`).join(', ');
  return {
    src: url(1080, 'webp'),
    width: 1536,
    height: 1024,
    desktop: sources('webp'),
    avifDesktop: sources('avif'),
  };
}

export const serviceImages = {
  'consultoria-automovel': {
    image: photograph('consultoria-automovel'),
    focus: '65% 35%',
    mobile: '74% 26%',
  },
  retoma: { image: photograph('retoma'), focus: '48% 39%', mobile: '50% 34%' },
  'revisao-e-preparacao': {
    image: {
      ...serviceBannerImage,
      desktop: serviceBannerImage.srcset,
      avifDesktop: serviceBannerImage.avif,
    },
    focus: '58% 50%',
    mobile: '64% 52%',
  },
  garantia: { image: photograph('garantia'), focus: '52% 47%', mobile: '54% 40%' },
  financiamento: { image: photograph('financiamento'), focus: '50% 57%', mobile: '50% 55%' },
  'assistencia-pos-venda': {
    image: photograph('assistencia-pos-venda'),
    focus: '69% 19%',
    mobile: '68% 16%',
  },
} satisfies Record<
  ServiceSlug,
  { image: ReturnType<typeof photograph>; focus: string; mobile: string }
>;
export type ServiceImage = (typeof serviceImages)[ServiceSlug];
