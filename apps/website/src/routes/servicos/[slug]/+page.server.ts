import { error } from '@sveltejs/kit';
import { services } from '$lib/features/services/services';
import { guides } from '$lib/features/services/guides';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
  const service = services.find((item) => item.slug === params.slug);
  if (!service) error(404, 'Serviço não encontrado');
  return { service, guide: guides[service.slug] };
};
