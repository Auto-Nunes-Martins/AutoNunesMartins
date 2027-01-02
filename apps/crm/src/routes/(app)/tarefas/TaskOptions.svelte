<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import {
    CalendarClock,
    CalendarPlus,
    ChevronRight,
    Pencil,
    Trash2,
    RotateCw,
    UsersRound,
  } from 'lucide-svelte';
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { formatDate } from '$lib/utils/format';
  import { watchLocalChanges } from '$lib/forms/formFeedback';
  import { listNavigationCache } from '$lib/lists/navigationCache';
  import TaskWhen from '$lib/components/task/TaskWhen.svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import type { TaskDto } from '$lib/server/tasks';

  let {
    task,
    standby,
    deadline,
    appointments,
    onclose,
    onremove,
    onsaved,
  }: {
    task: TaskDto;
    standby: boolean;
    deadline: boolean;
    appointments: boolean;
    onclose: () => void;
    onremove: () => void;
    onsaved: (label: string) => Promise<void>;
  } = $props();
  let dialog: HTMLDialogElement;
  let heading: HTMLHeadingElement;
  let date = $state(untrack(() => task.dueDate?.slice(0, 10) ?? ''));
  let time = $state(untrack(() => task.dueTime ?? ''));
  let busy = $state(false),
    failed = $state(''),
    conflict = $state(false);
  let confirmLeave = $state(false);
  let editing = $state(untrack(() => deadline));
  const dirty = $derived(
    date !== (task.dueDate?.slice(0, 10) ?? '') || (date ? time : '') !== (task.dueTime ?? ''),
  );
  const recurring = $derived(task.recurrence !== 'NONE');
  const action = $derived(task.dueDate ? 'Alterar prazo' : 'Marcar prazo');
  const outside = $derived(
    date &&
      ((task.reminderDate && date < task.reminderDate.slice(0, 10)) ||
        (task.startDate && date < task.startDate.slice(0, 10))),
  );
  onMount(() => {
    dialog.showModal();
    heading.focus({ preventScroll: true });
    const stop = watchLocalChanges(() => busy || (dirty && !conflict));
    return () => {
      stop();
      dialog.close();
    };
  });
  function close() {
    if (busy) return;
    if (dirty && !conflict) {
      confirmLeave = true;
      return;
    }
    onclose();
  }
  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!dirty || busy || conflict || (!date && recurring)) return;
    busy = true;
    failed = '';
    try {
      const res = await sessionFetch(
        crmPath('/tarefas/' + encodeURIComponent(task.id) + '/prazo'),
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            dueDate: date || null,
            ...((appointments || task.dueTime) && { dueTime: date && time ? time : null }),
            expectedVersion: task.boardVersion,
          }),
        },
      );
      if (!dialog?.isConnected) return;
      const reply = await res.json().catch(() => null);
      if (!res.ok || !reply?.ok) {
        conflict = res.status === 409 || res.status === 404 || res.status >= 500 || !reply;
        failed =
          typeof reply?.error === 'string' ? reply.error : 'Não foi possível confirmar o prazo.';
        return;
      }
      listNavigationCache.clear();
      await onsaved(
        date ? 'Novo prazo · ' + formatDate(date) + (time ? ' às ' + time : '') : 'Prazo retirado',
      );
    } catch {
      failed = 'A resposta não chegou. Verifique a agenda antes de voltar a alterar o prazo.';
      conflict = true;
    } finally {
      busy = false;
    }
  }
</script>

<dialog
  class="crm-composed"
  bind:this={dialog}
  aria-labelledby="task-operation"
  oncancel={(e) => {
    e.preventDefault();
    if (confirmLeave) confirmLeave = false;
    else close();
  }}
