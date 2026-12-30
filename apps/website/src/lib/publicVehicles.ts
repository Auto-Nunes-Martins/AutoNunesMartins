import { catalogPlaceholder } from '$lib/localAssets';
import { z } from 'zod';
import { publicSpecificationsSchema, galleryPhotoFramingSchema } from '@anm/types';

export const fuelLabels = {
  GASOLINE: 'Gasolina',
  DIESEL: 'Diesel',
  HYBRID: 'Híbrido',
  PLUGIN_HYBRID: 'Híbrido Plug-in',
  ELECTRIC: 'Elétrico',
  LPG: 'GPL',
} as const;
export const transmissionLabels = { MANUAL: 'Manual', AUTOMATIC: 'Automática' } as const;
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{12,64}$/;
const money = z.string().regex(/^\d{1,10}\.\d{2}$/);
// Parse into a fresh allowlisted object. Unknown/internal fields never reach page data.
export const publicVehicleSchema = z
  .object({
    slug: z.string().max(180).regex(slugPattern),
    brand: z.string(),
    model: z.string(),
    year: z.number().int(),
    fuel: z.enum(['GASOLINE', 'DIESEL', 'HYBRID', 'PLUGIN_HYBRID', 'ELECTRIC', 'LPG']),
    mileage: z.number().int().nonnegative().nullable(),
    price: money.refine((v) => Number(v) > 0).nullable(),
    priceValidUntil: z.string().datetime().optional(),
    promotion: z
      .object({
        referencePrice: money,
        startsAt: z.string().datetime(),
        endsAt: z.string().datetime(),
      })
      .optional(),
    currency: z.literal('EUR'),
    description: z.string().nullable(),
    transmission: z.enum(['MANUAL', 'AUTOMATIC']).nullable(),
    specifications: publicSpecificationsSchema.optional(),
    availability: z.enum(['AVAILABLE', 'RESERVED']),
    photos: z.array(z.string()).max(20),
    photoDimensions: z
      .array(
        z
          .object({
            version: z.string().regex(/^[a-f0-9]{64}$/),
            width: z.number().int().positive(),
            height: z.number().int().positive(),
          })
          .refine((v) => v.width * v.height <= 24_000_000)
          .nullable(),
      )
      .max(20)
      .optional()
      .catch(undefined),
    galleryFraming: z.array(galleryPhotoFramingSchema.nullable()).max(20).optional(),
    socialPhotoVersion: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional()
      .catch(undefined),
    // Optional during rolling deployment/backfill. Never trust a dimension for another version.
    coverPhotoDimensions: z
      .object({
        version: z.string().regex(/^[a-f0-9]{64}$/),
        width: z.number().int().positive(),
        height: z.number().int().positive(),
      })
      .refine((value) => value.width * value.height <= 24_000_000)
      .nullable()
      .optional()
      .catch(undefined),
  })
  .superRefine((v, ctx) => {
    if (
      v.promotion &&
      (v.availability !== 'AVAILABLE' ||
        !v.price ||
        Number(v.promotion.referencePrice) <= Number(v.price) ||
        Date.parse(v.promotion.endsAt) <= Date.parse(v.promotion.startsAt))
    ) {
      ctx.addIssue({ code: 'custom', path: ['promotion'], message: 'Invalid public promotion' });
    }
    if (
      v.photos.some((path, i) => {
        const base = `/api/public/vehicles/${v.slug}/photos/${i}`;
        return (
          path !== base &&
          !(path.startsWith(base + '?v=') && /^[a-f0-9]{64}$/.test(path.slice(base.length + 3)))
        );
      })
    ) {
      ctx.addIssue({ code: 'custom', path: ['photos'], message: 'Invalid public photo path' });
    }
  });
