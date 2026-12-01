<script lang="ts">
  import { tick } from 'svelte';
  import { X } from 'lucide-svelte';
  import { NOTIFICATION_DURATION } from '$lib/notifications';
  import type { createContactForm } from '$lib/contactForm.svelte';
  import './notificationCard.css';
  let { submission }: { submission: ReturnType<typeof createContactForm> } = $props();
  let dismissed = $state(false);
  let submitButton: HTMLButtonElement | null = null;
  const success = $derived(submission.state.phase === 'success');
  const title = $derived(success ? 'Pedido enviado.' : 'Erro no envio.');
  const message = $derived(
    success
      ? 'Obrigado pelo contacto.'
      : submission.state.kind === 'limited'
        ? 'Há vários pedidos recentes. Tente mais tarde.'
        : submission.state.kind === 'conflict'
          ? 'Não repita o pedido. Contacte-nos por telefone.'
          : submission.state.kind === 'unavailable'
            ? 'Não foi possível enviar o pedido. Tente novamente.'
            : submission.state.kind === 'validation'
              ? 'Reveja os dados e tente novamente.'
              : 'Não foi possível concluir o envio. Tente novamente.',
  );
  $effect(() => {
    submission.state.phase;
    submission.state.kind;
    submission.state.error;
    dismissed = false;
  });
  function close(event: MouseEvent) {
    if (event.detail === 0) submitButton?.focus({ preventScroll: true });
    dismissed = true;
  }
  function toast(node: HTMLElement) {
    let alive = true,
      timer: ReturnType<typeof setTimeout> | undefined;
    let remaining = NOTIFICATION_DURATION,
      deadline = 0;
    let departure: Animation | undefined;
    const pauses = new Set<string>();
    const dialog = node.closest('dialog');
    const originalParent = node.parentElement;
    submitButton = node.closest('form')?.querySelector<HTMLButtonElement>('[type="submit"]') ?? null;
    const start = () => {
      if (pauses.size || timer || departure) return;
      deadline = Date.now() + remaining;
      timer = setTimeout(() => {
        timer = undefined;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches || !node.animate) {
          dismissed = true;
          return;
        }
        node.inert = true;
        departure = node.animate(
          [{ opacity: 1 }, { opacity: 0, translate: '0 -6px' }],
          { duration: 280, easing: 'ease-in-out', fill: 'forwards' },
        );
        void departure.finished.then(() => {
          if (alive) dismissed = true;
        }).catch(() => {});
      }, remaining);
    };
    const pause = (reason: string) => {
      if (!pauses.size && timer) {
        remaining = Math.max(0, deadline - Date.now());
        clearTimeout(timer);
        timer = undefined;
      }
      pauses.add(reason);
    };
    const resume = (reason: string) => {
      pauses.delete(reason);
      start();
    };
    const otherToast = (event: Event) => {
      if ((event as CustomEvent).detail !== node) dismissed = true;
    };
    const closed = () => {
      dismissed = true;
    };
    const position = () => {
      const header = document.querySelector('.stand-header')?.getBoundingClientRect();
      node.style.setProperty(
        '--contact-toast-top',
        dialog?.open
          ? '12px'
          : `${Math.max(12, Math.min(window.innerHeight - 180, (header?.bottom ?? 0) + 12))}px`,
      );
      if (dialog?.open) {
        const notice = node.getBoundingClientRect();
        const close = dialog.querySelector('.dialog-close')?.getBoundingClientRect();
        if (
          close &&
          notice.left < close.right &&
          notice.right > close.left &&
          notice.top < close.bottom &&
          notice.bottom > close.top
        ) {
          node.style.setProperty('--contact-toast-top', `${close.bottom + 12}px`);
        }
      }
    };
    const entered = (event: PointerEvent) => { if (event.pointerType !== 'touch') pause('pointer'); };
    const left = (event: PointerEvent) => { if (event.pointerType !== 'touch') resume('pointer'); };
    const focused = () => pause('focus'),
      blurred = (event: FocusEvent) => {
        if (!node.contains(event.relatedTarget as Node | null)) resume('focus');
      };
    window.dispatchEvent(new CustomEvent('anm-contact-toast', { detail: node }));
    window.addEventListener('anm-contact-toast', otherToast);
    window.addEventListener('scroll', position, { passive: true });
    window.addEventListener('resize', position);
    dialog?.addEventListener('close', closed);
    node.addEventListener('pointerenter', entered);
    node.addEventListener('pointerleave', left);
    node.addEventListener('focusin', focused);
    node.addEventListener('focusout', blurred);
    position();
    void tick().then(() => {
      if (!alive) return;
      try {
        node.showPopover();
      } catch {
        // Older browsers still get an out-of-flow notice above the page or native dialog.
        node.removeAttribute('popover');
        (dialog?.open ? dialog : document.body).append(node);
      }
      position();
      start();
    });
    return {
      destroy() {
        alive = false;
        clearTimeout(timer);
        departure?.cancel();
        window.removeEventListener('anm-contact-toast', otherToast);
        window.removeEventListener('scroll', position);
        window.removeEventListener('resize', position);
        dialog?.removeEventListener('close', closed);
        node.removeEventListener('pointerenter', entered);
        node.removeEventListener('pointerleave', left);
        node.removeEventListener('focusin', focused);
        node.removeEventListener('focusout', blurred);
        try {
          node.hidePopover();
        } catch {
          /* Fallback or already closed. */
        }
        if (node.parentElement !== originalParent) node.remove();
      },
    };
  }
