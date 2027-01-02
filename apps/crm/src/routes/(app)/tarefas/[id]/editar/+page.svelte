<script lang="ts">
  import { Trash2 } from 'lucide-svelte';
  import { enhance } from '$lib/auth/enhance';
  import { toast } from 'svelte-sonner';
  import { brand } from '$lib/brand/config';
  import { taskReturn } from '../../taskReturn.svelte';
  import TaskForm from '$lib/components/task/TaskForm.svelte';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const t = $derived(data.task);
  const back = taskReturn();

  const initial = $derived({
    boardVersion: t.boardVersion,
    title: t.title,
    description: t.description ?? '',
    status: t.status,
    priority: t.priority,
    assigneeId: t.assigneeId,
    startDate: t.startDate,
    dueDate: t.dueDate,
    dueTime: t.dueTime,
    reminderDate: t.reminderDate,
    recurrence: t.recurrence,
  });

  let deleting = $state(false);
</script>

<svelte:head>
  <title>Editar tarefa · {brand.name}</title>
</svelte:head>
<section class="task-composer">
  <h1>Editar tarefa</h1>
  {#if t.recurrenceParentId}<p>Ocorrência de uma tarefa recorrente</p>{/if}
  {#key data.currentUser.id + ':' + t.id}
    <TaskForm
      {initial}
      back={back()}
      vehicle={t.vehicle}
      users={data.users}
      currentUserId={data.currentUser?.id ?? null}
      submitLabel="Guardar alterações"
    >
      {#snippet extraActions()}
        <form
          method="POST"
          action="?/delete"
          use:enhance={({ cancel }) => {
            if (!window.confirm(`Eliminar a tarefa "${t.title}"?`)) {
              cancel();
              return;
            }
            deleting = true;
            return async ({ result, update }) => {
              try {
                if (result.type === 'redirect') {
                  toast.success('Tarefa eliminada.');
                } else if (result.type === 'failure') {
                  toast.error((result.data as { error?: string } | undefined)?.error ?? 'Falha.');
                }
                await update({ reset: false });
              } finally {
                deleting = false;
              }
            };
          }}
        >
          <button
            type="submit"
            disabled={deleting}
            class="remove"
            style="border-radius: var(--radius-btn);"
          >
            <Trash2 class="h-3.5 w-3.5" />
            Eliminar
          </button>
        </form>
      {/snippet}
    </TaskForm>
  {/key}
</section>

<style>
  .task-composer {
    margin: 14px auto 42px;
    max-width: 980px;
    color: var(--color-text);
    letter-spacing: 0;
  }
  h1 {
    font: 740 clamp(29px, 3.8vw, 48px)/1.18 var(--font-display);
    letter-spacing: -0.03em;
    margin-bottom: 16px;
  }
  p {
    margin-bottom: 14px;
    color: var(--color-text-muted);
    font: 560 13px/1.35 var(--font-sans);
  }
  .remove {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    background: transparent;
    color: var(--color-danger);
    padding: 10px 13px;
    border-radius: 22px;
    font: 650 13px/1.3 var(--font-sans);
  }
  .remove:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  .remove:hover,
  .remove:global([data-crm-press]) {
    background: color-mix(in srgb, var(--color-danger) 11%, transparent);
  }
</style>
