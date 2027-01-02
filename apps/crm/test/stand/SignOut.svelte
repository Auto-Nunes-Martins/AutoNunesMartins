<script>
  import { toast } from 'svelte-sonner';
  let { children, class: buttonClass } = $props();
</script>

<button
  type="button"
  class={buttonClass}
  title="Terminar sessão"
  onclick={() => toast.info('Conta de demonstração. Muda de perspetiva na apresentação local.')}
>
  {@render children?.()}
</button>
