/** @returns {import('@sveltejs/kit').Handle} */
export const withClerkHandler =
  () =>
  ({ event, resolve }) => {
    const index = event.cookies.get('stand_profile') === '1' ? 1 : 0;
    const state = /** @type {typeof globalThis & {__standTokens:string[]}} */ (globalThis);
    Object.assign(event.locals, {
      auth: () => ({ userId: 'preview' + index, getToken: async () => state.__standTokens[index] }),
    });
    return resolve(event);
  };
export const buildClerkProps = () => ({});
