import { redirect } from '@sveltejs/kit';
import { crmPath } from '$lib/paths';

export const load = () => redirect(308, crmPath('/definicoes/oportunidades'));
