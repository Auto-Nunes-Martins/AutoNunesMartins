import { toast } from 'svelte-sonner';
import type { ComponentType } from 'svelte';
import { crmPath } from '$lib/paths';
import VehicleSavedToast from './VehicleSavedToast.svelte';

export function vehicleSavedFeedback(value: {
  vehicleId: string;
  title: string;
  brand: string;
  model: string;
  year: number | string;
  detail: string;
  onlineUrl?: string;
  photo?: { url?: string; file?: File; preparedFile?: File };
}) {
  const localFile = value.photo?.preparedFile ?? value.photo?.file;
  const ownedUrl = !!localFile;
  const imageUrl = localFile ? URL.createObjectURL(localFile) : value.photo?.url;
  const id = toast.custom(VehicleSavedToast as unknown as ComponentType, {
    componentProps: {
      title: value.title,
      onclose: () => toast.dismiss(id),
      label: `${value.brand} ${value.model} · ${value.year}`,
      detail: value.detail,
      imageUrl,
      ownedUrl,
      crmUrl: crmPath(`/viaturas/${value.vehicleId}`),
      onlineUrl: value.onlineUrl,
    },
    duration: value.onlineUrl ? 10000 : 6500,
  });
  return id;
}
