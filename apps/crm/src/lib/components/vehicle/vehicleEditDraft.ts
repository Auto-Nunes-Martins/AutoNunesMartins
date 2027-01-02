import type { SignedVariantPhoto } from '$lib/photos/vehicleImage';
import { descriptionHtml } from '@anm/types/richDescription';
import {
  galleryFramingSchema,
  type FacebookSelection,
  type Fuel,
  type VehicleStatus,
} from '@anm/types';
import type { VehicleDetailResponse } from '$lib/server/vehicles';
export type EditPhoto = SignedVariantPhoto & {
  file?: File;
  preparedFile?: File;
  preparation?: Promise<File>;
  preparationError?: string;
  uploadId?: string;
  uploadedPath?: string;
};

export function stagedPhotoFeedback(photos: EditPhoto[]) {
  const pending = photos.filter((photo) => photo.file);
  if (!pending.length) return '';
  const received = pending.filter((photo) => photo.uploadedPath).length;
  const privateFiles = received
    ? ' Estas fotos ficam privadas e podem ser reaproveitadas ao voltar a guardar.'
    : '';
  return `Envio confirmado para ${received} de ${pending.length} fotografias.${privateFiles}`;
}

export function resolveFacebookSelection(
  selection: FacebookSelection,
  resolve: (path: string) => string,
) {
  return selection.galleryPaths
    ? { ...selection, galleryPaths: selection.galleryPaths.map(resolve) }
    : selection;
}

export function listingDetailsFromForm(form: FormData) {
  const get = (key: string) => String(form.get(key) ?? '').trim();
  return {
    brand: get('brand'),
    model: get('model'),
    year: get('year'),
    mileage: get('mileage'),
    fuel: get('fuel'),
    salePrice: get('salePrice'),
    status: get('status'),
  };
}

export function publicDraftFromForm(form: FormData) {
  const get = (key: string) => String(form.get(key) ?? '');
  return {
    published: get('published') === 'true',
    galleryFraming: galleryFramingSchema.parse(JSON.parse(get('galleryFraming') || '{}')),
    description: get('publicDescription'),
    photoPaths: form.getAll('vehiclePhotoPaths').map(String),
    transmission: get('publicTransmission') || null,
    specifications: specificationsFromForm(form),
  };
}

export function specificationsFromForm(form: FormData) {
  const get = (key: string) => String(form.get(key) ?? '');
  const number = (key: string) => (get(key) ? Number(get(key)) : null);
  return {
    version: get('version').trim(),
    powerHp: number('powerHp'),
    engineCc: number('engineCc'),
    doors: number('doors'),
    seats: number('seats'),
    category: get('category'),
    color: get('color'),
    equipment: get('equipment')
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean),
  };
}

export function publicEditKey(value: ReturnType<typeof publicDraftFromForm>) {
  return JSON.stringify({
    ...value,
    description: descriptionHtml(value.description),
    photoPaths: [...value.photoPaths].sort(),
  });
}

export function internalDraftFromForm(form: FormData) {
  const get = (key: string) => String(form.get(key) ?? '');
  return {
    brand: get('brand'),
    model: get('model'),
    year: get('year'),
    fuel: get('fuel') as Fuel | '',
    mileage: get('mileage'),
    vin: get('vin').toUpperCase(),
    licensePlate: get('licensePlate') || null,
    purchasePrice: get('purchasePrice'),
    salePrice: get('salePrice').trim() || null,
    status: get('status') as VehicleStatus,
    acquisitionDate: get('acquisitionDate'),
    description: get('description'),
    pendingDocFlags: {
      financing: get('pendingDocFlags.financing') === 'true',
      imt: get('pendingDocFlags.imt') === 'true',
      registration: get('pendingDocFlags.registration') === 'true',
      docs: get('pendingDocFlags.docs') === 'true',
    },
  };
}

export function savedInternalDraft(
  vehicle: VehicleDetailResponse,
): ReturnType<typeof internalDraftFromForm> {
  return {
    brand: vehicle.brand,
    model: vehicle.model,
    year: String(vehicle.year ?? ''),
    fuel: vehicle.fuel,
    mileage: String(vehicle.mileage ?? ''),
    vin: vehicle.vin ?? '',
    licensePlate: vehicle.licensePlate || null,
    purchasePrice: vehicle.purchasePrice,
    salePrice: vehicle.sale?.salePrice ?? vehicle.salePrice ?? null,
    status: vehicle.status,
    acquisitionDate: vehicle.acquisitionDate.slice(0, 10),
    description: vehicle.description ?? '',
    pendingDocFlags: { ...vehicle.pendingDocFlags },
  };
}

