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
    name: 'Hoje',
    hint: 'Pedidos, entregas e resultados',
    blocks: ['day', 'operations', 'business'],
  },
  {
    id: 'panorama',
    name: 'Panorama',
    hint: 'Montra panorâmica',
    blocks: ['day', 'business', 'operations'],
  },
  {
    id: 'cockpit',
    name: 'Cockpit',
    hint: 'Consola de operações',
    blocks: ['operations', 'day', 'business'],
  },
  {
    id: 'agenda',
    name: 'Agenda',
    hint: 'Prazos e tarefas da semana',
    blocks: ['day', 'operations', 'business'],
  },
  {
    id: 'galeria',
    name: 'Galeria',
    hint: 'Comparar viaturas',
    blocks: ['operations', 'day', 'business'],
  },
  {
    id: 'pulso',
    name: 'Pulso',
    hint: 'Evolução e rentabilidade',
    blocks: ['business', 'day', 'operations'],
  },
] as const;
export type LayoutId = (typeof layouts)[number]['id'];
export const resolveLayout = (id?: string) => layouts.find((view) => view.id === id) ?? layouts[0];

export function layoutCookie(user?: string | null) {
  return 'anm-view-' + encodeURIComponent(user || 'local');
}
