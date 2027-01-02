import { expect, it, vi } from 'vitest';
import { activityAction, activityVehicleLabel, contextualActivity } from './activityContext';
const event = {
  type: 'VEHICLE_UPDATED',
  entityType: 'vehicle',
  entityId: 'car',
  message: 'Publicação web desativada',
  metadata: { webPublished: false },
};
it('classifies semantic icons from structured audit data, not message substrings', () => {
  expect(activityAction(event)).toBe('website-disabled');
  expect(activityAction({ ...event, metadata: { webPublished: true } })).toBe('website-enabled');
  expect(activityAction({ ...event, metadata: {}, entityId: 'homepageHighlights' })).toBe(
    'homepage-highlights',
  );
  expect(activityAction({ ...event, metadata: {} })).toBeUndefined();
});
it('formats plate context and preserves the original recorded identity after a rename/deletion', async () => {
  const db = { vehicle: { findMany: vi.fn().mockResolvedValue([]) } };
  const row = {
    ...event,
    metadata: {
      webPublished: false,
      vehicle: { brand: 'BMW', model: 'One', year: 2020, licensePlate: 'aa00aa' },
    },
  };
  const result = await contextualActivity(db as never, [row]);
  expect(result[0]).toMatchObject({
    semanticAction: 'website-disabled',
    entityAvailable: false,
    entityContext: { source: 'recorded', label: 'BMW One · AA-00-AA' },
  });
  expect(row.message).toBe('Publicação web desativada');
  expect(activityVehicleLabel({ brand: 'BMW', model: 'One', year: 2020 })).toBe('BMW One · 2020');
});
it('labels old live-record lookup as current, batches it and never invents a missing identity', async () => {
  const findMany = vi.fn().mockResolvedValue([
    {
      id: 'car',
      brand: 'Marca atual',
      model: 'Modelo atual',
      year: 2022,
      licensePlate: '12AB34',
    },
  ]);
  const result = await contextualActivity({ vehicle: { findMany } } as never, [
    event,
    { ...event, entityId: 'missing' },
  ]);
  expect(findMany).toHaveBeenCalledOnce();
  expect(result[0]?.entityContext).toEqual({
    source: 'current',
    label: 'Marca atual Modelo atual · 12-AB-34',
  });
  expect(result[1]).toMatchObject({
    entityAvailable: false,
    entityContext: { label: null, source: 'unavailable' },
  });
});

it('resolves recorded and older vehicle expenses without linking operational expenses', async () => {
  const expense = { type: 'EXPENSE_ADDED', entityType: 'expense', message: 'Despesa registada' };
  const findExpenses = vi.fn().mockResolvedValue([{ id: 'legacy', vehicleId: 'car' }]);
  const findVehicles = vi.fn().mockResolvedValue([{ id: 'car' }]);
  const context = await contextualActivity(
    { vehicle: { findMany: findVehicles }, vehicleExpense: { findMany: findExpenses } } as never,
    [
      { ...expense, entityId: 'recorded', metadata: { vehicleId: 'car' } },
      { ...expense, entityId: 'legacy' },
      { ...expense, entityId: 'operational', metadata: { operational: true } },
      { ...expense, entityId: 'removed', metadata: { vehicleId: 'removed-car' } },
      { ...expense, entityId: 'unknown' },
    ],
  );
  expect(findExpenses).toHaveBeenCalledOnce();
  expect(findExpenses).toHaveBeenCalledWith({
    where: { id: { in: ['legacy', 'unknown'] } },
    select: { id: true, vehicleId: true },
  });
  expect(findVehicles).toHaveBeenCalledOnce();
  expect(findVehicles).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: { in: ['car', 'removed-car'] } },
    }),
  );
  expect(context[0]).toEqual({ relatedVehicleId: 'car', entityAvailable: true });
  expect(context[1]).toEqual(context[0]);
  expect(context[2]?.relatedVehicleId).toBeUndefined();
  expect(context[3]).toMatchObject({ entityAvailable: false });
  expect(context[3]?.relatedVehicleId).toBeUndefined();
  expect(context[4]?.relatedVehicleId).toBeUndefined();
});

it('keeps historical campaign summaries separate from vehicle links, with no duplicated identification', async () => {
  const findMany = vi.fn().mockResolvedValue([{ id: 'car', brand: 'Updated', model: 'New' }]);
  const [legacy, recorded] = await contextualActivity({ vehicle: { findMany } } as never, [
    { ...event, entityId: 'publicVehicleCampaigns', metadata: { count: 4 } },
    {
      ...event,
      message: 'Iniciou uma campanha para BMW 320d · 2021',
      metadata: {
        setting: 'publicVehicleCampaigns',
        vehicle: { brand: 'BMW', model: '320d', year: 2021 },
      },
    },
  ]);
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: { in: ['car'] } } }),
  );
  expect(legacy).toEqual({ semanticAction: 'vehicle-campaign' });
  expect(recorded).toMatchObject({ semanticAction: 'vehicle-campaign', entityAvailable: true });
  expect(recorded?.entityContext).toBeUndefined();
});

it('links only the validated web intake ID and keeps all other metadata out of the diary', async () => {
  const id = '1464cfe0-c9b4-40ee-9c79-1b4518772bc4';
  const notice = {
    type: 'CONTACT_REQUEST_RECEIVED',
    entityType: 'contact',
    entityId: 'original',
    message: 'Mensagem',
    metadata: { name: 'Exemplo', opportunityId: id, subject: 'Pedido', payloadHash: 'never-send' },
  };
  const ctx = await contextualActivity({} as never, [
    notice,
    { ...notice, metadata: { opportunityId: '?id=x&other=1' } },
    { ...notice, entityType: 'inbox' },
    { ...notice, type: 'CONTACT_NOTICE_REMOVED' },
  ]);
  expect(ctx[0]).toStrictEqual({ opportunityId: id });
  expect(ctx.slice(1).every((row) => !row.opportunityId)).toBe(true);
});
