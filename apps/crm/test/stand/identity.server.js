/** @returns {import('@sveltejs/kit').Handle} */
export const withClerkHandler =
  () =>
  ({ event, resolve }) => {
    // The first local preview used a single cookie on this host.
    const key = import.meta.env.VITE_STAND_PROFILE_KEY || 'stand_profile';
    const index = event.cookies.get(key) === '1' ? 1 : 0;
    const state = /** @type {typeof globalThis & {__standTokens:string[]}} */ (globalThis);
    Object.assign(event.locals, {
      accountNotice:
        'Esta demonstração usa contas locais. A criação e a eliminação de contas e o envio de convites estão indisponíveis.',
      auth: () => ({ userId: 'preview' + index, getToken: async () => state.__standTokens[index] }),
    });
    return resolve(event);
  };
export const buildClerkProps = () => ({});
