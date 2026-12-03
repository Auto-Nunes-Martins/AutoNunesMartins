import { z } from 'zod';
import { descriptionText } from '@anm/types/richDescription';
import {
  publicSpecificationsSchema,
  vehicleUpdateSchema,
  licensePlatePtSchema,
  galleryFramingSchema,
  mergeGalleryPhotoFraming,
} from '@anm/types';
import { lockVehicle, saleMutation } from './saleFinancials.js';
import {
  updateVehicleInTransaction,
  VehicleNotFound,
  VehicleStateConflict,
  type ActorContext,
} from './vehicleService.js';
import { applyWebPublication } from './webPublicationService.js';
import { isApprovedPhotoPath, SLUG_SUFFIX_LENGTHS } from '../domain/publicVehicle.js';
import { getBucketName, getSupabase } from '../data/storage.js';
import sharp from 'sharp';
import { MAX_OUTPUT_BYTES, MAX_UPLOAD_PIXELS } from './photoOptimization.js';
import { prisma } from '../../db.js';
import { preparePhotoDimensions } from './preparePhotoDimensions.js';
import {
  retainStagedPhotos,
  assertStagedPhotos,
  forgetAttachedPhotos,
  queuePhotoRemovals,
} from './photoLifecycleStore.js';

export const vehicleEditSchema = z
  .object({
    expectedUpdatedAt: z.string().datetime(),
    galleryFraming: galleryFramingSchema.optional(),
    data: vehicleUpdateSchema
      .omit({ id: true })
      .extend({
        licensePlate: z.preprocess(
          (value) => (typeof value === 'string' && !value.trim() ? null : value),
          licensePlatePtSchema.optional(),
        ),
      })
      .strict(),
    photos: z
      .array(z.string().max(160))
      .max(20)
      .refine((paths) => new Set(paths).size === paths.length),
    uploadedPhotos: z
      .array(z.string().max(160))
      .max(20)
      .refine((paths) => new Set(paths).size === paths.length)
      .default([]),
    publication: z
      .object({
        published: z.boolean().optional(),
        priceOnRequest: z.boolean().optional(),
        description: z.string().trim().max(6000),
        photoPaths: z.array(z.string().max(160)).max(20).optional().default([]), // Legacy input ignored; photos is the source of truth.
        transmission: z.enum(['MANUAL', 'AUTOMATIC']).nullable(),
        specifications: publicSpecificationsSchema,
      })
      .strict()
      .refine(
        (value) => !value.published || descriptionText(value.description).trim().length > 0,
        'Uma descrição pública é obrigatória.',
      )
      .optional(),
  })
  .strict();

