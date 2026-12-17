import { invalidateAll } from '$app/navigation';
import type { SubmitFunction } from '@sveltejs/kit';
import { enhance as authenticatedForm } from '$lib/auth/enhance';

/** Refresh a completed save without resetting focus in a different section.
 * Keep the normal form action for redirects, failures and the active editor.
 */
export function enhance(form: HTMLFormElement, submit: SubmitFunction) {
  return authenticatedForm(form, async (input) => {
    const complete = await submit(input);
    if (!complete) return;
    return (outcome) =>
      complete({
        ...outcome,
        update: (options) =>
          outcome.result.type === 'success' && form.closest('[hidden], [inert]')
            ? invalidateAll()
            : outcome.update(options),
      });
  });
}
