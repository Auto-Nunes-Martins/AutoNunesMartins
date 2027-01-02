import {
  logoLight,
  logoLightSrcset,
  logoDark,
  logoDarkSrcset,
  faviconLight,
  faviconDark,
} from '$lib/localAssets';
import type { Dealership } from './palette';

// One brand per installation. Logos are shown on the indicated surface.
// Use an imported local image URL, optionally with a responsive srcset.
export const brand: Dealership = {
  name: 'Auto Nunes Martins',
  caption: 'Comércio de Automóveis',
  primary: '#e30613',
  secondary: '#596885',
  light: { logo: logoLight, srcset: logoLightSrcset, symbol: faviconLight },
  dark: { logo: logoDark, srcset: logoDarkSrcset, symbol: faviconDark },
};
