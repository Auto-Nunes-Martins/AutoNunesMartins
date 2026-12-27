<script lang="ts">
  import { budget, euros } from './serviceTools';
  let { amount }: { amount: number } = $props();

  // The sale-price scale is in thousands. The dial mirrors the native range control.
  const span = budget.maximum - budget.minimum;
  const ticks = Array.from({ length: span / 1000 + 1 }, (_, i) => {
    const value = budget.minimum + i * 1000;
    const degrees = (252 * (value - budget.minimum)) / span - 126;
    const radians = (degrees * Math.PI) / 180;
    return {
      value,
      rotation: 'rotate(' + degrees + ')',
      major: value % 5000 === 0,
      x: (Math.sin(radians) * 144).toFixed(3),
      y: (-Math.cos(radians) * 144 + 1).toFixed(3),
    };
  });
  const direction = $derived((252 * (amount - budget.minimum)) / span - 126);
</script>

<svg
  xmlns="http://www.w3.org/2000/svg"
  class="dial"
  aria-hidden="true"
  focusable="false"
  viewBox="-234 -234 468 468"
>
  <defs>
    <linearGradient id="dial-bezel" x1=".1" y1=".1" x2=".8" y2="1">
      <stop stop-color="#f9fafb" /><stop offset=".08" stop-color="#a7a9ac" /><stop
        offset=".18"
        stop-color="#34373b"
      /><stop offset=".34" stop-color="#0b0c0e" /><stop offset=".56" stop-color="#b6babd" /><stop
        offset=".74"
        stop-color="#f0f1f2"
      /><stop offset=".83" stop-color="#a4a8ab" /><stop offset=".96" stop-color="#36393c" /><stop
        offset="1"
        stop-color="#17181a"
      />
    </linearGradient>
    <linearGradient id="dial-edge" x1=".92" y1=".79" x2=".05" y2=".15">
      <stop stop-color="#414449" /><stop offset=".25" stop-color="#b1b1b0" /><stop
        offset=".51"
        stop-color="#16191d"
      /><stop offset=".61" stop-color="#090a0d" /><stop offset=".95" stop-color="#747474" /><stop
        offset="1"
        stop-color="#d1d1cf"
      />
    </linearGradient>
    <radialGradient id="dial-face" cx=".35" cy=".2" r=".75">
      <stop stop-color="#393b40" /><stop offset=".55" stop-color="#15171b" /><stop
        offset="1"
        stop-color="#0c0d0f"
      />
    </radialGradient>
    <radialGradient id="dial-shade">
      <stop offset=".77" stop-color="#000" stop-opacity="0" />
      <stop offset=".96" stop-color="#000" stop-opacity=".48" />
      <stop offset="1" stop-color="#000" stop-opacity=".98" />
    </radialGradient>
    <linearGradient id="dial-pin" x1="0" x2="1" y1="0" y2="0">
      <stop stop-color="#fc686e" /><stop offset=".43" stop-color="#ff3944" /><stop
        offset=".5"
        stop-color="#ffccd0"
      />
      <stop offset=".54" stop-color="#fd1321" /><stop offset="1" stop-color="#9f0007" />
    </linearGradient>
  </defs>
  <circle r="228" fill="#141619" />
  <circle r="226" fill="url(#dial-bezel)" />
  <circle r="222" fill="url(#dial-edge)" />
  <circle r="211.5" fill="#101214" stroke="url(#dial-bezel)" stroke-width="2" />
  <circle r="203" fill="url(#dial-face)" stroke="url(#dial-bezel)" stroke-width="1.3" />
  <circle r="202" fill="url(#dial-shade)" />
  <circle r="186" fill="none" stroke="#fff" opacity=".24" stroke-width=".8" />
  <path
    d="M-157.76 114.62 A195 195 0 1 1 157.76 114.62"
    fill="none"
    stroke-width="3"
    stroke="#414144"
  />
  <path
    class="arc"
    d="M-157.76 114.62 A195 195 0 1 1 157.76 114.62"
    fill="none"
    stroke-width="3"
    stroke="#f11929"
    pathLength="100"
    stroke-dasharray="100 100"
    stroke-dashoffset={100 - ((amount - budget.minimum) * 100) / span}
  />
  {#each ticks as t}
    <path
      d={t.major ? 'M0 -187V-165' : 'M0 -184V-175'}
      stroke={t.major ? '#fcfcfc' : '#c6c6c6'}
      stroke-width={t.major ? 3.5 : 1.75}
      transform={t.rotation}
    />
    {#if t.major}
      <text
        x={t.x}
        y={t.y}
        text-anchor="middle"
        dominant-baseline="central"
        fill="#fff"
        font-weight="550"
        font-size="26">{t.value / 1000}</text
      >
    {/if}
  {/each}
  <text x="0" y="64" font-size="15" letter-spacing="2.4" text-anchor="middle" fill="#ddd"
    >MIL €</text
  >
  <g class="needle" style:transform={'rotate(' + direction + 'deg)'}>
    <circle r="126" fill="none" />
    <path d="M-4 36 -1 -118 1 -118 6 36Z" transform="translate(0 6)" opacity=".72" />
    <path d="M-6 34 -1.2 -119 1.2 -119 6 34Z" fill="url(#dial-pin)" />
  </g>
  <circle r="26" fill="#060709" cy="3" />
  <circle r="24" fill="url(#dial-bezel)" />
  <circle r="21" fill="url(#dial-edge)" stroke="#15171b" stroke-width="1.5" />
  <circle r="18" fill="url(#dial-face)" />
  <text
    class="amount"
    y="126"
    font-size="43"
    text-anchor="middle"
    font-weight="550"
    letter-spacing="-2"
    fill="#fff">{euros(amount)}</text
  >
  <text y="155" font-size="15" text-anchor="middle" letter-spacing="1.6" fill="#ccc"
    >PREÇO MÁXIMO</text
  >
</svg>

<style>
  .dial {
    display: block;
    width: 100%;
    overflow: visible;
    font-variant-numeric: tabular-nums;
  }
  .needle {
    transform-origin: center;
    transform-box: fill-box;
  }
  @media (prefers-reduced-motion: no-preference) {
    .needle {
      transition: transform 0.19s cubic-bezier(0.15, 0.55, 0.3, 1);
    }
    .arc {
      transition: stroke-dashoffset 0.19s cubic-bezier(0.15, 0.55, 0.3, 1);
    }
  }
</style>
