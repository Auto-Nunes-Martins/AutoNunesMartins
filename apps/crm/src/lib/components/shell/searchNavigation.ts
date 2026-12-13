import { VEHICLE_LABELS } from '../brand/vehicleLabels';
import { TASK_PRIORITIES, TASK_STATUS_LABELS } from '../task/presentation';

export type SearchHit = {
  id: string;
  primary: string;
  secondary: string | null;
  href: string;
  brand?: string;
  hasPhoto?: boolean;
  thumbnailUrl?: string | null;
  thumbnailOriginalUrl?: string | null;
};

export function vehicleResult(hit: SearchHit) {
  if (!hit.href.startsWith('/viaturas/') || !hit.secondary) return;
  const [year, identity, status, extra] = hit.secondary.split(' · ');
  if (!year || !identity || !status || extra || !Object.hasOwn(VEHICLE_LABELS, status)) return;
  if (!identity.startsWith('Matrícula ') && !identity.startsWith('VIN ')) return;
  return {
    brand: hit.brand,
    year,
    plate: identity.startsWith('Matrícula ') ? identity.slice('Matrícula '.length) : '',
    vin: identity.startsWith('VIN ') && identity !== 'VIN null' ? identity.slice(4) : '',
    status,
    label: VEHICLE_LABELS[status as keyof typeof VEHICLE_LABELS],
  };
}

// Older endpoints return display strings ending in the persisted status.
// Only translate known codes, leaving names, invoice numbers and identifiers intact.
export function searchDetail(hit: SearchHit) {
  const detail = hit.secondary;
  if (!detail) return '';
  const parts = detail.split(' · ');
  const status = parts.at(-1)!;
  if (hit.href.startsWith('/viaturas/') && parts.length >= 3 && Object.hasOwn(VEHICLE_LABELS, status)) {
    parts[parts.length - 1] = VEHICLE_LABELS[status as keyof typeof VEHICLE_LABELS];
  }
  if (hit.href.startsWith('/tarefas/') && parts.length === 2) {
    const priority = TASK_PRIORITIES.find((entry) => entry.value === parts[0]);
    const key = status.replace(' ', '_');
    if (priority && Object.hasOwn(TASK_STATUS_LABELS, key)) {
      return TASK_STATUS_LABELS[key as keyof typeof TASK_STATUS_LABELS] + ' · Prioridade ' + priority.label.toLowerCase();
    }
  }
  return parts.join(' · ');
}

export const searchShortcuts: SearchHit[] = [
  { id: 'opportunities', primary: 'Oportunidades', secondary: 'Acompanhar pedidos comerciais', href: '/oportunidades' },
  { id: 'stock', primary: 'Viaturas', secondary: 'Consultar o stock', href: '/viaturas' },
  {
    id: 'new-vehicle',
    primary: 'Adicionar viatura',
    secondary: 'Nova entrada no inventário',
    href: '/viaturas/nova',
  },
  {
    id: 'tasks',
    primary: 'Tarefas',
    secondary: 'Consultar e organizar trabalho',
    href: '/tarefas',
  },
  {
    id: 'customers',
    primary: 'Clientes',
    secondary: 'Abrir a lista de clientes',
    href: '/clientes',
  },
  { id: 'sales', primary: 'Vendas', secondary: 'Consultar vendas registadas', href: '/vendas' },
];
export function safeSearchHit(hit: SearchHit) {
  return (
    /^\/(?:viaturas|clientes|tarefas|vendas|oportunidades)(?:[/?#]|$)/.test(hit.href) && !hit.href.includes('\\')
  );
}
export function rememberSearchHit(recent: SearchHit[], hit: SearchHit) {
  return safeSearchHit(hit)
    ? [hit, ...recent.filter((item) => item.href !== hit.href)].slice(0, 6)
    : recent;
}
