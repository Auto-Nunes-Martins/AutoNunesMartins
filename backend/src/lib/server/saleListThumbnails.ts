import { vehiclePrincipalPath } from '../../../../shared/vehiclePhotoPrincipal.mjs';
import { prisma } from '../../db.js';
import { signedThumbnails } from '../data/storage.js';
import type { ListSalesResult } from './saleService.js';

/** Enrich just the requested page, outside the cache for the financial list. */
export async function addSaleThumbnails(result: ListSalesResult) {
  if (result.items.length === 0) return result;

  const vehicles = await prisma.vehicle.findMany({
    where: { id: { in: [...new Set(result.items.map((row) => row.vehicle.id))] } },
    select: {
      id: true,
      photos: true,
      webPublished: true,
      status: true,
      soldDate: true,
      sale: { select: { id: true } },
    },
  });
  const pathsById = new Map(vehicles.map((vehicle) => [vehicle.id, vehiclePrincipalPath(vehicle)]));
  const paths = [...new Set(pathsById.values())].filter((path): path is string => Boolean(path));
  if (paths.length === 0) return result;

  const { thumbnails, originals } = await signedThumbnails(paths);
  return {
    ...result,
    items: result.items.map((row) => {
      const path = pathsById.get(row.vehicle.id);
      if (!path) return row;
      return {
        ...row,
        vehicle: {
          ...row.vehicle,
          thumbnailUrl: thumbnails.get(path) ?? null,
          thumbnailOriginalUrl: originals.get(path) ?? null,
        },
      };
    }),
  };
}