/** Existing/new private uploads must already belong to this vehicle. No arbitrary path attachment. */
export async function saveVehicleEdit(
  id: string,
  input: z.infer<typeof vehicleEditSchema>,
  actor: ActorContext,
) {
  await retainStagedPhotos(id, input.uploadedPhotos);
  // Immutable staged objects have no vehicle/public association until the transaction commits.
  for (const path of input.uploadedPhotos) {
    if (!input.photos.includes(path) || !isApprovedPhotoPath(id, path))
      throw new VehicleStateConflict('Fotografia preparada inválida.', 409, 'photos');
    const { data, error } = await getSupabase().storage.from(getBucketName()).download(path);
    if (
      error ||
      !data ||
      data.size > MAX_OUTPUT_BYTES ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(data.type)
    )
      throw new VehicleStateConflict(
        'Uma fotografia preparada já não está disponível. Volte a selecionar o ficheiro.',
        409,
        'photos',
      );
    const meta = await sharp(Buffer.from(await data.arrayBuffer()), {
      limitInputPixels: MAX_UPLOAD_PIXELS,
      failOn: 'warning',
    }).metadata();
    if (
      !meta.width ||
      !meta.height ||
      (meta.pages ?? 1) !== 1 ||
      !['jpeg', 'png', 'webp'].includes(meta.format ?? '')
    )
      throw new VehicleStateConflict('Fotografia preparada inválida.', 409, 'photos');
  }
  await preparePhotoDimensions(prisma, id, input.photos);
  for (const suffixLength of SLUG_SUFFIX_LENGTHS) {
    try {
      return await saleMutation(
        async (tx) => {
          await lockVehicle(tx, id);
          const current = await tx.vehicle.findUnique({
            where: { id },
            select: {
              updatedAt: true,
              photos: true,
              webPublished: true,
              galleryFraming: true,
              status: true,
              soldDate: true,
              sale: { select: { id: true } },
            },
          });
          if (!current) throw new VehicleNotFound(id);
          if (current.updatedAt.toISOString() !== input.expectedUpdatedAt)
            throw new VehicleStateConflict(
              'A viatura foi alterada entretanto. O rascunho foi mantido; atualize a ficha e reveja as alterações antes de guardar.',
              409,
              'expectedUpdatedAt',
            );
          if (
            input.photos.some(
              (path) => !current.photos.includes(path) && !input.uploadedPhotos.includes(path),
            )
          )
            throw new VehicleStateConflict(
              'Uma fotografia já não pertence a esta viatura. Reveja as fotografias.',
              409,
              'photos',
            );
          await assertStagedPhotos(tx, id, input.uploadedPhotos);
          await updateVehicleInTransaction(tx, id, input.data, actor);
          if (
            input.galleryFraming &&
            Object.keys(input.galleryFraming).some((path) => !input.photos.includes(path))
          )
            throw new VehicleStateConflict(
              'Enquadramento de uma fotografia inválida.',
              409,
              'photos',
            );
          await tx.vehicle.update({
            where: { id },
            data: {
              ...(input.galleryFraming
                ? {
                    galleryFraming: Object.fromEntries(
                      input.photos.flatMap((path) => {
                        const existing = galleryFramingSchema.safeParse(current.galleryFraming)
                          .data?.[path];
                        const value = mergeGalleryPhotoFraming(
                          existing,
                          input.galleryFraming?.[path],
                        );
                        return value ? [[path, value]] : [];
                      }),
                    ),
                  }
                : {}),
              photos: { set: input.photos },
              publicPhotoPaths: {
                set: input.photos,
              },
            },
          });
          if (input.publication) {
            const publication = input.publication;
            if (publication.published !== undefined) {
              await applyWebPublication(
                tx,
                id,
                publication.published
                  ? { ...publication, photoPaths: input.photos, published: true }
                  : { published: false },
                actor.actorId,
                suffixLength,
              );
            } else if (
              !current.sale &&
              !current.soldDate &&
              current.status !== 'SOLD' &&
              current.status !== 'DELIVERED'
            ) {
              throw new VehicleStateConflict('Indique o estado da publicação.', 409, 'published');
            }
            if (!publication.published) {
              await tx.vehicle.update({
                where: { id },
                data: {
                  ...(publication.published === false
                    ? {
                        publicPriceOnRequest: publication.priceOnRequest,
                        publicDescription: publication.description,
                      }
                    : {}),
                  publicPhotoPaths: input.photos,
                  publicTransmission: publication.transmission,
                  publicSpecifications: publication.specifications,
                },
              });
            }
          }
          await tx.vehicle.update({
            where: { id },
            data: { updatedAt: new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1)) },
          });
          const removedPhotos = current.photos.filter((path) => !input.photos.includes(path));
          await forgetAttachedPhotos(tx, input.uploadedPhotos);
          await queuePhotoRemovals(tx, id, removedPhotos);
          return { removedPhotos };
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      const conflict = error as { code?: string; meta?: { target?: unknown } };
      if (conflict.code === 'P2034')
        throw new VehicleStateConflict(
          'A viatura ou a campanha foi alterada em simultâneo. Reveja os valores e volte a guardar.',
        );
      if (conflict.code === 'P2002' && JSON.stringify(conflict.meta?.target).includes('publicSlug'))
        continue;
      throw error;
    }
  }
  throw new VehicleStateConflict('Conflito ao criar o endereço público. Tente novamente.');
}
