import { z } from 'zod';

export const facebookKinds = ['arrival', 'gallery'] as const;
export type FacebookKind = (typeof facebookKinds)[number];
export const facebookTitles = { arrival: 'Anúncio de chegada', gallery: 'Galeria da viatura' };
const caption = z.string().trim().min(1).max(6000).nullable();
export const facebookSelectionSchema = z
  .object({
    requestId: z.string().uuid(),
    pageId: z.string().regex(/^\d{1,30}$/),
    // Missing means deselected. Null keeps the caption in automatic mode until delivery.
    arrival: caption.optional(),
    gallery: caption.optional(),
    galleryPaths: z
      .array(z.string().min(1).max(160))
      .min(1)
      .max(20)
      .refine((paths) => new Set(paths).size === paths.length)
      .optional(),
  })
  .strict()
  .refine((value) => !value.galleryPaths || value.gallery !== undefined)
  .refine((value) => value.arrival !== undefined || value.gallery !== undefined);
export type FacebookSelection = z.infer<typeof facebookSelectionSchema>;
export type FacebookState =
  | 'waiting'
  | 'queued'
  | 'preparing'
  | 'sending'
  | 'published'
  | 'cancelled'
  | 'failed'
  | 'review';
export interface FacebookHistory {
  page: { id: string; name: string } | null;
  posts: {
    kind: FacebookKind | 'link';
    state: FacebookState;
    dueAt: string | null;
    publishedAt: string | null;
    remoteId: string | null;
    detail: string | null;
  }[];
}
export interface FacebookDetails {
  brand: string;
  model: string;
  year: number | string;
  mileage?: number | string | null;
  fuel?: string;
  version?: string;
  equipment?: string[];
}
const fuels: Record<string, string> = {
  GASOLINE: 'Gasolina',
  DIESEL: 'Gasóleo',
  HYBRID: 'Híbrido',
  PLUGIN_HYBRID: 'Híbrido plug-in',
  ELECTRIC: 'Elétrico',
  LPG: 'GPL',
};
export function facebookCaption(kind: FacebookKind, vehicle: FacebookDetails) {
  const title = [vehicle.brand, vehicle.model, vehicle.version].filter(Boolean).join(' ');
  if (kind === 'arrival')
    return `Acabou de chegar: ${title}. Fale connosco para conhecer esta viatura.`;
  const facts = [
    vehicle.year,
    vehicle.fuel && fuels[vehicle.fuel],
    vehicle.mileage != null && vehicle.mileage !== ''
      ? new Intl.NumberFormat('pt-PT').format(Number(vehicle.mileage)) + ' km'
      : '',
  ].filter(Boolean);
  const extras = vehicle.equipment?.filter(Boolean).slice(0, 12);
  return [
    title,
    facts.join(' · '),
    extras?.length && 'Equipamento: ' + extras.join(', '),
    'Percorra as fotografias e contacte-nos para marcar uma visita.',
  ]
    .filter(Boolean)
    .join('\n\n');
}
