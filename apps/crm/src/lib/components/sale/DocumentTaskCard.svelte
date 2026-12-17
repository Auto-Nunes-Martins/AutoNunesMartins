<script lang="ts">
  import { focusSaleControl } from '$lib/components/sale/focusSaleControl';
  import { untrack } from 'svelte';
  import { ChevronDown, FileClock } from 'lucide-svelte';
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/components/sale/enhanceSaleSection';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import Button from '$lib/components/common/Button.svelte';

  let {
    documents,
    vehicleId,
    mayEditCar,
    deliveryDate,
    taskId,
    created,
    error,
  }: {
    documents: string[];
    vehicleId: string;
    mayEditCar: boolean;
    deliveryDate: string | null;
    taskId: string | null;
    created: boolean;
    error?: string;
  } = $props();
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(new Date());
  const initialDue = untrack(() => deliveryDate?.slice(0, 10) ?? '');
  let due = $state(initialDue >= today ? initialDue : '');
  let customReminder = $state('');
  let previousDay = $derived(
    due ? new Date(Date.parse(due + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10) : '',
  );
  let mode = $state<'previous' | 'custom' | 'none'>(
    untrack(() => (previousDay >= today ? 'previous' : 'none')),
  );
  $effect(() => {
    if (mode === 'previous' && previousDay < today) mode = 'none';
  });
  let pending = $state(false);
  let open = $state(untrack(() => !!error));
  let editor = $state<HTMLFormElement>();
  let trigger = $state<HTMLButtonElement>();
  async function toggle(next: boolean) {
    open = next;
    await tick();
    if (next)
      focusSaleControl(editor?.querySelector<HTMLElement>('input:not([type=hidden])'), editor);
    else focusSaleControl(trigger);
  }
</script>

<section id="documentos" class="doc-card" aria-labelledby="followup-heading">
  <div class="summary">
    <div class="names" class:missing={documents.length > 0}>
      <FileClock size={17} aria-hidden="true" />
      <div>
        <h2 id="followup-heading">
          {documents.length ? 'Documentos pendentes' : 'Documentos da venda'}
        </h2>
        {#if documents.length}<p>{documents.join(' · ')}</p>{/if}
      </div>
    </div>
    <div class="tools">
      {#if mayEditCar && documents.length}
        <a href={crmPath('/viaturas/' + vehicleId + '/editar#documentos')}>Gerir documentos</a>
      {/if}
      {#if created}
        {#if taskId}<a href={crmPath('/tarefas/' + taskId + '/editar')}>Ver tarefa</a>{:else}<span
            role="status">Tarefa criada</span
          >{/if}
      {:else}
        <button
          type="button"
          class="expand"
          bind:this={trigger}
          onclick={() => toggle(!open)}
          disabled={pending}
          aria-expanded={open}
        >
          Criar tarefa <ChevronDown size={16} aria-hidden="true" />
        </button>
      {/if}
    </div>
  </div>
  {#if !created && open}
    <div transition:slide={{ duration: prefersReducedMotion.current ? 0 : 210 }} inert={!open}>
      <form
        bind:this={editor}
        method="POST"
        action="?/documentTask"
        use:enhance={({ cancel }) => {
          if (pending) {
            cancel();
            return;
          }
          pending = true;
          return async ({ update }) => {
            try {
              await update({ reset: false });
            } finally {
              pending = false;
            }
          };
        }}
      >
        <label>Prazo<DateInput name="dueDate" required bind:value={due} /></label>
        <label
          >Lembrete<select bind:value={mode}>
            {#if previousDay >= today}<option value="previous">Na véspera do prazo</option>{/if}
            <option value="custom">Escolher data</option><option value="none">Sem lembrete</option>
          </select></label
        >
        {#if mode === 'custom'}
          <label
            >Data do lembrete<DateInput
              name="reminderDate"
              required
              max={due || undefined}
              bind:value={customReminder}
            /></label
          >
        {:else if mode === 'previous'}
          <input type="hidden" name="reminderDate" value={previousDay} />
        {/if}
        {#if error}<p role="alert">{error}</p>{/if}
        <div class="save">
          <Button type="submit" size="sm" loading={pending} disabled={pending}
            >Guardar tarefa</Button
          >
          <Button variant="ghost" size="sm" disabled={pending} onclick={() => toggle(false)}
            >Cancelar</Button
          >
        </div>
      </form>
    </div>
  {/if}
</section>

<style>
  .doc-card {
    min-width: 0;
    margin-top: 13px;
    padding-top: 14px;
    border-top: var(--rule);
  }
  .summary,
  .tools,
  .names,
  .expand,
  .save {
    display: flex;
    align-items: center;
  }
  .summary,
  .tools,
  .save {
    flex-wrap: wrap;
    gap: 0 16px;
  }
  .summary {
    flex-direction:column;
    align-items:start;
    gap:3px;
    min-height:44px;
  }
  .names {
    min-height:44px;
    gap: 10px;
    font-size: 13px;
  }
  .names :global(svg) {
    flex: none;
  }
  .names.missing :global(svg),
  .names.missing h2 {
    color: var(--color-warning);
  }
  .names h2#followup-heading {
    font: 600 14px/1.5 var(--font-sans);
    letter-spacing: normal;
  }
  .names p {
    font-size: 15px;
    color: var(--color-text);
    font-weight: 500;
  }
  .expand,
  a,
  .tools span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--color-text);
    font-size: 13px;
    font-weight: 550;
    min-height: 36px;
    box-shadow: none;
    transition: color 145ms;
  }
  .expand {
    cursor: pointer;
  }
  .expand :global(svg) {
    color: var(--muted);
    transition: transform 190ms var(--ease);
  }
  .expand[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .tools span {
    color: var(--muted);
  }
  form {
    display: flex;
    align-items: end;
    flex-wrap: wrap;
    gap: 12px;
    padding: 8px 0;
  }
  label {
    display: grid;
    min-width: 0;
    gap: 6px;
    color: var(--muted);
    font-size: 13px;
    flex: 1 1 198px;
  }
  label :global(input.date-entry),
  select {
    min-width: 0;
    width: 100%;
    height: 44px;
    background-color: var(--color-bg-1);
    padding-inline: 10px;
    border: var(--rule);
    border-radius: var(--radius-btn);
    font-size: 14px;
    color: var(--color-text);
  }
  .save,
  [role='alert'] {
    flex-basis: 100%;
  }
  [role='alert'] {
    color: var(--color-danger);
  }
  @media (hover: hover) {
    .expand:hover,
    a:hover,
    .expand:hover :global(svg) {
      color: var(--color-text);
      text-decoration: underline;
      text-underline-offset: 4px;
      box-shadow: none;
    }
  }
  @container sale (max-width:740px){
    .summary {flex-direction:row;align-items:center;justify-content:space-between;gap:3px 14px}
    .doc-card{margin-top:9px;padding-top:10px}
  }
  .save :global(.crm-action){max-width:100%;white-space:normal;height:auto;min-height:36px;line-height:1.3;padding-block:6px}
  @media (pointer: coarse) {
    .tools {
      gap: 0 22px;
    }
    .expand,
    a {
      min-height: 44px;
    }
    label :global(input.date-entry),
    select {
      font-size: 16px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .expand,
    a,
    .expand :global(svg) {
      transition: none;
    }
  }
</style>
