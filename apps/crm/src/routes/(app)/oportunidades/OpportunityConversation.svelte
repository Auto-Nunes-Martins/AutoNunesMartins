<script lang="ts">
  import { appointmentState, lisbonClock, todayLabel } from '$lib/components/task/lisbonClock';
  import {
    ArrowRight,
    ArrowUp,
    NotebookPen,
    Reply,
    CalendarClock,
    CarFront,
    Check,
    CircleAlert,
    LoaderCircle,
    History,
    MailPlus,
    Paperclip,
    Phone,
    X,
    RefreshCw,
    Send,
    Trash2,
    SlidersHorizontal,
    UserRound,
  } from 'lucide-svelte';
  import RequestContext from './RequestContext.svelte';
  import CallNumber from '$lib/components/common/CallNumber.svelte';
  import { crmPath } from '$lib/paths';
  import { goto, invalidateAll } from '$app/navigation';
  import { onDestroy, onMount, tick } from 'svelte';
  import { enhance } from '$lib/auth/enhance';
  import type { SubmitFunction } from '@sveltejs/kit';
  import Button from '$lib/components/common/Button.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import StaffAvatar from '$lib/components/common/StaffAvatar.svelte';
  import OpportunityDisclosure from './OpportunityDisclosure.svelte';
  import OpportunityMessages from './OpportunityMessages.svelte';
  import OpportunityTaskDialog from './OpportunityTaskDialog.svelte';
  import OpportunityJourney from './OpportunityJourney.svelte';
  import OpportunityCustomer from './OpportunityCustomer.svelte';
  import { watchLocalChanges } from '$lib/forms/formFeedback';
  import type { IconComponent } from '$lib/types/ui';
  import type {
    OpportunityDetail,
    OpportunityEmailStatus,
    OpportunityHistoryQuery,
    OpportunityMessageReference,
    OpportunityOptions,
  } from '@anm/types';
  import type { VehicleListItem } from '$lib/server/vehicles';
  import type { ActionData } from './$types';

  let {
    item,
    rememberNext,
    continueTo,
    options,
    detail,
    draftId,
    vehicles,
    vehicleQuery,
    history = { vista: 'conversa' },
    startReply = false,
    activity,
    outcome,
    inboxWaiting,
    form,
  }: {
    item: OpportunityDetail;
    rememberNext?: () => void;
    continueTo?: { url: string; name: string };
    options: OpportunityOptions;
    detail: string;
    draftId: string;
    vehicles: VehicleListItem[];
    vehicleQuery: string;
    history?: OpportunityHistoryQuery;
    startReply?: boolean;
    activity?: {
      events: OpportunityDetail['events'];
      before: string | null;
      older: boolean;
    } | null;
    outcome?: string | null;
    inboxWaiting?: number;
    form: ActionData;
  } = $props();

  let postponing = $state(false);
  let resolution = $state<HTMLElement>();
  let noting = $state(false);
  let internalNote = $state('');
  const earliest = $derived.by(() => {
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(
      new Date(),
    );
    const due = item.nextTask?.dueDate?.slice(0, 10);
    return due && due >= today
      ? new Date(Date.parse(due) + 86400000).toISOString().slice(0, 10)
      : today;
  });
  let saving = $state('');
  let composing = $state(false);
  let managing = $state(false);
  let stageChoice = $state<string>();
  let stagePicker = $state<HTMLSelectElement>();
  async function reviewStage(id: string) {
    managing = true;
    stageChoice = id;
    await tick();
    stagePicker?.focus({ preventScroll: true });
    stagePicker?.scrollIntoView({ block: 'nearest' });
  }
  let taskDialogOpen = $state(false);
  let taskTrigger: HTMLElement | null = null;
  let taskSummary = $state<HTMLElement>();
  let linkingVehicle = $state(false);
  let closing = $state(false);
  let contactOpen = $state(false);
  let contactInput = $state<HTMLTextAreaElement>();
  onMount(() => {
    if (location.hash !== '#novo-contacto' || !open) return;
    contactOpen = true;
    void tick().then(() => {
      if (!contactInput || disposed) return;
      contactInput.focus({ preventScroll: true });
      contactInput.scrollIntoView({ block: 'nearest' });
    });
  });
  let contactNote = $state<string>();
  let lossReason = $state<string>();
  let customerEdited = $state(false);
  let separate = $state(false);
  let confirmingDiscard = $state(false);
  let fileError = $state('');
  let newEmailButton = $state<HTMLButtonElement>();
  let refreshing = $state(false);
  let refreshMessage = $state('');
  let selectedReply = $state<OpportunityMessageReference>();
  let latestSendStatus = $state<OpportunityEmailStatus>();
  let dismissedEmailForm = $state.raw<ActionData>();
  const open = $derived(item.state === 'OPEN');
  const activeEmailForm = $derived(form?.action === 'email' && form !== dismissedEmailForm);
  const emailStatus = $derived(
    activeEmailForm && form && 'emailStatus' in form ? form.emailStatus : latestSendStatus,
  );
  const formError = $derived(form && 'error' in form ? form.error : null);
  const formFields = $derived(
    (form && 'fields' in form ? form.fields : undefined) as Record<string, string> | undefined,
  );
  const dates = new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Lisbon',
  });
  const calendar = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium', timeZone: 'UTC' });
  const statuses = $derived<Record<OpportunityEmailStatus, string>>(
    options.email.inbox
      ? {
          PENDING: 'A confirmar o envio',
          ACCEPTED: 'Email enviado',
          DELIVERED: 'Entregue ao servidor destinatário',
          FAILED: 'Falha no envio ou na entrega',
          UNCERTAIN: 'Envio por confirmar',
        }
      : {
          PENDING: 'A confirmar com o Resend',
          ACCEPTED: 'Aceite pelo Resend',
          DELIVERED: 'Entregue ao servidor destinatário',
          FAILED: 'Envio ou entrega falhou',
          UNCERTAIN: 'Envio por confirmar',
        },
  );
  const emails = $derived(
    item.events.filter(({ kind }) => ['WEB', 'INBOUND_EMAIL', 'OUTBOUND_EMAIL'].includes(kind)),
  );
  const retainedId = $derived(
    activeEmailForm && formError ? formFields?.replyToEventId : undefined,
  );
  const retainedMessage = $derived(emails.find((entry) => entry.id === retainedId));
  const currentReply = $derived(
    separate
      ? undefined
      : (selectedReply ??
          (retainedId
            ? retainedMessage && {
                id: retainedId,
                name:
                  retainedMessage.actor?.name ??
                  retainedMessage.senderName ??
                  (retainedMessage.kind === 'OUTBOUND_EMAIL' ? 'Equipa do stand' : item.buyerName),
                subject: retainedMessage.subject,
                createdAt: retainedMessage.createdAt,
              }
            : item.latestReceived)),
  );
  const replyId = $derived(separate ? undefined : (currentReply?.id ?? retainedId));
  let messages = $state<ReturnType<typeof OpportunityMessages>>();
  const latest = $derived(emails.find((entry) => entry.id === item.latestReceived?.id));
  const replyBlocked = $derived(!!(latest?.replyRestricted || latest?.unavailable));
  type Draft = {
    id: string;
    target?: OpportunityMessageReference;
    body?: string;
    subject?: string;
    files?: File[];
    checking?: boolean;
  };
  let drafts = $state<Record<string, Draft>>({});
  const draftKey = $derived(replyId ?? 'new');
  const draft = $derived(drafts[draftKey]);
  const written = $derived(
    Object.entries(drafts).filter(
      ([, entry]) => entry.body?.trim() || entry.files?.length || entry.subject?.trim(),
    ),
  );
  const hasDraft = $derived(written.length > 0);
  const otherChanges = $derived(
    hasDraft || !!internalNote.trim() || customerEdited || !!contactNote?.trim(),
  );
  const canDiscard = $derived(written.some(([key]) => key === draftKey));
  const resting = $derived(written.filter(([key]) => !composing || key !== draftKey));
  const conversationLink = $derived(
    detail + (history.conversa ? '&conversa=' + encodeURIComponent(history.conversa) : ''),
  );
  // The page is keyed by opportunity. Paging through the same history leaves
  // the composer mounted, unlike a reload or following another customer.
  onMount(() =>
    watchLocalChanges(
      (destination) =>
        (otherChanges || !!lossReason?.trim()) &&
        open &&
        !(
          destination?.pathname === location.pathname &&
          destination.searchParams.get('id') === item.id &&
          !destination.searchParams.has('caixa')
        ),
    ),
  );

  let previousThread: string | undefined;
  $effect(() => {
    const thread = history.conversa;
    if (previousThread !== thread) {
      previousThread = thread;
      composing = false;
      selectedReply = undefined;
      separate = false;
      fileError = '';
    }
  });
  $effect(() => {
    for (const [key, pending] of Object.entries(drafts)) {
      if (!pending.checking) continue;
      const current = emails.find((message) => message.id === pending.id)?.emailStatus;
      if (current === 'ACCEPTED' || current === 'DELIVERED') {
        delete drafts[key];
        if (key === draftKey) composing = false;
      } else if (current === 'FAILED') {
        drafts[key] = { ...pending, checking: false, id: crypto.randomUUID() };
      }
    }
  });

  function chooseFiles(input: HTMLInputElement) {
    const files = [...(draft?.files ?? []), ...Array.from(input.files ?? [])];
    input.value = '';
    if (
      files.length > 5 ||
      files.some(
        (file) =>
          !file.size ||
          file.size > 4194304 ||
          file.name.length > 120 ||
          !/\.(pdf|jpe?g|png|webp)$/i.test(file.name),
      ) ||
      files.reduce((total, file) => total + file.size, 0) > 8388608
    ) {
      fileError =
        'Escolha até 5 ficheiros PDF, JPG, PNG ou WebP. O limite é de 4 MB por ficheiro e 8 MB no total.';
      return;
    }
    fileError = '';
    drafts[draftKey] = {
      id: draft?.id ?? draftId,
      ...draft,
      target: currentReply ?? undefined,
      files,
    };
  }
  function editDraft(field: 'subject' | 'body', value: string) {
    drafts[draftKey] = {
      id: draft?.id ?? ((activeEmailForm && formFields?.draftId) || draftId),
      ...draft,
      target: currentReply ?? undefined,
      [field]: value,
    };
  }
  const baseSubject = $derived((currentReply?.subject || item.subject).replace(/[\r\n]+/g, ' '));
  const subject = $derived(
    (separate
      ? item.subject
      : /^re:/i.test(baseSubject)
        ? baseSubject
        : `Re: ${baseSubject}`
    ).slice(0, 180),
  );
  const olderHistory = $derived(Boolean(history.antes || history.mensagem));
  const canSell = $derived(
    open && item.vehicle && ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(item.vehicle.status),
  );
  const completeBuyer = $derived(
    !!(canSell && item.vehicle && item.contactPhone && !item.suggestedCustomerId),
  );
  const contactPhone = $derived(item.contactPhone ?? item.customer?.phone);
  const phoneOnly = $derived(
    !!item.contactPhone && !item.buyerEmail && !emails.length && !item.threads?.length,
  );
  const task = $derived(item.nextTask);
  const canCreateTask = $derived(open && (!task || task.status === 'DONE'));
  const taskHref = $derived(
    task?.editable && task.id ? crmPath('/tarefas/' + task.id + '/editar') : undefined,
  );
  const urgentTask = $derived(open && item.overdue && !!taskHref);
  const mailto = $derived(
    item.buyerEmail
      ? `mailto:${encodeURIComponent(item.buyerEmail)}?subject=${encodeURIComponent(subject)}`
      : undefined,
  );
  const [detailPath, detailQuery] = $derived(detail.split('?'));
  const detailParams = $derived([...new URLSearchParams(detailQuery).entries()]);
  const primaryAction = $derived(
    urgentTask
      ? 'task'
      : item.needsReply && mailto
        ? 'reply'
        : canCreateTask
          ? 'create-task'
          : taskHref
            ? 'task'
            : mailto
              ? 'reply'
              : canSell
                ? 'sale'
                : undefined,
  );

  // Kit associates form results with a pathname. Two different requests here
  // share that path, so also check the lifetime of this keyed conversation.
  let disposed = false;
  onDestroy(() => (disposed = true));

  function pending(action: string): SubmitFunction {
    return ({ cancel, formData }) => {
      if (disposed || saving || (action === 'email' && (fileError || draft?.checking))) {
        cancel();
        return;
      }
      if (action === 'follow-up') rememberNext?.();
      saving = action;
      const sentDraft = draftKey;
      const emailId = action === 'email' ? formData.get('draftId') : null;
      if (action === 'email') {
        latestSendStatus = undefined;
        formData.delete('attachments');
        for (const file of draft?.files ?? []) formData.append('attachments', file);
      }
      return async ({ result, update }) => {
        try {
          if (disposed) return;
          const restoreFocus = !!emailId && !!document.activeElement?.closest('#responder');
          const status =
            action === 'email' && result.type === 'success'
              ? (result.data as { emailStatus?: OpportunityEmailStatus })?.emailStatus
              : undefined;
          const awaitingConfirmation = status === 'PENDING' || status === 'UNCERTAIN';
          // Check again after refreshing the data, before applying feedback or
          // moving focus. A different request may have opened during the fetch.
          if (result.type === 'success') await invalidateAll();
          if (disposed) return;
          await update({
            reset: result.type === 'success' && !awaitingConfirmation,
            invalidateAll: false,
          });
          if (disposed) return;
          if (action === 'follow-up' || action === 'note') {
            if (result.type === 'success') {
              if (action === 'follow-up') postponing = false;
              else {
                noting = false;
                internalNote = '';
              }
            }
            await tick();
            resolution?.focus({ preventScroll: true });
            resolution?.scrollIntoView({ block: 'nearest' });
          }
          if (action === 'stage' && result.type === 'success') stageChoice = undefined;
          if (action === 'contact' && result.type === 'success') contactNote = undefined;
          if (action === 'email' && result.type === 'failure') {
            const fields = (result.data as { fields?: Record<string, string> } | undefined)?.fields;
            if (fields?.draftId) drafts[sentDraft] = { ...drafts[sentDraft], id: fields.draftId };
            await tick();
            document.querySelector<HTMLElement>('#responder [role="alert"]')?.focus();
          }
          if (action === 'email' && result.type === 'success') {
            if (awaitingConfirmation) {
              const original = drafts[sentDraft];
              if (original) drafts[sentDraft] = { ...original, checking: true };
              await tick();
              document.getElementById('email-check')?.focus();
              return;
            }
            composing = false;
            separate = false;
            selectedReply = undefined;
            delete drafts[sentDraft];
            if (olderHistory || (history.conversa && sentDraft === 'new')) {
              latestSendStatus = status;
              await goto((sentDraft === 'new' ? detail : conversationLink) + '#history-title', {
                replaceState: true,
              });
            }
            if (restoreFocus) {
              await tick();
              (
                document.getElementById('email-' + emailId) ??
                document.getElementById('email-feedback')
              )?.focus();
            }
          }
        } finally {
          saving = '';
        }
      };
    };
  }

  $effect(() => {
    if (activeEmailForm && formError) {
      composing = true;
      if (formFields?.replyToEventId === '') separate = true;
    }
    if (form?.action === 'lost' && formError) {
      managing = true;
      closing = true;
    }
    if (vehicleQuery || form?.action === 'vehicle') {
      managing = true;
      linkingVehicle = true;
    } else if (form?.action === 'contact' && formError) {
      contactOpen = true;
    } else if (form?.action === 'owner' || form?.action === 'stage') {
      managing = true;
    }
  });

  async function closeTaskDialog(saved: boolean) {
    taskDialogOpen = false;
    await tick();
    if (saved && taskSummary) {
      (
        taskSummary.closest('.conversation')?.querySelector<HTMLElement>('.linked-task') ??
        taskSummary
      ).focus();
    } else {
      taskTrigger?.focus();
    }
  }

  let started = false;
  $effect(() => {
    if (startReply && !started && open && item.buyerEmail && options.email.outgoing) {
      started = true;
      void reply();
    }
  });

  function closeReply() {
    if (saving) return;
    composing = false;
  }
  function discard() {
    confirmingDiscard = false;
    delete drafts[draftKey];
    dismissedEmailForm = form;
    fileError = '';
    void foldReply();
  }
  async function foldReply() {
    closeReply();
    await tick();
    (
      (separate ? newEmailButton : document.getElementById('reply-' + replyId)) ??
      document.querySelector<HTMLElement>('.headline-actions a[href*="responder"]')
    )?.focus();
  }
  async function reply(target?: OpportunityMessageReference, fresh = false, askPhone = false) {
    if (saving) return;
    if (target && history.conversa && !emails.some((entry) => entry.id === target.id)) {
      await goto(detail + '&mensagem=' + encodeURIComponent(target.id) + '#history-title');
      await tick();
      if (!emails.some((entry) => entry.id === target.id)) return;
    }
    separate = fresh || (!target && replyBlocked);
    fileError = '';
    const next = separate ? undefined : (target ?? item.latestReceived);
    const key = next?.id ?? 'new';
    if (!drafts[key]) drafts[key] = { id: crypto.randomUUID(), target: next ?? undefined };
    if (askPhone && !drafts[key].checking) {
      const request =
        'Pode indicar-nos o seu número de telefone e a melhor altura para entrarmos em contacto?';
      const written = drafts[key].body?.trimEnd();
      if (!written?.includes(request))
        drafts[key].body = written
          ? written + '\n\n' + request
          : 'Olá,\n\n' + request + '\n\nObrigado.';
    }
    selectedReply = next ?? undefined;
    latestSendStatus = undefined;
    dismissedEmailForm = form;
    composing = true;
    await tick();
    const body = document.querySelector<HTMLTextAreaElement>('#responder textarea[name="body"]');
    const focus = document.getElementById('email-check') ?? body;
    focus?.focus({ preventScroll: true });
    focus?.scrollIntoView({ block: 'nearest' });
  }

  const refreshHistory: SubmitFunction = ({ cancel }) => {
    if (refreshing || saving) {
      cancel();
      return;
    }
    refreshing = true;
    refreshMessage = '';
    async function reload(synced: boolean, partial = false) {
      try {
        await invalidateAll();
        refreshMessage = !synced
          ? 'Algumas mensagens podem estar em falta. Volta a atualizar o email.'
          : partial
            ? 'Há mais conversas a carregar. Atualiza o email para continuar.'
            : 'Histórico atualizado.';
      } catch {
        refreshMessage = 'Não foi possível atualizar o histórico.';
      } finally {
        refreshing = false;
      }
    }
    if (!options.email.inbox) {
      cancel();
      void reload(true);
      return;
    }
    return async ({ result }) => {
      if (result.type !== 'success') return reload(false);
      return reload(!result.data?.unavailable, !!result.data?.partial);
    };
  };