export type PublicVehicle = z.infer<typeof publicVehicleSchema>;
const facet = z.object({ value: z.string(), count: z.number().int().nonnegative() });
export const publicBrandFacetsSchema = z.array(facet);
const range = z.object({ min: z.number().nullable(), max: z.number().nullable() });
export const publicCatalogSchema = z.object({
  items: z.array(publicVehicleSchema).max(30),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1).max(1000),
  pageSize: z.number().int().min(1).max(30),
  totalPages: z.number().int().nonnegative(),
  facets: z.object({
    brands: publicBrandFacetsSchema.max(100),
    models: z.array(facet.extend({ brand: z.string() })).max(100),
    fuels: z.array(facet),
    transmissions: z.array(facet),
    year: range,
    mileage: range,
    price: z.object({ min: money.nullable(), max: money.nullable() }),
  }),
});
export type PublicCatalog = z.infer<typeof publicCatalogSchema>;
export type PublicStock = { catalog: PublicCatalog; status: 'ready' | 'unavailable' | 'invalid' };
export function emptyStock(status: PublicStock['status']): PublicStock {
  return {
    status,
    catalog: {
      items: [],
      total: 0,
      page: 1,
      pageSize: 9,
      totalPages: 0,
      facets: {
        brands: [],
        models: [],
        fuels: [],
        transmissions: [],
        year: { min: null, max: null },
        mileage: { min: null, max: null },
        price: { min: null, max: null },
      },
    },
  };
}
const mileageFormatter = new Intl.NumberFormat('pt-PT');
export const publicMileage = (value: number | null, suffix = ' km') =>
  value === null ? 'Sob consulta' : `${mileageFormatter.format(value)}${suffix}`;

export const promotionSaving = (referencePrice: string | number, price: string | number | null) => {
  if (price === null) return 0;
  const cents = Math.round(Number(referencePrice) * 100) - Math.round(Number(price) * 100);
  return Number.isFinite(cents) ? Math.max(0, cents) / 100 : 0;
};
const euroFormatters: Partial<Record<0 | 2, Intl.NumberFormat>> = {};
export function formatVehiclePrice(value: string | number | null) {
  if (value === null) return 'Preço sob consulta';
  const amount = Number(value);
  const digits = amount % 1 ? 2 : 0;
  const formatter = (euroFormatters[digits] ??= new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: digits,
    maximumFractionDigits: 2,
  }));
  return formatter.format(amount);
}
export const publicHref = (slug: string) => `/viaturas/${slug}`;
export function publicPhoto(
  vehicle: string | Pick<PublicVehicle, 'slug' | 'photos'>,
  index: number,
): string {
  if (typeof vehicle === 'string') return `${publicHref(vehicle)}/photos/${index}`;
  return (
    vehicle.photos[index]?.replace('/api/public/vehicles/', '/viaturas/') ??
    `${publicHref(vehicle.slug)}/photos/${index}`
  );
}
/** Identities from this visit's fresh, no-store public vehicle response. */
export function publicPhotoVersions(vehicle: Pick<PublicVehicle, 'photos'>): string[] | undefined {
  const versions = vehicle.photos.map((path) => path.match(/\?v=([a-f0-9]{64})$/)?.[1]);
  return versions.every((version): version is string => !!version) ? versions : undefined;
}
export function publicCard(vehicle: PublicVehicle) {
  return {
    id: vehicle.slug,
    brand: vehicle.brand,
    model: vehicle.model,
    version: vehicle.specifications?.version ?? '',
    year: vehicle.year,
    km: vehicle.mileage,
    fuel: fuelLabels[vehicle.fuel],
    price: vehicle.price === null ? null : Number(vehicle.price),
    ...(vehicle.promotion ? { promotion: vehicle.promotion } : {}),
    image: vehicle.photos.length ? publicPhoto(vehicle, 0) : catalogPlaceholder,
    category: vehicle.availability === 'RESERVED' ? 'Reservada' : '',
    href: publicHref(vehicle.slug),
    photoCount: vehicle.photos.length,
    photoDimensions:
      vehicle.coverPhotoDimensions?.version === vehicle.photos[0]?.match(/\?v=([a-f0-9]{64})$/)?.[1]
        ? vehicle.coverPhotoDimensions
        : undefined,
    cardFraming: vehicle.galleryFraming?.[0]?.card ?? undefined,
    approved: true as const,
  };
}
export type PublicCard = ReturnType<typeof publicCard>;

/** Catalogue facets and individual listings sometimes already include the make in the model. */
export function vehicleName(brand: string, model: string) {
  const make = brand.trim();
  const name = model.trim();
  const prefix = name.slice(0, make.length);
  if (prefix.toLowerCase() === make.toLowerCase() && /^(?:$|[\s-])/.test(name.slice(make.length)))
    return make + name.slice(make.length);
  return [make, name].filter(Boolean).join(' ');
}