>
  <div class="sheet">
    <DialogDismiss ondismiss={close} disabled={busy} />
    <h2 tabindex="-1" bind:this={heading} id="task-operation">
      {editing ? action : 'Opções da tarefa'}
    </h2>
    <h3>{task.title}</h3>
    <p class="who">
      <UsersRound size={15} aria-hidden="true" />{task.assignee?.name ??
        'Geral · Toda a equipa'}{#if recurring}<RotateCw
          size={15}
          aria-hidden="true"
        />Recorrente{/if}
    </p>
    {#if confirmLeave}
      <p role="alert">As alterações ao prazo ainda não foram guardadas.</p>
      <div class="responses">
        <button type="button" class="secondary" onclick={onclose}>Sair sem guardar</button>
        <button type="button" class="strong" onclick={() => (confirmLeave = false)}
          >Continuar a editar</button
        >
      </div>
    {:else if editing}
      <form onsubmit={save}>
        <fieldset disabled={busy || conflict}>
          <TaskWhen
            bind:dueDate={date}
            bind:dueTime={time}
            required={recurring}
            appointments={appointments || !!task.dueTime}
          />
          {#if task.reminderDate || task.startDate}
            <div class="details">
              {#if task.startDate}<p>Mantém o início a {formatDate(task.startDate)}.</p>{/if}
              {#if task.reminderDate}<p>
                  Mantém o lembrete de {formatDate(task.reminderDate)}.
                </p>{/if}
              {#if outside}<p class="notice">
                  O novo prazo é anterior a uma destas datas. Pode ajustá-las em «Editar tarefa».
                </p>{/if}
            </div>
          {/if}
          {#if recurring}<p>O prazo serve de referência para a próxima ocorrência.</p>{/if}
        </fieldset>
        {#if failed}<p class="notice" role="alert">{failed}</p>{/if}
        {#if conflict}
          <button type="button" class="strong" onclick={() => onsaved('Agenda atualizada')}
            >Atualizar agenda</button
          >
        {:else}
          <button type="submit" class="strong" disabled={busy || !dirty || (!date && recurring)}
            >{busy ? 'A guardar…' : date ? 'Guardar prazo' : 'Retirar prazo'}</button
          >
        {/if}
      </form>
    {:else}
      {#if task.description}<p class="text">{task.description}</p>{/if}
      <div class="options">
        {#if task.status !== 'DONE'}
          <button
            type="button"
            onclick={async () => {
              editing = true;
              await tick();
              heading.focus();
            }}
          >
            {#if task.dueDate}<CalendarClock size={18} aria-hidden="true" />{:else}<CalendarPlus
                size={18}
                aria-hidden="true"
              />{/if}{action}<ChevronRight size={17} aria-hidden="true" />
          </button>
        {/if}
        <a href={crmPath('/tarefas/' + encodeURIComponent(task.id) + '/editar')}
          ><Pencil size={18} aria-hidden="true" />Editar tarefa<ChevronRight
            size={17}
            aria-hidden="true"
          /></a
        >
        <button class="remove" type="button" onclick={onremove}
          ><Trash2 size={17} aria-hidden="true" />{standby
            ? 'Cancelar próxima ocorrência'
            : 'Eliminar tarefa'}</button
        >
      </div>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    width: min(456px, 100% - 24px);
    max-width: 100%;
    max-height: min(90dvh, 100vh - 26px);
    border: 0;
    border-radius: 28px;
    padding: 0;
    margin: auto;
    background: var(--color-bg-1);
    color: var(--color-text);
    overscroll-behavior: contain;
  }
  dialog::backdrop {
    background: rgb(8 10 16/0.55);
  }
  .sheet {
    padding: 24px;
    position: relative;
    font: 550 14px/1.44 var(--font-sans);
    letter-spacing: 0;
    overflow-wrap: anywhere;
    display: grid;
    min-width: 0;
    gap: 12px;
  }
  h2 {
    margin: 2px 40px 6px 0;
    font: 740 24px/1.2 var(--font-display);
    letter-spacing: -0.024em;
    outline: none;
  }
  h3 {
    font: 670 16px/1.4 var(--font-sans);
  }
  .who {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
    font-size: 13px;
    font-weight: 580;
    margin: -6px 0 3px;
  }
  p {
    color: var(--color-text-muted);
  }
  .text {
    max-height: 24dvh;
    overflow: auto;
    white-space: pre-wrap;
  }
  .notice,
  .remove {
    color: var(--color-danger);
  }
  .options,
  .responses,
  form,
  fieldset {
    display: grid;
    min-width: 0;
    gap: 14px;
  }
  .options {
    gap: 4px;
  }
  .options :global(svg:last-child:not(:only-child)) {
    margin-left: auto;
  }
  button,
  a {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 47px;
    font: 650 14px/1.3 var(--font-sans);
    padding: 10px 12px;
    cursor: pointer;
    border-radius: 15px;
    text-align: left;
  }
  .remove {
    margin-top: 7px;
  }
  .secondary,
  .strong {
    justify-content: center;
    text-align: center;
    border-radius: 26px;
  }
  .strong {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  button:disabled {
    opacity: 0.55;
    cursor: default;
  }
  :is(button, a):focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  @media (hover: hover) and (pointer: fine) {
    :is(button:not(:disabled), a):hover {
      background: var(--color-interaction-hover);
      color: var(--color-text);
    }
    .strong:not(:disabled):hover {
      background: var(--action);
      color: var(--action-ink);
    }
    .remove:not(:disabled):hover {
      color: var(--color-danger);
    }
  }
  :is(button, a):global([data-crm-press]) {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  @media (max-width: 600px) {
    dialog {
      margin: auto auto max(10px, env(safe-area-inset-bottom));
      width: calc(100% - 16px);
      max-height: calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    }
    .sheet {
      padding: 20px 17px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    dialog[open] {
      animation: lift 0.22s var(--ease-brand);
    }
    @keyframes lift {
      from {
        opacity: 0.2;
        translate: 0 12px;
      }
    }
    button,
    a {
      transition:
        background 0.16s ease,
        color 0.16s ease;
    }
  }
</style>
