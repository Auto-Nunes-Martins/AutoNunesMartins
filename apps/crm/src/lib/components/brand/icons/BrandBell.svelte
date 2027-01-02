<script lang="ts">
  interface Props {
    class?: string;
  }
  let { class: className = '' }: Props = $props();
</script>

<svg
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2.05"
  shape-rendering="geometricPrecision"
  stroke-linecap="round"
  stroke-linejoin="round"
  class={className}
  aria-hidden="true"
>
  <circle cx="12" cy="9.1" r="6.1" style="clip-path:inset(-20% -20% 50% -20%) fill-box" />
  <path
    d="M5.9 9.1C5.9 13.65 3.3 14.4 3.3 15.7a1.4 1.4 0 0 0 1.4 1.4h14.6a1.4 1.4 0 0 0 1.4-1.4c0-1.3-2.6-2.05-2.6-6.6M9.9 20.25a2.75 2.75 0 0 0 4.2 0"
  />
</svg>
