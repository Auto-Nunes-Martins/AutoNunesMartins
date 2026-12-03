import { z } from 'zod';
import { tick } from 'svelte';
import { disclosureMotion } from '$lib/photos/reorderMotion';
import { expandForFeedback, revealFeedback } from './revealFeedback';
import { descriptionText } from '@anm/types/richDescription';
import { vehicleUpdateSchema, licensePlatePtSchema, publicSpecificationsSchema } from '@anm/types';
import type { publicDraftFromForm } from '$lib/components/vehicle/vehicleEditDraft';
export type EditIssue = { key: string; message: string; photoPath?: string };
const labels: Record<string, string> = {
  brand: 'Marca',
  model: 'Modelo',
  year: 'Ano',
  fuel: 'Combustível',
  mileage: 'Quilometragem',
  vin: 'VIN',
  licensePlate: 'Matrícula',
  purchasePrice: 'Preço de compra',
  salePrice: 'Preço de venda',
  status: 'Estado',
  acquisitionDate: 'Data de aquisição',
  description: 'Notas internas',
  publicDescription: 'Descrição pública',
  publicTransmission: 'Transmissão',
  version: 'Versão / motorização',
  powerHp: 'Potência',
  engineCc: 'Cilindrada',
  doors: 'Portas',
  seats: 'Lugares',
  category: 'Categoria',
  color: 'Cor',
  equipment: 'Equipamento',
  photos: 'Fotografias',
  published: 'Publicação no Website',
  facebook: 'Facebook',
  publication: 'Publicação',
  pendingDocFlags: 'Documentos pendentes',
  'pendingDocFlags.financing': 'Documentos pendentes · Financiamento',
  'pendingDocFlags.imt': 'Documentos pendentes · IMT',
  'pendingDocFlags.registration': 'Documentos pendentes · Registo',
  'pendingDocFlags.docs': 'Documentos pendentes · Documentação',
};
export function editFieldLabel(key: string) {
  return labels[key] ?? key;
}
export function editIssueSummary(issue: EditIssue) {
  const label = labels[issue.key];
  return label && issue.message.startsWith(`${label}: `)
    ? { label, detail: issue.message.slice(label.length) }
    : { label: issue.message, detail: '' };
}
export function editIssueSection(key: string) {
  if (key === 'photos') return 'Fotografias';
  if (['publication', 'published', 'publicDescription'].includes(key)) return 'Website';
  if (key.startsWith('facebook')) return 'Facebook';
  if (key === 'description' || key.startsWith('pendingDocFlags')) return 'Documentação e notas';
  if (['purchasePrice', 'salePrice', 'acquisitionDate'].includes(key)) return 'Valores e aquisição';
  if (['publicTransmission', 'version', 'powerHp', 'engineCc', 'doors', 'seats', 'category', 'color', 'equipment'].includes(key))
    return 'Características e equipamento';
  return key in labels ? 'Identificação da viatura' : 'Gravação';
}
const fields = vehicleUpdateSchema
  .omit({ id: true })
  .extend({ licensePlate: licensePlatePtSchema.optional() });
