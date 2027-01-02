<script lang="ts">
  import { tick } from 'svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { lisbonClock } from './lisbonClock';
  import { refreshFormFeedback } from '$lib/forms/formFeedback';
  import { Clock3, CalendarDays } from 'lucide-svelte';
  let {
    dueDate = $bindable(''),
    dueTime = $bindable(''),
    required = false,
    appointments = false,
  }: {
    dueDate?: string;
    dueTime?: string;
    required?: boolean;
    appointments?: boolean;
  } = $props();
  const today = $derived($lisbonClock.day);
  const tomorrow = $derived(
    new Date(Date.parse(today + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10),
  );
  const uid = $props.id();
  async function choose(next: string, button: HTMLButtonElement) {
    dueDate = next;
    await tick();
    if (button.form) refreshFormFeedback(button.form);
  }
</script>

<div class="task-when">
  <div class="shortcuts" role="group" aria-label="Marcar prazo">
    {#each [{ label: 'Hoje', date: today }, { label: 'Amanhã', date: tomorrow }, { label: 'Sem prazo', date: '' }] as day}
      {#if day.date || !required}
        <button
          type="button"
          aria-pressed={day.date === dueDate}
          onclick={(e) => choose(day.date, e.currentTarget)}>{day.label}</button
        >
      {/if}
    {/each}
  </div>
  <div class="dates" class:timed={appointments}>
    <div class="day">
      <label for={uid + '-day'}
        ><CalendarDays size={16} aria-hidden="true" />Prazo{#if required}
          *{/if}</label
      >
      <DateInput
        id={uid + '-day'}
        name="dueDate"
        aria-label="Prazo"
        bind:value={dueDate}
        {required}
        class="task-date"
      />
    </div>
    {#if appointments}
      <label class="at" class:disabled={!dueDate}>
        <span><Clock3 size={16} aria-hidden="true" />Hora <small>Lisboa</small></span>
        <input
          name="dueTime"
          type="time"
          aria-label="Hora do prazo em Lisboa"
          disabled={!dueDate}
          value={dueDate ? dueTime : ''}
          oninput={(e) => (dueTime = e.currentTarget.value)}
        />
      </label>
    {/if}
  </div>
</div>

<style>
  .task-when {
    container: when/inline-size;
    display: grid;
    min-width: 0;
    gap: 12px;
  }
  .shortcuts,
  .at span,
  .day label {
    display: flex;
    align-items: center;
    gap: 7px;
    line-height: 1.35;
  }
  .shortcuts {
    gap: 7px;
    flex-wrap: wrap;
  }
  button {
    background: var(--color-bg-2);
    min-height: 44px;
    font: 650 13px/1.3 var(--font-sans);
    color: var(--color-text);
    border-radius: 24px;
    padding: 8px 17px;
    cursor: pointer;
  }
  button[aria-pressed='true'] {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  button:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .dates {
    display: grid;
    align-items: start;
    gap: 12px;
    min-width: 0;
  }
  .timed {
    display: flex;
    flex-wrap: wrap;
  }
  /* Keep the complete, spaced date and a separate 44px calendar target.
     Let the time wrap when both fields cannot fit at the user's text size. */
  .timed .day {
    flex: 1.25 1 max(195px, 12.2rem);
  }
  .timed .at {
    flex: 1 1 max(108px, 6.75rem);
  }
  .at,
  .day {
    display: grid;
    gap: 8px;
    min-width: 0;
    font: 650 13px/1.32 var(--font-sans);
  }
  .at small {
    font-weight: 550;
    font-size: 12px;
    color: var(--color-text-muted);
  }
  .at input,
  .day :global(input.task-date) {
    width: 100%;
    min-width: 0;
    background: var(--color-bg-2);
    color: var(--color-text);
    min-height: 48px;
    outline: none;
    border: 1px solid transparent;
    border-radius: 15px;
    box-shadow: none;
    padding: 9px 11px;
    font: 550 max(16px, 1rem) / 1.32 var(--font-sans);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
  }
  .day :global(input.task-date) {
    padding-right: 44px;
  }
  .day :global(.entry-guide) {
    font-size: max(16px, 1rem);
    font-weight: 550;
  }
  .day :global(.crm-date-control) {
    min-width: 0;
  }
  .day :global(.crm-date-control > button) {
    min-width: 44px;
  }
  .at input:focus,
  .day :global(input.task-date:focus) {
    border-color: var(--brand-focus);
    box-shadow: 0 0 0 3px var(--brand-faint);
  }
  .disabled {
    color: var(--color-text-muted);
  }
  @media (hover: hover) and (pointer: fine) {
    button:hover {
      background: var(--color-interaction-hover);
      color: var(--color-text);
    }
  }
  button:global([data-crm-press]) {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    input {
      transition:
        background 0.16s ease,
        color 0.16s ease,
        border-color 0.17s ease;
    }
  }
  @container when (width < 343px) {
    .shortcuts {
      gap: 5px;
    }
    button {
      font-size: 12.5px;
      flex: auto;
      padding: 7px 8px;
    }
    .timed {
      gap: 8px;
    }
    .at input {
      padding-left: 7px;
      padding-right: 4px;
    }
    .at span,
    .day label {
      gap: 5px;
    }
  }
</style>
