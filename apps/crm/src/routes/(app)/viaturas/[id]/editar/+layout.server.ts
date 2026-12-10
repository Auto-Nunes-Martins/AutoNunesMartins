import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ parent }) => {
  if ((await parent()).currentUser?.role !== 'ADMIN') error(403, 'Área reservada à administração.');
};
