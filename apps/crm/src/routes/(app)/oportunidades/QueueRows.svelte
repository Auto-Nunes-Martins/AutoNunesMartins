<script lang="ts">
  import {
    AlarmClock,
    CalendarClock,
    ChevronRight,
    Globe,
    Mail,
    Paperclip,
    Reply,
  } from 'lucide-svelte';
  import StaffAvatar from '$lib/components/common/StaffAvatar.svelte';
  import type { InboxPage, OpportunityList } from '@anm/types';
  import { full, initials, lastTouch, stageLabel, taskTime } from './queue';

  let {
    list,
    inbox,
    active,
    href,
    outgoing,
  }: {
    list: OpportunityList;
    inbox?: InboxPage | null;
    active?: string;
    href: (id: string) => string;
    outgoing: boolean;
  } = $props();
</script>

{#snippet mark(name: string, mail = false)}
  <span class="monogram" aria-hidden="true">
    {initials(name)}
    <span
      >{#if mail}<Mail size={12} />{:else}<Globe size={12} />{/if}</span
    >
  </span>
{/snippet}
{#snippet timestamp(value: string)}
  <time datetime={value} title={full.format(new Date(value))}>{lastTouch(value)}</time>
{/snippet}
<div class="data" class:compact={!!active}>
  <div class="columns" class:emails={inbox} aria-hidden="true">
    <span>{inbox ? 'Remetente' : 'Contacto e pedido'}</span>
    {#if inbox}
      <span>Assunto</span><span>Mensagens</span>
    {:else}
      <span>Viatura e etapa</span><span>Seguimento</span><span>Responsável</span>
    {/if}
    <span class="last">Atividade</span>
  </div>
  <ul class="queue-list" aria-label={inbox ? 'Conversas de email' : 'Pedidos'}>
    {#if inbox}
      {#each inbox.items as item (item.id)}
        <li>
          <a
            class="queue-item emails"
            href={href(item.id)}
            data-record={item.id}
            aria-current={active === item.id ? 'page' : undefined}
          >
            <span class="contact">
              {@render mark(item.name, true)}
              <span class="person"><strong>{item.name}</strong><span>{item.sender}</span></span>
            </span>
            <span class="subject" title={item.subject}>{item.subject}</span>
            <span class="volume">
              {item.messageCount}
              {item.messageCount === 1 ? 'mensagem' : 'mensagens'}
              {#if item.hasFiles}
                <Paperclip size={15} aria-hidden="true" /><span class="sr-only">Com anexos</span>
              {/if}
            </span>
            {@render timestamp(item.lastActivity)}
            <ChevronRight class="chevron" size={16} aria-hidden="true" />
          </a>
        </li>
      {/each}
    {:else}
      {#each list.items as item (item.id)}
        {@const open = item.state === 'OPEN'}
        {@const reply = open && item.needsReply && item.hasEmail !== false}
        {@const email = item.origin === 'EMAIL'}
        {@const quick = !active && reply && outgoing && !item.overdue && !item.followUp}
        <li class:quick>
          <a
            class="queue-item"
            href={href(item.id)}
            data-record={item.id}
            aria-current={active === item.id ? 'page' : undefined}
          >
            <span class="contact" title={email ? 'Email direto' : 'Pedido do site'}>
              {@render mark(item.buyerName, email)}
              <span class="sr-only">{email ? 'Email direto' : 'Pedido do site'}</span>
              <span
                class="person"
                id={'pedido-' + item.id}
                title={item.buyerName + ' · ' + item.subject}
                ><strong>{item.buyerName}</strong><span>{item.subject}</span></span
              >
            </span>
            <span class="vehicle">
              <strong class:unlinked={!item.vehicleLabel}
                >{item.vehicleLabel || 'Sem viatura'}</strong
              >
              <span>{stageLabel(item)}</span>
            </span>
            <span class="follow-up">
              {#if !open}
                <span class:won={item.state === 'WON'}
                  >{item.state === 'WON' ? 'Venda registada' : 'Encerrada'}</span
                >
              {:else}
                {#if item.overdue}<span class="late"
                    ><AlarmClock size={15} />Em atraso{item.followUp?.dueDate
                      ? ' · ' + taskTime(item.followUp.dueDate)
                      : ''}</span
                  >{/if}
                {#if item.followUp && !active}<span class="task-name" title={item.followUp.title}
                    >{item.followUp.title}</span
                  >{/if}
                {#if reply}<span class="reply" class:button-available={quick}
                    ><Reply size={15} />Por responder</span
                  >
                {:else if !item.overdue && item.followUp}
                  <span
                    ><CalendarClock size={15} />
                    {item.followUp.dueDate
                      ? 'Até ' + taskTime(item.followUp.dueDate)
                      : 'Tarefa sem prazo'}</span
                  >
                {:else if !item.overdue && item.hasEmail !== false}
                  <span>{item.followUp === null ? 'Sem tarefa marcada' : 'Em acompanhamento'}</span>
                {/if}
                {#if item.hasEmail === false}<span>Sem email disponível</span>{/if}
              {/if}
            </span>
            <span class="owner" class:unassigned={!item.owner}>
              {#if item.owner}<StaffAvatar
                  name={item.owner.name}
                  imageUrl={item.owner.imageUrl}
                  size={24}
                />{/if}
              <span>{item.owner?.name ?? 'Sem responsável'}</span>
            </span>
            {@render timestamp(item.lastActivity)}
            <ChevronRight class="chevron" size={16} aria-hidden="true" />
          </a>
          {#if quick}
            <a
              class="shortcut"
              href={href(item.id) + '&responder=1#responder'}
              aria-label="Responder"
              aria-describedby={'pedido-' + item.id}
              title={'Responder a ' + item.buyerName + ' · ' + item.subject}
            >
              <Reply size={16} aria-hidden="true" /> Responder
            </a>
          {/if}
        </li>
      {/each}
    {/if}
  </ul>
</div>

<style>
  .data {
    --grid: minmax(0, 1.52fr) minmax(0, 1.04fr) minmax(132px, 0.92fr) minmax(0, 1fr) 64px 32px;
    --edge: clamp(12px, 1.35cqi, 20px);
    font-size: 14px;
    line-height: 1.45;
    color: var(--color-text-muted);
  }
  .emails {
    --grid: minmax(0, 1.1fr) minmax(0, 1.5fr) minmax(108px, 0.6fr) 64px 32px;
  }
  .columns,
  .queue-item {
    display: grid;
    grid-template-columns: var(--grid);
    gap: clamp(10px, 1.6cqi, 24px);
    align-items: center;
    padding-inline: var(--edge);
  }
  .columns {
    font-size: 12px;
    font-weight: 550;
    padding-block: 6px 12px;
  }
  @media (min-width: 768px) and (pointer: fine) {
    .columns {
      position: sticky;
      top: -4px;
      z-index: 2;
      background: var(--color-bg-0);
    }
  }
  .queue-list {
    display: grid;
    gap: 6px;
    min-width: 0;
  }
  li {
    position: relative;
    min-width: 0;
  }
  .queue-item {
    position: relative;
    isolation: isolate;
    min-width: 0;
    padding-block: 17px;
    border-radius: var(--radius-card);
    background-color: var(--color-bg-1);
    color: inherit;
    border: 1px solid var(--color-border);
    scroll-margin: 85px 0;
  }
  .queue-item[aria-current] {
    background-color: color-mix(in srgb, var(--color-red) 8%, var(--color-bg-1));
    border-color: color-mix(in srgb, var(--color-red) 40%, var(--color-border));
  }
  .queue-item[aria-current]::before {
    content: '';
    position: absolute;
    inset: 14px auto 14px -1px;
    width: 3px;
    border-radius: 2px;
    background: var(--color-red);
  }
  .contact,
  .owner,
  .follow-up > span {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
  }
  .contact {
    gap: clamp(12px, 1.25cqi, 18px);
  }
  .monogram {
    position: relative;
    display: grid;
    place-items: center;
    flex: none;
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background: var(--color-bg-3);
    color: var(--color-text);
    font: 700 16px/1 var(--font-display);
  }
  .monogram span {
    display: grid;
    place-items: center;
    position: absolute;
    right: -4px;
    bottom: -3px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--color-bg-1);
    color: var(--color-text-muted);
  }
  .person,
  .vehicle,
  .follow-up {
    display: grid;
    gap: 3px;
    min-width: 0;
  }
  .queue-item :is(strong, span) {
    overflow-wrap: anywhere;
  }
  strong,
  .owner,
  .subject {
    color: var(--color-text);
    font-weight: 600;
  }
  .person > :is(strong, span),
  .subject,
  .follow-up > .task-name {
    display: -webkit-box;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .person strong {
    font: 700 18px/1.26 var(--font-display);
    letter-spacing: -0.012em;
  }
  .person > span,
  .vehicle > span,
  .owner,
  .follow-up {
    font-size: 13px;
  }
  .owner {
    font-weight: 500;
  }
  .unassigned,
  .unlinked {
    font-weight: 450;
    color: var(--color-text-muted);
  }
  .follow-up {
    font-weight: 550;
  }
  .follow-up > span {
    gap: 6px;
  }
  .follow-up :global(svg),
  .owner :global(> *) {
    flex-shrink: 0;
  }
  .owner > span:last-child {
    min-width: 0;
    flex-shrink: 1;
  }
  .late {
    color: var(--color-danger);
  }
  .reply {
    color: var(--color-info);
  }
  .won {
    color: var(--color-success);
  }
  time,
  .last {
    text-align: right;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .volume {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .volume :global(svg) {
    flex: none;
  }
  .queue-item :global(.chevron) {
    justify-self: center;
  }
  .shortcut {
    display: none;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.2;
    color: var(--color-info);
    border-radius: var(--radius-btn);
    background-color: color-mix(in srgb, var(--color-info) 7%, var(--color-bg-1));
  }
  .task-name {
    font-size: 12px;
    line-height: 1.45;
    color: var(--color-text-muted);
    font-weight: 450;
  }
  @container queue (min-width: 700px) {
    li.quick {
      display: grid;
      grid-template-columns: var(--grid);
      column-gap: clamp(10px, 1.6cqi, 24px);
      padding-inline: calc(var(--edge) + 1px);
    }
    .quick .queue-item {
      grid-column: 1 / -1;
      grid-row: 1;
      margin-inline: calc(-1 * var(--edge) - 1px);
      grid-template-columns: subgrid;
    }
    .shortcut {
      display: flex;
      position: relative;
      grid-column: 3;
      grid-row: 1;
      align-self: center;
      justify-self: start;
      padding: 0 12px;
    }
    .button-available {
      clip-path: inset(50%);
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
  }
  @container queue (max-width: 899px) {
    .data {
      --grid: minmax(0, 1.3fr) minmax(0, 1fr) minmax(108px, 0.85fr) minmax(0, 0.82fr) 54px 16px;
    }
    .monogram {
      display: none;
    }
    .owner :global(> :first-child:not(:last-child)) {
      display: none;
    }
    .owner,
    .follow-up,
    .person > span,
    .vehicle > span,
    .shortcut {
      font-size: 12px;
    }
    .shortcut {
      padding-inline: 7px;
    }
  }
  @container queue (max-width: 699px) {
    .columns {
      display: none;
    }
    .queue-list {
      gap: 8px;
    }
    .queue-item,
    .queue-item.emails {
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas: 'contact time' 'vehicle vehicle' 'follow owner';
      gap: 10px 8px;
      align-items: center;
      padding: 15px 14px;
    }
    .queue-item.emails {
      grid-template-areas: 'contact time' 'subject subject' 'volume volume';
    }
    .contact {
      grid-area: contact;
    }
    .monogram {
      display: grid;
      width: 36px;
      height: 36px;
      font-size: 15px;
    }
    .person > span {
      font-size: 13px;
    }
    .subject {
      grid-area: subject;
    }
    .vehicle {
      grid-area: vehicle;
      display: flex;
      align-items: baseline;
      gap: 5px 10px;
      flex-wrap: wrap;
    }
    .vehicle strong {
      font-size: 13px;
    }
    .vehicle > span {
      font-size: 12px;
    }
    .owner {
      grid-area: owner;
      justify-self: end;
      max-width: 38cqi;
      text-align: end;
      gap: 6px;
    }
    .owner :global(> :first-child:not(:last-child)) {
      display: flex;
    }
    .follow-up {
      grid-area: follow;
      justify-items: start;
    }
    .volume {
      grid-area: volume;
      font-size: 12px;
    }
    time {
      grid-area: time;
      align-self: start;
      margin-top: 3px;
    }
    .queue-item :global(.chevron) {
      display: none;
    }
    .compact .monogram {
      display: none;
    }
    .compact .queue-item {
      padding: 13px 12px;
      gap: 7px;
    }
    .compact .person strong {
      font-size: 17px;
    }
  }
  @container queue (max-width: 325px) {
    .monogram,
    .owner :global(> :first-child:not(:last-child)) {
      display: none;
    }
    .queue-item {
      padding: 14px 10px;
    }
    .owner {
      max-width: 35cqi;
    }
  }
  @media (hover: hover) {
    .queue-item:hover {
      background-color: color-mix(in srgb, var(--color-text) 6%, var(--color-bg-1));
      border-color: var(--color-border-strong);
    }
    .shortcut:hover {
      background-color: var(--color-interaction-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .queue-item {
      transition:
        background-color 0.15s,
        border-color 0.15s;
    }
    .queue-item :global(.chevron) {
      transition: translate 0.18s var(--ease-brand);
    }
    .queue-item:hover :global(.chevron) {
      translate: 2px 0;
    }
  }
</style>
