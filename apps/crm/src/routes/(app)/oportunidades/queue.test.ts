import { describe, expect, it } from 'vitest';
import type { OpportunityList, OpportunitySummary } from '@anm/types';
import { linkFor, initials, stageLabel, taskTime, teamWorkload } from './queue';

const row: OpportunitySummary = {
  id: 'pedido-a',
  buyerName: 'João da Conceição',
  subject: 'Testar o automóvel',
  hasEmail: true,
  owner: null,
  stage: { id: 'contacto', name: 'Contacto' },
  vehicleLabel: 'Viatura de demonstração',
  state: 'OPEN',
  needsReply: true,
  overdue: true,
  followUp: { title: 'Confirmar visita', dueDate: '2026-03-29' },
  lastActivity: '2026-03-28T15:00:00Z',
};
const list: OpportunityList = {
  items: [row],
  total: 1,
  pageSize: 25,
  page: 1,
};
const workload = { open: 75, reply: 29, late: 8, unassigned: 11 };

describe('Oportunidades', () => {
  it('uses the team snapshot when a page or filter represents only part of the queue', () => {
    expect(teamWorkload({ ...list, workload, page: 3 }, 'minhas', '')).toEqual(workload);
    expect(teamWorkload({ ...list, workload }, 'encerradas', '')).toEqual(workload);
    expect(teamWorkload({ ...list, workload }, 'abertas', 'BMW')).toBeUndefined();
  });

  it('never invents totals from incomplete data or from the current search', () => {
    expect(teamWorkload({ ...list, total: 30 }, 'abertas', '')).toBeUndefined();
    expect(teamWorkload({ ...list, page: 2 }, 'abertas', '')).toBeUndefined();
    expect(teamWorkload(list, 'minhas', '')).toBeUndefined();
    expect(teamWorkload(list, 'abertas', 'João')).toBeUndefined();
    expect(teamWorkload(list, 'abertas', '')).toEqual({
      open: 1,
      reply: 1,
      unassigned: 1,
      late: 1,
    });
  });

  it('keeps the active page and search but never mixes up message and enquiry IDs', () => {
    const root = '/crm/oportunidades';
    const query = 'João + Sara & filhas';
    const page = (url: string) => new URL(url, 'http://example.test').searchParams;
    expect(
      Object.fromEntries(page(linkFor(root, 'atrasadas', 2, query, undefined, 'a?b'))),
    ).toEqual({ filtro: 'atrasadas', pagina: '2', q: query, id: 'a?b' });
    expect(Object.fromEntries(page(linkFor(root, 'minhas', 3, query, 'arquivo', 'a?b')))).toEqual({
      caixa: 'arquivo',
      pagina: '3',
      q: query,
      email: 'a?b',
    });
    expect(linkFor(root, 'abertas', 1, '')).toBe('/crm/oportunidades?filtro=abertas');
  });

  it('treats a due date as a calendar day and includes its year when necessary', () => {
    const year = new Date('2026-12-31T23:59:59Z');
    expect(taskTime('2026-03-29T00:00:00Z', year)).toBe('29/03');
    expect(taskTime('2027-01-02', year)).toBe('02/01/2027');
    expect(taskTime('2025-12-31', year)).toBe('31/12/2025');
    expect(taskTime(null, year)).toBe('Sem prazo');
  });

  it('distinguishes a cancelled sale from a won enquiry and renders initials from the first and last names', () => {
    expect(initials(row.buyerName)).toBe('JC');
    expect(initials('  Álvaro  ')).toBe('Á');
    expect(stageLabel({ ...row, state: 'VOID' })).toBe('Venda sem efeito');
    expect(stageLabel({ ...row, state: 'WON' })).toBe('Ganho');
    expect(stageLabel({ ...row, state: 'LOST' })).toBe('Perdido');
    expect(stageLabel(row)).toBe('Contacto');
  });
});
