import { specificationsFromForm } from '$lib/components/vehicle/vehicleEditDraft';

export function parseFormToVehicleCreate(formData: FormData) {
  const get = (k: string) => (formData.get(k) ?? '').toString();
  const getOptional = (k: string) => {
    const v = get(k);
    return v === '' ? undefined : v;
  };
  return {
    brand: get('brand'),
    model: get('model'),
    year: get('year'),
    fuel: get('fuel'),
    mileage: get('mileage'),
    vin: get('vin').toUpperCase(),
    // The license plate is optional: schema preprocessing maps "" to undefined
    // so we only need to forward the raw value as-is. Backend Zod handles
    // canonicalization to "XX-XX-XX".
    licensePlate: getOptional('licensePlate'),
    purchasePrice: get('purchasePrice'),
    salePrice: getOptional('salePrice'),
    status: get('status') || 'AVAILABLE',
    acquisitionDate: get('acquisitionDate'),
    description: getOptional('description'),
    ...(formData.has('specificationsPresent')
      ? {
          publicTransmission: get('publicTransmission') || null,
          publicSpecifications: specificationsFromForm(formData),
        }
      : {}),
    pendingDocFlags: {
      financing: formData.get('pendingDocFlags.financing') === 'true',
      imt: formData.get('pendingDocFlags.imt') === 'true',
      registration: formData.get('pendingDocFlags.registration') === 'true',
      docs: formData.get('pendingDocFlags.docs') === 'true',
    },
  };
}
