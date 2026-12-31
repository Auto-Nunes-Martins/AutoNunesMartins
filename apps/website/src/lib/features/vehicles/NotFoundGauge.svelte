<svg viewBox="0 0 640 256" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="error-dial-metal" x1="0" x2="0.35" y1="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".85" />
      <stop offset=".55" stop-color="currentColor" stop-opacity=".5" />
      <stop offset="1" stop-color="currentColor" stop-opacity=".19" />
    </linearGradient>
    <path
      id="error-four"
      fill-rule="evenodd"
      d="M0 148 105 0h46v139h30v32h-30v49h-37v-49H0zm41-9h73V36z"
    />
  </defs>

  <g fill="url(#error-dial-metal)">
    <use href="#error-four" x="6" y="18" />
    <use href="#error-four" x="453" y="18" />
  </g>

  <g transform="translate(320 128)">
    <circle r="111" stroke="url(#error-dial-metal)" stroke-width="8" />
    <circle r="101" stroke="currentColor" stroke-opacity=".18" />
    <circle r="73" stroke="currentColor" stroke-opacity=".12" />
    <g stroke="currentColor">
      {#each Array(51) as _, i}
        <path
          transform="rotate({(i - 25) * 5.4})"
          d={i % 5 === 0 ? 'M0-94v16' : 'M0-94v7'}
          stroke-width={i % 5 === 0 ? 3 : 1.5}
          stroke-opacity={i % 5 === 0 ? 0.9 : 0.5}
          class:redline={i >= 40}
        />
      {/each}
    </g>
    <g class="accent">
      <path d="M109.63-17.36A111 111 0 0 1 78.49 78.49" stroke="currentColor" stroke-width="8" />
      <path d="M-21 7 72-48-15 17Z" fill="currentColor" />
    </g>
    <circle r="13" fill="var(--bg)" stroke="url(#error-dial-metal)" stroke-width="4" />
    <circle r="5" fill="currentColor" opacity=".8" />
  </g>
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    max-width: 430px;
    justify-self: center;
    overflow: visible;
    color: var(--text);
  }
  .redline {
    stroke: var(--red);
    stroke-opacity: 1;
  }
  .accent {
    color: var(--red);
    opacity: 0.95;
    filter: var(--site-line-glow);
  }
  @media (max-height: 620px) {
    svg {
      max-width: 39svh;
    }
  }
  @media (min-width: 801px) {
    svg {
      max-width: none;
    }
  }
</style>
