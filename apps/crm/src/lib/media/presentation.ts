import { getContext } from 'svelte';

/** Only render actual photos. Initials are provided by the caller when none is available. */
function portrait(_name?: string | null, imageUrl?: string | null): string | null {
  return imageUrl || null;
}

export type VehicleImage = {
  src: string | null;
  focus: string | null;
  cutout: string | null;
};

function vehicleImage(url?: string | null, focus?: string | null): VehicleImage {
  return { src: url || null, focus: focus || null, cutout: null };
}

const standard = { portrait, vehicleImage };
/** Optional artwork belongs to the current component tree, never to a process-wide registry. */
export function useMedia() {
  return getContext<typeof standard | undefined>('crm:media') ?? standard;
}
