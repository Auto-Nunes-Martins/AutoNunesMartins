<script lang="ts">
  import type { IconComponent } from '$lib/types/ui';

  interface Props {
    icon?: IconComponent;
    label: string;
    value?: string;
    valueClass?: string;
  }

  let { icon: Icon, label, value, valueClass = '' }: Props = $props();
</script>

<div class="spec-row">
  {#if Icon}
    <span class="spec-icon"><Icon size={16} aria-hidden="true" /></span>
  {/if}
  <div class="spec-copy">
    <span class="crm-field-caption">{label}</span>
    {#if value}
      <span class="spec-value {valueClass}">{value}</span>
    {/if}
  </div>
</div>

<style>
  .spec-row {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: 9px;
  }
  .spec-icon {
    display: grid;
    flex: 0 0 30px;
    height: 30px;
    place-items: center;
    border-radius: var(--radius-btn);
    background: var(--color-bg-2);
    color: var(--color-text-muted);
  }
  .spec-copy {
    display: grid;
    min-width: 0;
    gap: 2px;
    overflow-wrap: anywhere;
  }
  .spec-value {
    color: var(--color-text);
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
  }
  .spec-value:global(.num-value) {
    font-weight: 650;
  }
</style>
