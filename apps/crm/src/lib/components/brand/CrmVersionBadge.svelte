<script lang="ts">
  const version = 'V2';
</script>

<span class="crm-version-badge">
  <span class="sr-only">{'Versão do CRM '}</span>{version}
</span>

<style>
  .crm-version-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 6px;
    border: 1px solid var(--color-border-strong);
    border-radius: 5px;
    background: var(--color-bg-1);
    color: var(--color-text-muted);
    font: 650 11px/1.3 var(--font-sans);
    white-space: nowrap;
  }
</style>
