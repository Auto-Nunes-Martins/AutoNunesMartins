import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { vehiclePrincipalPath } from '$lib/vehicles/vehiclePrincipal';
import { vehiclesApi } from '$lib/server/vehicles';
import { customersApi } from '$lib/server/customers';
import { ApiError, rethrowAuthError } from '$lib/server/api';

export const load: PageServerLoad = async (event) => {
  try {
    const customer = await customersApi.get(event, event.params.id, true);
    // One photograph, taken from this specific sale. If unavailable, keep
    // names and dates without borrowing a vehicle from a different enquiry.
    const active = customer.sales.filter((s) => !s.cancelledAt);
    const purchase =
      active
        .filter((s) => s.deliveryStatus !== 'DELIVERED')
        .sort(
          (a, b) =>
            (a.deliveryDate ?? '9999').localeCompare(b.deliveryDate ?? '9999') ||
            a.id.localeCompare(b.id),
        )[0] ?? active[0];
    const car = purchase?.vehicle;
    const cover = car ? vehiclePrincipalPath(car) : undefined;
    const picture =
      car && cover
        ? vehiclesApi
            .signedPhotos(event, car.id)
            .then(({ photos }) => photos.find((pic) => pic.path === cover) ?? null)
            .then((pic) =>
              pic
                ? { id: car.id, url: pic.variants?.find((v) => v.width >= 420)?.url ?? pic.url }
                : null,
            )
            .catch(() => null)
        : null;
    const sales = customer.sales.map(
      ({ id, saleDate, cancelledAt, salePrice, deliveryStatus, deliveryDate, vehicle }) => ({
        id,
        saleDate,
        cancelledAt,
        salePrice,
        deliveryStatus,
        deliveryDate,
        vehicle: {
          id: vehicle.id,
          brand: vehicle.brand,
          model: vehicle.model,
          year: vehicle.year,
          vin: vehicle.vin,
          licensePlate: vehicle.licensePlate,
        },
      }),
    );
    return { customer: { ...customer, sales }, picture };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw error(404, 'Cliente não encontrado');
    }
    rethrowAuthError(err);
    throw err;
  }
};
