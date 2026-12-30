import { facade1 } from './localPhotos';
import { publicPhoto, type PublicVehicle } from './publicVehicles';

// Use the very same asset as the first photo on Quem somos, without a separate crop.
export const standSocialImage = {
  image: facade1.src,
  imageAlt: 'Fachada da Auto Nunes Martins com toldos vermelhos e viaturas em exposição no exterior',
  imageType: 'image/webp',
  imageWidth: 1024,
  imageHeight: 768,
  brandImage: false,
};

export const homepageDescription =
  'Descubra os carros usados da Auto Nunes Martins em Castelo Branco. Compare viaturas e consulte as moradas e os horários dos nossos dois stands.';
export function vehicleSocialImage(vehicle: PublicVehicle) {
  if (!vehicle.photos.length) return {};
  const version = vehicle.socialPhotoVersion;
  return {
    image: version
      ? `/viaturas/${vehicle.slug}/social-image?v=${version}`
      : publicPhoto(vehicle, 0),
    imageAlt: `${vehicle.brand} ${vehicle.model} (${vehicle.year}) — fotografia principal`,
    brandImage: false,
    // Old API deployments continue to serve their original, unknown-size photo.
    ...(version ? { imageType: 'image/jpeg', imageWidth: 1260, imageHeight: 900 } : {}),
  };
}
