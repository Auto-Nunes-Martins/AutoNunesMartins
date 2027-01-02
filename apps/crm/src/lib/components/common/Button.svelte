<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    variant?: 'primary' | 'outline' | 'ghost' | 'danger';
    size?: 'sm' | 'md' | 'lg';
    type?: 'button' | 'submit';
    form?: string;
    href?: string;
    reload?: boolean;
    disabled?: boolean;
    loading?: boolean;
    hasPopup?: 'dialog';
    /** Opt out for outline buttons with a bespoke or semantic surface. */
    neutralFeedback?: boolean;
    onclick?: (e: MouseEvent) => void;
    children?: Snippet;
    class?: string;
  }

  let {
    variant = 'primary',
    size = 'md',
    type = 'button',
    form,
    href,
    reload = false,
    disabled,
    loading,
    hasPopup,
    neutralFeedback = true,
    onclick,
    children,
    class: className = '',
  }: Props = $props();

  const variantClass = {
    primary: 'font-sans font-semibold',
    outline:
      'border border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[var(--color-text)] font-sans font-medium',
    ghost: 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] font-sans font-medium',
    danger:
      'bg-transparent border border-[color-mix(in_srgb,var(--color-danger)_45%,transparent)] text-[var(--color-danger)] hover:bg-[color-mix(in_srgb,var(--color-danger)_12%,transparent)] font-sans font-semibold',
  };

  const sizeClass = {
    sm: 'h-9 px-3 text-[12px]',
    md: 'h-[44px] px-[18px] text-[13px]',
    lg: 'h-12 px-5 text-[14px]',
  };

  const baseClass =
    'inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed';
</script>

{#if href}
  <a
    {href}
    data-primary={variant === 'primary' ? '' : undefined}
    data-destructive={variant === 'danger' ? '' : undefined}
    data-sveltekit-reload={reload || undefined}
    aria-disabled={disabled || loading ? 'true' : undefined}
    tabindex={disabled || loading ? -1 : undefined}
    onclick={(event) => {
      if (disabled || loading) event.preventDefault();
      else onclick?.(event);
    }}
    class="crm-action {baseClass} {variantClass[variant]} {sizeClass[size]} {className}"
    class:crm-secondary={variant === 'outline' && neutralFeedback}
    style="border-radius: var(--action-radius, 32px);"
  >
    {@render children?.()}
  </a>
{:else}
  <button
    data-primary={variant === 'primary' ? '' : undefined}
    data-destructive={variant === 'danger' ? '' : undefined}
    aria-haspopup={hasPopup}
    {type}
    {form}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    onclick={(e) => onclick?.(e)}
    class="crm-action {baseClass} {variantClass[variant]} {sizeClass[size]} {className}"
    class:crm-secondary={variant === 'outline' && neutralFeedback}
    style="border-radius: var(--action-radius, 32px);"
  >
    {#if loading}
      <span
        class="inline-block h-3 w-3 rounded-full border-2 border-current border-r-transparent animate-spin"
      ></span>
    {/if}
    {@render children?.()}
  </button>
{/if}

<style>
  .crm-action {
    white-space: nowrap;
    font-weight: 645;
    letter-spacing: 0;
    transition-property:
      color, background-color, border-color, outline-color, fill, stroke, box-shadow;
  }
  @media (pointer: coarse) {
    .crm-action {
      min-height: 44px;
    }
  }
  a[aria-disabled='true'] {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .crm-action[data-primary] {
    background-color: var(--action);
    color: var(--action-ink);
  }
  @media (hover: hover) {
    .crm-action[data-primary]:not(:disabled, [aria-disabled='true']):hover {
      background-color: var(--action-hover);
    }
  }
  .crm-action[data-primary]:global([data-crm-press]):not(:disabled, [aria-disabled='true']) {
    background-color: var(--action-pressed);
  }
  .crm-action[data-primary]:is(:disabled, [aria-disabled='true']):not([aria-busy='true']) {
    background-color: var(--color-bg-3);
    color: var(--color-text-muted);
    opacity: 1;
    cursor: not-allowed;
  }
  .crm-action[data-destructive] {
    --press-tint: transparent;
  }
  .crm-action[data-destructive]:global([data-crm-press]):not(:disabled, [aria-disabled='true']) {
    border-color: currentColor;
    outline: 1px solid currentColor;
    outline-offset: -2px;
  }
  .crm-action[aria-busy='true'] {
    opacity: 1;
    cursor: progress;
  }
  .crm-action:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  @media (max-width: 767px) {
    .crm-action {
      min-height: 44px;
    }
  }
</style>
