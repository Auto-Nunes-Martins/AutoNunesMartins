<script lang="ts">
  let { slide }: { slide: string } = $props();
  const id = $props.id();
  // Perspective fan. All the trajectories converge outside the photo's
  // centre so that the car, the price and the controls keep the strongest contrast.
  const path = (n: number) =>
    'M-60 ' +
    (380 + n * 4.8) +
    ' C325 ' +
    (412 + n * 2.7) +
    ' 400 ' +
    (285 + n * 1.1) +
    ' 595 ' +
    (205 + n / 3) +
    ' S770 188 1045 38';
</script>

<svg viewBox="0 0 1000 500" preserveAspectRatio="none" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id={id + '-speed'} x1="0%" x2="95%">
      <stop stop-color="var(--brand)" stop-opacity=".44" />
      <stop offset=".37" stop-color="var(--brand)" />
      <stop offset=".55" stop-color="var(--brand-bright)" />
      <stop offset=".76" stop-color="var(--brand-bright)" stop-opacity=".3" />
      <stop offset="1" stop-color="var(--brand-bright)" stop-opacity="0" />
    </linearGradient>
    <linearGradient id={id + '-warm'}>
      <stop stop-color="white" stop-opacity="0" />
      <stop offset=".4" stop-color="var(--brand)" />
      <stop offset=".54" stop-color="var(--night-text)" />
      <stop offset=".67" stop-color="white" stop-opacity="0" />
    </linearGradient>
  </defs>
  <g stroke={'url(#' + id + '-speed)'}>
    {#each Array(30) as _, n}
      <path
        d={path(n)}
        stroke-width={n === 9 ? 3 : n % 3 === 0 ? 1.5 : 0.6}
        opacity={n === 9 ? 0.68 : n % 3 === 0 ? 0.34 : 0.24}
      />
    {/each}
    <path d={path(10)} class="light" stroke-width="36" opacity=".23" />
  </g>
  {#key slide}
    <g stroke={'url(#' + id + '-warm)'}>
      {#each [4, 9, 13, 24] as n, i}
        <path
          class="spark"
          style:--n={i}
          pathLength="1"
          d={path(n)}
          stroke-width={i === 1 ? 2 : 1}
        />
      {/each}
    </g>
  {/key}
</svg>

<style>
  svg {
    position: absolute;
    inset: auto auto -9% -2%;
    height: 72%;
    width: 75%;
    mask-image: linear-gradient(to right, #000 38%, transparent 88%);
    overflow: visible;
    z-index: 0;
    pointer-events: none;
    translate: var(--shift-x) var(--shift-y);
  }
  .light {
    filter: blur(20px);
  }
  .spark {
    opacity: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    svg {
      transition: translate 1.18s var(--ease-brand);
    }
    .spark {
      animation: streak 1.7s calc(110ms * var(--n)) cubic-bezier(0.16, 0.47, 0.23, 1) both;
      stroke-dasharray: 0.38 0.82;
    }
    @keyframes streak {
      0% {
        opacity: 0;
        stroke-dashoffset: 0.38;
      }
      24% {
        opacity: 1;
      }
      78% {
        opacity: 0.6;
      }
      100% {
        opacity: 0;
        stroke-dashoffset: -1;
      }
    }
  }
  @media (prefers-reduced-motion: reduce) {
    svg {
      translate: 0 0;
    }
  }
  @container showroom (width<710px) {
    svg {
      inset: auto auto -18% -3%;
      height: 54%;
      width: 112%;
      opacity: 0.45;
    }
  }
</style>
