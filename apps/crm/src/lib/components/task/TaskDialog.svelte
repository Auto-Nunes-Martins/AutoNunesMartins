<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { page } from '$app/state';
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import TaskForm from '$lib/components/task/TaskForm.svelte';
  import type { ComponentProps, Snippet } from 'svelte';
  import { isFormDirty } from '$lib/forms/formFeedback';

  let {
    initial,
    appointments = false,
    vehicleLabel,
    users,
    onclose,
    formAction,
    fields,
    quick = false,
  }: {
    initial: ComponentProps<typeof TaskForm>['initial'];
    appointments?: boolean;
    vehicleLabel?: string | null;
    users: ComponentProps<typeof TaskForm>['users'];
    onclose: (saved: boolean) => void;
    formAction: string;
    fields?: Snippet;
    quick?: boolean;
  } = $props();

  const uid = $props.id();
  let dialog: HTMLDialogElement;
  let busy = $state(false);
  let discarding = $state(false);

  onMount(() => {
    dialog.showModal();
    void tick().then(() =>
      dialog.querySelector<HTMLTextAreaElement>('[name="title"]')?.focus({ preventScroll: true }),
    );
  });

  function finish(saved = false) {
    if (busy && !saved) return;
    const form = dialog.querySelector('form');
    if (!saved && form && isFormDirty(form)) {
      discarding = true;
      return;
    }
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
      <h2 id={uid}><ModuleIcon type="tarefas" size={21} /> Criar tarefa</h2>
      {#if vehicleLabel}<p>Viatura associada · {vehicleLabel}</p>{/if}
    </header>
    <DialogDismiss ondismiss={() => finish()} disabled={busy} />
    <TaskForm
      {appointments}
      currentUserId={page.data.currentUser?.id}
      creating
      {initial}
      {fields}
      openDetails={quick}
      localFeedback={quick}
      {users}
      {formAction}
      submitLabel="Criar tarefa"
      redirectOnSuccess={false}
      onCancel={() => finish()}
      onSaved={() => finish(true)}
      onBusyChange={(value) => (busy = value)}
    />
  </div>
</dialog>
<ConfirmDialog
  protectEdits
  bind:open={discarding}
  title="Descartar as alterações desta tarefa?"
  message={quick
    ? 'A tarefa rápida mantém os dados iniciais. Perde apenas as alterações feitas nos detalhes.'
    : 'Se sair, perde os dados que preencheu nesta tarefa.'}
  cancelLabel="Continuar a editar"
  confirmLabel="Descartar"
  onconfirm={() => {
    discarding = false;
    dialog.close();
    onclose(false);
  }}
/>

<style>
  .task-dialog {
    margin: auto;
    width: min(660px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    overflow: auto;
    overscroll-behavior: contain;
    padding: 0;
    border: 1px solid var(--color-border-strong);
    border-radius: 27px;
    background: var(--color-bg-1);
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
