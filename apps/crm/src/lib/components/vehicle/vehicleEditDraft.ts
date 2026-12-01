import type { SignedVariantPhoto } from '$lib/photos/vehicleImage';
import { descriptionHtml } from '@anm/types/richDescription';
import { galleryFramingSchema, type FacebookSelection } from '@anm/types';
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
  const privateFiles = received ? ' Estas fotos ficam privadas e podem ser reaproveitadas ao voltar a guardar.' : '';
  return `Envio confirmado para ${received} de ${pending.length} fotografias.${privateFiles}`;
}

export function resolveFacebookSelection(selection: FacebookSelection, resolve: (path: string) => string) {
  return selection.galleryPaths ? { ...selection, galleryPaths: selection.galleryPaths.map(resolve) } : selection;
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
  return {
    version: get('version').trim(),
    ...Object.fromEntries(
      ['powerHp', 'engineCc', 'doors', 'seats'].map((key) => [
        key,
        get(key) ? Number(get(key)) : null,
      ]),
    ),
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
