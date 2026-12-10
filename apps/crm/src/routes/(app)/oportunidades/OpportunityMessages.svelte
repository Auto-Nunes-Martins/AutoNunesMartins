<script lang="ts">
  import {
    ArrowDownLeft,
    ArrowUpRight,
    ChevronDown,
    CornerDownRight,
    History,
    Paperclip,
    Reply,
  } from 'lucide-svelte';
  import { tick, type Snippet } from 'svelte';
  import type {
    OpportunityEmailStatus,
    OpportunityEvent,
    OpportunityMessageReference,
  } from '@anm/types';

  let {
    entries,
    buyer,
    focusMessage,
    href,
    dates,
    statuses,
    onReply,
    composer,
    replyId,
    closeReply,
  }: {
    entries: OpportunityEvent[];
    buyer: string;
    focusMessage?: string;
    href: string;
    dates: Intl.DateTimeFormat;
    statuses: Record<OpportunityEmailStatus, string>;
    onReply?: (target: OpportunityMessageReference) => void;
    composer?: Snippet;
    replyId?: string;
    closeReply: () => void;
  } = $props();

  // The API returns each page oldest first, including its stable ordering for equal timestamps.
  let allVisible = $state(false);
  let opened = $state<Record<string, boolean>>({});
  let fullText = $state<Record<string, boolean>>({});
  const limit = 3;
  const visible = $derived(allVisible ? entries : entries.slice(-limit));
  const latest = $derived(entries.at(-1)?.id);
  $effect(() => {
    if (composer && replyId) {
      if (entries.slice(0, -limit).some((entry) => entry.id === replyId)) allVisible = true;
      opened[replyId] = true;
    }
  });
  function reference(entry: OpportunityEvent): OpportunityMessageReference {
    return {
      id: entry.id,
      name:
        entry.actor?.name ??
        entry.senderName ??
        (entry.kind === 'OUTBOUND_EMAIL' ? 'Equipa do stand' : buyer),
      subject: entry.subject,
      createdAt: entry.createdAt,
    };
  }
  async function showMessage(id: string) {
    if (!entries.some((e) => e.id === id)) return;
    if (!visible.some((e) => e.id === id)) allVisible = true;
    opened[id] = true;
    await tick();
    const row = document.getElementById('email-' + id);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
  }
  // Focus the deep link once per destination, without reopening it on unrelated UI changes.
  let lastFocus: string | undefined;
  $effect(() => {
    const id = focusMessage;
    if (id !== lastFocus) {
      lastFocus = id;
      if (id) void showMessage(id);
    }
  });
  async function showEarlier() {
    const first = entries[0]?.id;
    allVisible = true;
    await tick();
    if (first) document.getElementById('email-' + first)?.focus();
  }
</script>