const publication = z.object({
  description: z.string().max(6000),
  transmission: z.enum(['MANUAL', 'AUTOMATIC']).nullable(),
  specifications: publicSpecificationsSchema,
});
export function issueKey(path: unknown): string {
  const p = Array.isArray(path) ? path.map(String) : String(path ?? '').split('.');
  if (p[0] === 'data') p.shift();
  if (p[0] === 'publication') {
    const publicPath = p.slice(1);
    const field: string = publicPath[0] ?? '';
    if (field === 'photoPaths') return 'photos';
    if (field === 'price') return 'salePrice';
    if (field === 'priceOnRequest') return 'salePrice';
    if (field === 'published') return 'published';
    if (field === 'description') return 'publicDescription';
    if (field === 'transmission') return 'publicTransmission';
    if (field === 'specifications') return publicPath[1] ?? 'publication';
    return 'publication';
  }
  if (['photos', 'uploadedPhotos', 'galleryFraming'].includes(p[0] ?? '')) return 'photos';
  if (p[0] === 'facebook') return 'facebook';
  return p.join('.') || 'form';
}
export function serverEditIssues(result: {
  issues?: { path?: unknown; message?: string }[];
  field?: string;
  error?: string;
}): EditIssue[] {
  const values = result.issues?.length
    ? result.issues
    : result.field
      ? [{ path: result.field, message: result.error }]
      : [];
  return values.map((issue) => {
    const key = issueKey(issue.path),
      raw = issue.message ?? '';
    let reason = raw;
    const maxChars = raw.match(/at most (\d+) character/i),
      minChars = raw.match(/at least (\d+) character/i),
      maxNumber = raw.match(/less than or equal to ([\d.]+)/i),
      minNumber = raw.match(/greater than or equal to ([\d.]+)/i);
    if (maxChars) reason = `Use até ${maxChars[1]} caracteres.`;
    else if (minChars) reason = `Use pelo menos ${minChars[1]} caracteres.`;
    else if (maxNumber) reason = `O máximo é ${maxNumber[1]}.`;
    else if (minNumber) reason = `O mínimo é ${minNumber[1]}.`;
    else if (/Required|received undefined/i.test(raw)) reason = 'Preencha este campo.';
    else if (/Expected number/i.test(raw)) reason = 'Indique um número válido.';
    else if (/Invalid date/i.test(raw)) reason = 'Indique uma data válida.';
    else if (/Invalid enum/i.test(raw)) reason = 'Escolha uma opção válida.';
    else if (/^(Expected|Invalid|String must|Number must|Too )/i.test(raw))
      reason = 'Reveja o valor e o formato deste campo.';
    const label = labels[key];
    return { key, message: label ? `${label}: ${reason || 'Reveja este campo.'}` : reason || 'Reveja os dados da gravação.' };
  }).filter((issue, index, entries) => entries.findIndex((entry) => entry.key === issue.key) === index);
}
export function editIssueTarget(root: HTMLElement, { key, photoPath }: EditIssue): HTMLElement | null {
  const first = (selector: string) =>
    [...root.querySelectorAll<HTMLElement>(selector)].find((field) => !field.closest('[hidden]')) ?? null;
  if (photoPath) {
    const card = [...root.querySelectorAll<HTMLElement>('[data-photo-path]')].find(
      (node) => node.dataset.photoPath === photoPath && !node.closest('[hidden]'),
    );
    if (card) return card;
  }
  if (key === 'photos') return first('.photo-grid-scroll') ?? first('.photo-draft h2');
  if (key === 'publicDescription' || key === 'publication')
    return first('.description-editor [contenteditable="true"]') ??
      first('textarea[name="publicDescription"]') ??
      first('[data-error-field="published"]');
  if (key === 'pendingDocFlags') return first('#documentos');
  return (
    [...root.querySelectorAll<HTMLElement>('[name],[data-error-field]')].find(
      (el) =>
        (el.getAttribute('name') === key || el.dataset.errorField === key) &&
        el.getAttribute('type') !== 'hidden' && !el.closest('[hidden]'),
    ) ?? null
  );
}
export function validateVehicleEdit(
  root: HTMLElement,
  data: unknown,
  pub: ReturnType<typeof publicDraftFromForm>,
  photoPaths: string[],
  blockedPublic = false,
): EditIssue[] {
  const issues: EditIssue[] = [];
  for (const field of root.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >(
    'form[data-edit-vehicle] input,form[data-edit-vehicle] select,form[data-edit-vehicle] textarea,form[data-edit-publication] input,form[data-edit-publication] select,form[data-edit-publication] textarea',
  )) {
    if (!field.willValidate || field.validity.valid) continue;
    const v = field.validity;
    const input = field as HTMLInputElement;
    const reason = v.valueMissing
      ? 'Preencha este campo.'
      : v.rangeUnderflow
        ? `O mínimo é ${input.min}.`
        : v.rangeOverflow
          ? `O máximo é ${input.max}.`
          : v.tooLong
            ? `Use até ${field.getAttribute('maxlength')} caracteres.`
            : v.stepMismatch
              ? 'Reveja as casas decimais ou o intervalo permitido.'
              : 'Reveja o valor e o formato deste campo.';
    issues.push({ key: field.name, message: `${labels[field.name] ?? 'Campo'}: ${reason}` });
  }
  const details = fields.safeParse(data);
  if (!details.success)
    issues.push(
      ...serverEditIssues({
        issues: details.error.issues.map((issue) => ({
          path: ['data', ...issue.path],
          message: issue.message,
        })),
      }),
    );
  const publicResult = publication.safeParse(pub);
  const salePrice = (data as { salePrice?: unknown }).salePrice;
  if (pub.published && salePrice != null && !(Number(salePrice) > 0))
    issues.push({
      key: 'salePrice',
      message: 'Preço de venda: indique um valor superior a zero para publicar.',
    });
  if (!publicResult.success)
    issues.push(
      ...serverEditIssues({
        issues: publicResult.error.issues.map((issue) => ({
          path: ['publication', ...issue.path],
          message: issue.message,
        })),
      }),
    );
  if (pub.published && !descriptionText(pub.description).trim())
    issues.push({
      key: 'publicDescription',
      message: 'Descrição pública: escreva uma descrição antes de publicar.',
    });
  if (
    pub.published &&
    (blockedPublic ||
      !['AVAILABLE', 'RESERVED'].includes(String((data as { status?: unknown }).status)))
  )
    issues.push({
      key: 'published',
      message:
        'Publicação: esta viatura não está disponível para anúncio. Retire a opção de publicar ou regularize o estado da viatura.',
    });
  if (photoPaths.length > 20)
    issues.push({
      key: 'photos',
      message: 'Fotografias: mantenha até 20 fotografias antes de guardar.',
    });
  return issues.filter(
    (issue, index) => issues.findIndex((other) => other.key === issue.key) === index,
  );
}
let nextId = 0;
export function clearEditIssueMarks(root: HTMLElement, keys?: string[]) {
  for (const field of root.querySelectorAll<HTMLElement>('[data-edit-error]')) {
    if (keys && !keys.includes(field.dataset.editIssueKey ?? '')) continue;
    const id = field.dataset.editError!;
    document.getElementById(id)?.remove();
    const desc = (field.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter((value) => value && value !== id);
    if (desc.length) field.setAttribute('aria-describedby', desc.join(' '));
    else field.removeAttribute('aria-describedby');
    if (field.dataset.editPreviousInvalid)
      field.setAttribute('aria-invalid', field.dataset.editPreviousInvalid);
    else field.removeAttribute('aria-invalid');
    delete field.dataset.editError;
    delete field.dataset.editIssueKey;
    delete field.dataset.editPreviousInvalid;
  }
}
export async function focusEditIssue(root: HTMLElement, issue: EditIssue) {
  const field = editIssueTarget(root, issue);
  if (!field) return;
  const closed = field.closest<HTMLElement>('[data-website-panel][inert]');
  try {
    if (closed) {
      closed.dataset.feedbackOpen = '';
      expandForFeedback(root.ownerDocument.getElementById(closed.getAttribute('aria-labelledby') ?? ''));
      await tick();
    }
    if (!field.isConnected || field.closest('[inert]')) return;
    for (let parent = field.parentElement; parent; parent = parent.parentElement)
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    if (!field.hasAttribute('tabindex') && !field.matches('button,input,select,textarea,a[href],[contenteditable="true"]'))
      field.tabIndex = -1;
    const motion = disclosureMotion(400);
    const gallery = issue.photoPath ? field.closest('.photo-grid-scroll') : null;
    if (gallery && gallery !== field) {
      const bounds = gallery.getBoundingClientRect();
      const photo = field.getBoundingClientRect();
      if (photo.left < bounds.left || photo.right > bounds.right || photo.top < bounds.top || photo.bottom > bounds.bottom)
        gallery.scrollBy({
          left: photo.left - bounds.left - (bounds.width - photo.width) / 2,
          top: photo.top - bounds.top - (bounds.height - photo.height) / 2,
          behavior: motion.duration ? 'smooth' : 'instant',
        });
    }
    await revealFeedback(field);
  } finally {
    if (closed) delete closed.dataset.feedbackOpen;
  }
}
export function markEditIssues(root: HTMLElement, issues: EditIssue[], focus = true) {
  clearEditIssueMarks(root);
  for (const issue of issues) {
    const field = editIssueTarget(root, issue);
    if (!field) continue;
    const error = document.createElement('span');
    error.id = `vehicle-edit-error-${++nextId}`;
    error.className = 'crm-field-error';
    if (field.dataset.inlineError === 'off') error.classList.add('sr-only');
    error.textContent = issue.message;
    field.dataset.editError = error.id;
    field.dataset.editIssueKey = issue.key;
    field.dataset.editPreviousInvalid = field.getAttribute('aria-invalid') ?? '';
    if (field.matches('input,select,textarea,[role="checkbox"],[contenteditable="true"]'))
      field.setAttribute('aria-invalid', 'true');
    field.setAttribute(
      'aria-describedby',
      [field.getAttribute('aria-describedby'), error.id].filter(Boolean).join(' '),
    );
    const container = field.querySelector('.photo-footer') ?? field.closest('.description-editor') ?? field.closest('label') ?? field.parentElement;
    container?.append(error);
  }
  if (focus && issues[0]) void focusEditIssue(root, issues[0]);
}
