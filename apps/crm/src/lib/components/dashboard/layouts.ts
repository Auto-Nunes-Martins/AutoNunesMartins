import type { DashboardHighlight } from '$lib/server/dashboard';

export interface ShowcaseControls {
  highlights: DashboardHighlight[];
  active: number;
  onPick: (index: number) => void;
  canManage: boolean;
  fuelLabels: Record<string, string>;
  playing: boolean;
  playingNow: boolean;
  onPlay: () => void;
  explore?: import('svelte').Snippet;
  expand?: () => void;
}

/** Only names from this list can affect the SSR layout. Each composition keeps one
 * copy of the live modules so rapid changes don't lose task writes or filters. */
export const layouts = [
  {
    id: 'original',
    name: 'O meu dia',
    hint: 'Pedidos, entregas e resultados',
    blocks: ['day', 'operations', 'business'],
  },
  {
    id: 'panorama',
    name: 'Destaques',
    hint: 'Montra e evolução mensal',
    blocks: ['day', 'business', 'operations'],
  },
  {
    id: 'cockpit',
    name: 'Operação',
    hint: 'Stock, tarefas e simulação',
    blocks: ['operations', 'day', 'business'],
  },
  {
    id: 'agenda',
    name: 'Semana',
    hint: 'Prazos dos próximos sete dias',
    blocks: ['day', 'operations', 'business'],
  },
  {
    id: 'galeria',
    name: 'Comparar',
    hint: 'Destaques lado a lado',
    blocks: ['operations', 'day', 'business'],
  },
  {
    id: 'pulso',
    name: 'Resultados',
    hint: 'Evolução dos últimos 12 meses',
    blocks: ['business', 'day', 'operations'],
  },
] as const;
export type LayoutId = (typeof layouts)[number]['id'];
// The team account has no sales history or management scenarios here.
// Keep its saved id intact if full access returns later.
export const layoutsFor = (personal: boolean) =>
  personal ? layouts.filter(({ id }) => id !== 'pulso' && id !== 'cockpit') : layouts;
export const resolveLayout = (id?: string, personal = false) =>
  layoutsFor(personal).find((view) => view.id === id) ?? layouts[0];

export function layoutCookie(user?: string | null) {
  return 'anm-view-' + encodeURIComponent(user || 'local');
}
