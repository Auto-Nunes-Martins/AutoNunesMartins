import { operation } from './destinations';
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

// An invoice result has a plain display label. Group the terminal plate
// for layout only. Never infer a vehicle id or change the search string.
export function invoiceResult(hit: SearchHit) {
  if (!hit.href.endsWith('?secao=documentos#ficheiros') || !hit.href.startsWith('/vendas/')) return;
  const match = hit.secondary?.match(
    /^(.+?) (?:· )?(\d\d-\d\d-[A-Z]{2}|\d\d-[A-Z]{2}-\d\d|[A-Z]{2}-\d\d-[A-Z]{2})$/,
  );
  return match ? { model: match[1], plate: match[2] } : undefined;
}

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
  if (
    hit.href.startsWith('/viaturas/') &&
    parts.length >= 3 &&
    Object.hasOwn(VEHICLE_LABELS, status)
  ) {
    parts[parts.length - 1] = VEHICLE_LABELS[status as keyof typeof VEHICLE_LABELS];
  }
  if (hit.href.startsWith('/tarefas/') && parts.length === 2) {
    const priority = TASK_PRIORITIES.find((entry) => entry.value === parts[0]);
    const key = status.replace(' ', '_');
    if (priority && Object.hasOwn(TASK_STATUS_LABELS, key)) {
      return (
        TASK_STATUS_LABELS[key as keyof typeof TASK_STATUS_LABELS] +
        ' · Prioridade ' +
        priority.label.toLowerCase()
      );
    }
  }
  return parts.join(' · ');
}

const shortcutData = {
  oportunidades: ['opportunities', 'Acompanhar oportunidades'],
  viaturas: ['stock', 'Consultar o stock'],
  clientes: ['customers', 'Abrir a lista de clientes'],
  vendas: ['sales', 'Consultar vendas registadas'],
  tarefas: ['tasks', 'Consultar e organizar trabalho'],
} as const;

export const searchShortcuts: SearchHit[] = operation.flatMap(({ key, label }): SearchHit[] => {
  if (key === 'dashboard') return [];
  const [id, secondary] = shortcutData[key];
  return [{ id, primary: label, secondary, href: '/' + key }];
});
searchShortcuts.push({
  id: 'new-vehicle',
  primary: 'Adicionar viatura',
  secondary: 'Nova entrada no inventário',
  href: '/viaturas/nova',
});

// Keep the old commercial name discoverable without treating arbitrary search
// strings as routes or changing what Enter does for an ordinary stock query.
export function matchingAreas(query: string) {
  const search = query.trim().toLocaleLowerCase('pt-PT');
  const label = /^oportunidades?$/.test(search) ? 'pedidos' : search;
  return searchShortcuts.filter((hit) => hit.primary.toLocaleLowerCase('pt-PT') === label);
}
export function safeSearchHit(hit: SearchHit) {
  return (
    /^\/(?:viaturas|clientes|tarefas|vendas|oportunidades)(?:[/?#]|$)/.test(hit.href) &&
    !hit.href.includes('\\')
  );
}
export function rememberSearchHit(recent: SearchHit[], hit: SearchHit) {
  return safeSearchHit(hit)
    ? [hit, ...recent.filter((item) => item.href !== hit.href)].slice(0, 6)
    : recent;
}
