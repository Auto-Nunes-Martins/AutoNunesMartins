<script lang="ts">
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
    submitButton = dialog?.querySelector<HTMLButtonElement>('[type="submit"]') ?? null;
    const shell = node.parentElement;
    const panel = dialog?.querySelector<HTMLElement>('.contact-panel');
    const keepPosition = () => {
      shell?.style.setProperty('--notice-offset', node.getBoundingClientRect().height / 2 + 'px');
      if (panel && submitButton && panel.scrollHeight - panel.clientHeight - panel.scrollTop <= node.offsetHeight + 24) {
        panel.scrollTop = panel.scrollHeight;
      }
    };
    keepPosition();
    const observer = new ResizeObserver(keepPosition);
    observer.observe(node);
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
          [{ opacity: 1 }, { opacity: 0 }],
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
    const entered = (event: PointerEvent) => { if (event.pointerType !== 'touch') pause('pointer'); };
    const left = (event: PointerEvent) => { if (event.pointerType !== 'touch') resume('pointer'); };
    const focused = () => pause('focus'),
      blurred = (event: FocusEvent) => {
        if (!node.contains(event.relatedTarget as Node | null)) resume('focus');
      };
    window.dispatchEvent(new CustomEvent('anm-contact-toast', { detail: node }));
    window.addEventListener('anm-contact-toast', otherToast);
    dialog?.addEventListener('close', closed);
    node.addEventListener('pointerenter', entered);
    node.addEventListener('pointerleave', left);
    node.addEventListener('focusin', focused);
    node.addEventListener('focusout', blurred);
    start();
    return {
      destroy() {
        alive = false;
        observer.disconnect();
        shell?.style.removeProperty('--notice-offset');
        clearTimeout(timer);
        departure?.cancel();
        window.removeEventListener('anm-contact-toast', otherToast);
        dialog?.removeEventListener('close', closed);
        node.removeEventListener('pointerenter', entered);
        node.removeEventListener('pointerleave', left);
        node.removeEventListener('focusin', focused);
        node.removeEventListener('focusout', blurred);
      },
    };
  }
</script>

{#if !dismissed && (success || submission.state.phase === 'error' && submission.state.kind !== 'validation-local')}
  {#key submission.state.phase + submission.state.kind + submission.state.error}
    <aside class="contact-toast notice-palette public-notice-card" class:error={!success} use:toast data-contact-feedback role={success ? 'status' : 'alert'} aria-atomic="true">
      <p class="public-notice-message"><strong>{title}</strong>{' '}<span>{message}</span></p>
      <button type="button" class="public-notice-close" aria-label="Fechar aviso de envio" onclick={close}><X size={18} aria-hidden="true" /></button>
    </aside>
  {/key}
{/if}

<style>
  .contact-toast {
    --notice-bg: #f9faf8;
    --notice-glass: #f9faf8f8;
    --contact-accent: #28735a;
    --notice-border: color-mix(in srgb, var(--contact-accent) 33%, var(--notice-line));
    --notice-surface: color-mix(in srgb, var(--contact-accent) 12%, var(--notice-bg));
    --notice-glass-surface: color-mix(in srgb, var(--contact-accent) 12%, var(--notice-glass));
    width: 100%;
    max-height: min(30dvh, 130px);
    overflow: auto;
    margin: 0;
    border-radius: 0;
    border-width: 1px 0 0;
    box-shadow: none;
    padding: 8px 10px 8px var(--field-pad);
    grid-template-columns: minmax(0, 1fr) 44px;
    gap: 8px;
  }
  .contact-toast .public-notice-message { font-size: 14px; line-height: 1.4; }
  .contact-toast .public-notice-close { width: 44px; margin: 0; align-self: center; }
  .contact-toast.error { --contact-accent: #ad4351; }
  :global(html[data-theme='dark']) .contact-toast { --notice-glass: #191a1cf8; --contact-accent: #92cdab; }
  :global(html[data-theme='dark']) .contact-toast.error { --contact-accent: #efa1ac; }
  :global(.public-contact-form .contact-field-shell) {
    position: relative;
  }
  :global(.public-contact-form .contact-field-error) {
    position: absolute;
    top: calc(100% + 3px);
    left: 0;
    right: 0;
    height: 15px;
    display: block;
    margin: 0;
    padding: 0;
    color: #ff949d;
    font-size: 12px;
    line-height: 15px;
    font-weight: 500;
    letter-spacing: var(--site-copy-track);
    overflow-wrap: normal;
  }
  :global(html[data-theme='light'] .contact-dialog .contact-field-error) {
    color: #a90014;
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
