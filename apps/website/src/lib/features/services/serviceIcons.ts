import { ArrowLeftRight, Compass, Headphones, ShieldCheck, Wallet, Wrench } from 'lucide-svelte';
import type { ServiceSlug } from './services';

// Same pictograms as the six entries in the homepage services section.
export const serviceIcons = {
  'consultoria-automovel': Compass,
  retoma: ArrowLeftRight,
  'revisao-e-preparacao': Wrench,
  garantia: ShieldCheck,
  financiamento: Wallet,
  'assistencia-pos-venda': Headphones,
} satisfies Record<ServiceSlug, typeof Compass>;
