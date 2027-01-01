import { toast } from 'svelte-sonner';
if (typeof document !== 'undefined')
  document.addEventListener(
    'click',
    (event) => {
      if (
        event.target instanceof Element &&
        event.target.closest('a[href^="tel:"],a[href^="mailto:"],a[href^="sms:"],a[href^="https:"]')
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        toast.info('Demonstração local. Não foi iniciado nenhum contacto externo.');
      }
    },
    true,
  );
export {
  default as ClerkProvider,
  default as ClerkLoading,
  default as SignOutButton,
  default as SignIn,
} from './Pass.svelte';
export const useClerkContext = () => {
  const index =
    typeof document !== 'undefined' && document.cookie.includes('stand_profile=1') ? 1 : 0;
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
