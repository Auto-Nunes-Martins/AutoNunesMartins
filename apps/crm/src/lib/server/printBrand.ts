import { brand } from '$lib/brand/config';
import { palette } from '$lib/brand/palette';
import type { PDFFont } from 'pdf-lib';

// Internal reports are printed on white paper regardless of the active screen theme.
const paper = palette(brand, 'light');

function channels(colour: string): [number, number, number] {
  const part = (n: number) => parseInt(colour.slice(n, n + 2), 16) / 255;
  return [part(1), part(3), part(5)];
}
export const printBrand = {
  title: brand.name.toLocaleUpperCase('pt-PT'),
  caption: brand.caption ?? '',
  banner: channels(paper['--action']),
  onBanner: channels(paper['--action-ink']),
  accent: channels(paper['--brand-text']),
};

export function titleSize(font: PDFFont, text: string, preferred: number, width: number) {
  return Math.min(preferred, width / Math.max(1, font.widthOfTextAtSize(text, 1)));
}
