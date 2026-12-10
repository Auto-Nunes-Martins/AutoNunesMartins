<script lang="ts">
  import {
    ArrowUpRight,
    ListChecks,
    Reply,
    CalendarClock,
    CarFront,
    Check,
    CircleAlert,
    LoaderCircle,
    RefreshCw,
    Send,
    SlidersHorizontal,
    UserRound,
  } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { goto, invalidateAll } from '$app/navigation';
  import { tick } from 'svelte';
  import { enhance } from '$lib/auth/enhance';
  import type { SubmitFunction } from '@sveltejs/kit';
  import Button from '$lib/components/common/Button.svelte';
  import StaffAvatar from '$lib/components/common/StaffAvatar.svelte';
  import OpportunityDisclosure from './OpportunityDisclosure.svelte';
  import OpportunityMessages from './OpportunityMessages.svelte';
  import OpportunityTaskDialog from './OpportunityTaskDialog.svelte';
  import OpportunityJourney from './OpportunityJourney.svelte';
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
    options,
    back,
    detail,
    draftId,
    vehicles,
    vehicleQuery,
    history = { vista: 'conversa' },
    startReply = false,
    form,
  }: {
    item: OpportunityDetail;
    options: OpportunityOptions;
    back: string;
    detail: string;
    draftId: string;
    vehicles: VehicleListItem[];
    vehicleQuery: string;
    history?: OpportunityHistoryQuery;
    startReply?: boolean;
    form: ActionData;
  } = $props();

  let saving = $state('');
  let composing = $state(false);
  let managing = $state(false);
  let taskDialogOpen = $state(false);
  let taskTrigger: HTMLElement | null = null;
  let taskSummary = $state<HTMLElement>();
  let linkingVehicle = $state(false);
  let closing = $state(false);
  let refreshing = $state(false);
  let refreshMessage = $state('');
  let selectedReply = $state<OpportunityMessageReference>();
  let latestSendStatus = $state<OpportunityEmailStatus>();
  let dismissedEmailForm = $state<ActionData>();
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
  const statuses: Record<OpportunityEmailStatus, string> = {
    PENDING: 'A confirmar com o Resend',
    ACCEPTED: 'Aceite pelo Resend',
    DELIVERED: 'Entregue ao servidor destinatário',
    FAILED: 'Envio ou entrega falhou',
    UNCERTAIN: 'Envio por confirmar',
  };
  const emails = $derived(
    item.events.filter(({ kind }) => ['WEB', 'INBOUND_EMAIL', 'OUTBOUND_EMAIL'].includes(kind)),
  );
  const retainedId = $derived(
    activeEmailForm && formError ? formFields?.replyToEventId : undefined,
  );
  const retainedMessage = $derived(emails.find((entry) => entry.id === retainedId));
  const currentReply = $derived(
    selectedReply ??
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
        : item.latestReceived),
  );
  const replyId = $derived(currentReply?.id ?? retainedId);
  let drafts = $state<Record<string, { id: string; body?: string; subject?: string }>>({});
  const draftKey = $derived(replyId ?? '');
  const draft = $derived(drafts[draftKey]);
  function editDraft(field: 'subject' | 'body', value: string) {
    drafts[draftKey] = {
      id: draft?.id ?? ((activeEmailForm && formFields?.draftId) || draftId),
      ...draft,
      [field]: value,
    };
  }
  const baseSubject = $derived((currentReply?.subject || item.subject).replace(/[\r\n]+/g, ' '));
  const subject = $derived(
    (/^re:/i.test(baseSubject) ? baseSubject : `Re: ${baseSubject}`).slice(0, 180),
  );
  const olderHistory = $derived(Boolean(history.antes || history.mensagem));
  const canSell = $derived(
    open && item.vehicle && ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(item.vehicle.status),
  );
  const task = $derived(item.nextTask);
  const canCreateTask = $derived(open && (!task || task.status === 'DONE'));
  const taskHref = $derived(
    task?.editable ? crmPath('/tarefas/' + task.id + '/editar') : undefined,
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

  function pending(action: string): SubmitFunction {
    return ({ cancel, formData }) => {
      if (saving) {
        cancel();
        return;
      }
      saving = action;
      const sentDraft = draftKey;
      const emailId = action === 'email' ? formData.get('draftId') : null;
      if (action === 'email') latestSendStatus = undefined;
      return async ({ result, update }) => {
        try {
          const restoreFocus = !!emailId && !!document.activeElement?.closest('#responder');
          await update({
            reset: result.type === 'success',
            invalidateAll: result.type === 'success',
          });
          if (action === 'email' && result.type === 'success') {
            composing = false;
            delete drafts[sentDraft];
            if (olderHistory) {
              latestSendStatus = (result.data as { emailStatus?: OpportunityEmailStatus })
                ?.emailStatus;
              await goto(detail + '#history-title', { replaceState: true });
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
    if (activeEmailForm && formError) composing = true;
    if (form?.action === 'lost' && formError) {
      managing = true;
      closing = true;
    }
    if (vehicleQuery || form?.action === 'vehicle') {
      managing = true;
      linkingVehicle = true;
    } else if (form?.action === 'owner' || form?.action === 'stage') {
      managing = true;
    }
  });

  async function closeTaskDialog(saved: boolean) {
    taskDialogOpen = false;
    await tick();
    if (saved && taskSummary) {
      (
        taskSummary.parentElement?.querySelector<HTMLElement>('.linked-task') ?? taskSummary
      ).focus();
    } else {
      taskTrigger?.focus();
    }
  }

  $effect(() => {
    if (startReply) composing = true;
  });

  function closeReply() {
    if (saving) return;
    composing = false;
  }
  async function foldReply() {
    closeReply();
    await tick();
    (
      document.getElementById('reply-' + replyId) ??
      document.querySelector<HTMLElement>('.headline-actions a[href*="responder"]')
    )?.focus();
  }
  async function reply(target?: OpportunityMessageReference) {
    if (saving) return;
    const next = target ?? item.latestReceived;
    const key = next?.id ?? '';
    if (!drafts[key]) drafts[key] = { id: crypto.randomUUID() };
    selectedReply = next ?? undefined;
    latestSendStatus = undefined;
    dismissedEmailForm = form;
    composing = true;
    await tick();
    const body = document.querySelector<HTMLTextAreaElement>('#responder textarea[name="body"]');
    body?.focus({ preventScroll: true });
    body?.scrollIntoView({ block: 'nearest' });
  }

  async function refreshHistory() {
    if (refreshing) return;
    refreshing = true;
    refreshMessage = '';
    try {
      await invalidateAll();
      refreshMessage = 'Histórico atualizado.';
    } catch {
      refreshMessage = 'Não foi possível atualizar o histórico.';
    } finally {
      refreshing = false;
    }
  }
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
    <form method="POST" use:enhance={pending('email')} aria-busy={saving === 'email'}>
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
          required
          maxlength="180"
          value={draft?.subject ?? (activeEmailForm ? formFields?.subject : undefined) ?? subject}
          oninput={(event) => editDraft('subject', event.currentTarget.value)}
        /></label
      >
      <label
        >Mensagem <textarea
          name="body"
          rows="5"
          required
          maxlength="10000"
          value={draft?.body ?? (activeEmailForm ? formFields?.body : undefined) ?? ''}
          oninput={(event) => editDraft('body', event.currentTarget.value)}
        ></textarea></label
      >
      <div class="composer-actions">
        <Button type="submit" disabled={!!saving}
          >{@render saveLabel(Send, 'Enviar email', 'email')}</Button
        >
        <Button variant="ghost" onclick={foldReply} disabled={!!saving}>Fechar resposta</Button>
      </div>
      {#if activeEmailForm && formError}<p class="email-feedback problem" role="alert">
          {formError}
        </p>{/if}
      <p class="hint">
        {options.email.inboundConfigured
          ? 'As respostas encaminhadas pelo Resend aparecem nesta conversa.'
          : 'As respostas seguem para a caixa do stand.'}
      </p>
    </form>
  </div>
{/snippet}

<section class="conversation" aria-label="Ficha da oportunidade">
  <OpportunityJourney {item} stages={options.stages} {back} />
  <header class="heading">
    <div class="summary">
      <div class="buyer">
        <span class="field-label">Contacto</span>
        <h2>{item.buyerName}</h2>
        {#if mailto}
          <a class="buyer-email" href={mailto}>{item.buyerEmail}</a>
        {:else}
          <p class="buyer-email">Sem email disponível</p>
        {/if}
      </div>
      <div class="owner" role="group" aria-label="Responsável pela oportunidade">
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
              {@render saveLabel(UserRound, 'Assumir oportunidade', 'claim')}
            </Button>
          </form>
        {/if}
      </div>
    </div>
    <div class="vehicle">
      <CarFront size={17} aria-hidden="true" />
      {#if item.vehicle}
        <a class="vehicle-name" href={crmPath('/viaturas/' + item.vehicle.id)}
          >{item.vehicleLabel}</a
        >
      {:else}
        <span>{item.vehicleLabel ?? 'Sem viatura associada'}</span>
      {/if}
      {#if canSell && item.vehicle}
        <a
          class="sale-link"
          class:primary-sale={primaryAction === 'sale'}
          href={crmPath('/viaturas/' + item.vehicle.id + '/vender?oportunidade=' + item.id)}
          >Registar venda <ArrowUpRight size={14} aria-hidden="true" /></a
        >
      {:else if item.sale}
        <a class="sale-link" href={crmPath('/vendas/' + item.sale.id)}
          >Ver registo de venda <ArrowUpRight size={14} aria-hidden="true" /></a
        >
      {/if}
    </div>
    {#if open || taskHref}<div class="action-bar">
        <div class="headline-actions">
          {#if taskHref}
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
                href={options.email.outgoing ? detail + '&responder=1#responder' : mailto}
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
                {options.email.outgoing ? 'Responder' : 'Abrir no email'}
              </Button>
            {/if}
            {#if canCreateTask}
              <Button
                variant={primaryAction === 'create-task' ? 'primary' : 'outline'}
                hasPopup="dialog"
                disabled={!!saving}
                onclick={(event) => {
                  if (event.currentTarget instanceof HTMLElement) taskTrigger = event.currentTarget;
                  taskDialogOpen = true;
                }}
              >
                <CalendarClock size={16} aria-hidden="true" /> Criar tarefa
              </Button>
            {/if}
          {/if}
        </div>
        {#if open}
          <div class="management">
            <OpportunityDisclosure
              icon={SlidersHorizontal}
              label="Gerir oportunidade"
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
                      aria-label="Responsável pela oportunidade"
                      value={item.owner?.id ?? ''}
                    >
                      <option value="">Sem responsável</option>
                      {#each options.users as user (user.id)}<option value={user.id}
                          >{user.name}</option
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
                    <select name="stageId" aria-label="Etapa" value={item.stage.id}>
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
                  label="Encerrar como perdida"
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
                        value={form?.action === 'lost' ? (formFields?.body ?? '') : ''}
                      ></textarea></label
                    >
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
      </div>{/if}
    {#if task}
      <div class="task-summary" bind:this={taskSummary} tabindex="-1">
        <ListChecks size={16} aria-hidden="true" /><strong>{task.title}</strong>
        {#if task.status === 'DONE'}<span>Concluída</span>
        {:else if item.overdue}<span class="overdue">Em atraso</span>{/if}
        {#if task.dueDate}<span>Até {calendar.format(new Date(task.dueDate))}</span>{/if}
        {#if task.assignee}<span>{task.assignee.name}</span>{/if}
        {#if !taskHref}<span>Tarefa de outro responsável</span>{/if}
      </div>
    {/if}
    {@render actionFeedback('claim')}
    {#if !open}{@render actionFeedback('lost')}{/if}
    {#if formError && !form?.action}<p class="feedback problem" role="alert">{formError}</p>{/if}
  </header>

  <section class="history" aria-labelledby="history-view-title" id="history-title">
    <div class="history-top">
      <h3 id="history-view-title">Conversa</h3>
      <button
        type="button"
        class="history-link"
        onclick={refreshHistory}
        aria-busy={refreshing}
        aria-label="Atualizar histórico"
      >
        <RefreshCw size={16} class={refreshing ? 'spinner' : ''} aria-hidden="true" /><span
          class="refresh-label">Atualizar</span
        >
      </button>
    </div>
    {#if refreshMessage}<p class="history-status" role="status">{refreshMessage}</p>{/if}
    {#if emailStatus}<p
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
            href={detail + '&antes=' + encodeURIComponent(item.historyBefore) + '#history-title'}
            >Página anterior de mensagens</a
          >{/if}
        {#if olderHistory}<a class="history-link" href={detail + '#history-title'}
            >Mensagens mais recentes</a
          >{/if}
      </div>
    {/if}
    <OpportunityMessages
      entries={emails}
      buyer={item.buyerName}
      focusMessage={history.mensagem}
      href={detail}
      {dates}
      {statuses}
      onReply={open && mailto && options.email.outgoing ? reply : undefined}
      {replyId}
      {closeReply}
      composer={composing && open && mailto && options.email.outgoing ? emailComposer : undefined}
    />
    {#if open && mailto && !options.email.outgoing}
      <p class="hint">
        Envio pelo CRM por configurar. Pode escrever ao comprador na aplicação de email.
      </p>
    {/if}
  </section>
</section>

{#if taskDialogOpen}
  <OpportunityTaskDialog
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
    container: detail / inline-size;
    min-width: 0;
    display: grid;
    align-content: start;
    gap: 16px;
    color: var(--color-text);
    overflow-wrap: anywhere;
  }
  .heading,
  .history {
    min-width: 0;
  }
  .heading {
    background: var(--color-bg-1);
    border-block: 1px solid var(--color-border);
    padding: 14px clamp(12px, 1.3vw, 20px) 8px;
  }
  .history {
    scroll-margin-block-start: 72px;
    padding-bottom: 16px;
  }
  .summary {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, auto);
    align-items: start;
    gap: 10px 24px;
  }
  .field-label,
  .owner-label {
    display: block;
    font-size: 12px;
    color: var(--color-text-muted);
    font-weight: 550;
  }
  h2 {
    font: 720 clamp(22px, 2.1vw, 30px)/1.14 var(--font-display);
    letter-spacing: -0.02em;
    margin: 2px 0 0;
  }
  .buyer-email {
    display: inline-block;
    font-size: 14px;
    color: var(--color-text-muted);
    margin-top: 3px;
  }
  .vehicle {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 8px;
    margin-block: 8px;
    min-height: 32px;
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
    padding-inline: 8px;
    border-inline-start: 1px solid var(--color-border);
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .vehicle a:hover,
  a.buyer-email:hover,
  .history-link:hover {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .sale-link.primary-sale {
    color: white;
    background: var(--color-red);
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
    justify-self: end;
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
  .action-bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0 6px;
    border-top: 1px solid var(--color-border);
    padding-top: 7px;
  }
  .headline-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px 6px;
  }
  .headline-actions:empty {
    display: none;
  }
  .action-bar :global(.crm-action) {
    padding-inline: 12px;
  }
  .management {
    display: contents;
  }
  .management > :global(button) {
    margin-inline-start: auto;
  }
  .management > :global(.disclosure-body) {
    flex-basis: 100%;
    min-width: 0;
  }
  .history-top,
  .history-link {
    display: flex;
    align-items: center;
  }
  .history-top {
    flex-wrap: wrap;
    justify-content: space-between;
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
    margin-top: 13px;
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
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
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
    background: var(--color-bg);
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
    font: 700 23px/1.3 var(--font-display);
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
  @media (max-width: 600px) {
    .conversation {
      gap: 12px;
    }
    input:not([type='hidden']),
    select,
    textarea {
      font-size: 16px;
    }
  }
  @container detail (max-width: 550px) {
    .summary {
      gap: 8px;
    }
    .heading {
      padding-inline: 12px;
    }
    .headline-actions {
      display: contents;
    }
    .management > :global(button) {
      margin-left: 0;
    }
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
    .sale-link {
      min-height: 40px;
    }
  }
  @container detail (max-width: 365px) {
    .summary {
      grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    }
    .owner {
      justify-self: end;
      gap: 2px 6px;
    }
    .owner form {
      grid-column: 1/-1;
    }
  }
  @container detail (max-width: 430px) {
    .action-bar {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 6px;
    }
    .management > :global(.disclosure-body) {
      grid-column: 1/-1;
    }
    .action-bar :global(.crm-action) {
      justify-self: start;
      justify-content: start;
      max-width: 100%;
      padding-inline: 8px;
      white-space: normal;
      line-height: 1.2;
    }
    .owner form :global(.crm-action) {
      white-space: normal;
      padding-inline: 2px;
      height: auto;
      line-height: 1.15;
    }
  }
  @container detail (max-width: 315px) {
    .summary {
      grid-template-columns: minmax(0, 1fr);
    }
    .owner {
      justify-self: start;
      grid-template-columns: auto minmax(0, auto) auto;
    }
    .owner form {
      grid-column: auto;
    }
  }
  @media (max-width: 420px) {
    .fields {
      grid-template-columns: 1fr;
    }
  }
</style>
