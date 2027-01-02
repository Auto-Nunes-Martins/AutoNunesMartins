import type {
  OpportunityFilter,
  OpportunityList,
  OpportunitySummary,
  OpportunityWorkload,
} from '@anm/types';

export const tabs = [
  { value: 'abertas', label: 'Abertos' },
  { value: 'minhas', label: 'A meu cargo' },
  { value: 'encerradas', label: 'Encerrados' },
] as const;

export const priorities = [
  { value: 'por-responder', key: 'reply', label: 'Por responder' },
  { value: 'atrasadas', key: 'late', label: 'Em atraso' },
  { value: 'sem-responsavel', key: 'unassigned', label: 'Sem responsável' },
] as const;

export function teamWorkload(
  list: OpportunityList,
  filter: OpportunityFilter,
  query: string,
): OpportunityWorkload | undefined {
  // Never extrapolate team totals from a partial page or a search result.
  if (query) return;
  if (list.workload) return list.workload;
  if (filter !== 'abertas' || list.page !== 1 || list.total !== list.items.length) return;
  return {
    open: list.total,
    reply: list.items.filter((item) => item.needsReply).length,
    late: list.items.filter((item) => item.overdue).length,
    unassigned: list.items.filter((item) => !item.owner).length,
  };
}

export function linkFor(
  root: string,
  filter: OpportunityFilter,
  page: number,
  query: string,
  folder?: 'entrada' | 'arquivo',
  id?: string,
) {
  const params = new URLSearchParams(folder ? { caixa: folder } : { filtro: filter });
  if (page > 1) params.set('pagina', String(page));
  if (query) params.set('q', query);
  if (id) params.set(folder ? 'email' : 'id', id);
  return root + '?' + params;
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  const first = Array.from(words[0] ?? '')[0] ?? '';
  const last = words.length > 1 ? (Array.from(words[words.length - 1] ?? '')[0] ?? '') : '';
  return (first + last).toLocaleUpperCase('pt-PT');
}

export function stageLabel(item: OpportunitySummary) {
  switch (item.state) {
    case 'LOST':
      return 'Perdido';
    case 'WON':
      return 'Ganho';
    case 'VOID':
      return 'Venda sem efeito';
    default:
      return item.stage.name;
  }
}

const date = new Intl.DateTimeFormat('pt-PT', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
  timeZone: 'Europe/Lisbon',
});
const hour = new Intl.DateTimeFormat('pt-PT', { timeStyle: 'short', timeZone: 'Europe/Lisbon' });
export const full = new Intl.DateTimeFormat('pt-PT', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Lisbon',
});
const deadline = new Intl.DateTimeFormat('pt-PT', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});
const lisbonYear = new Intl.DateTimeFormat('pt-PT', { year: 'numeric', timeZone: 'Europe/Lisbon' });

export function taskTime(due: string | null, now = new Date()) {
  if (!due) return 'Sem prazo';
  const display = deadline.format(new Date(due));
  return display.endsWith(lisbonYear.format(now)) ? display.slice(0, 5) : display;
}

export function lastTouch(timestamp: string) {
  const instant = new Date(timestamp);
  const today = date.format();
  const day = date.format(instant);
  if (day === today) return hour.format(instant);
  return day.slice(-2) === today.slice(-2) ? day.slice(0, 5) : day;
}
