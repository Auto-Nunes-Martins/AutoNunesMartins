<script lang="ts">
  import InfoTip from '$lib/components/common/InfoTip.svelte';
  import CheckboxMark from '$lib/components/common/CheckboxMark.svelte';

  type Flags = Record<'financing' | 'imt' | 'registration' | 'docs', boolean>;
  const headingId = $props.id();
  const help = 'Assinale apenas o que falta regularizar nesta viatura.';
  let {
    flags = $bindable(),
    id,
    title = 'Documentos pendentes',
    prefix = 'pendingDocFlags',
    tradeIn = false,
  }: { flags: Flags; id?: string; title?: string; prefix?: string; tradeIn?: boolean } = $props();
</script>

<fieldset {id} class="document-checklist" class:trade-in={tradeIn} aria-labelledby={headingId}>
  <legend>
    <span id={headingId}>{title}</span>
    {#if tradeIn}
      <InfoTip label="Informação sobre os documentos pendentes" text={help} />
    {/if}
  </legend>
  {#if !tradeIn}<p>{help}</p>{/if}
  <div class="document-options">
    {#each [{ key: 'financing', label: 'Financiamento' }, { key: 'imt', label: 'IMT' }, { key: 'registration', label: 'Registo' }, { key: 'docs', label: 'Documentação' }] as flag (flag.key)}
      <label class="document-option">
        <input
          type="checkbox"
          name={prefix + '.' + flag.key}
          value="true"
          bind:checked={flags[flag.key as keyof typeof flags]}
        />
        {#if tradeIn}<CheckboxMark />{/if}
        <span class="document-copy">
          <strong>{flag.label}</strong>
          {#if !tradeIn}<span class="document-clear">Sem pendência</span>{/if}
          <span class="document-pending">Por regularizar</span>
        </span>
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
  .document-checklist:not(.trade-in) .document-option:has(input:checked) .document-pending {
    display: block;
    color: var(--color-red);
  }

  .trade-in legend {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 0;
    gap: 12px;
    margin-bottom: 14px;
  }
  .trade-in .document-option {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr);
    grid-template-rows: auto;
    user-select: none;
    transition: none;
  }
  .trade-in .document-option:has(input:checked) {
    background: color-mix(in srgb, var(--color-danger) 7%, var(--color-bg-1));
    border-color: color-mix(in srgb, var(--color-danger) 62%, var(--color-border));
  }
  .trade-in .document-copy strong {
    /* Centre the title over both lines until a status is needed. */
    translate: 0 calc(0.7 * 11px + 2px);
  }
  .trade-in .document-copy .document-pending {
    display: block;
    visibility: hidden;
    opacity: 0;
    translate: 0 5px;
    font-weight: 500;
    color: var(--color-danger);
  }
  .trade-in input:checked ~ .document-copy strong,
  .trade-in input:checked ~ .document-copy .document-pending {
    visibility: visible;
    opacity: 1;
    translate: 0 0;
  }
  .trade-in input { grid-area: 1 / 1; cursor: pointer; }
  @media (forced-colors: none) {
    .trade-in input { opacity: 0; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .trade-in .document-option { transition: background-color 200ms, border-color 180ms; }
    .trade-in .document-copy strong { transition: translate 230ms var(--ease-brand); }
    .trade-in .document-copy .document-pending {
      transition: translate 220ms var(--ease-brand), opacity 150ms, visibility 150ms;
    }
  }
</style>
