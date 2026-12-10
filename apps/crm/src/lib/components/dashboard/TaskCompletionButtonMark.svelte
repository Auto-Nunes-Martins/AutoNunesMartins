<script lang="ts">
  let { pending, confirmed, size = 16 }: { pending: boolean; confirmed: boolean; size?: number } = $props();
</script>

<svg
  class:confirmed
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke-linecap="round"
  stroke-linejoin="round"
  stroke-width="2"
  aria-hidden="true"
>
  {#if pending}
    <circle
      class="waiting-arc"
      cx="12"
      cy="12"
      r="8"
      pathLength="1"
      stroke="currentColor"
      stroke-dasharray="0.67 0.33"
    />
  {:else}
    <path d="m4 12 5 5 11-11" pathLength="1" stroke="currentColor" />
  {/if}
</svg>

<style>
  path {
    transform-box: view-box;
    transform-origin: center;
    transform: scale(0.75);
  }
  .confirmed path {
    transform: scale(1);
  }
  .waiting-arc {
    transform-box: view-box;
    transform-origin: center;
    transform: rotate(-90deg);
  }
  @media (prefers-reduced-motion: no-preference) {
    .waiting-arc {
      animation: waiting-turn 760ms linear infinite;
    }
    .confirmed path {
      stroke-dasharray: 1;
      animation: draw-task-check 440ms ease-out both;
    }
  }
  @keyframes waiting-turn {
    to {
      transform: rotate(270deg);
    }
  }
  @keyframes draw-task-check {
    0% {
      stroke-dashoffset: 0.98;
      transform: scale(0.72);
    }
    36% {
      stroke-dashoffset: 0.69;
      transform: scale(0.84);
    }
    100% {
      stroke-dashoffset: 0;
      transform: scale(1);
    }
  }
</style>
