import { buildClerkProps } from 'svelte-clerk/server';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, route }) => {
  if (route.id === '/privacidade') return {};

  return {
    ...buildClerkProps(locals.auth()),
  };
};
