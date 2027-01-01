<script lang="ts">
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/auth/enhance';
  import { formFeedback, markFormSaved, showFormErrors } from '$lib/forms/formFeedback';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import { taskSavedToast } from './taskSavedToast';
  import { untrack, type Snippet } from 'svelte';
  import Button from '$lib/components/common/Button.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import type { Priority, Recurrence, TaskStatus } from '@anm/types';
  import { ArrowUpRight, CalendarDays, CarFront, ClipboardList, SlidersHorizontal } from 'lucide-svelte';
  import type { TaskVehicle, TaskAssignee } from '$lib/server/tasks';

  type Initial = {
    title?: string;
    description?: string;
    status?: TaskStatus;
    priority?: Priority;
    assigneeId?: string | null;
    startDate?: string | null;
    dueDate?: string | null;
    reminderDate?: string | null;
    recurrence?: Recurrence;
  };

  interface Props {
    initial?: Initial;
    creating?: boolean;
    vehicle?: TaskVehicle | null;
    contactKey?: string | null;
    users: Pick<TaskAssignee, 'id' | 'name'>[];
    /** Current user's Prisma User.id — used as default assignee on create. */
    currentUserId?: string | null;
    submitLabel?: string;
    extraActions?: Snippet;
    redirectOnSuccess?: boolean;
    formAction?: string;
    fields?: Snippet;
    onCancel?: () => void;
    onSaved?: () => void;
    onBusyChange?: (busy: boolean) => void;
  }

  let {
    initial = {},
    creating = false,
    vehicle = null,
    contactKey = null,
    users,
    currentUserId = null,
    submitLabel = 'Guardar',
    extraActions,
    redirectOnSuccess = true,
    formAction = '?/submit',
    fields,
    onCancel,
    onSaved,
    onBusyChange,
  }: Props = $props();

  // When editing, use the task's current assignee. When creating fresh, default
  // to the logged-in user so the task lands on their own board.
  const defaultAssigneeId = untrack(() =>
    initial.assigneeId !== undefined ? (initial.assigneeId ?? '') : (currentUserId ?? ''),
  );

  let submitting = $state(false);
  const formId = $props.id();
  let dirty = $state(false), saveFailed = $state(false);
  const saveState = $derived(submitting ? 'saving' : saveFailed ? 'error' : dirty ? 'dirty' : 'saved');

  // Track recurrence + dueDate locally so the hint below the recurrence
  // select can show the resulting day-of-month in real time.
  let recurrence = $state<Recurrence>(untrack(() => initial.recurrence ?? 'NONE'));
  let dueDate = $state<string>(untrack(() => initial.dueDate?.slice(0, 10) ?? ''));

  const recurrenceHint = $derived.by(() => {
    if (recurrence === 'NONE') return null;
    if (!dueDate) {
      return 'Define um prazo — a próxima ocorrência será agendada para esse dia, somado ao período da recorrência.';
    }
    const d = new Date(dueDate);
    if (recurrence === 'WEEKLY') {
      const weekday = d.toLocaleDateString('pt-PT', { weekday: 'long' });
      return `Após cada conclusão, a próxima ocorrência é agendada para a ${weekday} seguinte.`;
    }
    if (recurrence === 'MONTHLY') {
      return `Após cada conclusão, a próxima ocorrência é agendada para o dia ${d.getDate()} do mês seguinte.`;
    }
    if (recurrence === 'ANNUAL') {
      const day = d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' });
      return `Após cada conclusão, a próxima ocorrência é agendada para ${day} do ano seguinte.`;
    }
    return null;
  });

  const PRIORITIES: { value: Priority; label: string }[] = [
    { value: 'LOW', label: 'Baixa' },
    { value: 'MEDIUM', label: 'Média' },
    { value: 'HIGH', label: 'Alta' },
    { value: 'URGENT', label: 'Urgente' },
  ];

  const STATUSES: { value: TaskStatus; label: string }[] = [
    { value: 'TODO', label: 'A Fazer' },
    { value: 'IN_PROGRESS', label: 'Em Curso' },
    { value: 'DONE', label: 'Concluído' },
  ];

  const RECURRENCES: { value: Recurrence; label: string }[] = [
    { value: 'NONE', label: 'Não recorrente' },
    { value: 'WEEKLY', label: 'Semanal' },
    { value: 'MONTHLY', label: 'Mensal' },
    { value: 'ANNUAL', label: 'Anual' },
  ];

  function label() {
    return 'crm-field-caption mb-1.5';
  }
  function input() {
    return 'h-11 px-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors';
  }
</script>

