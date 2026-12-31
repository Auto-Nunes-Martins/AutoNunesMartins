<script lang="ts">
  // A single, interruptible highlight follows the selected button, including across rows.
  let { value, filled = false }: { value: string | number | boolean; filled?: boolean } = $props();
  let rail: HTMLSpanElement;
  function align() {
    const active = rail.parentElement?.querySelector<HTMLElement>(
      ':scope > button[aria-pressed="true"]',
    );
    if (!active) return;
    rail.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop + (filled ? 0 : active.offsetHeight - 1)}px)`;
    rail.style.width = active.offsetWidth + 'px';
    if (filled) rail.style.height = active.offsetHeight + 'px';
  }
  $effect(() => {
    const group = rail.parentElement!;
    const resize = new ResizeObserver(align);
    resize.observe(group);
    for (const button of group.querySelectorAll('button')) resize.observe(button);
    return () => resize.disconnect();
  });
  $effect(() => {
    if (value !== undefined) align();
  });
</script>

<span bind:this={rail} class:filled aria-hidden="true"></span>

<style>
  span {
    position: absolute;
    inset: 0 auto auto 0;
    height: 2px;
    pointer-events: none;
    background: var(--color-text);
  }
  .filled {
    background: color-mix(in srgb, var(--color-bg-3) 93%, var(--color-text));
    box-shadow: inset 0 0 0 1px var(--color-border);
    border-radius: var(--radius-btn);
  }
  @media (prefers-reduced-motion: no-preference) {
    span {
      transition:
        transform 420ms cubic-bezier(0.22, 0.75, 0.22, 1),
        width 380ms var(--ease-brand),
        height 380ms var(--ease-brand);
    }
  }
</style>
