<!-- Place immediately after the native checkbox, in the same grid cell. -->
<svg width="18" height="18" viewBox="0 0 28 28" aria-hidden="true">
  <rect x="1" y="1" width="26" height="26" rx="5" stroke-width="2" />
  <path d="M7 14.5 12 19 21 9" pathLength="1" fill="none" stroke-width="3"
    stroke-linecap="round" stroke-linejoin="round" />
</svg>

<style>
  svg {
    grid-area: 1 / 1 / -1 / 2;
    pointer-events: none;
  }
  rect {
    stroke: var(--color-text-muted);
    fill: var(--color-bg-1);
  }
  :global(label:hover) > svg rect { stroke: var(--color-text); }
  :global(input[aria-invalid='true']) + svg rect { stroke: var(--color-danger); }
  :global(input:checked) + svg rect {
    stroke: var(--check-fill, var(--color-red));
    fill: var(--check-fill, var(--color-red));
  }
  path {
    stroke: var(--check-ink, white);
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    opacity: 0;
  }
  :global(input:checked) + svg path { stroke-dashoffset: 0; opacity: 1; }
  @media (forced-colors: active) {
    svg { display: none; }
  }
  @media (prefers-reduced-motion: no-preference) {
    svg { transition: scale 180ms var(--ease-brand); }
    :global(label:active) > svg { scale: .9; }
    rect { transition: fill 150ms, stroke 150ms; }
    path { transition: stroke-dashoffset 220ms var(--ease-brand), opacity 120ms; }
  }
</style>
