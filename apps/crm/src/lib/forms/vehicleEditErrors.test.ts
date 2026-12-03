import { describe, expect, it } from 'vitest';
import { editIssueSummary, issueKey, serverEditIssues, validateVehicleEdit } from './vehicleEditErrors';
import { publicDraftFromForm } from '$lib/components/vehicle/vehicleEditDraft';

it('does not require individual approval of the principal when publishing', () => {
  const form = new FormData();
  form.set('published', 'true');
  form.set('publicDescription', 'Descrição confirmada');
  const root = { querySelectorAll: () => [] } as unknown as HTMLElement;
  const issues = validateVehicleEdit(root, { status: 'AVAILABLE' }, publicDraftFromForm(form), [
    'first',
    'second',
  ]);
  expect(issues.filter((issue) => ['photos', 'photoPrincipal'].includes(issue.key))).toEqual([]);
});
describe('guided vehicle edit error contract', () => {
  it('identifies a pending-document error by its actual category and checkbox', () => {
    expect(
      serverEditIssues({
        issues: [{ path: ['data', 'pendingDocFlags', 'imt'], message: 'Reveja este documento.' }],
      }),
    ).toEqual([
      { key: 'pendingDocFlags.imt', message: 'Documentos pendentes · IMT: Reveja este documento.' },
    ]);
  });
  it('maps nested backend publication/photo/specification errors to actual controls', () => {
    expect(issueKey(['publication', 'photoPaths', 0])).toBe('photos');
    expect(issueKey(['publication', 'specifications', 'equipment', 2])).toBe('equipment');
    expect(issueKey(['data', 'licensePlate'])).toBe('licensePlate');
    expect(issueKey(['uploadedPhotos', 1])).toBe('photos');
    expect(issueKey(['galleryFraming', 'photo.webp', 'desktop'])).toBe('photos');
    expect(issueKey(['publication', 'published'])).toBe('published');
    expect(issueKey(['facebook', 'arrival'])).toBe('facebook');
  });
  it('keeps one instruction per field and avoids calling an unknown field Website', () => {
    expect(serverEditIssues({ issues: [
      { path: ['data', 'vin'], message: 'Reveja o VIN.' },
      { path: ['data', 'vin'], message: 'Segunda indicação.' },
      { path: ['unknown'], message: 'Reveja os dados.' },
    ] })).toEqual([
      { key: 'vin', message: 'VIN: Reveja o VIN.' },
      { key: 'unknown', message: 'Reveja os dados.' },
    ]);
  });
  it('maps old photo payload errors to the complete gallery', () => {
    expect(
      serverEditIssues({
        issues: [{ path: ['publication', 'photoPaths'], message: 'Fotografia indisponível.' }],
      }),
    ).toEqual([{ key: 'photos', message: 'Fotografias: Fotografia indisponível.' }]);
  });
  it('only separates the detail when an issue starts with a recognised field label', () => {
    expect(editIssueSummary({ key: 'vin', message: 'VIN: Reveja o valor.' })).toEqual({
      label: 'VIN', detail: ': Reveja o valor.',
    });
    expect(editIssueSummary({ key: 'form', message: 'Outra indicação: volte a tentar.' })).toEqual({
      label: 'Outra indicação: volte a tentar.', detail: '',
    });
  });
  it('explains limits in Portuguese and supports duplicate-field feedback', () => {
    expect(
      serverEditIssues({
        issues: [
          {
            path: ['publication', 'description'],
            message: 'String must contain at most 6000 character(s)',
          },
        ],
      })[0],
    ).toEqual({ key: 'publicDescription', message: 'Descrição pública: Use até 6000 caracteres.' });
    expect(serverEditIssues({ field: 'vin', error: 'Este VIN já existe.' })[0]?.key).toBe('vin');
  });
});
