import type { ClientInit, HandleClientError } from '@sveltejs/kit';

// Vite reports a rejected dynamic import (including its stylesheet) before
// Kit invokes handleError. Never treat a server error as a missing asset.
const preloadFailures = new WeakSet<object>();

export const init: ClientInit = () => {
  if (!document.querySelector('[data-vehicle-document]')) return;
  window.addEventListener('vite:preloadError', (event) => {
    const { payload } = event as Event & { payload: unknown };
    if (payload && typeof payload === 'object') preloadFailures.add(payload);
  });
};

export const handleError: HandleClientError = ({ event, error, message, status }) => {
  console.error(error);
  if (
    status !== 500 ||
    event.route.id !== '/viaturas/[slug]' ||
    event.url.href !== location.href ||
    !error ||
    typeof error !== 'object' ||
    !preloadFailures.has(error)
  )
    return { message };

  // Keep the original node across Kit mounting the error boundary. This
  // marker disappears on a successful mount, before any client navigation.
  const vehicleDocument = document.querySelector<HTMLElement>('[data-vehicle-document]');
  if (!vehicleDocument || vehicleDocument.dataset.vehicleDocument !== event.params.slug)
    return { message };
  return { message, vehicleDocument };
};
