import { afterNavigate } from '$app/navigation';
import { returnStep } from '$lib/lists/navigationContext';
import { crmPath, crmRoute } from '$lib/paths';

// The shell keeps scroll and focus in memory. Use the same safe destination
// for the form buttons. No contact data or credentials in a return parameter.
export function taskReturn() {
  let back = $state(crmPath('/tarefas'));
  afterNavigate(({ from, to }) => {
    if (!from || !to || from.url.pathname === to.url.pathname) return;
    const source = returnStep(crmRoute(from.url.pathname), from.url.search + from.url.hash, 0);
    back = crmPath(source?.href ?? '/tarefas');
  });
  return () => back;
}
