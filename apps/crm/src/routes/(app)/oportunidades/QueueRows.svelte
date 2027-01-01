<script lang="ts">
  import {
    ArrowUpRight,
    ChevronRight,
    Paperclip,
    Reply,
    CalendarClock,
    CarFront,
  } from 'lucide-svelte';
  import type { InboxPage, OpportunityList, OpportunitySummary } from '@anm/types';
  import { full, lastTouch, stageLabel, taskTime, initials } from './queue';
  let {
    list,
    inbox,
    active,
    href,
    outgoing,
    prioritised = true,
  }: {
    list: OpportunityList;
    inbox?: InboxPage | null;
    active?: string;
    href: (id: string) => string;
    outgoing: boolean;
    prioritised?: boolean;
  } = $props();
  function group(r: OpportunitySummary) {
    if (r.state !== 'OPEN') return 'Encerradas';
    if (r.overdue && r.followUp) return 'Em atraso';
    if (r.dueToday) return 'Para hoje';
    if (r.needsReply) return 'Por responder';
    if (r.followUp === null) return 'Sem próximo passo';
    return 'Em acompanhamento';
  }
  function instruction(r: OpportunitySummary) {
    if (r.state !== 'OPEN') return stageLabel(r);
    if (r.overdue && r.followUp) return r.followUp.title;
    if (r.dueToday && r.followUp) return r.followUp.title;
    if (r.needsReply) return r.subject;
    if (r.followUp) return r.followUp.title;
    return r.followUp === null ? 'Combinar seguimento' : 'Seguimento com a equipa';
  }
</script>

