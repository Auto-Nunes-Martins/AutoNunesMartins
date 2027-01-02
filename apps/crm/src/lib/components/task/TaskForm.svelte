<script lang="ts">
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/auth/enhance';
  import { formFeedback, markFormSaved, showFormErrors } from '$lib/forms/formFeedback';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import { taskSavedToast } from './taskSavedToast';
  import { onMount, tick, untrack, type Snippet } from 'svelte';
  import Button from '$lib/components/common/Button.svelte';
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import Portrait from '$lib/components/common/Portrait.svelte';
  import TaskWhen from './TaskWhen.svelte';
  import Reveal from '../../../routes/(app)/oportunidades/Reveal.svelte';
  import type { Priority, Recurrence, TaskStatus } from '@anm/types';
  import { AlignLeft, ArrowRight, ChevronDown, UsersRound, LockKeyhole } from 'lucide-svelte';
  import type { TaskVehicle, TaskAssignee } from '$lib/server/tasks';

  type Initial = {
    boardVersion?: number;
    title?: string;
    description?: string;
    status?: TaskStatus;
    priority?: Priority;
    assigneeId?: string | null;
    startDate?: string | null;
    dueDate?: string | null;
    dueTime?: string | null;
    reminderDate?: string | null;
    recurrence?: Recurrence;
  };

  interface Props {
    back?: string;
    openDetails?: boolean;
    localFeedback?: boolean;
    initial?: Initial;
    creating?: boolean;
    appointments?: boolean;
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
    back = crmPath('/tarefas'),
    openDetails = false,
    localFeedback = false,
    creating = false,
    appointments = false,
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

  let ready = $state(false);
  onMount(() => {
    ready = true;
  });
  // A title remains one logical line and wraps visually on narrow screens.
  function fitTitle(node: HTMLTextAreaElement) {
    if (CSS.supports('field-sizing', 'content')) return;
    const fit = () => {
      node.style.height = 'auto';
      node.style.height = node.scrollHeight + 2 + 'px';
    };
    let lastWidth = 0;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      if (width !== lastWidth) {
        lastWidth = width;
        fit();
      }
    });
    observer.observe(node);
    node.addEventListener('input', fit);
    return {
      destroy() {
        observer.disconnect();
        node.removeEventListener('input', fit);
      },
    };
  }
  const expectedVersion = untrack(() => initial.boardVersion);
  let assignee = $state(defaultAssigneeId);
  let more = $state(
    untrack(
      () =>
        !!(
          openDetails ||
          initial.description ||
          initial.startDate ||
          initial.reminderDate ||
          (initial.recurrence && initial.recurrence !== 'NONE')
        ),
    ),
  );
  const responsible = $derived(users.find((u) => u.id === assignee));
  let submitting = $state(false);
  const formId = $props.id();
  let dirty = $state(false),
    saveFailed = $state(false);
  const saveState = $derived(
    submitting ? 'saving' : saveFailed ? 'error' : dirty ? 'dirty' : 'saved',
  );

  // Track recurrence + dueDate locally so the hint below the recurrence
  // select can show the resulting day-of-month in real time.
  let recurrence = $state<Recurrence>(untrack(() => initial.recurrence ?? 'NONE'));
  let dueDate = $state<string>(untrack(() => initial.dueDate?.slice(0, 10) ?? ''));

  const canSchedule = $derived(
    !!initial.dueTime || appointments || !!page.data.taskStats?.appointments,
  );
  let dueTime = $state(untrack(() => initial.dueTime ?? ''));
  const recurrenceHint = $derived.by(() => {
    if (recurrence === 'NONE') return null;
    if (!dueDate) {
      return 'Escolha o prazo que serve de referência para a próxima ocorrência.';
    }
    const d = new Date(dueDate);
    if (recurrence === 'WEEKLY') {
      const weekday = d.toLocaleDateString('pt-PT', { weekday: 'long', timeZone: 'UTC' });
      return `Após cada conclusão, a próxima ocorrência é agendada para a ${weekday} seguinte.`;
    }
    if (recurrence === 'MONTHLY') {
      return `Após cada conclusão, a próxima ocorrência é agendada para o dia ${d.getUTCDate()} do mês seguinte.`;
    }
    if (recurrence === 'ANNUAL') {
      const day = d.toLocaleDateString('pt-PT', { timeZone: 'UTC', day: 'numeric', month: 'long' });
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
    { value: 'TODO', label: 'A fazer' },
    { value: 'IN_PROGRESS', label: 'Em curso' },
    { value: 'DONE', label: 'Concluída' },
  ];

  const RECURRENCES: { value: Recurrence; label: string }[] = [
    { value: 'NONE', label: 'Não se repete' },
    { value: 'WEEKLY', label: 'Semanal' },
    { value: 'MONTHLY', label: 'Mensal' },
    { value: 'ANNUAL', label: 'Anual' },
  ];
</script>

<div class="task-form-shell crm-composed" class:embedded={!!onCancel} inert={!ready}>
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
          if (!formElement.isConnected) return;
          if (result.type === 'success') {
            markFormSaved(formElement);
            if (!localFeedback) taskSavedToast(creating ? 'Tarefa criada.' : 'Tarefa guardada.');
            if (redirectOnSuccess) {
              await goto(back, { invalidateAll: true });
              return;
            }
          } else if (result.type === 'failure') {
            saveFailed = true;
            more = true;
            await tick();
            showFormErrors(formElement, result.data);
            toast.error(
              (result.data as { error?: string } | undefined)?.error ?? 'Falha ao guardar.',
            );
          } else if (result.type === 'error') {
            saveFailed = true;
            showFormErrors(formElement, {
              error: 'Sem confirmação. Verifique a agenda antes de voltar a guardar.',
            });
            return;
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
    class="task-editor"
    class:composer={creating}
  >
    {@render fields?.()}
    {#if contactKey}<input type="hidden" name="contactKey" value={contactKey} />{/if}
    {#if expectedVersion !== undefined}<input
        type="hidden"
        name="expectedVersion"
        value={expectedVersion}
      />{/if}
    <fieldset data-save-lock disabled={submitting}>
      <legend class="sr-only">Detalhes da tarefa</legend>
      <div class="main-fields">
        {#if vehicle}
          <a class="vehicle-link" href={crmPath('/viaturas/' + encodeURIComponent(vehicle.id))}>
            <ModuleIcon type="viaturas" size={19} /><span
              >Ver viatura · <strong>{vehicle.brand} {vehicle.model}</strong></span
            ><ArrowRight size={17} aria-hidden="true" />
          </a>
        {/if}
        <label class="subject">
          <span>Título <b aria-hidden="true">*</b></span>
          <textarea
            class="title-entry"
            name="title"
            rows="1"
            required
            maxlength="160"
            autocomplete="off"
            value={initial.title ?? ''}
            placeholder="O que há a fazer?"
            use:fitTitle
            oninput={(e) => {
              const el = e.currentTarget;
              if (el.value.includes('\n')) el.value = el.value.replace(/\n+/gu, ' ');
            }}
            onkeydown={(e) => {
              if (e.key === 'Enter' && !e.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          ></textarea>
        </label>
        <div class="owner">
          <label>
            <span>Responsável</span>
            <span class="select who">
              {#if responsible}
                <Portrait name={responsible.name} size={29} />
              {:else}<UsersRound size={19} aria-hidden="true" />{/if}
              <select name="assigneeId" bind:value={assignee} aria-label="Responsável">
                <option value="">Geral · Toda a equipa</option>
                {#each users as u (u.id)}<option value={u.id}>{u.name}</option>{/each}
              </select>
              <ChevronDown size={17} aria-hidden="true" />
            </span>
          </label>
          <p class="visibility" aria-live="polite">
            {#if !assignee}<UsersRound size={15} aria-hidden="true" /><span
                >Todos na equipa podem ver e gerir esta tarefa.</span
              >
            {:else}<LockKeyhole size={15} aria-hidden="true" /><span
                >{assignee === currentUserId
                  ? 'Só aparece na tua agenda.'
                  : 'Fica apenas na agenda de ' +
                    (responsible?.name ?? 'quem a receber') +
                    '.'}</span
              >{/if}
          </p>
        </div>
        <div class="attributes">
          <label>
            <span>Prioridade</span>
            <span class="select"
              ><select name="priority" value={initial.priority ?? 'MEDIUM'} aria-label="Prioridade">
                {#each PRIORITIES as item}<option value={item.value}>{item.label}</option>{/each}
              </select><ChevronDown size={17} aria-hidden="true" /></span
            >
          </label>
          <label>
            <span>Estado</span>
            <span class="select"
              ><select name="status" value={initial.status ?? 'TODO'} aria-label="Estado">
                {#each STATUSES as item}<option value={item.value}>{item.label}</option>{/each}
              </select><ChevronDown size={17} aria-hidden="true" /></span
            >
          </label>
        </div>
      </div>
      <section class="deadline" aria-label="Quando">
        <h2>Quando</h2>
        <TaskWhen
          bind:dueDate
          bind:dueTime
          appointments={canSchedule}
          required={recurrence !== 'NONE'}
        />
        {#if canSchedule && dueDate}
          <p class="info">
            {dueTime
              ? 'Às ' + dueTime + ' em Lisboa.'
              : 'Sem hora marcada. Pode tratar durante o dia.'}
          </p>
        {/if}
      </section>
      <section class="extra">
        <button
          class="more"
          type="button"
          aria-expanded={more}
          aria-controls={formId + '-extra'}
          onclick={() => (more = !more)}
        >
          <AlignLeft size={17} aria-hidden="true" />
          <span>Descrição, lembrete e repetição</span>
          <ChevronDown size={18} aria-hidden="true" />
        </button>
        <Reveal open={more} id={formId + '-extra'}>
          <div class="more-fields">
            <label class="note"
              ><span>Descrição</span>
              <textarea
                name="description"
                rows="3"
                maxlength="6500"
                placeholder="O que é preciso saber?"
                value={initial.description ?? ''}
              ></textarea>
            </label>
            <div class="starts">
              <div>
                <label for={formId + '-start'}>Início</label><DateInput
                  id={formId + '-start'}
                  name="startDate"
                  class="extra-date"
                  value={initial.startDate?.slice(0, 10) ?? ''}
                />
              </div>
              <div>
                <label for={formId + '-remind'}>Lembrete</label><DateInput
                  id={formId + '-remind'}
                  name="reminderDate"
                  class="extra-date"
                  value={initial.reminderDate?.slice(0, 10) ?? ''}
                />
              </div>
            </div>
            <div class="repeat">
              <label
                ><span>Repetição</span>
                <span class="select">
                  <select name="recurrence" bind:value={recurrence} aria-label="Repetição">
                    {#each RECURRENCES as r (r.value)}<option value={r.value}>{r.label}</option
                      >{/each}
                  </select><ChevronDown size={17} aria-hidden="true" />
                </span>
              </label>
              {#if recurrenceHint}<p class="info" role="status">{recurrenceHint}</p>{/if}
            </div>
          </div>
        </Reveal>
      </section>
    </fieldset>
  </form>
  <div
    class="task-actions"
    class:editor-action-strip={!creating}
    class:dialog-actions={!!onCancel}
    data-state={creating ? undefined : saveState}
  >
    {#if !creating}<p class="editor-action-status" role="status">
        {submitting
          ? 'A guardar…'
          : saveFailed
            ? 'Rever alterações'
            : dirty
              ? 'Alterações por guardar'
              : 'Sem alterações'}
      </p>{/if}
    <div class="editor-action-buttons">
      {#if onCancel}<Button variant="ghost" onclick={onCancel} disabled={submitting}
          >Cancelar</Button
        >
      {:else}<Button variant="ghost" href={back}>Cancelar</Button>{/if}
      <Button
        variant="primary"
        type="submit"
        form={formId}
        loading={submitting}
        disabled={!ready || submitting}>{submitLabel}</Button
      >
    </div>
  </div>
  {#if extraActions}<div class="extra-actions">{@render extraActions()}</div>{/if}
</div>

<style>
  .task-form-shell {
    container: task-editor/inline-size;
    --ink: var(--color-text);
    --paper: var(--color-bg-1);
    --field: var(--color-bg-2);
    color: var(--ink);
    font: 550 14px/1.4 var(--font-sans);
    letter-spacing: 0;
    min-width: 0;
  }
  .task-editor,
  fieldset,
  .main-fields,
  .attributes,
  .deadline,
  .extra,
  .more-fields,
  .owner,
  .starts,
  .starts > div,
  .repeat,
  label {
    display: grid;
    min-width: 0;
    align-items: start;
    gap: 15px;
  }
  fieldset {
    gap: 16px;
  }
  .main-fields,
  .deadline,
  .extra {
    padding: clamp(16px, 2.4cqi, 26px);
    border-radius: 25px;
    background: var(--paper);
  }
  h2 {
    font: 740 21px/1.2 var(--font-display);
    letter-spacing: -0.02em;
  }
  .main-fields,
  .deadline {
    align-content: start;
  }
  .attributes,
  .starts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 11px;
  }
  .owner,
  .repeat,
  label,
  .starts > div {
    gap: 7px;
  }
  .title-entry {
    min-height: 48px;
    field-sizing: content;
    resize: none;
    overflow-y: hidden;
    line-height: 1.45;
  }
  label {
    font: 660 13px/1.35 var(--font-sans);
    letter-spacing: 0;
  }
  label b {
    color: var(--brand-text);
  }
  textarea,
  select,
  .starts :global(input.extra-date) {
    border-radius: 15px;
    min-height: 48px;
    color: var(--ink);
    padding: 10px 12px;
    width: 100%;
    min-width: 0;
    font: 530 16px/1.35 var(--font-sans);
    outline: 0;
    background: var(--field);
    border: 1px solid transparent;
    letter-spacing: 0;
    box-shadow: none;
  }
  textarea {
    resize: vertical;
    min-height: 104px;
  }
  .select select:not([multiple]):not([size]) {
    padding-inline-end: 34px;
    appearance: none;
    background-image: none;
    cursor: pointer;
  }
  .select select::picker-icon {
    display: none;
  }
  .starts :global(input.extra-date) {
    padding-right: 44px;
  }
  .select,
  .more,
  .visibility,
  .vehicle-link,
  .task-actions,
  .editor-action-buttons {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .select {
    position: relative;
    min-width: 0;
  }
  .select :global(svg:last-child) {
    position: absolute;
    right: 13px;
    pointer-events: none;
  }
  .select.who :global(.portrait),
  .select.who :global(svg:first-child) {
    position: absolute;
    left: 11px;
    pointer-events: none;
  }
  .who select {
    padding-left: 50px;
  }
  .visibility,
  .info {
    font: 530 13px/1.44 var(--font-sans);
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
    letter-spacing: 0;
  }
  .visibility {
    align-items: flex-start;
    gap: 6px;
    min-height: 1.45em;
  }
  .visibility :global(svg) {
    flex: none;
    margin-top: 2px;
  }
  .vehicle-link {
    min-height: 44px;
    font: 580 14px/1.36 var(--font-sans);
  }
  .vehicle-link span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .vehicle-link :global(svg) {
    flex: none;
  }
  .vehicle-link :global(svg:last-child) {
    margin-left: auto;
    color: var(--brand-text);
  }
  .extra {
    gap: 0;
    padding-block: 5px;
  }
  .more {
    min-height: 48px;
    text-align: left;
    justify-content: flex-start;
    font-weight: 650;
    cursor: pointer;
  }
  .more :global(svg) {
    flex: none;
  }
  .more :global(svg:last-child) {
    margin-left: auto;
  }
  .more[aria-expanded='true'] :global(svg:last-child) {
    rotate: 180deg;
  }
  .more-fields {
    padding: 8px 3px 17px;
  }
  .task-form-shell .task-actions {
    padding: 6px 0;
    margin-top: 8px;
    gap: 8px;
    justify-content: space-between;
    flex-wrap: wrap;
    background: none;
    box-shadow: none;
    border: 0;
    position: static;
  }
  .task-form-shell .editor-action-status {
    margin: 0;
    font: 580 13px/1.37 var(--font-sans);
    color: var(--color-text-muted);
  }
  .task-form-shell [data-state='dirty'] .editor-action-status {
    color: var(--color-warning);
  }
  .editor-action-buttons {
    margin-left: auto;
    justify-content: flex-end;
    flex-wrap: wrap;
  }
  .editor-action-buttons :global(.crm-action) {
    min-height: 46px;
    font: 665 14px/1.4 var(--font-sans);
    border-radius: 25px;
    padding: 8px 19px;
  }
  .extra-actions {
    margin-top: 24px;
    padding-top: 12px;
    border-top: 1px solid var(--color-border);
  }
  .embedded .task-actions {
    position: sticky;
    bottom: 0;
    z-index: 2;
    background: var(--paper);
    padding: 10px 0;
    box-shadow: 0 12px 0 var(--paper);
  }
  .embedded .main-fields,
  .embedded .deadline,
  .embedded .extra {
    padding: 0;
  }
  .embedded h2 {
    font-size: 17px;
  }
  .embedded .more {
    border-top: 1px solid var(--color-border);
  }
  .embedded .main-fields {
    gap: 12px;
  }
  .embedded .deadline {
    gap: 9px;
  }
  :is(textarea, select):focus,
  .starts :global(input.extra-date:focus) {
    box-shadow: 0 0 0 3px var(--brand-faint);
    border-color: var(--brand-focus);
  }
  :is(.vehicle-link, .more):focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
    border-radius: 12px;
  }
  :is(.vehicle-link, .more):global([data-crm-press]) {
    color: var(--brand-text);
  }
  :is(textarea, select):global([aria-invalid='true']) {
    border-color: var(--color-danger);
  }
  @media (hover: hover) and (pointer: fine) {
    .more:hover,
    .vehicle-link:hover {
      color: var(--brand-text);
    }
    :is(textarea, select):hover:not(:focus) {
      border-color: var(--crm-field-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .more :global(svg),
    .vehicle-link :global(svg:last-child) {
      transition:
        rotate 0.2s var(--ease-brand),
        translate 0.2s var(--ease-brand);
    }
    .vehicle-link:global([data-crm-press]) :global(svg:last-child) {
      translate: 3px 0;
    }
    textarea,
    select {
      transition:
        border-color 0.16s ease,
        background 0.16s ease,
        box-shadow 0.16s ease;
    }
  }
  @container task-editor (width>810px) {
    fieldset {
      grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    }
    .deadline {
      height: 100%;
      gap: 21px;
    }
    .extra {
      grid-column: 1/-1;
    }
    .more-fields {
      grid-template-columns: 1fr 1fr;
    }
    .note {
      grid-row: span 2;
    }
    .note textarea {
      min-height: 144px;
    }
  }
  @container task-editor (width<425px) {
    .starts {
      grid-template-columns: 100%;
    }
    fieldset {
      gap: 11px;
    }
    .attributes {
      grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
      gap: 8px;
    }
    .editor-action-buttons {
      width: 100%;
      gap: 4px;
      justify-content: space-between;
    }
    .editor-action-buttons :global(.crm-action) {
      font-size: 13px;
      padding: 8px 13px;
    }
    .more {
      font-size: 13px;
      gap: 7px;
    }
    .select select:not([multiple]):not([size]) {
      padding-right: 28px;
    }
    .composer .main-fields,
    .composer .deadline {
      gap: 11px;
      padding-block: 14px;
    }
    .composer .deadline h2 {
      font-size: 18px;
    }
    .composer .owner,
    .composer label {
      gap: 6px;
    }
    .composer .extra {
      padding-block: 2px;
    }
    .composer .visibility {
      line-height: 1.32;
    }
    .composer .attributes label {
      gap: 6px;
    }
    .select :global(svg:last-child) {
      right: 8px;
    }
  }
  @container task-editor (width<312px) {
    .main-fields,
    .deadline,
    .extra {
      border-radius: 20px;
    }
    .select:not(.who) select:not([multiple]):not([size]) {
      padding-inline: 7px 23px;
    }
    .editor-action-buttons :global(.crm-action) {
      padding: 8px 10px;
    }
  }
</style>
