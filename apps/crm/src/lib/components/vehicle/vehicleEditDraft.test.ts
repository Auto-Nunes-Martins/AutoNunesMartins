import { expect, it } from 'vitest';
import type { VehicleDetailResponse } from '$lib/server/vehicles';
import {
  publicDraftFromForm,
  changedVehicleAreas,
  publicEditKey,
  reviewVehicleEdit,
  savedInternalDraft,
  savedPublicDraft,
} from './vehicleEditDraft';
it('retains per-photo framing in the draft and dirtiness key, including draft upload identities', () => {
  const form = new FormData(),
    baseline = publicEditKey(publicDraftFromForm(form));
  const framing = { 'draft:new': { desktop: { x: 50, y: 75 }, mobile: { x: 50, y: 80 } } };
  form.set('galleryFraming', JSON.stringify(framing));
  expect(publicDraftFromForm(form).galleryFraming).toEqual(framing);
  expect(publicEditKey(publicDraftFromForm(form))).not.toBe(baseline);
});

it('uses the complete photo order for the draft and ignores a legacy public subset', () => {
  const form = new FormData();
  form.append('vehiclePhotoPaths', 'first');
  form.append('vehiclePhotoPaths', 'second');
  form.append('publicPhotoPaths', 'second');
  expect(publicDraftFromForm(form).photoPaths).toEqual(['first', 'second']);
});

it('includes explicit version in the shared save draft and dirtiness key', () => {
  const form = new FormData();
  const baseline = publicDraftFromForm(form);
  expect(baseline.specifications.version).toBe('');
  form.set('version', '  1.6 TDI S-line  ');
  const edited = publicDraftFromForm(form);
  expect(edited.specifications.version).toBe('1.6 TDI S-line');
  expect(publicEditKey(edited)).not.toBe(publicEditKey(baseline));
  form.set('version', '');
  expect(publicEditKey(publicDraftFromForm(form))).toBe(publicEditKey(baseline));
});

it('does not treat editor initialization as an edit but retains real formatting changes', () => {
  const form = new FormData();
  form.set('publicDescription', 'Viatura de teste.');
  const plain = publicEditKey(publicDraftFromForm(form));
  form.set('publicDescription', '<!--anm:rich-description:v1--><p>Viatura de teste.</p>');
  expect(publicEditKey(publicDraftFromForm(form))).toBe(plain);
  form.set(
    'publicDescription',
    '<!--anm:rich-description:v1--><p><strong>Viatura de teste.</strong></p>',
  );
  expect(publicEditKey(publicDraftFromForm(form))).not.toBe(plain);
});

function savedGallery(photos: string[]) {
  return {
    brand: 'BMW',
    model: 'One',
    year: 2020,
    fuel: 'DIESEL',
    purchasePrice: '10000',
    acquisitionDate: '2026-01-01',
    publicTransmission: null,
    webPublished: false,
    pendingDocFlags: { financing: false, imt: false, registration: false, docs: false },
    photos,
  } as VehicleDetailResponse;
}

it('preserves server additions and reports photos removed while the local gallery was being edited', () => {
  const before = savedGallery(['one', 'two', 'three']);
  const saved = savedGallery(['one', 'three', 'remote']);
  const attempt = {
    internal: savedInternalDraft(before),
    publication: savedPublicDraft(before),
    photoPaths: ['three', 'two', 'one'],
  };
  const review = reviewVehicleEdit(before, attempt, saved, [], []);
  expect(review.publication.photoPaths).toEqual(['three', 'one', 'remote']);
  expect(review.unavailable).toBe(true);
  expect(review.conflicts).toEqual(['photos']);
});

it('does not keep a staged upload pending after it appears in the verified saved gallery', () => {
  const before = savedGallery(['one']);
  const saved = savedGallery(['attached', 'one']);
  const attempt = {
    internal: savedInternalDraft(before),
    publication: savedPublicDraft(before),
    photoPaths: ['draft', 'one'],
  };
  const file = new File(['photo'], 'photo.jpg');
  const review = reviewVehicleEdit(
    before,
    attempt,
    saved,
    [{ path: 'draft', url: 'blob:local', file, uploadedPath: 'attached' }],
    [{ path: 'attached', url: 'https://photos.fixture/attached' }],
  );
  expect(review.pending).toEqual([]);
  expect(review.photos[0]).toEqual({ path: 'attached', url: 'https://photos.fixture/attached' });
});
it('identifies only the changes still pending on the car', () => {
  const car = {
    brand: 'VW',
    model: 'Golf',
    acquisitionDate: '2026-10-12',
    year: 2022,
    mileage: 30000,
    status: 'AVAILABLE',
    purchasePrice: '12500.00',
    salePrice: '19500.00',
    pendingDocFlags: { imt: false, docs: false, registration: false, financing: false },
  } as VehicleDetailResponse;
  const draft: ReturnType<typeof savedInternalDraft> = {
    ...savedInternalDraft(car),
    salePrice: '19500',
    purchasePrice: '12500.0',
  };
  expect(changedVehicleAreas(car, draft)).toEqual([]);
  draft.salePrice = '20500';
  expect(changedVehicleAreas(car, draft)).toEqual(['Preço base']);
  draft.salePrice = car.salePrice;
  draft.pendingDocFlags.imt = true;
  draft.description = 'Confirmar a data';
  expect(changedVehicleAreas(car, draft)).toEqual(['Notas', 'Documentação']);
  draft.salePrice = null;
  expect(changedVehicleAreas(car, draft)).toContain('Preço base');
});
