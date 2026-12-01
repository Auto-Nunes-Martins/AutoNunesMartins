<script lang="ts">
  interface Props {
    text: string;
    accent?: string;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    variant?: 'page' | 'greeting';
  }

  let { text, accent, size = 'lg', variant = 'page' }: Props = $props();

  const sizes = {
    sm: 'text-[20px] md:text-[24px]',
    md: 'text-[26px] md:text-[32px]',
    lg: 'text-[28px] md:text-[38px]',
    xl: 'text-[36px] md:text-[56px]',
  };
  const typography = {
    page: 'font-extrabold leading-[1.08] tracking-[-0.02em] wrap-break-word',
    greeting: 'font-black italic uppercase leading-none tracking-[-0.025em]',
  };
</script>

<h1 class="font-display text-[var(--color-text)] {sizes[size]} {typography[variant]}">
  {text}{#if accent}
    <span class="text-[var(--color-red)]">{accent}</span>
  {/if}
</h1>
