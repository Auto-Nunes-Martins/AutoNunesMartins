<script lang="ts">
  import { onMount } from 'svelte';
  import { X } from 'lucide-svelte';

  let { ondismiss, disabled = false, label = 'Fechar' }: { ondismiss: () => void; disabled?: boolean; label?: string } = $props();
  let button: HTMLButtonElement;

  function dismiss() {
    if (!disabled) ondismiss();
  }

  onMount(() => {
    const dialog = button.closest('dialog');
    if (!dialog) return;

    let pressedOutside = false;
    function outside(event: MouseEvent) {
      if (!dialog || event.target !== dialog) return false;
      const bounds = dialog.getBoundingClientRect();
      return event.clientX < bounds.left || event.clientX >= bounds.right ||
        event.clientY < bounds.top || event.clientY >= bounds.bottom;
    }
    function pointerdown(event: PointerEvent) {
      pressedOutside = event.isPrimary && event.button === 0 && outside(event);
    }
    function click(event: MouseEvent) {
      const shouldDismiss = pressedOutside && outside(event);
      pressedOutside = false;
      if (shouldDismiss) dismiss();
    }

    const listeners = new AbortController();
    dialog.addEventListener('pointerdown', pointerdown, { signal: listeners.signal });
    dialog.addEventListener('pointercancel', () => { pressedOutside = false; }, { signal: listeners.signal });
    dialog.addEventListener('click', click, { signal: listeners.signal });
    return () => listeners.abort();
  });
</script>

<button type="button" bind:this={button} class="dialog-dismiss" aria-label={label} {disabled}
  onclick={dismiss}><X size={19} aria-hidden="true" /></button>

<style>
  .dialog-dismiss {
    position: absolute;
    inset: 8px 8px auto auto;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    min-height: 0;
    padding: 0;
    border: 0;
    border-radius: var(--radius-btn);
    background: transparent;
    color: var(--color-text-muted);
    box-shadow: none;
    cursor: pointer;
  }
  .dialog-dismiss :global(svg) { width: 19px; height: 19px; }
  @media (hover: hover) {
    .dialog-dismiss:enabled:hover { background: var(--color-bg-2); color: var(--color-text); box-shadow: none; }
  }
  .dialog-dismiss:disabled { opacity: .4; cursor: default; }
</style>