</script>

{#snippet actionFields(action: string)}
  <input type="hidden" name="action" value={action} />
  <input type="hidden" name="revision" value={item.revision} />
{/snippet}

{#snippet actionFeedback(action: string)}
  {#if form?.action === action && formError}
    <p class="feedback problem" role="alert">
      <CircleAlert size={16} aria-hidden="true" />
      {formError}
    </p>
  {:else if form?.action === action && 'saved' in form && form.saved}
    <p class="feedback good" role="status">
      <Check size={16} aria-hidden="true" /> Alteração guardada.
    </p>
  {/if}
{/snippet}

{#snippet saveLabel(Icon: IconComponent, label: string, action: string)}
  <span class="action-icon" aria-hidden="true">
    {#if saving === action}<LoaderCircle class="spinner" size={16} />
    {:else}<Icon size={16} />{/if}
  </span>
  {label}
{/snippet}

{#snippet emailComposer()}
  <div class="composer" id="responder">
    <div class="compose-recipient">
      <p><strong>Para</strong> {item.buyerName} <span>{item.buyerEmail}</span></p>
      {#if currentReply}<p>
          <strong>Em resposta a</strong>
          {currentReply.name} · {currentReply.subject || '(Sem assunto)'} · {dates.format(
            new Date(currentReply.createdAt),
          )}
        </p>{/if}
    </div>
    <form
      method="POST"
      enctype="multipart/form-data"
      use:enhance={pending('email')}
      aria-busy={saving === 'email'}
    >
      {@render actionFields('email')}
      <input type="hidden" name="replyToEventId" value={replyId ?? ''} />
      <input
        type="hidden"
        name="draftId"
        value={draft?.id ?? ((activeEmailForm && formFields?.draftId) || draftId)}
      />
      <label
        >Assunto <input
          name="subject"
          readonly={saving === 'email' || draft?.checking}
          required
          maxlength="180"
          value={draft?.subject ?? (activeEmailForm ? formFields?.subject : undefined) ?? subject}
          oninput={(event) => editDraft('subject', event.currentTarget.value)}
        /></label
      >
      <label
        >Mensagem <textarea
          name="body"
          readonly={saving === 'email' || draft?.checking}
          rows="5"
          required
          maxlength="10000"
          value={draft?.body ?? (activeEmailForm ? formFields?.body : undefined) ?? ''}
          oninput={(event) => editDraft('body', event.currentTarget.value)}
        ></textarea></label
      >
      {#if options.email.inbox}
        <div class="attachments">
          <label class="choose">
            <Paperclip size={15} /> Anexar ficheiros
            <input
              type="file"
              name="attachments"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              disabled={!!saving || draft?.checking}
              onchange={(e) => chooseFiles(e.currentTarget)}
            />
          </label>
          <span>Até 5 imagens ou PDF · 4 MB cada · 8 MB no total</span>
          {#each draft?.files ?? [] as file, index}
            <button
              type="button"
              disabled={!!saving || draft?.checking}
              aria-label={'Remover ' + file.name}
              onclick={() => {
                draft?.files?.splice(index, 1);
                fileError = '';
              }}>{file.name} <X size={15} /></button
            >
          {/each}
          {#if fileError}
            <p class="problem" role="alert">{fileError}</p>
            <button type="button" onclick={() => (fileError = '')}
              >Continuar sem estes ficheiros</button
            >
          {/if}
        </div>
      {/if}
      {#if draft?.checking}
        <p id="email-check" tabindex="-1" class="email-feedback problem" role="status">
          Ainda não foi possível confirmar o envio. Atualiza o histórico antes de voltar a escrever.
          Podes consultar esta cópia enquanto o pedido estiver aberto.
        </p>
      {/if}
      <div class="composer-actions">
        <Button type="submit" disabled={!!saving || !!fileError || draft?.checking}
          >{@render saveLabel(Send, 'Enviar email', 'email')}</Button
        >
        <button
          type="button"
          class="fold"
          onclick={foldReply}
          disabled={!!saving}
          aria-label="Fechar resposta"
          title="Fechar resposta"
        >
          <X size={17} aria-hidden="true" /><span>Fechar<span>&nbsp;resposta</span></span>
        </button>
        {#if canDiscard}
          <button
            type="button"
            class="discard"
            onclick={() => (confirmingDiscard = true)}
            disabled={!!saving}
            aria-label="Descartar"
            title="Descartar esta cópia"
          >
            <Trash2 size={16} aria-hidden="true" /><span>Descartar</span>
          </button>
        {/if}
      </div>
      {#if activeEmailForm && formError}<p
          class="email-feedback problem"
          role="alert"
          tabindex="-1"
        >
          {formError}
        </p>{/if}
      <p class="hint">
        {options.email.inbox
          ? 'Envio por ' + options.email.standMailbox + '. As respostas ficam neste pedido.'
          : options.email.inboundConfigured
            ? 'As respostas encaminhadas pelo Resend aparecem nesta conversa.'
            : 'As respostas seguem para a caixa do stand.'}
      </p>
    </form>
  </div>
{/snippet}

<section class="conversation" data-request={item.id} aria-label="Ficha do pedido" id="pedido">
  <div class="dialogue">
    <header class="heading">
      <RequestContext
        {item}
        message={latest
          ? {
              receivedAt: latest.createdAt,
              channel: latest.kind === 'WEB' ? 'website' : 'email',
              excerpt: latest.unavailable ? null : latest.body,
            }
          : null}
        sale={item.state === 'WON' && item.sale && !item.sale.cancelledAt
          ? crmPath('/vendas/' + item.sale.id)
          : undefined}
        href={item.contactPhone && !latest
          ? conversationLink + '&registos=recentes#registos'
          : detail +
            (latest ? '&mensagem=' + encodeURIComponent(latest.id) : '') +
            '#history-title'}
        openMessage={(event) => {
          if (
            !messages ||
            !latest ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.shiftKey
          )
            return;
          event.preventDefault();
          void messages.showMessage(latest.id);
        }}
      >
        {#snippet email()}
          {#if mailto && options.email.inbox}
            {#if open && options.email.outgoing}
              <button
                type="button"
                class="buyer-email"
                title="Escrever no CRM"
                onclick={() => void reply(undefined, true)}
              >
                {item.buyerEmail}
              </button>
            {:else}
              <p class="buyer-email">{item.buyerEmail}</p>
            {/if}
          {:else if mailto}
            <a class="buyer-email" href={mailto}>{item.buyerEmail}</a>
          {:else}
            <p class="buyer-email">
              {item.contactPhone
                ? item.buyerName === item.contactPhone
                  ? 'Nome por indicar'
                  : item.contactPhone
                : 'Sem email disponível'}
            </p>
          {/if}
        {/snippet}
      </RequestContext>

      {#if task}
        <div
          class="task-summary"
          class:archived={!open}
          class:urgent={item.overdue}
          bind:this={taskSummary}
          tabindex="-1"
        >
          <div class="commitment">
            {#if !open}<span class="closed-context"
                >{task.status === 'DONE'
                  ? 'Histórico · Tarefa concluída'
                  : 'Tarefa ainda aberta · Rever seguimento'}</span
              >{/if}
            <strong>{task.title}</strong>
            <span>
              {#if task.status === 'DONE'}{open ? 'Concluída' : 'Histórico'}
              {:else if item.overdue}<span class="overdue">Em atraso</span>
              {:else if item.dueToday}{todayLabel(
                  appointmentState(task, $lisbonClock),
                )}{:else if !task.dueDate}Sem prazo{/if}
              {#if task.dueDate && !item.dueToday && task.status !== 'DONE'}{item.overdue
                  ? ' · '
                  : 'Prazo · '}{calendar.format(new Date(task.dueDate))}{/if}
              {#if task.dueTime && task.status !== 'DONE'}
                · {task.dueTime}{/if}
              {#if task.assignee && task.assignee.id !== item.owner?.id}
                · Tarefa de {task.assignee.name}
              {:else if task.assignee}<span class="sr-only"> · Tarefa de {task.assignee.name}</span>
              {:else if open}<span> · Tarefa geral</span>{/if}
            </span>
          </div>
          {#if contactPhone && open && task.status !== 'DONE'}
            <CallNumber phone={contactPhone} primary={/ligar|telefon|chamada/i.test(task.title)} />
          {/if}
          {#if open && task.editable && task.id && task.version != null && task.status !== 'DONE'}
            <form
              method="POST"
              class="resolve"
              use:enhance={pending('follow-up')}
              aria-busy={saving === 'follow-up'}
            >
              {@render actionFields('follow-up')}
              <input type="hidden" name="version" value={task.version} />
              <input type="hidden" name="taskId" value={task.id} />
              <div class="decisions">
                <button
                  type="submit"
                  name="operation"
                  value="complete"
                  disabled={!!saving || postponing}
                  class="record"
                  formnovalidate
                >
                  <Check size={17} /> Concluir
                </button>
                <button
                  type="button"
                  class="defer"
                  disabled={!!saving}
                  aria-expanded={postponing}
                  onclick={() => (postponing = !postponing)}
                  ><CalendarClock size={16} />Adiar</button
                >
                {#if taskHref}<a class="linked-task" href={taskHref}>Abrir tarefa</a>{/if}
              </div>
              <div class="deadline" inert={!postponing} class:open={postponing}>
                <div>
                  <div class="date-line">
                    <label
                      ><span>Novo prazo</span><input
                        type="date"
                        name="deadline"
                        required
                        disabled={!postponing}
                        min={earliest}
                        value={earliest}
                      /></label
                    >
                    <button
                      type="submit"
                      class="finish"
                      name="operation"
                      value="postpone"
                      disabled={!!saving || !postponing}>Guardar prazo</button
                    >
                    {#if task.dueTime}<span
                        >Mantém a hora das {task.dueTime}. Para a alterar, edita a tarefa.</span
                      >{:else}<span>Se houver lembrete, acompanha a mudança de prazo.</span>{/if}
                  </div>
                </div>
              </div>
            </form>
          {/if}
        </div>
      {/if}
      {#if contactPhone && (!open || !task || task.status === 'DONE')}
        <CallNumber phone={contactPhone} />
      {/if}
      {#if form?.action === 'follow-up' || form?.action === 'note'}
        <div class="resolution" tabindex="-1" bind:this={resolution}>
          {#if formError}<p role="alert">{formError}</p>
          {:else if 'saved' in form && form.saved}
            <p role="status">
              {form.action === 'note'
                ? 'Nota guardada no acompanhamento.'
                : task?.status === 'DONE'
                  ? 'Tarefa concluída.'
                  : 'Seguimento atualizado.'}
            </p>
            {#if form.action === 'follow-up' && continueTo}<a href={continueTo.url}
                >Seguinte · {continueTo.name} <ArrowRight size={15} /></a
              >
            {:else if form.action === 'note'}<a href={detail + '&registos=recentes#registos'}
                >Ver nota</a
              >{/if}
          {/if}
        </div>
      {/if}
      {#if open || taskHref}
        <div class="action-bar">
          <div class="headline-actions">
            {#if taskHref && (!open || task?.status === 'DONE' || task?.version == null)}
              <Button
                class="linked-task"
                href={taskHref}
                variant={open && primaryAction === 'task' ? 'primary' : 'outline'}
              >
                <CalendarClock size={16} aria-hidden="true" /> Abrir tarefa
              </Button>
            {/if}
            {#if open}
              {#if mailto}
                <Button
                  variant={primaryAction === 'reply' ? 'primary' : 'ghost'}
                  href={options.email.outgoing
                    ? conversationLink + '&responder=1#responder'
                    : mailto}
                  onclick={(event) => {
                    if (
                      options.email.outgoing &&
                      !event.ctrlKey &&
                      !event.metaKey &&
                      !event.shiftKey &&
                      !event.altKey
                    ) {
                      event.preventDefault();
                      void reply();
                    }
                  }}
                >
                  <Reply size={16} aria-hidden="true" />
                  {options.email.outgoing
                    ? replyBlocked
                      ? 'Novo email'
                      : 'Responder'
                    : 'Abrir no email'}
                </Button>
              {/if}
              {#if canCreateTask}
                <Button
                  variant={primaryAction === 'create-task' ? 'primary' : 'outline'}
                  hasPopup="dialog"
                  disabled={!!saving}
                  onclick={(event) => {
                    if (event.currentTarget instanceof HTMLElement)
                      taskTrigger = event.currentTarget;
                    taskDialogOpen = true;
                  }}
                >
                  <CalendarClock size={16} aria-hidden="true" /> Criar tarefa
                </Button>
              {/if}
            {/if}
          </div>
          {#if open}
            <div class="manual">
              <OpportunityDisclosure
                icon={Phone}
                label="Registar contacto"
                shortLabel="Contacto"
                quiet
                bind:expanded={contactOpen}
              >
                <form
                  method="POST"
                  use:enhance={pending('contact')}
                  aria-busy={saving === 'contact'}
                >
                  {@render actionFields('contact')}
                  <label
                    >Canal
                    <select
                      name="channel"
                      value={form?.action === 'contact'
                        ? (formFields?.channel ?? 'Telefone')
                        : 'Telefone'}
                    >
                      {#each ['Telefone', 'Presencial', 'Email', 'Outro'] as channel}
                        <option value={channel}>{channel}</option>
                      {/each}
                    </select>
                  </label>
                  <label
                    >O que ficou combinado?
                    <textarea
                      id="novo-contacto"
                      bind:this={contactInput}
                      name="body"
                      rows="3"
                      required
                      maxlength="5000"
                      readonly={!!saving}
                      value={contactNote ??
                        (form?.action === 'contact' ? (formFields?.body ?? '') : '')}
                      oninput={(event) => (contactNote = event.currentTarget.value)}
                    ></textarea>
                  </label>
                  <p class="hint">Este registo é interno e marca o pedido como respondido.</p>
                  <Button type="submit" variant="outline" disabled={!!saving}>
                    {@render saveLabel(Check, 'Guardar contacto', 'contact')}
                  </Button>
                  {@render actionFeedback('contact')}
                </form>
              </OpportunityDisclosure>
              <OpportunityDisclosure
                icon={NotebookPen}
                label="Nota interna"
                shortLabel="Nota"
                quiet
                bind:expanded={noting}
              >
                <form method="POST" use:enhance={pending('note')}>
                  {@render actionFields('note')}
                  <label
                    >Nota para a equipa<textarea
                      required
                      maxlength="5000"
                      rows="3"
                      name="body"
                      bind:value={internalNote}
                      readonly={!!saving}
                    ></textarea></label
                  >
                  <p class="hint">Fica no acompanhamento e mantém o estado da resposta.</p>
                  <Button type="submit" variant="outline" disabled={!!saving}
                    >{@render saveLabel(Check, 'Guardar nota', 'note')}</Button
                  >
                </form>
              </OpportunityDisclosure>
            </div>
          {/if}
        </div>
      {/if}
      {#if outcome === 'create' || outcome === 'link'}
        <p class="feedback good" role="status">
          <Check size={16} />
          {outcome === 'create'
            ? 'Pedido criado a partir do email.'
            : 'Conversa associada a este pedido.'}
          {#if inboxWaiting}<a class="more-emails" href={crmPath('/oportunidades?caixa=entrada')}
              >Ver emails por associar</a
            >{/if}
        </p>
      {/if}
      {#if !open}{@render actionFeedback('lost')}{/if}
      {#if formError && !form?.action}<p class="feedback problem" role="alert">{formError}</p>{/if}
    </header>

    {#if phoneOnly}{@render records()}{:else}
      <section class="history" aria-labelledby="history-view-title" id="history-title">
        <div class="history-top">
          <h3 id="history-view-title">Conversa</h3>
          {#if open && mailto && options.email.outgoing && options.email.inbox && !replyBlocked}
            <button
              type="button"
              class="history-link fresh-mail"
              aria-label="Novo email"
              bind:this={newEmailButton}
              onclick={() => void reply(undefined, true)}
            >
              <MailPlus size={16} aria-hidden="true" /><span class="refresh-label">Novo email</span>
            </button>
          {/if}
          <form method="POST" use:enhance={refreshHistory}>
            <input type="hidden" name="action" value="refresh" />
            <button
              type="submit"
              class="history-link"
              disabled={refreshing || !!saving}
              aria-busy={refreshing}
              aria-label="Atualizar histórico"
            >
              <RefreshCw size={16} class={refreshing ? 'spinner' : ''} aria-hidden="true" /><span
                class="refresh-label">Atualizar</span
              >
            </button>
          </form>
        </div>
        {#if item.threads && (item.threads.length > 1 || history.conversa)}
          <label class="conversations">
            <span>Ver conversa</span>
            <select
              value={history.conversa ?? ''}
              onchange={(e) => {
                const value = e.currentTarget.value;
                void goto(
                  detail +
                    (value ? '&conversa=' + encodeURIComponent(value) : '') +
                    '#history-title',
                );
              }}
            >
              <option value="">Todos os assuntos</option>
              {#each item.threads as thread (thread.id)}
                <option value={thread.id}
                  >{thread.needsReply ? 'Por responder · ' : ''}{thread.subject} · {dates.format(
                    new Date(thread.lastActivity),
                  )}</option
                >
              {/each}
            </select>
          </label>
        {/if}
        {#if refreshMessage}<p class="history-status" role="status">{refreshMessage}</p>{/if}
        {#each resting as [key, saved] (key)}
          <button
            type="button"
            class="history-link draft-resume"
            onclick={() => void reply(saved.target, key === 'new')}
          >
            <Reply size={15} />
            <span
              >{saved.checking ? 'Rever envio' : 'Retomar rascunho'} · {saved.subject ||
                saved.target?.subject ||
                'Novo email'}</span
            >
          </button>
        {/each}
        {#if emailStatus && !(composing && draft?.checking)}<p
            class="email-feedback"
            id="email-feedback"
            tabindex="-1"
            class:problem={emailStatus === 'FAILED' || emailStatus === 'UNCERTAIN'}
            role="status"
          >
            {statuses[emailStatus]}{emailStatus === 'UNCERTAIN'
              ? '. Consulte o histórico ou os registos do Resend antes de repetir.'
              : '.'}
          </p>{/if}
        {#if item.historyBefore || olderHistory}
          <div class="history-pagination">
            {#if item.historyBefore}<a
                class="history-link"
                href={conversationLink +
                  '&antes=' +
                  encodeURIComponent(item.historyBefore) +
                  '#history-title'}>Página anterior de mensagens</a
              >{/if}
            {#if olderHistory}<a class="history-link" href={conversationLink + '#history-title'}
                >Mensagens mais recentes</a
              >{/if}
          </div>
        {/if}
        <OpportunityMessages
          bind:this={messages}
          previewed={open &&
          emails.length === 1 &&
          latest?.body &&
          !latest.unavailable &&
          !latest.attachments?.length &&
          !history.conversa &&
          !olderHistory
            ? latest.id
            : undefined}
          entries={emails}
          recentOnly={!!options.email.inbox}
          buyer={item.buyerName}
          focusMessage={history.mensagem}
          href={detail}
          {dates}
          {statuses}
          onReply={open && mailto && options.email.outgoing ? reply : undefined}
          {replyId}
          primaryReplyId={!replyBlocked ? item.latestReceived?.id : undefined}
          {closeReply}
          composer={composing && open && mailto && options.email.outgoing
            ? emailComposer
            : undefined}
        />
        {#if open && mailto && !options.email.outgoing}
          <p class="hint">
            Envio pelo CRM por configurar. Podes escrever ao comprador na aplicação de email.
          </p>
        {/if}
      </section>
    {/if}
  </div>
  <aside class="case-file" aria-label="Dados e seguimento" id="ficha" tabindex="-1">
    <div class="file-title">
      <h3>Ficha do pedido</h3>
      <a class="jump" href="#pedido" title={phoneOnly ? 'Voltar ao pedido' : 'Voltar à conversa'}
        >{phoneOnly ? 'Pedido' : 'Conversa'} <ArrowUp size={15} aria-hidden="true" /></a
      >
    </div>
    <div class="owner" role="group" aria-label="Responsável pelo pedido">
      {#if item.owner}
        <StaffAvatar name={item.owner.name} imageUrl={item.owner.imageUrl} size={32} />
      {:else}
        <span class="owner-placeholder"><UserRound size={18} aria-hidden="true" /></span>
      {/if}
      <div>
        <span class="owner-label">Responsável</span><strong
          >{item.owner?.name ?? 'Sem responsável'}</strong
        >
      </div>
      {#if open && !item.owner}
        <form method="POST" use:enhance={pending('claim')} aria-busy={saving === 'claim'}>
          {@render actionFields('claim')}
          <Button type="submit" variant="ghost" size="sm" disabled={!!saving}>
            {@render saveLabel(UserRound, 'Assumir pedido', 'claim')}
          </Button>
        </form>
      {/if}
    </div>
    {@render actionFeedback('claim')}
    <div class="block">
      <OpportunityJourney {item} stages={options.stages} onStage={reviewStage} />
    </div>
    <div class="block">
      <span class="owner-label">Viatura</span>
      <div class="vehicle">
        <CarFront size={17} aria-hidden="true" />
        {#if item.vehicle}
          <a class="vehicle-name" href={crmPath('/viaturas/' + item.vehicle.id)}
            >{item.vehicleLabel}</a
          >
        {:else}
          <span>{item.vehicleLabel ?? 'Sem viatura associada'}</span>
        {/if}
        {#if canSell && item.vehicle && !completeBuyer}
          <a
            class="sale-link"
            class:primary-sale={primaryAction === 'sale'}
            href={crmPath('/viaturas/' + item.vehicle.id + '/vender?oportunidade=' + item.id)}
            >Registar venda <ArrowRight size={14} aria-hidden="true" /></a
          >
        {:else if item.sale}
          <a class="sale-link" href={crmPath('/vendas/' + item.sale.id)}
            >Ver registo de venda <ArrowRight size={14} aria-hidden="true" /></a
          >
        {/if}
      </div>
    </div>
    <OpportunityCustomer
      {completeBuyer}
      {item}
      {pending}
      {saving}
      {form}
      bind:edited={customerEdited}
      requestPhone={open && mailto && options.email.outgoing
        ? () => void reply(undefined, false, true)
        : undefined}
    />
    {#if open}
      <div class="management">
        <OpportunityDisclosure
          icon={SlidersHorizontal}
          label="Gerir pedido"
          shortLabel="Gerir"
          quiet
          bind:expanded={managing}
        >
          <div class="fields">
            <form method="POST" use:enhance={pending('owner')} aria-busy={saving === 'owner'}>
              {@render actionFields('owner')}
              <label
                >Responsável
                <select
                  name="ownerId"
                  aria-label="Responsável pelo pedido"
                  value={item.owner?.id ?? ''}
                >
                  <option value="">Sem responsável</option>
                  {#each options.users as user (user.id)}<option value={user.id}>{user.name}</option
                    >{/each}
                </select>
              </label>
              <Button type="submit" variant="outline" disabled={!!saving}>
                {@render saveLabel(UserRound, 'Atribuir', 'owner')}
              </Button>
              {@render actionFeedback('owner')}
            </form>
            <form method="POST" use:enhance={pending('stage')} aria-busy={saving === 'stage'}>
              {@render actionFields('stage')}
              <label
                >Etapa
                <select
                  name="stageId"
                  aria-label="Etapa"
                  value={stageChoice ?? item.stage.id}
                  bind:this={stagePicker}
                  onchange={(e) => (stageChoice = e.currentTarget.value)}
                >
                  {#each options.stages as stage (stage.id)}<option value={stage.id}
                      >{stage.name}</option
                    >{/each}
                </select>
              </label>
              <Button type="submit" variant="outline" disabled={!!saving}>
                {@render saveLabel(SlidersHorizontal, 'Mudar etapa', 'stage')}
              </Button>
              {@render actionFeedback('stage')}
            </form>
          </div>
          {#if !item.vehicle}
            <OpportunityDisclosure
              icon={CarFront}
              label="Associar viatura"
              bind:expanded={linkingVehicle}
            >
              <form method="GET" action={detailPath} class="vehicle-search">
                {#each detailParams as [name, value] (name)}<input
                    type="hidden"
                    {name}
                    {value}
                  />{/each}
                <label
                  >Procurar no stock
                  <input
                    name="viatura"
                    maxlength="100"
                    required
                    placeholder="Marca, modelo ou matrícula"
                    value={vehicleQuery}
                  />
                </label>
                <Button type="submit" variant="outline" size="sm">Pesquisar</Button>
              </form>
              {#if vehicles.length}
                <form
                  method="POST"
                  use:enhance={pending('vehicle')}
                  aria-busy={saving === 'vehicle'}
                >
                  {@render actionFields('vehicle')}
                  <label
                    >Viatura
                    <select name="vehicleId" required>
                      <option value="">Escolher viatura</option>
                      {#each vehicles as vehicle (vehicle.id)}
                        <option value={vehicle.id}
                          >{vehicle.brand}
                          {vehicle.model} · {vehicle.licensePlate ?? vehicle.year}</option
                        >
                      {/each}
                    </select>
                  </label>
                  <Button type="submit" variant="outline" disabled={!!saving}>
                    {@render saveLabel(CarFront, 'Associar viatura', 'vehicle')}
                  </Button>
                  {@render actionFeedback('vehicle')}
                </form>
              {:else if vehicleQuery}
                <p class="hint">Sem viaturas disponíveis para esta pesquisa.</p>
              {/if}
            </OpportunityDisclosure>
          {/if}
          {#if item.vehicle}{@render actionFeedback('vehicle')}{/if}
          <section class="more" aria-label="Encerramento">
            <OpportunityDisclosure
              icon={CircleAlert}
              label="Encerrar sem venda"
              danger
              bind:expanded={closing}
            >
              <form method="POST" use:enhance={pending('lost')} aria-busy={saving === 'lost'}>
                {@render actionFields('lost')}
                <label
                  >Motivo <textarea
                    name="body"
                    rows="2"
                    required
                    maxlength="500"
                    readonly={!!saving}
                    value={lossReason ?? (form?.action === 'lost' ? (formFields?.body ?? '') : '')}
                    oninput={(event) => (lossReason = event.currentTarget.value)}
                  ></textarea></label
                >
                {#if otherChanges && closing && managing}
                  <label class="close-warning">
                    <input type="checkbox" required />
                    Encerrar e descartar os rascunhos e dados por guardar neste pedido.
                  </label>
                {/if}
                <Button variant="danger" type="submit" disabled={!!saving}>
                  {@render saveLabel(Check, 'Confirmar encerramento', 'lost')}
                </Button>
                {@render actionFeedback('lost')}
              </form>
            </OpportunityDisclosure>
          </section>
        </OpportunityDisclosure>
      </div>
    {/if}
    {#if !phoneOnly}{@render records()}{/if}
  </aside>
</section>

{#snippet records()}
  <section class="activity" id="registos" aria-label="Registos internos">
    <a
      class="history-link"
      href={activity
        ? conversationLink + (phoneOnly ? '#pedido' : '#history-title')
        : conversationLink + '&registos=recentes#registos'}
      aria-expanded={!!activity}
      ><History size={16} /> {activity ? 'Fechar registos' : 'Ver acompanhamento'}</a
    >
    {#if activity}
      {#if activity.events.length}
        <ul>
          {#each [...activity.events].reverse() as entry (entry.id)}
            <li>
              <strong
                >{entry.kind === 'LOST'
                  ? 'Pedido perdido'
                  : entry.kind === 'WON'
                    ? 'Venda registada'
                    : entry.kind === 'THREAD'
                      ? 'Conversa associada · ' + entry.subject
                      : entry.kind === 'TASK'
                        ? 'Tarefa · ' + entry.subject
                        : entry.kind === 'STAGE'
                          ? 'Etapa · ' + entry.subject
                          : entry.subject}</strong
              >
              <span
                >{entry.actor?.name ?? 'Equipa'} · {dates.format(new Date(entry.createdAt))}</span
              >
              {#if entry.body}<p>{entry.body}</p>{/if}
            </li>
          {/each}
        </ul>
      {:else}<p class="hint">Ainda não há registos internos.</p>{/if}
      {#if activity.before}<a
          class="history-link"
          href={detail + '&registos=' + encodeURIComponent(activity.before) + '#registos'}
          >Registos anteriores</a
        >{/if}
      {#if activity.older}<a class="history-link" href={detail + '&registos=recentes#registos'}
          >Mais recentes</a
        >{/if}
    {/if}
  </section>
{/snippet}

<ConfirmDialog
  protectEdits
  bind:open={confirmingDiscard}
  tone="danger"
  title="Descartar este rascunho?"
  message="O texto e os anexos desta resposta serão removidos. Os outros rascunhos mantêm-se."
  confirmLabel="Descartar rascunho"
  cancelLabel="Continuar a escrever"
  onconfirm={discard}
/>

{#if taskDialogOpen}
  <OpportunityTaskDialog
    appointments={!!options.intake?.appointments}
    revision={item.revision}
    title={('Seguimento · ' + (item.vehicleLabel ?? 'Pedido comercial')).slice(0, 160)}
    vehicleLabel={item.vehicle ? item.vehicleLabel : null}
    assigneeId={item.owner?.id ?? options.viewerId}
    users={options.users}
    onclose={closeTaskDialog}
  />
{/if}

<style>
  .conversation {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: clamp(18px, 2.4cqi, 32px);
    align-items: start;
    min-width: 0;
    color: var(--color-text);
    overflow-wrap: anywhere;
  }
  .dialogue,
  .case-file {
    min-width: 0;
    container: detail / inline-size;
  }
  .conversation,
  .case-file,
  .history {
    scroll-margin-top: 78px;
  }
  .case-file {
    padding: 0 clamp(14px, 2.15cqi, 22px) 15px;
    background: var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
  }
  .file-title,
  .jump {
    display: flex;
    align-items: center;
  }
  .file-title {
    justify-content: space-between;
    gap: 12px;
    min-height: 60px;
  }
  .file-title h3 {
    font: 700 21px/1.3 var(--font-display);
    letter-spacing: -0.02em;
  }
  .block {
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--color-border);
  }
  .jump {
    min-height: 44px;
    font-size: 13px;
    gap: 6px;
    flex-shrink: 0;
    font-weight: 600;
    color: var(--color-text-muted);
    border-radius: var(--radius-btn);
    padding-inline: 10px;
    margin-right: -8px;
  }
  .jump:hover {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  .owner-label {
    font-size: 12px;
    font-weight: 550;
    color: var(--color-text-muted);
  }
  .heading {
    padding: 0 0 16px;
    min-width: 0;
  }
  .history {
    min-width: 0;
  }
  @container reader (min-width: 760px) {
    .conversation {
      grid-template-columns: minmax(0, 1fr) clamp(254px, 31%, 316px);
    }
  }
  .vehicle {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 8px;
    margin-block: 2px 0;
    min-height: 40px;
    font-size: 14px;
  }
  .vehicle-name {
    font-weight: 640;
  }
  .vehicle :global(svg) {
    flex: none;
    color: var(--color-text-muted);
  }
  .sale-link {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    min-height: 32px;
    margin-inline-start: 4px;
    padding-inline: 4px;

    color: var(--color-text-muted);
    font-size: 13px;
  }
  .vehicle a:hover,
  .history-link:hover {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .sale-link.primary-sale {
    color: var(--action-ink);
    background: var(--action);
    border-radius: var(--radius-btn);
    padding-inline: 12px;
    min-height: 44px;
  }
  .sale-link.primary-sale :global(svg) {
    color: inherit;
  }
  .owner {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 2px 8px;
  }
  .owner strong {
    display: block;
    font-size: 14px;
    line-height: 1.35;
  }
  .owner form {
    grid-column: 1/-1;
    justify-self: start;
  }
  .owner-placeholder {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--color-bg-3);
    color: var(--color-text-muted);
  }

  .action-bar,
  .headline-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .action-bar {
    margin-top: 10px;
  }
  .headline-actions:empty {
    display: none;
  }
  .action-bar :global(.crm-action) {
    padding-inline: 13px;
  }
  .manual {
    display: contents;
  }
  .manual > :global(.disclosure-body) {
    order: 3;
    flex-basis: 100%;
    min-width: 0;
  }
  .manual :global(.disclosure-content) {
    margin-top: 6px;
  }
  .management {
    margin-block: 8px 14px;
  }
  .management > :global(button) {
    margin-left: -6px;
  }
  .management :global(.disclosure-body) {
    min-width: 0;
  }
  .owner form :global(.crm-action) {
    margin-top: 7px;
    background: var(--color-bg-3);
    padding-inline: 12px;
  }
  .history-top,
  .history-link {
    display: flex;
    align-items: center;
  }
  .history-top {
    flex-wrap: wrap;
    justify-content: flex-start;
  }
  .history-top h3 {
    margin-inline-end: auto;
  }
  .history-top .history-link {
    min-height: 44px;
  }
  .history-link {
    min-height: 40px;
    gap: 6px;
    font-size: 13px;
    font-weight: 550;
  }
  .management .fields form {
    padding-block: 8px;
  }
  .task-summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    padding: 12px;
    margin-top: 10px;
    border-left: 2px solid var(--color-border-strong);
    background-color: var(--color-bg-1);
    font-size: 14px;
    color: var(--color-text-muted);
  }
  .task-summary strong {
    color: var(--color-text);
  }
  .task-summary .overdue {
    color: var(--color-warning);
    font-weight: 620;
  }

  .fields {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
  form {
    display: grid;
    gap: 10px;
    justify-items: start;
    min-width: 0;
  }
  form label {
    display: grid;
    gap: 5px;
    width: 100%;
    font-size: 14px;
    min-width: 0;
    font-weight: 640;
  }
  form textarea {
    width: 100%;
  }
  input:not([type='hidden']),
  select,
  textarea {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn, 0.4rem);
    padding: 8px 11px;
    color: var(--color-text);
    background: var(--color-bg-0);
    font-size: 15px;
    font-weight: 450;
  }
  textarea {
    resize: vertical;
  }
  .hint,
  .history-status {
    color: var(--color-text-muted);
    font-size: 14px;
  }
  .hint {
    margin-block: 8px;
  }
  .feedback,
  .email-feedback {
    width: fit-content;
    display: flex;
    align-items: center;
    gap: 8px;
    margin-block: 10px 0;
    padding: 7px 10px;
    font-size: 14px;
    background: color-mix(in srgb, currentColor 7%, transparent);
    border-radius: 6px;
  }
  .feedback :global(svg) {
    flex: none;
  }
  .problem,
  .overdue {
    color: var(--color-danger);
  }
  .more-emails {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .feedback:has(.more-emails) {
    flex-wrap: wrap;
  }
  .good {
    color: var(--color-success);
  }
  .history-link {
    color: var(--color-text-muted);
    box-shadow: none;
    cursor: pointer;
  }
  .history-top {
    gap: 0 12px;
    border-bottom: 1px solid var(--color-border);
  }
  .history-top h3 {
    font: 700 20px/1.3 var(--font-display);
  }
  .history-pagination {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px 16px;
  }
  .history-status {
    margin-top: 6px;
  }
  .composer {
    margin-block: 16px 8px;
    padding: 16px;
    background: var(--color-bg-1);
    border-radius: var(--radius-card);
    scroll-margin-top: 72px;
  }
  .composer-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  form label.close-warning {
    display: flex;
    align-items: center;
    min-height: 44px;
    gap: 10px;
    cursor: pointer;
    color: var(--color-text);
    font-size: 14px;
  }
  form .close-warning input[type='checkbox'] {
    flex: none;
    width: 18px;
    height: 18px;
    min-height: 0;
    accent-color: var(--color-red);
  }
  .composer :is(textarea, #email-check, [role='alert']) {
    scroll-margin-block: 84px min(18vh, 132px);
  }
  @media (max-width: 767px) {
    .composer :is(textarea, #email-check, [role='alert']) {
      /* Leave room for the bottom bar even in landscape. */
      scroll-margin-block-end: calc(76px + min(16svh, 120px) + env(safe-area-inset-bottom, 0px));
    }
  }
  .fold,
  .discard {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    justify-content: center;
    padding: 6px 10px;
    min-width: 44px;
    min-height: 44px;
    color: var(--color-text-muted);
    border-radius: var(--radius-btn);
    cursor: pointer;
    font-size: 13px;
  }
  .fold:hover,
  .discard:hover {
    background-color: var(--color-interaction-hover);
    color: var(--color-text);
  }
  .discard {
    margin-inline-start: auto;
  }
  .discard:hover {
    color: var(--color-danger);
  }
  .fold:disabled,
  .discard:disabled,
  form label.choose:has(:disabled) {
    opacity: 0.5;
    cursor: not-allowed;
  }
  @container detail (max-width: 560px) {
    .discard span {
      display: none;
    }
    .composer-actions {
      gap: 4px;
    }
  }
  @container detail (max-width: 415px) {
    .composer {
      padding: 12px;
    }
    .fold span span {
      display: none;
    }
    .fold {
      padding-inline: 5px;
    }
    .composer-actions :global(.crm-action) {
      padding-inline: 12px;
    }
  }
  @container detail (max-width: 290px) {
    .fold span {
      display: none;
    }
  }
  .attachments,
  form label.choose,
  .attachments button {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px 10px;
    max-width: 100%;
    font-size: 13px;
  }
  .attachments > span {
    color: var(--color-text-muted);
  }
  form label.choose,
  .attachments button {
    width: fit-content;
    min-height: 44px;
    padding: 7px 10px;
    cursor: pointer;
    background: var(--color-bg-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
  }
  .attachments button:hover,
  form label.choose:hover {
    background: var(--color-interaction-hover);
  }
  .choose:focus-within,
  .history-link:focus-visible {
    outline: 2px solid var(--color-red-soft);
    outline-offset: 2px;
  }
  form label.choose input[type='file'] {
    position: absolute;
    width: 1px;
    height: 1px;
    min-height: 0;
    clip-path: inset(50%);
    padding: 0;
    border: 0;
  }
  .activity {
    scroll-margin-block: 84px;
    border-top: 1px solid var(--color-border);
  }
  .activity .history-link,
  .draft-resume {
    min-height: 44px;
    width: fit-content;
  }
  .activity li {
    padding-block: 12px;
    font-size: 14px;
    border-top: 1px solid var(--color-border);
  }
  .activity li span {
    display: block;
    color: var(--color-text-muted);
    margin-top: 3px;
    font-size: 13px;
  }
  .activity li p {
    margin-top: 8px;
    white-space: pre-wrap;
    line-height: 1.6;
  }
  .draft-resume {
    color: var(--color-info);
    max-width: 100%;
    text-align: start;
    overflow-wrap: anywhere;
  }
  .conversations {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    margin-block: 10px 6px;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .conversations select {
    flex: 1 1 230px;
    text-overflow: ellipsis;
    font-size: 16px;
  }
  .compose-recipient {
    display: grid;
    gap: 4px;
    padding-block: 4px 10px;
    border-bottom: 1px solid var(--color-border);
    font-size: 14px;
  }
  .compose-recipient span {
    color: var(--color-text-muted);
  }
  .more {
    margin-top: 9px;
  }
  .action-icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 16px;
    height: 16px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .heading {
      animation: selection-fade 140ms ease-out;
    }
    .history-link,
    .conversation :global(.crm-action) {
      transition-duration: 140ms;
    }
    .conversation :global(.spinner) {
      animation: spin 650ms linear infinite;
    }
  }
  @keyframes selection-fade {
    from {
      opacity: 0.78;
    }
    to {
      opacity: 1;
    }
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (max-width: 767px) {
    input:not([type='hidden']),
    select,
    textarea {
      font-size: 16px;
    }
  }
  @container detail (max-width:550px) {
    .refresh-label {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .history-top button {
      justify-content: center;
      width: 44px;
      min-height: 44px;
    }
    .history-top {
      gap: 0 4px;
    }
    .sale-link {
      min-height: 42px;
      padding-inline: 0;
      margin-inline-start: 0;
    }
    .heading {
      padding-bottom: 10px;
    }
    .action-bar :global(.crm-action) {
      padding-inline: 10px;
    }
    .manual > :global(button) {
      justify-content: center;
      min-width: 44px;
      padding-inline: 8px;
    }
  }
  @container detail (max-width:405px) {
    .manual > :global(button .indicator) {
      display: none;
    }
    .manual > :global(button) {
      font-size: 13px;
      gap: 6px;
      padding-inline: 5px;
    }
    .action-bar {
      gap: 5px;
    }
    .headline-actions {
      display: contents;
    }
    .manual > :global(button .indicator) {
      margin-inline-start: 0;
    }
    .action-bar :global(.crm-action) {
      gap: 6px;
      line-height: 1.25;
      white-space: normal;
    }
  }
  @container detail (max-width:344px) {
    .manual > :global(button .short-label) {
      display: none;
    }
    .action-bar :global(.crm-action) {
      font-size: 13px;
      padding-inline: 8px;
    }
    .owner form :global(.crm-action) {
      font-size: 13px;
    }
    .action-bar :global(.crm-action > svg) {
      display: none;
    }
  }

  .linked-task:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .decisions,
  .decisions > *,
  .date-line,
  .resolution a,
  .date-line button {
    display: flex;
    align-items: center;
    gap: 7px;
    min-height: 44px;
  }
  .resolve .record {
    color: var(--color-text);
    background: var(--color-bg-3);
  }
  .resolve .record:not(:disabled):hover {
    background: var(--color-interaction-hover);
  }
  .resolve .record:disabled {
    opacity: 0.55;
  }
  @container detail (max-width:470px) {
    .heading .task-summary {
      margin: 8px 0;
      gap: 7px;
      padding-block: 10px;
    }
  }

  .heading .task-summary {
    display: grid;
    border: 0;
    border-radius: 6px;
    padding: 14px clamp(10px, 3cqi, 18px);
    margin: 14px 0;
    gap: 12px;
  }
  .commitment {
    display: grid;
    gap: 4px;
    font-size: 13px;
  }
  .commitment strong {
    font: 700 19px/1.2 var(--font-display);
    letter-spacing: -0.01em;
  }
  .commitment .overdue {
    color: var(--color-danger);
  }
  .resolve {
    min-width: 0;
  }
  .decisions,
  .date-line {
    flex-wrap: wrap;
    gap: 6px;
  }
  .decisions > *,
  .date-line button,
  .date-line input {
    border-radius: var(--radius-btn);
    font-weight: 620;
    font-size: 13px;
    justify-content: center;
    padding: 0 12px;
  }
  .resolve .finish {
    background: var(--action);
    color: var(--action-ink);
    min-width: 100px;
  }
  .resolve .finish:hover {
    background: var(--action-hover);
  }
  .decisions .defer {
    background: var(--color-bg-3);
    color: var(--color-text);
  }
  .defer:hover {
    background: var(--color-interaction-hover);
  }
  .decisions .linked-task {
    margin-left: auto;
    padding-inline: 5px;
  }
  .deadline {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .deadline.open {
    grid-template-rows: 1fr;
    opacity: 1;
  }
  .deadline > div {
    overflow: clip;
    min-height: 0;
  }
  .date-line {
    padding: 10px 2px 3px;
    align-items: end;
    gap: 10px;
    font-size: 12px;
  }
  .date-line label {
    display: grid;
    gap: 5px;
    flex: 1;
  }
  .date-line input {
    width: 100%;
    background: var(--color-bg-0);
    min-height: 44px;
    color: var(--color-text);
    font-size: 16px;
  }
  .resolution {
    font-size: 14px;
    margin: 6px 0;
    color: var(--color-success);
  }
  .resolution [role='alert'] {
    color: var(--color-danger);
  }
  .resolution a {
    width: fit-content;
    color: var(--color-text);
    font-weight: 650;
  }
  .heading .action-bar {
    margin-top: 8px;
  }
  .conversation .case-file {
    border: 0;
    background: transparent;
    padding-inline: 0;
  }
  @container reader (min-width:760px) {
    .conversation .case-file {
      border-left: 1px solid var(--color-border);
      padding-left: 20px;
      border-radius: 0;
    }
  }
  @container detail (max-width:390px) {
    .decisions > * {
      padding-inline: 7px;
      font-size: 12px;
    }
    .resolve .finish {
      min-width: 88px;
    }
    .decisions .linked-task {
      margin: 0;
    }
    .date-line button {
      padding: 0 8px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .deadline {
      transition:
        grid-template-rows 0.3s var(--ease-brand),
        opacity 0.18s;
    }
    .resolve button {
      transition:
        background 0.15s,
        filter 0.1s;
    }
    .resolve button:global([data-crm-press]) {
      filter: brightness(0.77);
    }
  }

  @container detail (max-width:405px) {
    .heading .action-bar :global(.crm-action) {
      font-size: 13px;
      padding: 0 6px;
    }
    .manual > :global(button) {
      min-height: 44px;
    }
  }
  @container detail (max-width:510px) {
    .action-bar:has(.headline-actions > :global(.crm-action:nth-child(2))) {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 4px;
    }
    .headline-actions {
      display: contents;
    }
    .manual > :global(.disclosure-body) {
      grid-column: 1/-1;
    }
    .action-bar:has(.headline-actions > :global(.crm-action:nth-child(2))) :global(.crm-action),
    .action-bar:has(.headline-actions > :global(.crm-action:nth-child(2)))
      .manual
      > :global(button) {
      width: 100%;
      justify-content: center;
      min-height: 44px;
    }
  }
  @container detail (max-width:344px) {
    .action-bar:has(.headline-actions > :global(.crm-action:nth-child(2)))
      .manual
      > :global(button .short-label) {
      display: inline;
    }
  }
  .heading .task-summary.archived {
    background: none;
    border-top: 1px solid var(--color-border);
    padding: 10px 0;
  }
  .heading .task-summary.archived strong {
    font: 500 14px/1.4 var(--font-sans);
  }
  .archived .closed-context {
    font-weight: 600;
    color: var(--color-text-muted);
  }
  .heading .task-summary:not(.archived) {
    --line: #ffffff2e;
    position: relative;
    isolation: isolate;
    color: var(--night-text);
    background: linear-gradient(112deg, var(--night) 35%, var(--night-plate));
    border-radius: 23px;
    margin: 14px 0 8px;
    padding: 18px 18px 9px;
    gap: 14px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .heading .task-summary:not(.archived)::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
    z-index: -1;
    background: linear-gradient(
      115deg,
      transparent 71%,
      #ffffff0d 71.2% 72.6%,
      transparent 72.8% 74%,
      #ffffff09 74.2% 74.9%,
      transparent 75.1%
    );
    mask-image: linear-gradient(180deg, #000, transparent 55%);
  }
  .task-summary:not(.archived) .commitment {
    gap: 6px;
    font-size: 13px;
    letter-spacing: 0;
    color: var(--night-muted);
  }
  .task-summary:not(.archived) .commitment strong {
    color: var(--night-text);
    font: 695 clamp(17px, 4cqi, 22px)/1.3 var(--font-sans);
    letter-spacing: -0.012em;
  }
  .task-summary:not(.archived) .commitment .overdue {
    color: var(--night-warning);
    font-weight: 700;
  }
  .task-summary:not(.archived) :global(.contact-number) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 46px;
    gap: 5px 10px;
    max-width: 380px;
    color: var(--night-text);
  }
  .task-summary:not(.archived) :global(.contact-number small) {
    grid-column: 1/-1;
    color: var(--night-muted);
  }
  .task-summary:not(.archived) :global(.contact-number a) {
    border-radius: 50px;
    min-height: 47px;
    font-size: 15px;
    letter-spacing: 0.01em;
  }
  .task-summary:not(.archived) :global(.contact-number button) {
    border-radius: 50px;
    height: 46px;
    color: var(--night-text);
    background: #ffffff16;
  }
  .task-summary:not(.archived) :global(.contact-number button:hover) {
    background: #ffffff28;
  }
  .task-summary:not(.archived) .resolve {
    width: 100%;
    justify-self: stretch;
  }
  .task-summary:not(.archived) .decisions {
    display: flex;
    width: 100%;
    gap: 4px;
    align-items: center;
    justify-content: space-between;
    border-top: 1px solid var(--line);
    padding-top: 6px;
  }
  .task-summary:not(.archived) .decisions > * {
    min-height: 44px;
    color: var(--night-text);
    background: none;
    border-radius: 16px;
    padding-inline: 8px;
    gap: 7px;
    font: 630 13px/1.35 var(--font-sans);
    margin: 0;
  }
  .task-summary:not(.archived) .decisions [aria-expanded='true'] {
    background: #ffffff16;
  }
  @media (hover: hover) and (pointer: fine) {
    .task-summary:not(.archived) .decisions :is(a, button):hover {
      background: #ffffff16;
    }
  }
  .task-summary:not(.archived) .decisions :is(a, button):global([data-crm-press]) {
    background: #ffffff29;
    color: var(--night-text);
  }
  .task-summary:not(.archived) .decisions a {
    color: var(--night-muted);
  }
  .task-summary:not(.archived) :global(:is(a, button, input):focus-visible) {
    outline: 2px solid var(--night-text);
    outline-offset: -3px;
  }
  .task-summary .date-line {
    padding: 10px 0;
    gap: 10px;
  }
  .task-summary .date-line label {
    --crm-field-label-color: var(--night-text);
    flex: 5 1 max(161px, 10.1rem);
    min-width: min(100%, max(161px, 10.1rem));
  }
  .task-summary .date-line input {
    color: var(--color-text);
    background: var(--color-control);
    min-height: 44px;
  }
  .task-summary:not(.archived) .date-line input:focus-visible {
    outline-color: var(--brand-focus);
  }
  .task-summary .date-line .finish {
    flex-grow: 1;
    background: var(--action);
    color: var(--action-ink);
    padding-inline: 13px;
  }
  .task-summary .date-line .finish:hover {
    background: var(--action-hover);
  }
  .task-summary .date-line > span {
    color: var(--night-muted);
  }
  .task-summary:not(.archived):not(:has(.resolve)) {
    padding-bottom: 18px;
  }
  .heading .action-bar {
    justify-content: space-between;
  }
  .heading .action-bar :global(.crm-action) {
    border-radius: 99px;
    min-height: 44px;
    letter-spacing: 0;
    font-weight: 650;
  }
  .heading .action-bar .manual > :global(button) {
    min-height: 44px;
  }
  .history-top {
    border: 0;
  }
  .history-top h3,
  .file-title h3 {
    letter-spacing: -0.025em;
    font-size: 22px;
  }
  @container detail (width < 398px) {
    .task-summary:not(.archived) .decisions > * {
      padding-inline: 5px;
    }
  }
  @container detail (width < 332px) {
    .heading .task-summary:not(.archived) {
      padding: 15px 13px 7px;
      gap: 11px;
    }
    .task-summary:not(.archived) .decisions > * {
      font-size: 12px;
      gap: 4px;
      padding-inline: 3px;
    }
    .task-summary:not(.archived) :global(.contact-number a) {
      font-size: 14px;
      padding-inline: 8px;
    }
  }
  @container detail (width >= 574px) {
    .heading .task-summary:not(.archived) {
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
    }
    .task-summary .resolve {
      grid-column: 1/-1;
    }
    .task-summary:not(:has(:global(.contact-number))) .commitment {
      grid-column: 1/-1;
    }
    .task-summary:not(.archived) .decisions {
      justify-content: start;
      gap: 10px;
    }
  }

  @container opportunities (min-width:800px) {
    .conversation {
      container: detail / inline-size;
      row-gap: 14px;
    }
    .dialogue {
      display: contents;
    }
    .conversation .heading {
      grid-column: 1/-1;
      padding: 0;
    }
    .conversation .history {
      container: detail / inline-size;
    }
    .heading .task-summary:not(.archived) {
      margin: 0 0 8px;
      padding: 20px 22px 10px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 14px;
    }
    .task-summary .resolve {
      grid-column: 1/-1;
    }
    .task-summary:not(:has(:global(.contact-number))) .commitment {
      grid-column: 1/-1;
    }
    .task-summary:not(.archived) .commitment strong {
      font: 690 clamp(18px, 2.7cqi, 22px)/1.32 var(--font-sans);
      letter-spacing: -0.01em;
    }
    .task-summary:not(.archived) .commitment {
      gap: 4px;
      line-height: 1.45;
    }
    .task-summary:not(.archived) .decisions {
      justify-content: end;
      gap: 10px;
      width: 100%;
    }
    .heading .task-summary:not(.archived) :global(.contact-number) {
      display: flex;
      gap: 10px;
      align-items: center;
      flex-wrap: wrap;
    }
    .heading .task-summary:not(.archived) :global(.contact-number a) {
      min-height: 46px;
      padding: 0 16px;
      letter-spacing: 0;
      font-size: 15px;
    }
    .heading .task-summary:not(.archived) :global(.contact-number button) {
      background: #ffffff16;
      border-radius: 50px;
      width: 44px;
      height: 44px;
    }
    .heading .task-summary:not(.archived) :global(.contact-number small) {
      width: 100%;
      text-align: right;
    }
    .heading .task-summary:not(.archived):not(:has(.resolve)) {
      padding-bottom: 20px;
    }
    .heading .action-bar {
      justify-content: flex-start;
      column-gap: 20px;
    }
  }
  @media (max-height: 700px) {
    @container opportunities (min-width:800px) {
      .heading .task-summary:not(.archived) {
        padding: 12px 18px 5px;
        gap: 7px;
      }
      .heading .task-summary:not(.archived):not(:has(.resolve)) {
        padding-bottom: 12px;
      }
    }
  }

  @container reader (min-width:760px) {
    .case-file .file-title .jump {
      width: 44px;
      min-width: 44px;
      padding: 0;
      justify-content: center;
      font-size: 0;
      gap: 0;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    @container opportunities (min-width:800px) {
      .conversation .heading {
        animation: none;
      }
      .heading .resolve,
      .heading .action-bar,
      .conversation .case-file,
      .conversation .history {
        animation: show-tools 0.23s var(--ease-brand);
      }
    }
    @keyframes show-tools {
      from {
        opacity: 0.42;
        translate: 0 -4px;
      }
      to {
        opacity: 1;
        translate: 0 0;
      }
    }
  }
  #novo-contacto {
    scroll-margin-block-start: clamp(92px, 17vh, 164px);
    scroll-margin-block-end: 115px;
  }
</style>
