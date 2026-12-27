<script lang="ts">
  // One front elevation. The smaller car profiles reuse it via SVG <use>.
  let { large = false }: { large?: boolean } = $props();
</script>

<svg
  xmlns="http://www.w3.org/2000/svg"
  aria-hidden="true"
  focusable="false"
  viewBox="-112 -112 224 224"
  width={large ? '100%' : 224}
  height={large ? '100%' : 224}
  class:detail={large}
>
  <defs>
    <linearGradient id="anm-tyre" x1=".2" y1="0" x2=".8" y2="1">
      <stop stop-color="#292d30" />
      <stop offset=".21" stop-color="#14161a" />
      <stop offset=".66" stop-color="#050506" />
      <stop offset=".95" stop-color="#181a1c" />
      <stop offset="1" stop-color="#090909" />
    </linearGradient>
    <radialGradient id="anm-sidewall">
      <stop offset=".72" stop-color="#0d0e0e" />
      <stop offset=".79" stop-color="#050607" />
      <stop offset=".8" stop-color="#626263" />
      <stop offset=".81" stop-color="#0d0f11" />
      <stop offset=".91" stop-color="#1b1e20" />
      <stop offset=".972" stop-color="#151719" />
      <stop offset="1" stop-color="#010203" />
    </radialGradient>
    <linearGradient id="anm-metal" x1=".28" y1="0" x2=".72" y2="1">
      <stop stop-color="#ebedef" /><stop offset=".15" stop-color="#88898c" />
      <stop offset=".37" stop-color="#3d4044" /><stop offset=".52" stop-color="#b1b5b8" />
      <stop offset=".63" stop-color="#fafafa" /><stop offset=".8" stop-color="#76777a" /><stop
        offset="1"
        stop-color="#37383a"
      />
    </linearGradient>
    <linearGradient id="anm-cut" x1="0" y1="1" x2="1" y2="0">
      <stop stop-color="#57575a" /><stop offset=".41" stop-color="#8f9295" />
      <stop offset=".55" stop-color="#ebeeee" /><stop offset=".69" stop-color="#c1c3c4" />
      <stop offset=".86" stop-color="#fff" /><stop offset="1" stop-color="#9d9da2" />
    </linearGradient>
    <radialGradient id="anm-rotor">
      <stop stop-color="#2a2a2d" /><stop offset=".58" stop-color="#1d1e20" />
      <stop offset=".64" stop-color="#47474a" /><stop offset=".77" stop-color="#292a2b" />
      <stop offset=".94" stop-color="#48494c" /><stop offset="1" stop-color="#141619" />
    </radialGradient>
    <linearGradient id="anm-caliper" x1="0" y1="0" x2="1" y2="0">
      <stop stop-color="#600313" /><stop offset=".35" stop-color="#e1161c" />
      <stop offset=".85" stop-color="#9f0006" /><stop offset="1" stop-color="#500004" />
    </linearGradient>
    <g id="anm-machined-spoke">
      <path
        d="M-7 -16 L-12 -72 -17 -80 -4 -82 1 -40 5 -34 22 -79 27 -75 12 -23 10 -16 Z"
        stroke="#101214"
        stroke-width="1.4"
        fill="#222428"
      />
      <path
        d="M-3 -19 -9 -73 -12 -80 -6 -81 -3 -70 2 -38 Q4 -33 6 -37 L22 -77 25 -76 9 -26 5 -19Z"
        fill="url(#anm-cut)"
      />
      <path d="M-6 -79 1 -23 3 -20 9 -26 24 -76 21 -73 6 -35 Q4 -30 2 -35Z" fill="#131619" />
      <path d="M-6 -16 -12 -72 -9 -73 -3 -19Z" fill="#57585d" />
      <path
        d="M-10 -78 -3 -23 -1 -19 M7 -35 22.5 -75"
        stroke="#fff"
        stroke-opacity=".62"
        stroke-width=".65"
        fill="none"
      />
      <path d="M-16 -80 -5 -80 -5 -77 -13 -75Z" fill="#33363a" />
    </g>
    <g id="anm-rotor-holes">
      <circle cx="0" cy="-60" r="1.05" /><circle cx="2.8" cy="-53" r="1.05" /><circle
        cx="5.6"
        cy="-46"
        r="1.05"
      />
    </g>
    <g id="anm-tread">
      <path d="M-3 -105 -0.5 -110 H1 L-1 -105Z" fill="#050607" />
      <path d="M-3 -104.8 -0.5 -110" fill="none" stroke="#5d6065" stroke-width=".28" />
    </g>
  </defs>
  <circle r="110" fill="url(#anm-sidewall)" />
  <circle r="97" fill="none" stroke="url(#anm-tyre)" stroke-width="16" />
  <circle r="104" fill="none" stroke="#36383b" stroke-width=".6" />
  <circle r="90" fill="none" stroke="#060607" stroke-width="2" />
  <circle r="87" fill="#050607" stroke="#34363b" stroke-width="1.3" />
  {#if large}
    <circle r="94" fill="none" stroke="#333538" stroke-width=".4" />
    <circle r="99" fill="none" stroke="#050505" stroke-dasharray=".32 .74" stroke-width="8" />
    {#each Array(96) as _, i}
      <use href="#anm-tread" transform={'rotate(' + i * 3.75 + ')'} />
    {/each}
  {/if}
  <circle r="85" fill="url(#anm-metal)" />
  <circle r="82" fill="#17181a" stroke="#bdbebd" stroke-width=".5" />
  <circle r="78.5" fill="#030507" stroke="#414144" stroke-width="1" />
  <circle r="66.5" fill="url(#anm-rotor)" stroke="#626368" stroke-width=".8" />
  {#if large}
    {#each Array(14) as _, i}
      <circle r={42 + i * 1.6} stroke-width=".36" stroke="#ccc" opacity=".19" fill="none" />
    {/each}
    {#each Array(24) as _, i}
      <use href="#anm-rotor-holes" fill="#07090b" transform={'rotate(' + i * 15 + ')'} />
    {/each}
  {/if}
  <path
    d="M-64 -34 -47 -31 Q-39 -25 -44 -12 L-44 17 Q-39 36 -56 37 L-65 33 Q-75 0 -64 -34 Z"
    fill="url(#anm-caliper)"
    stroke="#1b0c0b"
  />
  <path
    d="M-63 -30 Q-71 2 -63 31 M-56 -27 -59 -22 -59 18 -55 24"
    fill="none"
    stroke="#ff454c"
    stroke-width="1.2"
  />
  <g class="alloy">
    <circle r="84" fill="none" />
    {#each Array(10) as _, i}
      <use href="#anm-machined-spoke" transform={'rotate(' + (i * 36 - 5) + ')'} />
    {/each}
    <circle r="22.2" fill="#17191d" stroke="url(#anm-metal)" stroke-width="2.3" />
    {#each Array(5) as _, i}
      <g transform={'rotate(' + i * 72 + ')'}>
        <circle cy="-16.5" r="3.2" fill="#030304" stroke="#74757a" stroke-width=".5" />
        <path d="M0 -19 2 -17.8 2 -15.5 0 -14.3 -2 -15.5 -2 -17.8Z" fill="url(#anm-metal)" />
      </g>
    {/each}
    <circle r="11.5" fill="#0b0c10" stroke="url(#anm-cut)" stroke-width="1.1" />
    <path
      d="M-9 1Q-7 -1 -5 -1L-2 -2.4 Q1 -4 5 -1.6L9 .75 4 .3 Q1 0 -1 -1L-4.8 -.5 Q-1 -2.2 1 -2.1Q2.7 -2 4.5 -.55L4 -.8 Q1 -3 -1.9 -1.7L-5.8 -.4Z"
      fill="#f3222f"
    />
    <path d="M-7.5 2 Q-4 .8 -.8 1.8 T7.3 2" fill="none" stroke="#fcfcfb" stroke-width=".82" />
  </g>
  <circle cx="0" cy="0" r="83" stroke="url(#anm-cut)" fill="none" stroke-width="1.1" />
</svg>

<style>
  .detail {
    display: block;
    view-timeline-name: --inspection;
  }
  .detail .alloy {
    transform-box: fill-box;
    transform-origin: 50% 50%;
  }
  @supports (animation-timeline: view()) {
    @media (prefers-reduced-motion: no-preference) {
      .detail .alloy {
        animation: rotate-alloy linear both;
        animation-timeline: --inspection;
        animation-range: entry 0% exit 100%;
      }
      @keyframes rotate-alloy {
        from {
          transform: rotate(-17deg);
        }
        to {
          transform: rotate(21deg);
        }
      }
    }
  }
</style>