type Draft = ReturnType<typeof internalDraftFromForm>;

/** Only name fields changed from the saved car. Equivalent decimal formatting
 * (e.g. 19500 and 19500.00) is never an edit to the commercial price. */
export function changedVehicleAreas(vehicle: VehicleDetailResponse, current: Draft) {
  const saved = savedInternalDraft(vehicle);
  const differs = (key: keyof Draft) => {
    const a = current[key],
      b = saved[key];
    if (['salePrice', 'purchasePrice', 'year', 'mileage'].includes(key) && a && b)
      return Number(a) !== Number(b);
    return a !== b;
  };
  const names: string[] = [];
  if (differs('salePrice')) names.push(vehicle.sale ? 'Preço da venda' : 'Preço base');
  if (differs('purchasePrice') || differs('acquisitionDate')) names.push('Compra');
  if ((['brand', 'model', 'licensePlate', 'vin', 'year', 'fuel', 'mileage'] as const).some(differs))
    names.push('Identificação');
  if (differs('status')) names.push('Estado');
  if (differs('description')) names.push('Notas');
  if (
    (Object.keys(current.pendingDocFlags) as (keyof Draft['pendingDocFlags'])[]).some(
      (k) => current.pendingDocFlags[k] !== !!saved.pendingDocFlags[k],
    )
  )
    names.push('Documentação');
  return names;
}

export function savedPublicDraft(
  vehicle: VehicleDetailResponse,
): ReturnType<typeof publicDraftFromForm> {
  const specs = vehicle.publicSpecifications;
  return {
    published: vehicle.webPublished,
    description:
      vehicle.publicDescription ?? `${vehicle.brand} ${vehicle.model}, de ${vehicle.year}.`,
    photoPaths: vehicle.photos,
    galleryFraming: vehicle.galleryFraming ?? {},
    transmission: vehicle.publicTransmission,
    specifications: {
      version: specs?.version ?? '',
      powerHp: specs?.powerHp ?? null,
      engineCc: specs?.engineCc ?? null,
      doors: specs?.doors ?? null,
      seats: specs?.seats ?? null,
      category: specs?.category ?? '',
      color: specs?.color ?? '',
      equipment: specs?.equipment ?? [],
    },
  };
}

export function recoverDraftFields<T extends object>(
  before: T,
  draft: T,
  saved: T,
  equal: (key: keyof T, left: T[keyof T], right: T[keyof T]) => boolean = (_key, left, right) =>
    JSON.stringify(left) === JSON.stringify(right),
) {
  const pending: (keyof T)[] = [];
  const conflicts: (keyof T)[] = [];
  const value = { ...saved };
  for (const key of Object.keys(before) as (keyof T)[]) {
    if (equal(key, draft[key], before[key]) || equal(key, draft[key], saved[key])) continue;
    value[key] = draft[key];
    pending.push(key);
    if (!equal(key, saved[key], before[key])) conflicts.push(key);
  }
  return { value, pending, conflicts };
}

export type VehicleEditAttempt = {
  internal: ReturnType<typeof internalDraftFromForm>;
  publication: ReturnType<typeof publicDraftFromForm>;
  photoPaths: string[];
};

function samePaths(left: string[], right: string[]) {
  return left.length === right.length && left.every((path, index) => path === right[index]);
}

