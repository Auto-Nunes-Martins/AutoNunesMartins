import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ parent, route }) => {
  const { access, currentUser } = await parent();
  if (!access.editCatalog) error(403, 'Acesso indisponível para este perfil.');
  if (route.id?.startsWith('/(app)/site/reviews') && currentUser?.role !== 'ADMIN') error(403, 'Área reservada à administração.');
};
