<script lang="ts">
  type Flags = Record<'financing' | 'imt' | 'registration' | 'docs', boolean>;
  let {
    flags = $bindable(),
    id,
    title = 'Documentos pendentes',
    prefix = 'pendingDocFlags',
  }: { flags: Flags; id?: string; title?: string; prefix?: string } = $props();
</script>

<fieldset {id} class="document-checklist">
  <legend>{title}</legend>
  <p>Assinale apenas o que falta regularizar nesta viatura.</p>
  <div class="document-options">
    {#each [{ key: 'financing', label: 'Financiamento' }, { key: 'imt', label: 'IMT' }, { key: 'registration', label: 'Registo' }, { key: 'docs', label: 'Documentação' }] as flag (flag.key)}
      <label class="document-option">
        <input
          type="checkbox"
          name={prefix + '.' + flag.key}
          value="true"
          bind:checked={flags[flag.key as keyof typeof flags]}
        />
        <span class="document-copy"
          ><strong>{flag.label}</strong><span class="document-clear">Sem pendência</span><span
            class="document-pending">Por regularizar</span
          ></span
        >
      </label>
    {/each}
  </div>
</fieldset>

<style>
  .document-checklist {
    scroll-margin-top: var(--vehicle-editor-scroll-inset, 96px);
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  .document-checklist legend {
    font-size: 15px;
    font-weight: 600;
    padding-right: 12px;
  }
  .document-checklist > p {
    font-size: 12px;
    color: var(--color-text-muted);
    margin: 0 0 12px;
  }
  .document-options {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
    gap: 10px;
  }
  .document-option {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-0);
    cursor: pointer;
    transition:
      border-color 140ms,
      background-color 140ms;
  }
  .document-option:hover {
    border-color: var(--color-border-strong);
    background: var(--color-bg-2);
  }
  .document-option:has(input:checked) {
    border-color: color-mix(in oklab, var(--color-red) 45%, var(--color-border));
  }
  .document-option:has(input:focus-visible) {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  .document-option input {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    accent-color: var(--color-red);
  }
  .document-copy {
    display: grid;
    gap: 4px;
  }
  .document-copy strong {
    font-size: 13px;
    font-weight: 500;
    color: var(--color-text);
  }
  .document-copy > span {
    font-size: 11px;
    line-height: 1.4;
    color: var(--color-text-muted);
  }
  .document-pending {
    display: none;
  }
  .document-option:has(input:checked) .document-clear {
    display: none;
  }
  .document-option:has(input:checked) .document-pending {
    display: block;
    color: var(--color-red);
  }
</style>