<div class="task-form-shell space-y-6">
<form
  id={formId}
  method="POST"
  action={formAction}
  use:formFeedback={{ onstatechange: (state) => (dirty = state.dirty) }}
  use:enhance={({ formElement, cancel }) => {
    if (submitting || !formElement.isConnected) {
      cancel();
      return;
    }
    saveFailed = false;
    submitting = true;
    onBusyChange?.(true);
    return async ({ result, update }) => {
      try {
        if (result.type === 'success') {
          markFormSaved(formElement);
          taskSavedToast('Tarefa guardada.');
          if (redirectOnSuccess) {
            await goto(crmPath('/tarefas'));
            return;
          }
        } else if (result.type === 'failure') {
          saveFailed = true;
          showFormErrors(formElement, result.data);
          toast.error((result.data as { error?: string } | undefined)?.error ?? 'Falha ao guardar.');
        }
        if (result.type === 'redirect') markFormSaved(formElement);
        await update({ reset: false, invalidateAll: result.type === 'success' });
        if (result.type === 'success') onSaved?.();
      } finally {
        submitting = false;
        onBusyChange?.(false);
      }
    };
  }}
  class="crm-form-layout space-y-6"
  class:composer={creating}
>
  {@render fields?.()}
  {#if contactKey}<input type="hidden" name="contactKey" value={contactKey} />{/if}
  {#if vehicle}
    <a class="vehicle-link" href={crmPath(`/viaturas/${encodeURIComponent(vehicle.id)}`)}
      ><CarFront size={18} /><span
        >Ver viatura · <strong>{vehicle.brand} {vehicle.model}</strong></span
      ><ArrowUpRight size={16} /></a
    >
  {/if}
  {#if !creating}<PanelHeader icon={ClipboardList} title="Detalhes da tarefa" level={2} />{/if}
  <div class="writing-area">
    <label class="flex flex-col">
      <span class={label()}>Título</span>
      <input
        name="title"
        type="text"
        required
        maxlength="160"
        value={initial.title ?? ''}
        placeholder={creating ? 'O que há a fazer?' : 'Renovar seguro do stand'}
        class={input()}
        style="border-radius: var(--radius-btn);"
      />
    </label>

    <label class="flex flex-col">
      <span class={label()}>Descrição</span>
      <textarea
        name="description"
        rows="3"
        maxlength="6500"
        placeholder="Detalhes, links, contactos…"
        class="px-3 py-2 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] text-[14px] outline-none focus:border-[var(--color-red)] focus:ring-2 focus:ring-[color-mix(in_oklab,var(--color-red)_12%,transparent)] transition-colors"
        style="border-radius: var(--radius-btn);"
        value={initial.description ?? ''}
      ></textarea>
    </label>
  </div>
  {#if !creating}<PanelHeader icon={SlidersHorizontal} title="Organização" level={2} />{/if}
  <div class="crm-field-grid">
    <label class="flex flex-col crm-field-3">
      <span class={label()}>Estado</span>
      <select
        name="status"
        value={initial.status ?? 'TODO'}
        class={input()}
        style="border-radius: var(--radius-btn);"
      >
        {#each STATUSES as s (s.value)}
          <option value={s.value}>{s.label}</option>
        {/each}
      </select>
    </label>
    <label class="flex flex-col crm-field-3">
      <span class={label()}>Prioridade</span>
      <select
        name="priority"
        value={initial.priority ?? 'MEDIUM'}
        class={input()}
        style="border-radius: var(--radius-btn);"
      >
        {#each PRIORITIES as p (p.value)}
          <option value={p.value}>{p.label}</option>
        {/each}
      </select>
    </label>
    <label class="flex flex-col crm-field-6">
      <span class={label()}>Responsável</span>
      <select
        name="assigneeId"
        value={defaultAssigneeId}
        class={input()}
        style="border-radius: var(--radius-btn);"
      >
        <option value="">— Geral (visível a todos) —</option>
        {#each users as u (u.id)}
          <option value={u.id}>{u.name}</option>
        {/each}
      </select>
      <span class="mt-1 text-[11px] text-[var(--color-text-faint)]">
        Apenas o responsável vê a tarefa no seu quadro. As tarefas <strong>Gerais</strong>
        aparecem para todos.
      </span>
    </label>
  </div>

  <details
    class="schedule"
    open={!creating || !!initial.dueDate || !!initial.startDate || !!initial.reminderDate}
  >
    <summary class="crm-text-disclosure"><CalendarDays size={17} />Agendamento e lembretes</summary>
    <div class="schedule-body">
      <div class="crm-field-grid">
        <label class="flex flex-col crm-field-4">
          <span class={label()}>Data início</span>
          <DateInput
            name="startDate"
            value={initial.startDate?.slice(0, 10) ?? ''}
            class={input()}
            style="border-radius: var(--radius-btn);"
          />
        </label>
        <label class="flex flex-col crm-field-4">
          <span class={label()}>Prazo</span>
          <DateInput
            name="dueDate"
            bind:value={dueDate}
            required={recurrence !== 'NONE'}
            class={input()}
            style="border-radius: var(--radius-btn);"
          />
        </label>
        <label class="flex flex-col crm-field-4">
          <span class={label()}>Lembrete</span>
          <DateInput
            name="reminderDate"
            value={initial.reminderDate?.slice(0, 10) ?? ''}
            class={input()}
            style="border-radius: var(--radius-btn);"
          />
        </label>
      </div>

      <label class="flex flex-col max-w-sm">
        <span class={label()}>Recorrência</span>
        <select
          name="recurrence"
          bind:value={recurrence}
          class={input()}
          style="border-radius: var(--radius-btn);"
        >
          {#each RECURRENCES as r (r.value)}
            <option value={r.value}>{r.label}</option>
          {/each}
        </select>
        {#if recurrenceHint}
          <span class="mt-1.5 text-[11px] text-[var(--color-info)]">
            {recurrenceHint}
          </span>
        {:else}
          <span class="mt-1 text-[11px] text-[var(--color-text-faint)]">
            Tarefas recorrentes voltam a aparecer no quadro no próximo ciclo após cada conclusão.
          </span>
        {/if}
      </label>
    </div>
  </details>
</form>

  <div class="flex flex-wrap items-center justify-between gap-3" class:editor-action-strip={!creating} class:dialog-actions={!!onCancel} data-state={creating ? undefined : saveState}>
    {#if !creating}<p class="editor-action-status" role="status">{submitting ? 'A guardar…' : saveFailed ? 'Rever alterações' : dirty ? 'Alterações por guardar' : 'Sem alterações por guardar'}</p>{/if}
    {#if extraActions}<div>{@render extraActions()}</div>{/if}
    <div class="editor-action-buttons">
      {#if onCancel}
        <Button variant="ghost" onclick={onCancel} disabled={submitting}>Cancelar</Button>
      {:else}
        <Button variant={creating ? 'ghost' : 'outline'} href={crmPath('/tarefas')}>Cancelar</Button>
      {/if}
      <Button variant="primary" type="submit" form={formId} loading={submitting} disabled={submitting}>
        {submitLabel}
      </Button>
    </div>
  </div>
</div>

<style>
  .dialog-actions {
    position: sticky;
    inset-block-end: 0;
    z-index: 1;
    padding-block: 10px 4px;
    border-block-start: 1px solid var(--color-border);
    background: var(--color-bg-elevated);
  }
  .writing-area {
    display: grid;
    gap: 1rem;
  }
  .composer .writing-area {
    border-inline-start: 3px solid var(--color-red);
    padding-inline-start: clamp(0.75rem, 2vw, 1.35rem);
  }
  .composer .writing-area input,
  .composer .writing-area textarea {
    background: transparent;
    border: 1px solid transparent;
    padding-inline: 0.3rem;
  }
  .composer .writing-area input {
    font-size: clamp(1.25rem, 3vw, 1.75rem);
    font-weight: 600;
    letter-spacing: -0.025em;
  }
  .composer .writing-area :is(input, textarea):focus-visible {
    border-color: var(--color-border-strong);
    outline: 2px solid var(--color-red);
    outline-offset: 2px;
  }
  .vehicle-link,
  .schedule summary {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-height: 44px;
  }
  .vehicle-link {
    width: fit-content;
    max-width: 100%;
    padding: 0.4rem 0.75rem;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn);
  }
  .vehicle-link span {
    overflow-wrap: anywhere;
  }
  .vehicle-link:hover {
    border-color: var(--color-red);
  }
  .schedule {
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
  }
  .schedule summary {
    width: 100%;
    min-height: 54px;
    padding-inline: 12px;
    border: 0;
    border-radius: 0;
    cursor: pointer;
    list-style: none;
    font-weight: 600;
  }
  .schedule summary::after { margin-inline-start: auto; }
  .schedule-body {
    display: grid;
    gap: 1rem;
    padding: 14px 12px 16px;
    border-top: 1px solid var(--color-border);
    background: var(--color-control, var(--color-bg-0));
  }
  /* The drag library attaches the moving card to the document during navigation. */
  :global(body:has(.task-form-shell) > #dnd-action-dragged-el:has(.task-card)) {
    visibility: hidden !important;
  }
  @media (prefers-reduced-motion: no-preference) {
    @supports (interpolate-size: allow-keywords) and selector(::details-content) {
      details.schedule::details-content {
        transition-duration: 220ms;
        transition-timing-function: ease-in-out;
      }
    }
    .composer .writing-area {
      animation: reveal 220ms cubic-bezier(0.333, 1, 0.667, 1);
    }
    @keyframes reveal {
      from {
        opacity: 0;
        transform: translateY(-6px);
      }
      to {
        opacity: 1;
        transform: none;
      }
    }
  }
  @container (max-width:280px) {
    .writing-area input[name='title'] {
      padding-inline: 7px;
    }
  }
</style>
