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
  import { crmPath } from '$lib/paths';
  import { sessionFetch } from '$lib/auth/session';
  import Reveal from './Reveal.svelte';
  import { lastTouch } from './queue';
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
    primaryReplyId,
    closeReply,
    standalone = false,
    recentOnly = false,
    previewed,
  }: {
    entries: OpportunityEvent[];
    buyer: string;
    focusMessage?: string;
    href: string;
    dates: Intl.DateTimeFormat;
    statuses?: Record<OpportunityEmailStatus, string>;
    onReply?: (target: OpportunityMessageReference) => void;
    composer?: Snippet;
    replyId?: string;
    primaryReplyId?: string;
    closeReply: () => void;
    standalone?: boolean;
    recentOnly?: boolean;
    previewed?: string;
  } = $props();

  // The API returns each page oldest first, including its stable ordering for equal timestamps.
  let allVisible = $state(false);
  let opened = $state<Record<string, boolean>>({});
  let headers = $state<Record<string, boolean>>({});
  let fullText = $state<Record<string, boolean>>({});
  let downloading = $state('');
  let downloadError = $state('');
  const fileSize = (size: number) =>
    new Intl.NumberFormat('pt-PT', {
      maximumFractionDigits: 1,
    }).format(size >= 1048576 ? size / 1048576 : size / 1024) + (size >= 1048576 ? ' MB' : ' kB');
  async function download(event: MouseEvent, id: string, name: string) {
    if (
      !(event.currentTarget instanceof HTMLAnchorElement) ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    )
      return;
    event.preventDefault();
    if (downloading) return;
    downloading = id;
    downloadError = '';
    try {
      const response = await sessionFetch(event.currentTarget.href, { cache: 'no-store' });
      if (!response.ok || !response.headers.get('content-disposition')?.startsWith('attachment'))
        throw new Error('Anexo indisponível.');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      downloadError = id;
    } finally {
      downloading = '';
    }
  }
  const limit = $derived(recentOnly ? 1 : 3);
  const visible = $derived(allVisible ? entries : entries.slice(-limit));
  const latest = $derived(entries.at(-1)?.id);

  // The same space holds the reply button, editor and its attachments. Resize
  // around the live controls so rapid changes never leave a second form behind.
  function followHeight(content: HTMLElement) {
    const region = content.parentElement!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let height = content.offsetHeight;
    let motion: Animation | undefined;
    const observer = new ResizeObserver(() => {
      const next = content.offsetHeight;
      if (next === height) return;
      const from = motion?.playState === 'running' ? region.getBoundingClientRect().height : height;
      height = next;
      motion?.cancel();
      if (reduced.matches || region.closest('[inert]') || Math.abs(next - from) < 2) return;
      motion = region.animate(
        [
          { height: from + 'px', overflow: 'clip' },
          { height: next + 'px', overflow: 'clip' },
        ],
        { duration: next > from ? 260 : 200, easing: 'cubic-bezier(.2,.8,.2,1)' },
      );
      motion.onfinish = () => {
        const focused = document.activeElement;
        if (
          focused instanceof HTMLElement &&
          region.contains(focused) &&
          focused.matches('textarea')
        )
          focused.scrollIntoView({ block: 'nearest' });
      };
    });
    observer.observe(content);
    return {
      destroy: () => {
        observer.disconnect();
        motion?.cancel();
      },
    };
  }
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
  export async function showMessage(id: string) {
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
      {@const expanded =
        writing || (opened[entry.id] ?? (entry.id === latest && entry.id !== previewed))}
      {@const body = entry.body ?? ''}
      {@const long = body.length > 1200 || body.split('\n').length > 16}
      {@const parent = entry.replyTo}
      {@const inHeader =
        entry.id === primaryReplyId &&
        entry.id === latest &&
        !long &&
        visible.length === 1 &&
        !entry.attachments?.length}
      <li>
        <article
          class:expanded
          class:standalone
          aria-labelledby={standalone ? 'mail-subject' : 'email-' + entry.id}
        >
          {#if !standalone}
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
                <time datetime={entry.createdAt} title={dates.format(new Date(entry.createdAt))}>
                  <span class="complete">{dates.format(new Date(entry.createdAt))}</span>
                  <span class="brief" aria-hidden="true">{lastTouch(entry.createdAt)}</span>
                </time>
                <span class="subject"
                  >{entry.subject || '(Sem assunto)'}
                  {#if entry.attachments?.length}<Paperclip
                      size={14}
                      aria-label="Com anexos"
                    />{/if}
                </span>
                <ChevronDown size={17} class="chevron" aria-hidden="true" />
              </button>
            </h4>
          {/if}
          {#if statuses && entry.emailStatus && !expanded && (entry.emailStatus === 'FAILED' || entry.emailStatus === 'UNCERTAIN')}
            <p class="issue">{statuses[entry.emailStatus]}</p>
          {/if}
          <Reveal open={expanded} id={'corpo-' + entry.id}>
            <div class="letter">
              {#if !standalone && outgoing}
                <div class="envelope">
                  <span>Para <strong>{buyer}</strong></span>
                  {#if statuses && entry.emailStatus}
                    <span
                      class:issue={entry.emailStatus === 'FAILED' ||
                        entry.emailStatus === 'UNCERTAIN'}>{statuses[entry.emailStatus]}</span
                    >
                  {/if}
                </div>
              {/if}
              {#if entry.syncPending}
                <p class="missing">
                  Envio aceite. A mensagem ainda está a chegar ao histórico. Atualize daqui a pouco.
                </p>
              {:else if entry.unavailable}
                <p class="missing">
                  {entry.emailStatus === 'FAILED'
                    ? 'O envio falhou. Não há cópia enviada desta mensagem.'
                    : entry.emailStatus === 'UNCERTAIN' || entry.emailStatus === 'PENDING'
                      ? 'Confirme o envio antes de repetir.'
                      : 'O texto e os anexos não estão disponíveis neste momento. Atualize o histórico para tentar novamente.'}
                </p>
              {:else if body}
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
              {:else if !entry.attachments?.length}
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
                      {#if entry.threadRef && file.id}
                        {@const fileId = file.id}
                        <a
                          download={file.filename}
                          data-sveltekit-reload
                          data-sveltekit-preload-data="off"
                          aria-busy={downloading === fileId}
                          href={crmPath(
                            '/oportunidades/anexos/' +
                              entry.threadRef +
                              '/' +
                              entry.id +
                              '/' +
                              fileId,
                          )}
                          onclick={(event) => download(event, fileId, file.filename)}
                        >
                          <Paperclip size={15} aria-hidden="true" />
                          {file.filename}
                          <span
                            >{downloading === fileId ? 'A descarregar…' : fileSize(file.size)}</span
                          >
                        </a>
                        {#if downloadError === fileId}
                          <p class="issue" role="alert">
                            Não foi possível descarregar. Tente de novo ou consulte o anexo no
                            Resend.
                          </p>
                        {/if}
                      {:else}<Paperclip size={15} aria-hidden="true" />{file.filename}{/if}
                    </li>{/each}
                </ul>{/if}
              {#if !standalone}
                <button
                  class="metadata"
                  type="button"
                  aria-expanded={!!headers[entry.id]}
                  aria-controls={'cabecalho-' + entry.id}
                  onclick={() => (headers[entry.id] = !headers[entry.id])}
                >
                  {#if parent}
                    <CornerDownRight size={16} aria-hidden="true" />
                    <span>Em resposta a {parent.name}</span>
                  {:else}
                    <span>Detalhes da mensagem</span>
                  {/if}
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
                <Reveal open={!!headers[entry.id]} id={'cabecalho-' + entry.id}>
                  <div class="details">
                    <div class="envelope">
                      {#if !outgoing}
                        <span
                          >{entry.kind === 'WEB' ? 'Pedido do site para' : 'Para'}
                          <strong>Equipa do stand</strong></span
                        >
                      {/if}
                      <span>{dates.format(new Date(entry.createdAt))}</span>
                    </div>
                    {#if parent}
                      <a
                        class="reference"
                        href={href +
                          '&mensagem=' +
                          encodeURIComponent(parent.id) +
                          '#email-' +
                          parent.id}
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
                  </div>
                </Reveal>
              {/if}
              <div class="reply-area">
                <div use:followHeight>
                  {#if writing && composer}{@render composer()}
                  {:else if onReply && entry.replyRestricted}
                    <p class="issue">
                      O endereço de resposta não coincide com o contacto. Para sua segurança,
                      escreva um novo email.
                    </p>
                  {:else if onReply && !entry.unavailable && !inHeader}<button
                      type="button"
                      class="reply"
                      id={'reply-' + entry.id}
                      aria-label="Responder a esta mensagem"
                      onclick={() => onReply?.(sender)}
                      ><Reply size={17} aria-hidden="true" /> Responder</button
                    >{/if}
                </div>
              </div>
            </div>
          </Reveal>
        </article>
      </li>
    {/each}
  </ol>
{:else}
  <p class="missing">Sem mensagens nesta página da conversa.</p>
{/if}
<div class="reply-area">
  <div use:followHeight>
    {#if composer && !entries.some((e) => e.id === replyId)}{@render composer()}{/if}
  </div>
</div>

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
  .subject :global(svg) {
    display: inline;
    margin-inline-start: 5px;
    vertical-align: middle;
  }
  .sent-files li {
    flex-wrap: wrap;
    margin-top: 6px;
  }
  .sent-files a {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px 8px;
    max-width: 100%;
    min-height: 44px;
    padding: 8px 11px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-card);
    color: var(--color-text);
    overflow-wrap: anywhere;
  }
  .sent-files a:hover {
    background: var(--color-interaction-hover);
  }
  .sent-files a span {
    color: var(--color-text-muted);
    font-size: 12px;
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
  article.standalone .letter {
    margin: 17px 0 18px;
  }
  .sender,
  .subject,
  .reference,
  .sent-files {
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .brief {
    display: none;
  }
  .metadata {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    max-width: 100%;
    padding: 4px 8px;
    margin-inline-start: -8px;
    text-align: start;
    font-size: 13px;
    font-weight: 550;
    color: var(--color-text-muted);
    border-radius: var(--radius-btn);
  }
  .metadata span {
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .metadata :global(svg) {
    flex: none;
  }
  .metadata[aria-expanded='true'] :global(svg:last-child) {
    rotate: 180deg;
  }
  .details {
    border-left: 2px solid var(--color-border-strong);
    margin-block: 3px 8px;
    padding: 4px 12px;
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
    margin: 6px 0;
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
    margin: 0;
  }
  .reply {
    margin-top: 12px;
    border: 1px solid var(--color-border-strong);
  }
  .reply-area {
    min-width: 0;
    overflow-anchor: none;
  }
  .reply-area > div {
    display: flow-root;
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
    .metadata :global(svg:last-child) {
      transition: rotate 180ms var(--ease-brand);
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
  @container (max-width:480px) {
    .brief {
      display: inline;
    }
    .complete {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .message-toggle {
      grid-template-columns: 22px minmax(0, 1fr) auto 18px;
      grid-template-areas: 'icon from time arrow' '. subject subject arrow';
      gap: 3px 8px;
      padding: 8px 3px;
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
