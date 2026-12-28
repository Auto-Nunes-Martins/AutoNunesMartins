<script lang="ts">
  import type { Phone } from 'lucide-svelte';
  let { icon: Icon }: { icon: typeof Phone } = $props();
</script>

<span class="symbol" aria-hidden="true">
  <Icon size={19} />
</span>

<style>
  .symbol {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    color: #fff;
    border: 1px solid #ffffff54;
  }
  :global([data-theme='light']) .symbol {
    color: var(--text);
    border-color: var(--line);
  }
  @media (max-width: 1080px) {
    .symbol {
      width: 38px;
      height: 38px;
    }
  }
</style>
