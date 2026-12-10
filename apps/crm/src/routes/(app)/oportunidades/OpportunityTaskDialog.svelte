<script lang="ts">
  import { onMount } from 'svelte';
  import { ClipboardList } from 'lucide-svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import TaskForm from '$lib/components/task/TaskForm.svelte';
  import type { OpportunityUser } from '@anm/types';

  let {
    revision,
    title,
    vehicleLabel,
    assigneeId,
    users,
    onclose,
  }: {
    revision: number;
    title: string;
    vehicleLabel?: string | null;
    assigneeId: string;
    users: OpportunityUser[];
    onclose: (saved: boolean) => void;
  } = $props();

  const uid = $props.id();
  let dialog: HTMLDialogElement;
  let busy = $state(false);

  onMount(() => {
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>('[name="title"]')?.focus();
  });

  function finish(saved = false) {
    if (busy && !saved) return;
    dialog.close();
    onclose(saved);
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby={uid}
  class="task-dialog crm-dialog-motion"
  onkeydown={(event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const picker = dialog.querySelector<HTMLElement>('.crm-date-popover:popover-open');
    if (!picker) return;
    event.preventDefault();
    picker.hidePopover();
  }}
  oncancel={(event) => {
    event.preventDefault();
    finish();
  }}
>
  <div class="dialog-body">
    <header>
      <h2 id={uid}><ClipboardList size={20} aria-hidden="true" /> Criar tarefa</h2>
      {#if vehicleLabel}<p>Viatura associada · {vehicleLabel}</p>{/if}
    </header>
    <DialogDismiss ondismiss={() => finish()} disabled={busy} />
    <TaskForm
      creating
      initial={{ title, assigneeId }}
      {users}
      formAction=""
      submitLabel="Criar tarefa"
      redirectOnSuccess={false}
      onCancel={() => finish()}
      onSaved={() => finish(true)}
      onBusyChange={(value) => (busy = value)}
    >
      {#snippet fields()}
        <input type="hidden" name="action" value="task" />
        <input type="hidden" name="revision" value={revision} />
      {/snippet}
    </TaskForm>
  </div>
</dialog>

<style>
  .task-dialog {
    margin: auto;
    width: min(660px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    overflow: auto;
    overscroll-behavior: contain;
    padding: 0;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-card);
    background: var(--color-bg-elevated);
    box-shadow: var(--shadow-floating, 0 22px 65px #0006);
    color: var(--color-text);
  }
  .task-dialog::backdrop {
    background: rgb(0 0 0 / 55%);
  }
  .dialog-body {
    position: relative;
    padding: clamp(16px, 3vw, 26px);
  }
  header {
    margin-bottom: 20px;
    padding-inline-end: 28px;
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 8px;
    font: 720 21px/1.2 var(--font-display);
  }
  header p {
    margin-top: 6px;
    color: var(--color-text-muted);
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  @media (max-width: 600px) {
    .task-dialog :global(.task-form-shell :is(input, select, textarea)) {
      font-size: 16px;
    }
  }
</style>
