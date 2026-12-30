import {
  fuelLabels,
  vehicleName,
  publicMileage,
  formatVehiclePrice,
  type PublicVehicle,
} from './publicVehicles';

/** Distinguish real stock using only facts already visible on its public detail page. */
export function vehicleSeo(vehicle: PublicVehicle) {
  const name = vehicleName(vehicle.brand, vehicle.model);
  const price = formatVehiclePrice(vehicle.price);
  const title = `${name} (${vehicle.year})${vehicle.price ? ` — ${price}` : ''} — Auto Nunes Martins`;
  const mileage = vehicle.mileage === null ? 'Quilometragem sob consulta' : publicMileage(vehicle.mileage);
  const facts = `${name} em Castelo Branco. ${price} · ${vehicle.year} · ${mileage} · ${fuelLabels[vehicle.fuel]}.`;
  const action = vehicle.availability === 'RESERVED'
    ? 'Reservada. Contacte-nos para conhecer outras opções.'
    : vehicle.photos.length
      ? 'Veja as fotografias e contacte-nos para marcar uma visita.'
      : 'Contacte-nos para marcar uma visita.';
  return { title, description: `${facts} ${action}` };
}
