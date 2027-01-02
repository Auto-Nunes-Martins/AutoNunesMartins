<script lang="ts">
  import BrandSun from '$lib/components/brand/icons/BrandSun.svelte';
  import BrandMoon from '$lib/components/brand/icons/BrandMoon.svelte';
  import { theme } from '$lib/stores/theme';

  interface Props {
    size?: number;
    round?: boolean;
  }

  let { size = 38, round = false }: Props = $props();
</script>

<button
  type="button"
  class:crm-round-icon={round}
  onclick={() => theme.toggle()}
  class="inline-flex items-center justify-center border border-[var(--color-border)] bg-transparent text-[var(--color-text)] hover:text-[var(--color-text)] hover:border-[var(--color-border-strong)] transition-colors"
  style="box-sizing: border-box; flex-shrink: 0; padding: 0; width: {size}px; height: {size}px; border-radius: {round
    ? '50%'
    : 'var(--radius-btn)'};"
  aria-label="Alternar tema"
  aria-pressed={$theme === 'dark'}
  title={$theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
>
  {#if $theme === 'dark'}
    <BrandSun class="h-[22px] w-[22px]" />
  {:else}
    <BrandMoon class="h-[22px] w-[22px]" />
  {/if}
</button>
