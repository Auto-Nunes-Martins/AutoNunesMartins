<script lang="ts">
  import {
    Archive,
    ArchiveRestore,
    ArrowUpRight,
    Check,
    CircleAlert,
    Link2,
    Mail,
    Plus,
    RotateCw,
  } from 'lucide-svelte';
  import { tick, onMount } from 'svelte';
  import { watchLocalChanges } from '$lib/forms/formFeedback';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import type { SubmitFunction } from '@sveltejs/kit';
  import type { InboxThread } from '@anm/types';
  import { enhance } from '$lib/auth/enhance';
  import { crmPath } from '$lib/paths';
  import Button from '$lib/components/common/Button.svelte';
  import OpportunityMessages from './OpportunityMessages.svelte';
  import Reveal from './Reveal.svelte';
  import type { ActionData } from './$types';

  let {
    item,
    detail,
    form,
  }: {
    item: InboxThread;
    detail: string;
    form: ActionData;
  } = $props();

  const dates = new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Lisbon',
  });
  const retained = $derived(
    form?.action === 'triage' && 'fields' in form ? form.fields : undefined,
  );
  const error = $derived(form?.action === 'triage' && 'error' in form ? form.error : null);
  const canDecide = $derived(!item.archived && !item.unavailable && !!item.sender);
  const single = $derived(item.messages.length === 1 && item.messages[0]?.kind === 'INBOUND_EMAIL');
  let creating = $state(false);
  let chosen = $state('');
  let busy = $state('');
  let createControl = $state<HTMLButtonElement>();
  let nameInput = $state<HTMLInputElement>();
  let notice = $state<HTMLParagraphElement>();
  let reviewed = $state.raw<ActionData>();
  let editedName = $state<string>();
  let editedSubject = $state<string>();
  const defaultName = $derived(item.name === item.sender ? '' : item.name);
  const defaultSubject = $derived(item.subject.slice(0, 120));
  const writing = $derived(
    (editedName !== undefined && editedName !== defaultName) ||
      (editedSubject !== undefined && editedSubject !== defaultSubject),
  );
  let discard = $state(false);
  let pendingDecision = $state('');
  let resolveDecision: ((answer: boolean) => void) | undefined;
  let completed = $state(false);
  let disposed = false;
  onMount(() => {
    const stop = watchLocalChanges(() => !completed && (writing || !!busy));
    return () => {
      disposed = true;
      stop();
      resolveDecision?.(false);
    };
  });

  function decide(answer: boolean) {
    discard = false;
    resolveDecision?.(answer);
    resolveDecision = undefined;
  }

  $effect(() => {
    if (retained && reviewed !== form) {
      if (retained.decision === 'create') {
        editedName = retained.name;
        editedSubject = retained.subject;
      }
      reviewed = form;
      creating = retained.decision === 'create';
      chosen = retained.opportunityId || '';
    }
  });
  const save: SubmitFunction = async ({ formData, formElement, cancel }) => {
    if (busy || resolveDecision || !formElement.isConnected) {
      cancel();
      return;
    }
    const decision = String(formData.get('decision'));
    if (writing && decision !== 'create') {
      // Resume this exact submission after confirmation. A second requestSubmit
      // would refresh the session again and could pick up a different target.
      pendingDecision = decision;
      discard = true;
      const approved = await new Promise<boolean>((resolve) => {
        resolveDecision = resolve;
      });
      if (!approved || !formElement.isConnected) {
        cancel();
        return;
      }
    }
    busy = decision;
    return async ({ result, update }) => {
      try {
        // A late triage redirect must not take over a different conversation.
        if (disposed) return;
        completed = result.type === 'redirect' || result.type === 'success';
        await update({ reset: false });
        if (result.type === 'failure') {
          await tick();
          notice?.focus();
        }
      } finally {
        busy = '';
        completed = false;
      }
    };
  };
  async function toggleCreate() {
    creating = !creating;
    await tick();
    const target = creating ? nameInput : createControl;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
  }
</script>