{#if inbox}
  <ul class="letters" aria-label="Conversas de email">
    {#each inbox.items as item (item.id)}
      <li>
        <a
          class="letter queue-item"
          href={href(item.id)}
          data-record={item.id}
          aria-current={active === item.id ? 'page' : undefined}
        >
          <span class="initials">{initials(item.name)}</span><span class="sender"
            ><b>{item.name}</b> {item.sender}</span
          >
          <strong>{item.subject}</strong>
          <span
            >{item.messageCount}
            {item.messageCount === 1 ? 'mensagem' : 'mensagens'}
            {#if item.hasFiles}<Paperclip size={15} /><span class="sr-only">Com anexos</span
              >{/if}</span
          >
          <time datetime={item.lastActivity}>{lastTouch(item.lastActivity)}</time>
        </a>
      </li>
    {/each}
  </ul>
{:else}
  <ul class="work" class:rail={active} aria-label="Pedidos">
    {#each list.items as item, i (item.id)}
      {@const first = i === 0 && !active && prioritised && list.page === 1 && item.state === 'OPEN'}
      {@const quick =
        !active &&
        item.needsReply &&
        outgoing &&
        item.hasEmail !== false &&
        item.state === 'OPEN' &&
        !item.followUp}
      {@const late = item.overdue && !!item.followUp}
      {@const due = item.followUp?.dueDate}
      <li class:first class:late class:quick class:current={active === item.id}>
        {#if prioritised && !active && (i === 0 || group(list.items[i - 1]!) !== group(item))}
          <h2 class="group">{group(item)}</h2>
        {/if}
        <a
          class="queue-item"
          href={href(item.id)}
          data-record={item.id}
          aria-current={active === item.id ? 'page' : undefined}
        >
          <div class="picture">
            {#if item.stock?.photo}<img
                src={item.stock.photo}
                alt=""
                loading={i < 5 ? 'eager' : 'lazy'}
                width="152"
                height="100"
              />
            {:else if item.vehicleLabel}<CarFront size={27} />{:else}{initials(item.buyerName)}{/if}
          </div>
          <div class="person">
            <strong id={'pedido-' + item.id}>{item.buyerName}</strong>
            <span>{item.vehicleLabel || 'Sem viatura associada'}</span>
          </div>
          <div class="step">
            <b>{instruction(item)}</b>
            <span class:urgent={late}>
              {#if item.overdue && due}Prazo · {taskTime(due)}
              {:else if item.dueToday}Prazo · Hoje
              {:else if due}Até {taskTime(due)}
              {:else if item.needsReply && (!prioritised || active)}Por responder
              {:else if !item.needsReply && item.subject !== instruction(item)}{item.subject}{/if}
              {#if item.needsReply && due}
                · Por responder{/if}
            </span>
          </div>
          <div class="who">
            <b>{item.owner?.name || 'Sem responsável'}</b><span>{stageLabel(item)}</span>
          </div>
          <time
            class="activity"
            datetime={item.lastActivity}
            title={full.format(new Date(item.lastActivity))}
            >Atividade<br />{lastTouch(item.lastActivity)}</time
          >
          <span class="direction"
            >{#if first}{item.followUp ? 'Ver compromisso' : 'Abrir pedido'}<ArrowUpRight
                size={18}
              />{:else}<ChevronRight size={17} />{/if}</span
          >
        </a>
        {#if quick}
          <a
            class="shortcut"
            href={href(item.id) + '&responder=1#responder'}
            aria-label="Responder"
            aria-describedby={'pedido-' + item.id}><Reply size={16} /> Responder</a
          >
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    padding: 0;
    margin: 0;
    list-style: none;
  }
  li {
    position: relative;
  }
  .group {
    display: flex;
    align-items: center;
    gap: 12px;
    font: 700 15px/1.2 var(--font-display);
    color: var(--color-text-muted);
    padding: 24px 0 11px;
    border-bottom: 1px solid var(--color-border);
  }
  li:first-child .group {
    padding-top: 8px;
  }

  .late .group,
  .urgent {
    color: var(--color-danger);
  }
  .queue-item {
    display: grid;
    min-width: 0;
    align-items: center;
    column-gap: clamp(12px, 2.1cqi, 32px);
    grid-template-columns: 94px minmax(0, 1.1fr) minmax(0, 1.3fr) minmax(0, 0.78fr) 64px 32px;
    padding: 15px 6px 15px 0;
    font: 500 13px/1.42 var(--font-sans);
    color: var(--color-text-muted);
    transition: background 0.16s;
    scroll-margin: 90px;
    isolation: isolate;
  }
  li + li .queue-item:not(h2 + a) {
    border-top: 1px solid var(--color-border);
  }
  .picture {
    width: 100%;
    aspect-ratio: 1.52;
    overflow: hidden;
    border-radius: 6px;
    display: grid;
    place-items: center;
    background: var(--color-bg-2);
    font: 700 22px var(--font-display);
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .person,
  .step,
  .who {
    display: grid;
    min-width: 0;
    gap: 3px;
    overflow-wrap: anywhere;
  }
  .person strong {
    width: fit-content;
    max-width: 100%;
  }
  .person strong,
  .sender b {
    font: 700 20px/1.12 var(--font-display);
    letter-spacing: -0.018em;
    color: var(--color-text);
  }
  b {
    font-weight: 600;
    color: var(--color-text);
  }
  .step b {
    font-size: 14px;
  }
  .step span {
    font-size: 12px;
  }
  .step span:empty {
    display: none;
  }
  .direction,
  .shortcut {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
  }
  .direction {
    color: var(--color-text-muted);
  }
  .shortcut {
    position: absolute;
    right: 4px;
    top: 50%;
    translate: 0 -50%;
    padding: 0 10px;
    color: var(--color-info);
    font-size: 13px;
    font-weight: 650;
  }
  .quick .queue-item {
    padding-right: 122px;
  }
  .quick .direction {
    display: none;
  }
  time {
    font-size: 12px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .first .queue-item {
    grid-template-columns: clamp(165px, 21cqi, 280px) 1fr auto;
    grid-template-areas: 'photo name arrow' 'photo step arrow' 'photo owner time';
    row-gap: 8px;
    padding-block: 20px;
  }
  .first .picture {
    grid-area: photo;
    border-radius: 9px;
  }
  .first .person {
    grid-area: name;
    align-self: end;
  }
  .first .person strong {
    font-size: clamp(24px, 3cqi, 38px);
    font-weight: 800;
    letter-spacing: -0.032em;
  }
  .first .step {
    grid-area: step;
  }
  .first .step b {
    font-size: clamp(16px, 1.55cqi, 21px);
  }
  .first .who {
    grid-area: owner;
    display: flex;
    align-self: start;
    gap: 8px;
    flex-wrap: wrap;
  }
  .first .who b {
    color: inherit;
  }
  .first .who span::before {
    content: '· ';
    margin-right: 4px;
  }
  .first time {
    grid-area: time;
    align-self: start;
  }
  .first .direction {
    grid-area: arrow;
    font-weight: 650;
    justify-self: end;
    color: var(--color-text);
    gap: 10px;
  }
  .direction :global(svg) {
    color: var(--color-red-soft);
  }
  .letter {
    grid-template-columns: 44px minmax(0, 1fr) minmax(0, 1fr) auto 64px;
    overflow-wrap: anywhere;
  }
  .initials {
    font: 700 18px var(--font-display);
    color: var(--color-text);
    text-align: center;
  }
  .sender b {
    display: block;
  }
  .letter strong {
    color: var(--color-text);
  }
  .current a {
    background: var(--color-bg-2);
    box-shadow: inset 3px 0 var(--color-red);
  }
  @media (hover: hover) {
    .queue-item:hover,
    .shortcut:hover {
      background: var(--color-interaction-hover);
    }
  }
  .queue-item:focus-visible,
  .shortcut:focus-visible {
    outline: 2px solid var(--color-info);
    outline-offset: -2px;
  }
  .queue-item:global([data-crm-press]),
  .shortcut:global([data-crm-press]) {
    background: var(--color-interaction-active);
    opacity: 1;
  }
  @media (prefers-reduced-motion: no-preference) {
    .picture img,
    .direction :global(svg) {
      transition:
        scale 0.22s var(--ease-brand),
        translate 0.22s var(--ease-brand);
    }
    .queue-item:hover .direction :global(svg) {
      translate: 3px;
    }
    .queue-item:global([data-crm-press]) img {
      scale: 1.05;
    }
    .queue-item:global([data-crm-press]) .direction :global(svg) {
      scale: 0.8;
    }
  }
  @container queue (max-width:870px) {
    .queue-item:not(.letter),
    .first .queue-item {
      grid-template-columns: 78px minmax(0, 1fr) auto;
      grid-template-areas: 'photo name time' 'photo step step' 'photo owner owner';
      column-gap: 13px;
      row-gap: 5px;
      padding: 14px 0;
    }
    .picture,
    .first .picture {
      grid-area: photo;
      align-self: start;
      margin-top: 3px;
    }
    .person,
    .first .person {
      grid-area: name;
      align-self: start;
      gap: 4px;
    }
    .person strong,
    .first .person strong {
      font-size: 19px;
      line-height: 1.1;
    }
    .step,
    .first .step {
      grid-area: step;
      gap: 3px;
    }
    .step b,
    .first .step b {
      font-size: 13px;
      line-height: 1.36;
    }
    .step span,
    .who b,
    time,
    .person span {
      font-size: 12px;
    }
    .who,
    .first .who {
      grid-area: owner;
      display: block;
      font-size: 12px;
    }
    .who b {
      font-weight: 500;
      color: inherit;
    }
    .who span,
    .direction,
    .first .direction {
      display: none;
    }
    .queue-item time,
    .first time {
      grid-area: time;
      align-self: start;
      margin-top: 2px;
      font-size: 11px;
    }
    .first .queue-item {
      grid-template-columns: minmax(90px, 31cqi) minmax(0, 1fr);
      grid-template-areas: 'photo name' 'photo owner' 'step step' 'arrow time';
      padding: 16px 0 0;
      gap: 6px 14px;
    }
    .first .person {
      align-self: end;
    }
    .first .person strong {
      font-size: clamp(21px, 6.6cqi, 28px);
    }
    .first .step {
      padding-top: 6px;
    }
    .first .step b {
      font-size: 16px;
      letter-spacing: -0.018em;
    }
    .first .direction {
      display: flex;
      justify-self: stretch;
      justify-content: space-between;
      white-space: nowrap;
      grid-column: 1/-1;
    }
    .queue-item time.activity {
      display: none;
    }
    .first .direction {
      min-height: 42px;
    }
    .first .direction :global(svg) {
      width: 20px;
      height: 20px;
    }
    .shortcut {
      top: auto;
      bottom: 2px;
      translate: none;
    }
    .quick.first .direction,
    .quick.first time {
      display: none;
    }
    .quick.first {
      padding-bottom: 42px;
    }
    .quick .who {
      padding-right: 104px;
    }
    .letter {
      grid-template-columns: 1fr auto;
      padding: 14px 6px;
      gap: 4px 10px;
    }
    .letter .initials {
      display: none;
    }
    .letter time {
      grid-area: 1/2;
    }
    .letter strong,
    .sender {
      grid-column: 1;
    }
    .rail .queue-item:not(.letter) {
      padding: 14px 12px;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas: 'name time' 'step step';
      border-bottom: 1px solid var(--color-border);
    }
    .rail .picture,
    .rail .who {
      display: none;
    }
    .rail .person strong {
      font-size: 17px;
    }
  }
  @container queue (min-width:555px) and (max-width:870px) {
    .first .queue-item {
      grid-template-columns: clamp(128px, 23cqi, 186px) minmax(0, 1fr) auto;
      grid-template-areas: 'photo name arrow' 'photo step arrow' 'photo owner arrow';
      padding: 14px 0;
      gap: 6px 16px;
    }
    .first .picture {
      align-self: center;
      margin: 0;
    }
    .first .person strong {
      font-size: clamp(22px, 3.8cqi, 28px);
    }
    .first .step {
      padding: 0;
    }
    .first .direction {
      grid-area: arrow;
      justify-self: end;
    }
    .quick.first {
      padding-bottom: 0;
    }
    .quick.first .queue-item {
      padding-inline-end: 115px;
    }
    .quick.first .who {
      padding-right: 0;
    }
    .quick.first .shortcut {
      top: 50%;
      bottom: auto;
      translate: 0 -50%;
    }
  }
  @container queue (max-width:335px) {
    .queue-item:not(.letter) {
      grid-template-columns: 58px minmax(0, 1fr) auto;
      column-gap: 9px;
    }
    .first .queue-item {
      grid-template-columns: 83px minmax(0, 1fr);
    }
  }
</style>
