import { facade2 } from '$lib/localPhotos';

// One source for the shopfront. Each section frames it independently.
export const cornerFacade = {
  ...facade2,
  name: 'Esquina',
  slug: 'esquina',
  width: 1024,
  height: 768,
} as const;