{#snippet fields(action: string)}
  <input type="hidden" name="action" value="triage" />
  <input type="hidden" name="decision" value={action} />
  <input type="hidden" name="revision" value={item.revision} />
{/snippet}

<section aria-label="Rever email" class="review">
  <div class="letter-pane">
    <div class="identity">
      <span class="mail-kind"
        >{item.archived ? 'Email arquivado' : 'Email sem pedido associado'}</span
      >
      <h2 id="mail-subject">{item.subject || 'Sem assunto'}</h2>
      <p>
        <Mail size={16} /> <strong>{item.name}</strong>
        {item.sender === item.name ? '' : item.sender}
        {#if single}
          <time datetime={item.lastActivity}>{dates.format(new Date(item.lastActivity))}</time>
        {/if}
      </p>
    </div>
    {#if item.archived}
      <p class="hint">
        A conversa está no arquivo do CRM. Uma nova resposta volta à entrada. Também pode repô-la
        para a associar.
      </p>
    {/if}
    {#if item.unavailable}
      <div class="problem" role="alert">
        <CircleAlert size={18} />
        <div>
          <p>Não foi possível abrir o email. O pedido ainda não foi associado.</p>
          <a href={detail} data-sveltekit-reload><RotateCw size={15} /> Tentar novamente</a>
        </div>
      </div>
    {:else}
      <OpportunityMessages
        entries={item.messages}
        buyer={item.name}
        {dates}
        href={detail}
        standalone={single}
        closeReply={() => {}}
      />
    {/if}
  </div>
  <div class="decision-pane">
    {#if canDecide}
      <section class="triage" aria-labelledby="destination">
        <h3 id="destination">
          {item.suggestions.length ? 'A que pedido pertence?' : 'É um novo pedido?'}
        </h3>
        <p class="hint">
          {item.suggestions.length
            ? 'O endereço coincide. Confirme o assunto e a viatura antes de associar.'
            : 'Nenhum pedido aberto usa este endereço. Reveja o nome e o assunto antes de criar a ficha.'}
        </p>
        {#if item.suggestions.length}
          <form method="POST" use:enhance={save} aria-busy={busy === 'link'}>
            {@render fields('link')}
            <fieldset disabled={!!busy}>
              <legend class="sr-only">Pedidos com o mesmo endereço de email</legend>
              {#each item.suggestions as match (match.id)}
                <div class="match" class:selected={chosen === match.id}>
                  <label>
                    <input
                      type="radio"
                      name="opportunityId"
                      required
                      value={match.id}
                      bind:group={chosen}
                      onchange={() => (creating = false)}
                    />
                    <span>
                      <strong>{match.vehicleLabel ?? match.subject}</strong>
                      <span
                        >{match.buyerName} · {match.vehicleLabel ? match.subject + ' · ' : ''}{match
                          .owner?.name ?? 'Sem responsável'}</span
                      >
                      <time datetime={match.lastActivity}
                        >{dates.format(new Date(match.lastActivity))}</time
                      >
                    </span>
                  </label>
                  <a
                    href={crmPath('/oportunidades?id=' + encodeURIComponent(match.id))}
                    target="_blank"
                    rel="noopener"
                    aria-label={'Consultar ' +
                      (match.vehicleLabel ?? match.subject) +
                      ' noutro separador'}
                  >
                    Ver <ArrowUpRight size={14} />
                  </a>
                </div>
              {/each}
            </fieldset>
            <div class="decisions">
              <Button
                type="submit"
                disabled={!chosen || !!busy || creating}
                loading={busy === 'link'}
              >
                <Link2 size={16} /> Associar ao pedido
              </Button>
            </div>
          </form>
        {/if}
        <button
          class="create"
          class:primary={!item.suggestions.length && !creating}
          type="button"
          bind:this={createControl}
          disabled={!!busy}
          aria-controls="new-lead"
          aria-expanded={creating}
          onclick={toggleCreate}
        >
          <Plus size={16} />
          {creating ? 'Recolher' : writing ? 'Retomar criação' : 'Criar oportunidade'}
        </button>
        <Reveal open={creating} id="new-lead">
          <form class="new" method="POST" use:enhance={save} aria-busy={busy === 'create'}>
            {@render fields('create')}
            <label
              >Nome do contacto
              <input
                name="name"
                required
                maxlength="120"
                bind:this={nameInput}
                autocomplete="off"
                value={editedName ?? defaultName}
                readonly={!!busy}
                oninput={(event) => (editedName = event.currentTarget.value)}
              />
            </label>
            <label
              >Assunto
              <input
                name="subject"
                required
                maxlength="120"
                value={editedSubject ?? defaultSubject}
                readonly={!!busy}
                oninput={(event) => (editedSubject = event.currentTarget.value)}
              />
            </label>
            <p class="hint">
              A conversa ficará no novo pedido. Pode associar o cliente e a viatura a seguir.
            </p>
            <div class="decisions">
              <Button type="submit" disabled={!!busy} loading={busy === 'create'}
                ><Check size={16} /> Criar e abrir</Button
              >
              <Button
                variant="ghost"
                disabled={!!busy}
                onclick={() => {
                  editedName = defaultName;
                  editedSubject = defaultSubject;
                  void toggleCreate();
                }}>Cancelar</Button
              >
            </div>
          </form>
        </Reveal>
      </section>
    {:else if !item.archived && !item.sender}
      <p class="hint">O remetente não tem um endereço válido para criar uma oportunidade.</p>
    {/if}

    {#if !item.unavailable || item.archived}
      <section class="archive">
        {#if !item.archived}
          <h3>Sem seguimento comercial?</h3>
          <p class="hint">Pode arquivar a conversa sem apagar o email e repô-la mais tarde.</p>
        {/if}
        <form method="POST" use:enhance={save}>
          {@render fields(item.archived ? 'restore' : 'archive')}
          <Button
            type="submit"
            variant="ghost"
            disabled={!!busy}
            loading={busy === 'archive' || busy === 'restore'}
          >
            {#if item.archived}<ArchiveRestore size={16} /> Repor na entrada
            {:else}<Archive size={16} /> Arquivar{/if}
          </Button>
        </form>
      </section>
    {/if}
    {#if error}
      <p class="problem" role="alert" tabindex="-1" bind:this={notice}>
        <CircleAlert size={17} />
        {error}
        <a href={detail} data-sveltekit-reload>Atualizar</a>
      </p>
    {/if}
  </div>
</section>
<ConfirmDialog
  protectEdits
  bind:open={discard}
  tone="danger"
  title="Descartar a edição do novo pedido?"
  message="Se continuar, o nome e o assunto que escreveu serão descartados. O email original mantém-se."
  confirmLabel={pendingDecision === 'link' ? 'Descartar e associar' : 'Descartar e arquivar'}
  cancelLabel="Continuar a editar"
  onconfirm={() => decide(true)}
  oncancel={() => decide(false)}
/>

<style>
  .review {
    min-width: 0;
    display: grid;
    gap: clamp(16px, 2.4cqi, 32px);
    align-items: start;
    grid-template-columns: minmax(0, 1fr);
  }
  .letter-pane,
  .decision-pane {
    min-width: 0;
    container: review / inline-size;
    overflow-wrap: anywhere;
  }
  .decision-pane {
    padding: clamp(14px, 2.15cqi, 22px);
    background-color: var(--color-bg-1);
    border-radius: var(--radius-card);
    border: 1px solid var(--color-border);
  }
  @container reader (min-width:765px) {
    .review {
      grid-template-columns: minmax(0, 1fr) clamp(315px, 39%, 420px);
    }
  }
  .archive {
    padding-top: 16px;
    border-top: 1px solid var(--color-border);
    margin-top: 16px;
  }
  .archive:first-child {
    margin: 0;
    padding: 0;
    border: 0;
  }
  .archive h3 {
    font-size: 18px;
  }
  .archive :global(.crm-action) {
    margin-left: -10px;
  }
  .mail-kind {
    display: block;
    color: var(--color-text-muted);
    font-size: 13px;
    font-weight: 550;
    margin-bottom: 8px;
    overflow-wrap: anywhere;
  }
  .identity p,
  .decisions,
  .create,
  .match,
  .match a,
  .problem,
  .problem a {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .match a,
  .problem a {
    min-height: 44px;
    font-size: 13px;
    font-weight: 580;
    color: var(--color-text-muted);
  }
  a:hover {
    text-decoration: underline;
    text-underline-offset: 0.25em;
  }
  .identity {
    padding: 0 0 20px;
    border-bottom: 1px solid var(--color-border);
  }
  h2 {
    font: 760 clamp(25px, 4cqi, 35px)/1.16 var(--font-display);
    letter-spacing: -0.025em;
  }
  .identity p {
    flex-wrap: wrap;
    margin-top: 12px;
    color: var(--color-text-muted);
    font-size: 14px;
  }
  .identity time {
    margin-inline-start: auto;
    font-size: 13px;
  }
  @container review (max-width: 540px) {
    .identity time {
      flex-basis: 100%;
      margin-inline-start: 24px;
    }
  }
  strong {
    color: var(--color-text);
  }
  .triage {
    min-width: 0;
  }
  .match time {
    font-variant-numeric: tabular-nums;
  }
  .decision-pane :global(.crm-action) {
    max-width: 100%;
    height: auto;
    min-height: 44px;
    white-space: normal;
  }
  h3 {
    font: 700 22px/1.3 var(--font-display);
    letter-spacing: -0.01em;
  }
  .hint {
    margin-block: 6px 12px;
    font-size: 14px;
    line-height: 1.55;
    color: var(--color-text-muted);
  }
  .problem {
    color: var(--color-danger);
    font-size: 14px;
    margin-block: 12px;
    gap: 10px;
  }
  .problem :global(svg) {
    flex-shrink: 0;
  }
  fieldset {
    display: grid;
    gap: 6px;
    min-width: 0;
  }
  .match {
    justify-content: space-between;
    background: var(--color-bg-0);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
  }
  .match.selected {
    border-color: var(--color-red-soft);
    background: color-mix(in srgb, var(--color-red) 6%, var(--color-bg-0));
  }
  .match label {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px;
    flex: 1;
    min-width: 0;
    cursor: pointer;
  }
  .match label > span {
    display: grid;
    min-width: 0;
    gap: 4px;
    font-size: 13px;
    color: var(--color-text-muted);
  }
  .match a {
    flex: none;
    padding: 0 12px;
    gap: 3px;
  }
  .match strong {
    font: 650 18px/1.3 var(--font-display);
  }
  input[type='radio'] {
    width: 18px;
    height: 18px;
    accent-color: var(--color-red);
    flex: none;
  }
  .decisions {
    flex-wrap: wrap;
    margin-top: 12px;
  }
  .create {
    min-height: 44px;
    margin-top: 8px;
    padding-inline: 12px;
    font-size: 14px;
    font-weight: 620;
    border-radius: var(--radius-btn);
  }
  .create.primary {
    color: var(--action-ink);
    background: var(--action);
  }
  .create[aria-expanded='true'] :global(svg) {
    transform: rotate(45deg);
  }
  .new {
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 10px 3px 4px;
  }
  .new label {
    display: grid;
    gap: 5px;
    font-size: 13px;
    min-width: 0;
    font-weight: 600;
  }
  .new input {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding-inline: 10px;
    border-radius: var(--radius-btn);
    font-size: 16px;
    background: var(--color-bg-0);
    border: 1px solid var(--color-border-strong);
    font-weight: 450;
  }
  .new .hint,
  .new .decisions {
    grid-column: 1 / -1;
    margin: 0;
  }
  .review :is(button, input, a):focus-visible {
    outline: 2px solid var(--color-red-soft);
    outline-offset: 2px;
  }
  @container review (max-width: 540px) {
    .new {
      grid-template-columns: minmax(0, 1fr);
    }
    .match label {
      padding: 10px;
      gap: 8px;
    }
    .match a {
      padding-inline: 7px;
    }
    .problem {
      flex-wrap: wrap;
    }
  }
  @media (hover: hover) {
    .match:has(label:hover) {
      background: var(--color-interaction-hover);
    }
    .create:hover:not(.primary) {
      background: var(--color-interaction-hover);
    }
    .create.primary:hover {
      background: var(--action-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .match,
    .create {
      transition:
        background-color 140ms,
        border-color 140ms;
    }
    .create :global(svg) {
      transition: transform 210ms var(--ease-brand);
    }
    .review {
      animation: enter 230ms var(--ease-brand);
    }
  }
  @keyframes enter {
    from {
      opacity: 0;
      translate: 0 6px;
    }
  }
</style>