{#if entries.length}
  {#if !allVisible && entries.length > limit}
    <button class="earlier" type="button" onclick={showEarlier}>
      <History size={17} aria-hidden="true" /> Mostrar {entries.length - limit}
      {entries.length - limit === 1 ? 'mensagem anterior' : 'mensagens anteriores'}
    </button>
  {/if}
  <ol class="messages" aria-label="Mensagens por ordem cronológica">
    {#each visible as entry (entry.id)}
      {@const sender = reference(entry)}
      {@const outgoing = entry.kind === 'OUTBOUND_EMAIL'}
      {@const writing = !!composer && replyId === entry.id}
      {@const expanded = writing || (opened[entry.id] ?? entry.id === latest)}
      {@const body = entry.body ?? ''}
      {@const long = body.length > 1200 || body.split('\n').length > 16}
      {@const parent = entry.replyTo}
      <li>
        <article class:expanded aria-labelledby={'email-' + entry.id}>
          <h4>
            <button
              type="button"
              class="message-toggle"
              id={'email-' + entry.id}
              aria-expanded={expanded}
              aria-controls={'corpo-' + entry.id}
              onclick={() => {
                if (writing) closeReply();
                opened[entry.id] = !expanded;
              }}
            >
              <span class="direction" aria-hidden="true"
                >{#if outgoing}<ArrowUpRight size={19} />{:else}<ArrowDownLeft
                    size={19}
                  />{/if}</span
              >
              <span class="sender"
                >{sender.name}<span class="sr-only"
                  >{outgoing
                    ? ' · Email de saída'
                    : entry.kind === 'WEB'
                      ? ' · Formulário do site'
                      : ' · Email recebido'}</span
                ></span
              >
              <time datetime={entry.createdAt}>{dates.format(new Date(entry.createdAt))}</time>
              <span class="subject">{entry.subject || '(Sem assunto)'}</span>
              <ChevronDown size={17} class="chevron" aria-hidden="true" />
            </button>
          </h4>
          {#if entry.emailStatus && !expanded && (entry.emailStatus === 'FAILED' || entry.emailStatus === 'UNCERTAIN')}
            <p class="issue">{statuses[entry.emailStatus]}</p>
          {/if}
          <div class="letter" id={'corpo-' + entry.id} hidden={!expanded}>
            <div class="envelope">
              <span
                >{entry.kind === 'WEB' ? 'Pedido do site para' : 'Para'}
                <strong>{outgoing ? buyer : 'Equipa do stand'}</strong></span
              >
              {#if entry.emailStatus}<span
                  class:issue={entry.emailStatus === 'FAILED' || entry.emailStatus === 'UNCERTAIN'}
                  >{statuses[entry.emailStatus]}</span
                >{/if}
            </div>
            {#if parent}
              <a
                class="reference"
                href={href + '&mensagem=' + encodeURIComponent(parent.id) + '#email-' + parent.id}
                onclick={(event) => {
                  if (
                    event.ctrlKey ||
                    event.metaKey ||
                    event.altKey ||
                    event.shiftKey ||
                    !entries.some((e) => e.id === parent.id)
                  )
                    return;
                  event.preventDefault();
                  void showMessage(parent.id);
                }}
              >
                <CornerDownRight size={17} aria-hidden="true" /><span
                  >Em resposta a {parent.name} ·
                  <strong>{parent.subject || '(Sem assunto)'}</strong></span
                >
              </a>
            {/if}
            {#if body}
              {#if long}<button
                  type="button"
                  class="read-more"
                  aria-expanded={!!fullText[entry.id]}
                  aria-controls={'texto-' + entry.id}
                  onclick={() => (fullText[entry.id] = !fullText[entry.id])}
                >
                  {fullText[entry.id] ? 'Reduzir mensagem' : 'Ler mensagem completa'}
                  <ChevronDown size={16} aria-hidden="true" />
                </button>{/if}
              <p class="body" id={'texto-' + entry.id}>
                {long && !fullText[entry.id]
                  ? body.slice(0, 850).split('\n').slice(0, 12).join('\n').trimEnd() + '…'
                  : body}
              </p>
            {:else}
              <p class="missing">
                {entry.kind === 'WEB'
                  ? 'Pedido recuperado do aviso do CRM. O aviso conservou apenas o nome, o assunto e a data.'
                  : 'Não há texto disponível para esta mensagem.'}
              </p>
            {/if}
            {#if entry.kind === 'WEB' && entry.source}<p class="source">
                Origem {entry.source}
              </p>{/if}
            {#if entry.attachments?.length}<ul class="sent-files" aria-label="Anexos do email">
                {#each entry.attachments as file}<li>
                    <Paperclip size={15} aria-hidden="true" />
                    {file.filename}
                  </li>{/each}
              </ul>{/if}
            {#if writing && composer}{@render composer()}
            {:else if onReply}<button
                type="button"
                class="reply"
                id={'reply-' + entry.id}
                aria-label="Responder a esta mensagem"
                onclick={() => onReply?.(sender)}
                ><Reply size={17} aria-hidden="true" /> Responder</button
              >{/if}
          </div>
        </article>
      </li>
    {/each}
  </ol>
{:else}
  <p class="missing">Sem mensagens nesta página da conversa.</p>
{/if}
{#if composer && !entries.some((e) => e.id === replyId)}{@render composer()}{/if}

<style>
  .messages,
  .sent-files {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  article {
    border-bottom: 1px solid var(--color-border);
    min-width: 0;
  }
  h4 {
    margin: 0;
  }
  .message-toggle {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) auto 18px;
    grid-template-areas: 'icon from time arrow' '. subject subject arrow';
    align-items: center;
    gap: 4px 10px;
    text-align: start;
    width: 100%;
    min-height: 72px;
    padding: 12px 8px;
    border-radius: var(--radius-btn);
    box-shadow: none;
  }
  .direction {
    grid-area: icon;
    display: grid;
    place-content: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    color: var(--color-text-muted);
    background: var(--color-bg-2);
  }
  .sender {
    grid-area: from;
    font-size: 16px;
    font-weight: 650;
    line-height: 1.35;
  }
  time {
    grid-area: time;
    font-size: 13px;
    font-weight: 450;
    color: var(--color-text-muted);
  }
  .subject {
    grid-area: subject;
    font: 580 16px/1.35 var(--font-display);
    color: var(--color-text-muted);
  }
  .message-toggle :global(.chevron) {
    grid-area: arrow;
    color: var(--color-text-muted);
  }
  .expanded .message-toggle :global(.chevron),
  .read-more[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .expanded .subject {
    color: var(--color-text);
    font-size: 18px;
  }
  .letter {
    margin: 0 8px 14px 46px;
  }
  .envelope {
    display: flex;
    flex-wrap: wrap;
    gap: 3px 14px;
    color: var(--color-text-muted);
    font-size: 14px;
  }
  .envelope strong {
    font-weight: 550;
    color: var(--color-text);
  }
  .reference,
  .earlier,
  .reply,
  .read-more,
  .sent-files li {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .reference {
    width: fit-content;
    margin-block: 8px;
    min-height: 36px;
    font-size: 14px;
    line-height: 1.45;
    color: var(--color-text-muted);
  }
  .reference :global(svg) {
    flex: none;
  }
  .reference strong {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 0.2em;
    font-weight: 550;
  }
  .body {
    margin: 14px 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    max-width: 76ch;
    font: 400 16px/1.65 var(--font-sans);
  }
  .source,
  .sent-files li,
  .missing {
    color: var(--color-text-muted);
    font-size: 14px;
  }
  .missing {
    margin-block: 16px;
  }
  .earlier,
  .reply,
  .read-more {
    min-height: 44px;
    padding: 8px 12px;
    font-size: 14px;
    font-weight: 600;
    border-radius: var(--radius-btn);
  }
  .earlier {
    color: var(--color-text-muted);
    margin: 6px 0;
  }
  .reply {
    margin-top: 12px;
    border: 1px solid var(--color-border-strong);
  }
  .read-more {
    margin-top: 8px;
  }
  .issue {
    color: var(--color-danger);
    font-size: 14px;
  }
  article,
  .message-toggle,
  .reference {
    scroll-margin-block: 72px 16px;
  }
  button:focus-visible,
  .reference:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: -2px;
  }
  @media (hover: hover) and (pointer: fine) {
    button:hover {
      background: var(--color-interaction-hover);
    }
    .reference:hover strong {
      color: var(--color-red-soft);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button {
      transition: background-color 130ms;
    }
    .message-toggle :global(.chevron),
    .read-more :global(svg) {
      transition: transform 150ms;
    }
    .expanded .letter {
      animation: read-in 160ms ease;
    }
  }
  @keyframes read-in {
    from {
      opacity: 0.76;
      transform: translateY(-2px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @container detail (max-width:480px) {
    .message-toggle {
      grid-template-columns: 22px minmax(0, 1fr) 18px;
      grid-template-areas: 'icon from arrow' '. subject arrow' '. time arrow';
      gap: 3px 8px;
      padding: 12px 3px;
    }
    .direction {
      width: 22px;
      height: 24px;
      background: transparent;
    }
    .letter {
      margin-inline: 5px;
      margin-bottom: 16px;
    }
  }
</style>
