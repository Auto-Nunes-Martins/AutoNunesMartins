import { beforeEach, describe, expect, it, vi } from 'vitest';
import { expensesApi } from '$lib/server/vehicleExpenses';
import { actions } from './+page.server';

vi.mock('$env/static/public', () => ({ PUBLIC_BACKEND_URL: 'http://backend.test' }));
vi.mock('$lib/server/vehicleExpenses', () => ({
  expensesApi: { create: vi.fn(), update: vi.fn() },
}));

function expenseEvent(action: 'addExpense' | 'updateExpense', fields: Record<string, string>) {
  const body = new FormData();
  for (const [name, value] of Object.entries({
    category: 'REPAIR', description: 'Troca de pneus', amount: '123.00',
    vatAmount: '23.00', date: '2026-10-19', ...fields,
  })) body.set(name, value);

  return {
    params: { id: 'vehicle-1' },
    request: new Request(`http://localhost/viaturas/vehicle-1?/${action}`, { method: 'POST', body }),
  } as Parameters<NonNullable<typeof actions.addExpense>>[0];
}

describe('vehicle expense invoice date', () => {
  beforeEach(() => vi.clearAllMocks());

  it('uses the single date for the expense and the invoice', async () => {
    const event = expenseEvent('addExpense', { vatAmount: '' });
    expect(await actions.addExpense!(event)).toEqual({ ok: true });
    expect(expensesApi.create).toHaveBeenCalledWith(event, expect.objectContaining({
      date: new Date('2026-10-19'), vatDate: new Date('2026-10-19'), vatAmount: '23.00',
    }), false);
  });

  it('calculates the VAT share of the gross amount to the cent when editing', async () => {
    const event = expenseEvent('updateExpense', {
      expenseId: 'expense-1', amount: '100,00', vatAmount: '0',
    });
    expect(await actions.updateExpense!(event)).toEqual({ ok: true, expenseId: 'expense-1' });
    expect(expensesApi.update).toHaveBeenCalledWith(event, 'expense-1', expect.objectContaining({
      amount: '100.00', vatAmount: '18.70',
    }), false);
  });

  it('edits the invoice date without rewriting a distinct historical expense date', async () => {
    const event = expenseEvent('updateExpense', { expenseId: 'expense-1', recordedDate: '2026-10-20' });
    expect(await actions.updateExpense!(event)).toEqual({ ok: true, expenseId: 'expense-1' });
    expect(expensesApi.update).toHaveBeenCalledWith(event, 'expense-1', expect.objectContaining({
      date: new Date('2026-10-20'), vatDate: new Date('2026-10-19'), vatAmount: '23.00',
    }), false);
  });

  it('still accepts the separate date submitted by an older form', async () => {
    const event = expenseEvent('updateExpense', { expenseId: 'expense-1', vatDate: '2026-10-18' });
    await actions.updateExpense!(event);
    expect(expensesApi.update).toHaveBeenCalledWith(event, 'expense-1', expect.objectContaining({
      date: new Date('2026-10-19'), vatDate: new Date('2026-10-18'),
    }), false);
  });
});
