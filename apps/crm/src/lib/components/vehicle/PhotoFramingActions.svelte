<script lang="ts">
  import Button from '$lib/components/common/Button.svelte';
  let {
    label,
    note,
    disabled = false,
    onsave,
    oncancel,
  }: {
    label: string;
    note: string;
    disabled?: boolean;
    onsave: () => void | Promise<void>;
    oncancel?: () => void;
  } = $props();
</script>

<div class="framing-actions">
  <p>{note}</p>
  <div class="buttons">
    {#if oncancel}<Button type="button" variant="outline" {disabled} onclick={oncancel}
        >Cancelar</Button
      >{/if}
    <Button type="button" class="primary" {disabled} onclick={onsave}>{label}</Button>
  </div>
</div>

<style>
  .framing-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 14px 24px;
  }
  p {
    flex: 1 1 220px;
    margin: 0;
    color: var(--color-text-muted);
    font: 515 13px/1.5 var(--font-sans);
    line-height: 1.5;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  @media (max-width: 500px) {
    .buttons {
      width: 100%;
    }
    .buttons :global(button) {
      flex: 1 1 auto;
    }
  }
</style>
