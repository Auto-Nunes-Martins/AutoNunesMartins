import { toast } from 'svelte-sonner';
const profileKey = import.meta.env.VITE_STAND_PROFILE_KEY || 'stand_profile';

if (typeof document !== 'undefined') {
  // Still allow the loopback website stub, attachment downloads and previews.
  for (const type of ['click', 'auxclick']) {
    document.addEventListener(
      type,
      (event) => {
        if (!(event.target instanceof Element)) return;
        const link = event.target.closest('a[href]');
        if (!(link instanceof HTMLAnchorElement)) return;
        const url = new URL(link.href, location.href);
        if (url.origin === location.origin && ['http:', 'blob:'].includes(url.protocol)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        toast.info('Demonstração local. Não foi iniciado nenhum contacto externo.', {
          duration: 2100,
          classes: { toast: 'brief-notice' },
        });
      },
      true,
    );
  }
}
export {
  default as ClerkProvider,
  default as ClerkLoading,
  default as SignIn,
} from './Pass.svelte';
export { default as SignOutButton } from './SignOut.svelte';
export const useClerkContext = () => {
  const index =
    typeof document !== 'undefined' && document.cookie.split('; ').includes(profileKey + '=1')
      ? 1
      : 0;
  return {
    isLoaded: true,
    user: {
      id: 'preview' + index,
      fullName: index ? 'Duarte Ramos' : 'Laura Matos',
      firstName: index ? 'Duarte' : 'Laura',
      lastName: index ? 'Ramos' : 'Matos',
      emailAddresses: [],
      externalAccounts: [],
      getSessions: async () => [],
    },
    session: { id: 'local' + index, getToken: async () => 'preview' },
  };
};