function catalogMetadata(stock: PublicStock, label: string, hasModel: boolean) {
  const { items, page, total } = stock.catalog;
  const stand = ' — Auto Nunes Martins';
  if (stock.status === 'unavailable')
    return {
      title: 'Catálogo temporariamente indisponível' + stand,
      description: 'Não foi possível consultar as viaturas. Tente novamente mais tarde ou contacte a Auto Nunes Martins em Castelo Branco.',
    };
  if (stock.status === 'invalid')
    return {
      title: 'Verifique os filtros da pesquisa' + stand,
      description: 'Corrija os filtros ou limpe a pesquisa para consultar o catálogo de viaturas da Auto Nunes Martins em Castelo Branco.',
    };
  if (!total || !items.length)
    return {
      title: 'Pesquisa sem resultados' + stand,
      description: 'Não encontrámos viaturas para esta pesquisa. Ajuste os filtros ou contacte a Auto Nunes Martins em Castelo Branco para nos dizer o que procura.',
    };

  const subject = label || 'Carros';
  const title = `${subject} usados em Castelo Branco${page > 1 ? ` · Página ${page}` : ''}${stand}`;
  const intro = hasModel
    ? `Procura um ${label} usado em Castelo Branco?`
    : label
      ? `Conheça os ${label} usados em Castelo Branco.`
      : 'Encontre carros usados em Castelo Branco.';
  const facts = ['o ano'];
  if (items.some((item) => item.mileage !== null)) facts.push('a quilometragem');
  if (items.some((item) => item.price !== null)) facts.push('o preço');
  if (items.some((item) => item.photos.length)) facts.push('as fotografias');
  if (facts.length === 1) facts.push('o combustível');
  const details = new Intl.ListFormat('pt-PT').format(facts);
  const description = `${page > 1 ? `Página ${page}. ` : ''}${intro} Consulte ${details}. Contacte-nos para marcar uma visita.`;
  return { title, description };
}

export function hasCatalogSelection(params: URLSearchParams) {
  return ['q', 'preco_max', 'ano_min', 'combustivel', 'marca', 'modelo'].some((key) =>
    params.get(key)?.trim(),
  );
}

export function publicCatalogSeo(params: URLSearchParams, origin: string, stock: PublicStock) {
  const brand =
    stock.catalog.facets.brands.find(
      (v) => v.value.toLowerCase() === params.get('marca')?.toLowerCase(),
    )?.value ?? '';
  const model =
    stock.catalog.facets.models.find(
      (v) =>
        !!brand &&
        v.brand === brand &&
        v.value.toLowerCase() === params.get('modelo')?.toLowerCase(),
    )?.value ?? '';
  const label = vehicleName(brand, model);
  const filtered = hasCatalogSelection(params);
  const heading =
    stock.status === 'invalid' ? 'Reveja a pesquisa'
      : stock.status === 'unavailable' ? 'Catálogo de viaturas'
      : !stock.catalog.items.length ? (filtered ? 'Sem resultados' : 'Catálogo de viaturas')
      : label ? `A nossa seleção ${label}`
      : filtered ? 'A sua pesquisa' : 'Viaturas disponíveis';
  const canonical = new URL('/viaturas', origin);
  for (const key of [
    'q',
    'marca',
    'modelo',
    'preco_min',
    'preco_max',
    'ano_min',
    'ano_max',
    'km_min',
    'km_max',
    'combustivel',
    'transmissao',
    'ordem',
    'pagina',
  ]) {
    const value = params.get(key)?.trim();
    if (
      value &&
      !(key === 'pagina' && value === '1') &&
      !(key === 'ordem' && value === 'relevancia')
    )
      canonical.searchParams.set(key, value);
  }
  return {
    brand,
    model,
    label,
    heading,
    canonical: canonical.href,
    ...catalogMetadata(stock, label, !!model),
    contextual: label
      ? `Explore ${label} nesta seleção de viaturas publicadas. Compare os dados de cada ficha e confirme connosco o histórico e as condições antes de decidir.`
      : '',
    noindex:
      stock.status !== 'ready' ||
      !stock.catalog.items.length ||
      // Only the established catalogue/brand/model pages remain candidates for indexing.
      // Search, sort and arbitrary facet combinations are useful UI, not new landing pages.
      [...params].some(
        ([key, value]) =>
          !!value &&
          !['marca', 'modelo', 'pagina'].includes(key) &&
          !(key === 'ordem' && value === 'relevancia'),
      ) ||
      !!params.get('q') ||
      (!!params.get('marca') && !brand) ||
      (!!params.get('modelo') && !model),
  };
}
