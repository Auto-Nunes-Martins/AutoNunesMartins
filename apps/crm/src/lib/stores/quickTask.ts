import { writable } from 'svelte/store';

// Shared by the persistent sidebar, mobile creation menu and quick task panel.
function createQuickTask() {
  const { subscribe, set, update } = writable<boolean>(false);
  return {
    subscribe,
    open: () => set(true),
    close: () => set(false),
    toggle: () => update((v) => !v),
  };
}

export const quickTask = createQuickTask();