export function reviewVehicleEdit(
  before: VehicleDetailResponse,
  attempt: VehicleEditAttempt,
  saved: VehicleDetailResponse,
  draftPhotos: EditPhoto[],
  savedPhotos: EditPhoto[],
) {
  const original = savedInternalDraft(before);
  const current = savedInternalDraft(saved);
  const { pendingDocFlags: oldFlags, ...originalFields } = original;
  const { pendingDocFlags: draftFlags, ...draftFields } = attempt.internal;
  const { pendingDocFlags: savedFlags, ...savedFields } = current;
  const fields = recoverDraftFields(
    originalFields,
    draftFields,
    savedFields,
    (key, left, right) => {
      if (['purchasePrice', 'salePrice', 'year', 'mileage'].includes(key) && left && right)
        return Number(left) === Number(right);
      return left === right;
    },
  );
  const flags = recoverDraftFields(oldFlags, draftFlags, savedFlags);
  const lockedStatus =
    !!saved.sale || !!saved.soldDate || ['SOLD', 'DELIVERED'].includes(saved.status);
  if (lockedStatus) fields.value.status = current.status;

  const oldPublic = savedPublicDraft(before);
  const savedPublic = savedPublicDraft(saved);
  const details = recoverDraftFields(
    {
      description: oldPublic.description,
      transmission: oldPublic.transmission,
      published: oldPublic.published,
    },
    {
      description: attempt.publication.description,
      transmission: attempt.publication.transmission,
      published: attempt.publication.published,
    },
    {
      description: savedPublic.description,
      transmission: savedPublic.transmission,
      published: savedPublic.published,
    },
    (key, left, right) =>
      key === 'description'
        ? descriptionHtml(String(left)) === descriptionHtml(String(right))
        : left === right,
  );
  if (lockedStatus) details.value.published = savedPublic.published;
  const specs = recoverDraftFields(
    oldPublic.specifications,
    attempt.publication.specifications,
    savedPublic.specifications,
  );

  const files = new Map(
    draftPhotos.filter((photo) => photo.file).map((photo) => [photo.path, photo]),
  );
  const attached = (path: string) => {
    const uploaded = files.get(path)?.uploadedPath;
    return uploaded && saved.photos.includes(uploaded) ? uploaded : path;
  };
  const wanted = attempt.photoPaths.map(attached);
  const draftGalleryChanged = !samePaths(attempt.photoPaths, before.photos);
  const galleryChanged = draftGalleryChanged && !samePaths(saved.photos, wanted);
  const unavailable =
    galleryChanged && wanted.some((path) => !saved.photos.includes(path) && !files.has(path));
  const photoPaths = galleryChanged
    ? [
        ...new Set([
          ...wanted.filter((path) => saved.photos.includes(path) || files.has(path)),
          ...saved.photos.filter((path) => !before.photos.includes(path)),
        ]),
      ]
    : saved.photos;
  const draftFraming = Object.fromEntries(
    Object.entries(attempt.publication.galleryFraming).map(([path, value]) => [
      attached(path),
      value,
    ]),
  );
  const framing = recoverDraftFields(
    Object.fromEntries(photoPaths.map((path) => [path, oldPublic.galleryFraming[path]])),
    Object.fromEntries(photoPaths.map((path) => [path, draftFraming[path]])),
    Object.fromEntries(photoPaths.map((path) => [path, savedPublic.galleryFraming[path]])),
  );
  const pending = [
    ...fields.pending.filter((key) => key !== 'status' || !lockedStatus),
    ...flags.pending.map((key) => `pendingDocFlags.${key}`),
    ...details.pending
      .filter((key) => key !== 'published' || !lockedStatus)
      .map(
        (key) =>
          ({
            description: 'publicDescription',
            transmission: 'publicTransmission',
            published: 'published',
          })[key],
      ),
    ...specs.pending,
    ...(!samePaths(photoPaths, saved.photos) || framing.pending.length ? ['photos'] : []),
  ];
  const conflicts = [
    ...fields.conflicts,
    ...flags.conflicts.map((key) => `pendingDocFlags.${key}`),
    ...details.conflicts.map(
      (key) =>
        ({
          description: 'publicDescription',
          transmission: 'publicTransmission',
          published: 'published',
        })[key],
    ),
    ...specs.conflicts,
    ...((galleryChanged && !samePaths(before.photos, saved.photos)) || framing.conflicts.length
      ? ['photos']
      : []),
  ].filter((field) => pending.includes(field));
  return {
    pending,
    conflicts,
    unavailable,
    lockedChanges:
      lockedStatus && (fields.pending.includes('status') || details.pending.includes('published')),
    internal: { ...fields.value, pendingDocFlags: flags.value },
    publication: {
      ...details.value,
      specifications: specs.value,
      photoPaths,
      galleryFraming: Object.fromEntries(
        Object.entries(framing.value).flatMap(([path, value]) =>
          value ? [[path, value] as const] : [],
        ),
      ),
    },
    photos: photoPaths.map(
      (path) =>
        files.get(path) ?? savedPhotos.find((photo) => photo.path === path) ?? { path, url: '' },
    ),
  };
}
