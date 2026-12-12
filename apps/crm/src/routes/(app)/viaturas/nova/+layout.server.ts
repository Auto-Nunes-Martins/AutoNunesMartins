import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ parent }) => {
  if (!(await parent()).access.createVehicle) error(403, 'Acesso indisponível para este perfil.');
};
