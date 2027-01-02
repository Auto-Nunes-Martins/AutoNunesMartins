<script lang="ts">
  import { appointmentState, lisbonClock, todayLabel } from '$lib/components/task/lisbonClock';
  import { ArrowRight, UserRoundPlus, Paperclip, Reply, Clock3 } from 'lucide-svelte';
  import type { InboxPage, OpportunityList, OpportunitySummary } from '@anm/types';
  import { full, lastTouch, stageLabel, taskTime, initials } from './queue';
  import { useMedia } from '$lib/media/presentation';
  import Portrait from '$lib/components/common/Portrait.svelte';
  const { vehicleImage } = useMedia();
  let failed = $state<string[]>([]);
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
    if (r.state !== 'OPEN') return 'Encerrados';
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
  <ul class="work" aria-label="Pedidos">
    {#each list.items as item, i (item.id)}
      {@const first = i === 0 && prioritised && list.page === 1 && item.state === 'OPEN'}
      {@const featured = first && !active}
      {@const excerpt =
        featured && list.preview?.id === item.id ? list.preview.message?.excerpt : null}
      {@const quick =
        item.needsReply &&
        outgoing &&
        item.hasEmail !== false &&
        item.state === 'OPEN' &&
        !item.followUp}
      {@const late = item.overdue && !!item.followUp}
      {@const due = item.followUp?.dueDate}
      {@const phase = appointmentState(item.followUp, $lisbonClock)}
      {@const visual = vehicleImage(item.stock?.photo)}
      {@const photo = visual.src && !failed.includes(visual.src) ? visual.src : null}
      {@const task = instruction(item)}
      {@const by = item.owner ? 'A cargo de ' + item.owner.name : 'Sem responsável'}
      <li
        class:featured
        class:late
        class:quick
        class:current={active === item.id}
        class:preview={!active && i === 0}
      >
        {#if prioritised && (i === 0 || group(list.items[i - 1]!) !== group(item))}
          <h2 class="group">
            {#if late}<Clock3 size={15} strokeWidth={2.25} />{/if}{group(item)}
          </h2>
        {/if}
        <a
          class="queue-item"
          class:no-car={!photo}
          href={href(item.id)}
          data-record={item.id}
          aria-current={active === item.id ? 'page' : undefined}
        >
          <span class="face"><Portrait name={item.buyerName} size={40} priority={i < 5} /></span>
          <div class="person">
            <strong id={'pedido-' + item.id}>{item.buyerName}</strong>
          </div>
          <time
            class="activity"
            class:urgent={late || phase === 'past'}
            datetime={due || item.lastActivity}
            title={due
              ? 'Prazo · ' + taskTime(due)
              : 'Última atividade · ' + full.format(new Date(item.lastActivity))}
          >
            {#if due}<span class="sr-only">Prazo </span>{item.dueToday
                ? todayLabel(phase)
                : taskTime(due)}{#if item.followUp?.dueTime}<b>{item.followUp.dueTime}</b>{/if}
            {:else}<span class="sr-only">Última atividade </span>{lastTouch(item.lastActivity)}{/if}
          </time>
          <div class="step">
            <b>{task}</b>
            {#if item.state === 'OPEN' && item.needsReply && (!prioritised || group(item) !== 'Por responder')}
              <span class="waiting">Por responder</span>
            {/if}
            {#if item.vehicleLabel || item.subject !== task}
              <span class="subject">{item.vehicleLabel || item.subject}</span>
            {/if}
          </div>
          {#if excerpt}<p class="excerpt">{excerpt}</p>{/if}
          <span class="who" class:unowned={!item.owner} title={by}>
            {#if item.owner}<Portrait
                name={item.owner.name}
                src={item.owner.imageUrl}
                size={20}
                priority={i < 5}
              />
            {:else}<UserRoundPlus size={14} />{/if}<span>{by}</span>
          </span>
          {#if photo}
            <div class="picture">
              <img
                src={photo}
                alt=""
                style:object-position={visual.focus ?? undefined}
                loading={i < 6 ? 'eager' : 'lazy'}
                width="216"
                height="144"
                onerror={() => (failed = [...failed, photo])}
              />
            </div>
          {/if}
          {#if featured}
            <span class="direction"
              >{item.followUp ? 'Ver seguimento' : 'Abrir pedido'}<ArrowRight size={17} /></span
            >
          {/if}
        </a>
        {#if quick}
          <a
            class="shortcut"
            href={href(item.id) + '&responder=1#responder'}
            aria-label="Responder"
            aria-describedby={'pedido-' + item.id}
          >
            <Reply size={16} /><span>Responder</span>
          </a>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul,
  li {
    list-style: none;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  li {
    position: relative;
  }
  .work {
    font: 530 14px/1.45 var(--font-sans);
    color: var(--color-text);
    letter-spacing: 0;
  }
  .group {
    display: flex;
    gap: 7px;
    align-items: center;
    font: 700 14px/1.35 var(--font-sans);
    padding: 15px 0 4px;
    color: var(--color-text-muted);
    letter-spacing: 0;
  }
  li:first-child .group {
    padding-top: 0;
  }
  .late .group,
  .urgent {
    color: var(--color-danger);
  }
  .queue-item {
    position: relative;
    display: grid;
    align-items: center;
    text-align: left;
    overflow-wrap: anywhere;
    isolation: isolate;
    gap: 2px 11px;
    min-width: 0;
    border-radius: 17px;
    scroll-margin-block: 94px;
  }
  .work .queue-item {
    --row-bg: transparent;
    grid-template-columns: 40px minmax(0, 1fr) clamp(59px, 18.5cqi, 83px);
    grid-template-areas: 'face name time' 'face task car' 'extra extra extra';
    align-items: start;
    padding-block: 12px;
    min-height: 84px;
    background: var(--row-bg);
  }
  .queue-item::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: inherit;
  }
  li + li:not(:has(h2)) .queue-item::before {
    content: '';
    position: absolute;
    inset: 0 0 auto 51px;
    height: 1px;
    background: var(--color-border);
  }
  .picture {
    grid-area: car;
    width: 100%;
    aspect-ratio: 1.55;
    border-radius: 10px;
    overflow: hidden;
    isolation: isolate;
    align-self: start;
    margin-top: 3px;
  }
  .picture img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .face {
    grid-area: face;
    align-self: start;
    margin-top: 1px;
  }
  .person {
    grid-area: name;
    min-width: 0;
  }
  .person strong {
    display: block;
    width: fit-content;
    font: 745 16px/1.32 var(--font-display);
    letter-spacing: -0.012em;
  }
  .step {
    grid-area: task;
    min-width: 0;
  }
  .step b {
    display: block;
    line-height: 1.39;
    font-weight: 595;
  }
  .waiting {
    font-size: 12px;
    color: var(--color-info);
    font-weight: 680;
    line-height: 1.35;
  }
  .subject {
    display: block;
    font: 520 13px/1.34 var(--font-sans);
    color: var(--color-text-muted);
    margin-top: 3px;
  }
  .no-car .step {
    grid-column-end: -1;
  }
  .who {
    grid-area: face;
    align-self: start;
    justify-self: end;
    translate: 5px 25px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 14px;
    color: var(--color-text-muted);
    background: var(--color-bg-0);
    box-shadow: 0 0 0 2px var(--color-bg-0);
    font-size: 12px;
    line-height: 1.3;
  }
  .who.unowned {
    padding: 3px;
    background: var(--color-bg-3);
  }
  .who > span {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .activity b {
    display: block;
    color: var(--color-text);
    font: 630 16px/1.26 var(--font-numeric);
  }
  .activity {
    grid-area: time;
    justify-self: end;
    text-align: right;
    font-size: 12px;
    font-weight: 620;
    padding-top: 3px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .activity:not(.urgent) {
    color: var(--color-text-muted);
  }
  .excerpt {
    grid-area: extra;
    margin: 0;
    font: 510 14px/1.45 var(--font-sans);
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    line-clamp: 3;
    -webkit-line-clamp: 3;
    overflow: hidden;
  }
  .direction,
  .shortcut {
    font-size: 13px;
    font-weight: 680;
    min-width: 44px;
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--brand-text);
    border-radius: 24px;
  }
  .shortcut {
    position: absolute;
    right: 0;
    bottom: 2px;
    z-index: 1;
    justify-self: end;
    padding-inline: 9px;
  }
  .direction {
    display: none;
    grid-area: action;
    justify-self: end;
  }
  .quick .queue-item {
    padding-bottom: 44px;
  }
  .letters .letter {
    grid-template-columns: 44px minmax(0, 1fr) minmax(0, 1.3fr) auto 64px;
    padding-block: 15px;
    font-size: 13px;
    gap: 12px;
  }
  .sender b {
    display: block;
    font-size: 15px;
  }
  .letter span {
    color: var(--color-text-muted);
  }
  .letter .initials {
    border-radius: 50%;
    width: 44px;
    line-height: 44px;
    color: var(--brand-text);
    background: var(--brand-faint);
    font-weight: 700;
    text-align: center;
  }
  .queue-item:focus-visible,
  .shortcut:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: -2px;
  }
  @container queue (max-width:740px) {
    .letters .letter {
      grid-template-columns: 44px 1fr auto;
      gap: 5px 12px;
    }
    .letter strong,
    .sender {
      grid-column: 2/-1;
    }
    .letter .initials {
      grid-row: 1/3;
    }
    .letter span:not(.initials, .sender) {
      grid-column: 2;
    }
  }
  @container queue (max-width:325px) {
    .work .queue-item {
      grid-template-columns: 40px minmax(0, 1fr) 59px;
      gap: 3px 9px;
    }
    .person strong {
      font-size: 15px;
    }
    .activity {
      font-size: 11.5px;
    }
    .subject {
      font-size: 12px;
    }
  }
  @container opportunities (width < 800px) {
    .featured .queue-item {
      --row-bg: var(--color-bg-1);
      padding: 14px 15px 3px;
      margin: 4px 0 0;
      border-radius: 21px;
      grid-template-areas: 'face name time' 'face owner owner' 'extra extra extra' 'task task action';
      grid-template-columns: 40px minmax(0, 1fr) auto;
      align-items: center;
      gap: 1px 9px;
    }
    .featured .face {
      align-self: center;
    }
    .featured .person strong {
      font-size: 19px;
    }
    .featured .who {
      padding-right: 8px;
      grid-area: owner;
      align-self: center;
      justify-self: start;
      translate: none;
      background: transparent;
      box-shadow: none;
      padding: 0;
    }
    .featured .who > span {
      position: static;
      width: auto;
      height: auto;
      clip-path: none;
    }
    .featured .who :global(.portrait) {
      display: none;
    }
    .featured .activity {
      align-self: start;
    }
    .featured .step {
      display: contents;
    }
    .featured .step .waiting {
      grid-area: owner;
      justify-self: end;
      align-self: end;
      font-size: 0;
    }
    .featured .step .waiting::after {
      content: '';
      display: inline-block;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--color-info);
    }
    .featured .step b {
      grid-area: task;
      padding-block: 10px;
      font-weight: 665;
    }
    .featured .subject {
      grid-area: extra;
      align-self: start;
      min-height: 18px;
      margin-block: 10px 0;
      font-weight: 640;
      color: var(--color-text);
    }
    .featured .picture {
      grid-area: extra;
      align-self: center;
      justify-self: end;
      inline-size: 70px;
      margin-top: 8px;
      aspect-ratio: 1.3;
    }
    .featured .excerpt {
      margin-top: 8px;
      margin-bottom: 10px;
      line-height: 1.4;
      line-clamp: 4;
      -webkit-line-clamp: 4;
    }
    .featured .queue-item:has(.excerpt) {
      grid-template-areas: 'face name time' 'face owner owner' 'extra extra extra' 'words words words' 'task task action';
    }
    .featured .queue-item:has(.excerpt) .excerpt {
      grid-area: words;
    }
    .featured .queue-item:has(.picture) .subject {
      margin-right: 80px;
    }
    .featured .queue-item:has(.picture):has(.excerpt) .excerpt {
      margin-right: 80px;
    }
    .featured .queue-item:has(.excerpt) .picture {
      grid-row: 3/5;
    }
    .featured .direction {
      display: inline-flex;
      width: 44px;
      min-width: 44px;
      margin-right: -4px;
      font-size: 0;
      gap: 0;
      position: relative;
      isolation: isolate;
    }
    .featured .direction::before {
      content: '';
      position: absolute;
      inset: 4px;
      border-radius: 50%;
      background: var(--action);
      z-index: -1;
    }
    .featured .direction :global(svg) {
      color: var(--action-ink);
    }
    .featured .queue-item:before {
      content: '';
      grid-row: -2/-1;
      grid-column: 1/-1;
      align-self: start;
      height: 1px;
      background: var(--color-border);
    }
    .featured.quick .direction {
      display: none;
    }
    .featured.quick .step b {
      padding-right: 44px;
      grid-column-end: -1;
    }
    .featured.quick .shortcut {
      right: 10px;
    }
    .featured.quick .shortcut span {
      position: absolute;
      width: 1px;
      height: 1px;
      clip-path: inset(50%);
      overflow: hidden;
    }
  }
  @container opportunities (min-width:800px) {
    .work .queue-item {
      padding-inline: 13px;
    }
    .work .who {
      background: var(--row-bg);
      box-shadow: none;
    }
    .work .current .queue-item {
      --row-bg: var(--color-bg-1);
    }
    .work .preview .queue-item {
      --row-bg: var(--brand-faint);
    }
    .current .person strong {
      color: var(--brand-text);
    }
    .current .queue-item::before,
    .preview .queue-item::before {
      content: '';
      position: absolute;
      inset: 16px auto 16px 0;
      width: 4px;
      height: auto;
      background: var(--action);
      border-radius: 5px;
    }
    .preview .queue-item::before {
      opacity: 0.52;
    }
    li + li.current:not(:has(h2)) .queue-item::before {
      inset: 16px auto 16px 0;
      height: auto;
      background: var(--action);
    }
    .current + li:not(:has(h2)) .queue-item::before,
    .preview + li:not(:has(h2)) .queue-item::before {
      display: none;
    }
    .group {
      padding: 12px 12px 6px;
    }
    .excerpt {
      display: none;
    }
    .quick .queue-item {
      padding-bottom: 44px;
    }
    .shortcut {
      right: 7px;
    }
  }
  @media (hover: hover) {
    .queue-item:hover::after,
    .shortcut:hover {
      background: var(--color-interaction-hover);
    }
    .queue-item:hover .person strong {
      color: var(--brand-text);
    }
    .queue-item:hover .direction::before {
      background: var(--action-hover);
    }
    .queue-item:hover .direction :global(svg) {
      translate: 2px;
    }
  }
  .queue-item:global([data-crm-press]) .direction,
  .shortcut:global([data-crm-press]) {
    scale: 0.93;
  }
  .queue-item:global([data-crm-press]) .direction::before {
    background: var(--action-pressed);
  }
  .queue-item:global([data-crm-press]) .picture img {
    scale: 1.05;
  }
  .queue-item:global([data-crm-press])::after {
    background: var(--brand-faint);
  }
  @media (prefers-reduced-motion: no-preference) {
    .picture img,
    .direction,
    .shortcut,
    .direction :global(svg),
    .queue-item::after,
    .queue-item::before,
    .person strong,
    .work .queue-item {
      transition:
        scale 0.22s var(--ease-brand),
        translate 0.22s var(--ease-brand),
        background 0.18s ease,
        color 0.18s ease,
        opacity 0.18s ease;
    }
    .queue-item:global([data-crm-press]) :is(.picture img, .direction) {
      transition-duration: 70ms;
    }
  }
  @container queue (width < 325px) {
    .featured .queue-item:has(.picture):has(.excerpt) .excerpt {
      line-clamp: 5;
      -webkit-line-clamp: 5;
    }
  }
</style>