</script>

{#if !dismissed && (success || submission.state.phase === 'error' && submission.state.kind !== 'validation-local')}
  {#key submission.state.phase + submission.state.kind + submission.state.error}
    <aside class="contact-toast notice-palette public-notice-card" class:error={!success} popover="manual" use:toast data-contact-feedback role={success ? 'status' : 'alert'} aria-atomic="true">
      <p class="public-notice-message"><strong>{title}</strong>{' '}<span>{message}</span></p>
      <button type="button" class="public-notice-close" aria-label="Fechar aviso de envio" onclick={close}><X size={18} aria-hidden="true" /></button>
    </aside>
  {/key}
{/if}

<style>
  .contact-toast {
    --contact-accent: #28735a;
    --notice-border: color-mix(in srgb, var(--contact-accent) 33%, var(--notice-line));
    --notice-surface: color-mix(in srgb, var(--contact-accent) 10%, var(--notice-bg));
    --notice-glass-surface: color-mix(in srgb, var(--contact-accent) 10%, var(--notice-glass));
    position: fixed;
    inset: auto;
    top: max(var(--contact-toast-top, 100px), env(safe-area-inset-top));
    left: 50vw;
    transform: translateX(-50%);
    z-index: 100;
    width: min(848px, calc(100vw - 24px));
    max-height: min(200px, calc(100dvh - 32px));
    overflow: auto;
    box-sizing: border-box;
    margin: 0;
  }
  .contact-toast:popover-open {
    display: grid;
  }
  .contact-toast[popover]:not(:popover-open) {
    display: none;
  }
  .contact-toast.error { --contact-accent: #ad4351; }
  :global(html[data-theme='dark']) .contact-toast { --contact-accent: #92cdab; }
  :global(html[data-theme='dark']) .contact-toast.error { --contact-accent: #efa1ac; }
  :global(.public-contact-form .contact-field-shell) {
    position: relative;
  }
  :global(.public-contact-form .contact-field-error) {
    position: absolute;
    top: calc(100% + 1px);
    left: 0;
    right: 0;
    height: 14px;
    display: block;
    margin: 0;
    padding: 0;
    color: #ff626b;
    font-size: 11px;
    line-height: 14px;
    font-weight: 400;
    letter-spacing: 0;
    overflow-wrap: normal;
  }
  :global(html[data-theme='light'] .contact-dialog .contact-field-error) {
    color: #c70511;
  }
  :global(.public-contact-form .contact-field-error:empty) {
    visibility: hidden;
  }
  :global(.public-contact-form [aria-invalid='true']) {
    border-color: var(--red, #e30613) !important;
  }
  :global(.public-contact-form .contact-submit-spinner) {
    flex-shrink: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .contact-toast {
      animation: contact-arrive 190ms cubic-bezier(.2,.8,.2,1);
    }
    :global(.public-contact-form .contact-submit-spinner) {
      animation: contact-spin 1s linear infinite;
    }
    @keyframes contact-spin {
      to {
        transform: rotate(360deg);
      }
    }
    @keyframes contact-arrive {
      from {
        opacity: 0;
        translate: 0 5px;
      }
    }
  }
</style>
