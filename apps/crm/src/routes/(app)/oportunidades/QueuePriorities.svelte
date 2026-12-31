<script lang="ts">
  import { AlarmClock, ArrowUpRight, Mail, Reply, UserRound } from 'lucide-svelte';
  import type { OpportunityFilter, OpportunityWorkload, MailboxStatus } from '@anm/types';
  import { priorities, linkFor } from './queue';

  let {
    root,
    workload,
    filter,
    mailbox,
    configured,
    search,
  }: {
    root: string;
    workload?: OpportunityWorkload;
    filter: OpportunityFilter;
    mailbox?: MailboxStatus;
    configured: boolean;
    search: string;
  } = $props();
  const symbols = { reply: Reply, late: AlarmClock, unassigned: UserRound };
</script>

{#if !search && workload && (filter === 'minhas' || filter === 'encerradas')}
  <p class="scope">Pedidos abertos da equipa</p>
{/if}
<nav
  class="priorities"
  class:searching={!!search}
  aria-label={search ? 'Filtrar a pesquisa' : 'Pedidos abertos da equipa'}
>
  {#each priorities as section (section.key)}
    {@const Icon = symbols[section.key]}
    {@const n = workload?.[section.key]}
    {@const selected = filter === section.value}
    <a
      class={section.key}
      class:muted={n === 0}
      href={linkFor(root, selected ? 'abertas' : section.value, 1, search)}
      aria-current={selected ? 'page' : undefined}
      aria-label={section.label}
      aria-describedby={n !== undefined ? 'count-' + section.key : undefined}
      data-sveltekit-keepfocus
    >
      <span class="symbol"><Icon size={20} aria-hidden="true" /></span>
      <span class="metric">
        {#if n !== undefined}
          <strong id={'count-' + section.key}>{n}</strong>
        {/if}
        <span>{section.label}</span>
      </span>
    </a>
  {/each}
  <a
    class="mail"
    class:muted={!configured || !mailbox?.waiting}
    href={root + '?caixa=entrada'}
    aria-label={'Emails por associar' + (!search && mailbox?.waiting ? ' ' + mailbox.waiting : '')}
  >
    <span class="symbol"><Mail size={20} aria-hidden="true" /></span>
    <span class="metric">
      {#if !search && configured && mailbox && (mailbox.waiting || !mailbox.unavailable)}<strong
          >{mailbox.waiting}</strong
        >{/if}
      <span>Emails por associar</span>
      {#if !configured || (mailbox?.unavailable && !mailbox.waiting)}<small
          >{configured ? 'Indisponível' : 'Email por ligar'}</small
        >{/if}
    </span>
    <ArrowUpRight size={16} aria-hidden="true" class="arrow" />
  </a>
</nav>

<style>
  .scope {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-muted);
    margin-bottom: 8px;
  }
  nav {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    background: var(--color-bg-1);
    border-radius: var(--radius-card);
    border: 1px solid var(--color-border);
  }
  a {
    --ink: var(--color-text);
    display: flex;
    align-items: center;
    gap: clamp(10px, 1.2cqi, 20px);
    padding: clamp(14px, 1.85cqi, 28px) clamp(10px, 2.1cqi, 32px);
    min-height: 60px;
    position: relative;
    border-radius: var(--radius-card);
    font-size: clamp(13px, 1.23cqi, 15px);
    line-height: 1.28;
    font-weight: 550;
    color: var(--color-text-muted);
  }
  .reply {
    --ink: var(--color-info);
  }
  .late {
    --ink: var(--color-danger);
  }
  .unassigned {
    --ink: var(--color-warning);
  }
  .mail {
    --ink: var(--color-text);
    background: var(--color-bg-2);
  }
  .searching a {
    padding-block: 12px;
  }
  .searching .mail {
    border-inline-start: 1px solid var(--color-border);
  }
  .mail .metric {
    position: relative;
  }
  .mail .metric > span {
    max-width: 16ch;
  }
  .muted {
    --ink: var(--color-text-faint);
  }
  a + a::before {
    content: '';
    position: absolute;
    inset: 23% auto 23% 0;
    width: 1px;
    background: var(--color-border);
  }
  a::after {
    content: '';
    position: absolute;
    inset: auto 12px -1px;
    height: 3px;
    border-radius: 2px;
    background: var(--color-red);
    scale: 0 1;
  }
  a[aria-current]::after {
    scale: 1;
  }
  a[aria-current] {
    background: var(--color-bg-2);
    color: var(--color-text);
  }
  .metric {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .metric strong {
    color: var(--color-text);
    font: 800 clamp(30px, 3.8cqi, 48px)/0.98 var(--font-display);
    letter-spacing: -0.04em;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .muted strong {
    color: var(--color-text-faint);
  }
  .metric small {
    font-size: 12px;
    font-weight: 450;
  }
  .metric:has(small) > span {
    color: var(--color-text);
    font-weight: 650;
  }
  .symbol {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    color: var(--ink);
    width: clamp(32px, 3.5cqi, 42px);
    aspect-ratio: 1;
    border-radius: 50%;
    background: color-mix(in srgb, var(--ink) 9%, transparent);
  }
  .mail :global(.arrow) {
    flex: none;
    margin-inline-start: auto;
  }
  @media (hover: hover) {
    a:hover {
      background-color: var(--color-interaction-hover);
      color: var(--color-text);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    a {
      transition:
        background-color 0.15s,
        color 0.15s;
    }
    a::after {
      transition: scale 220ms var(--ease-brand);
    }
    .mail :global(.arrow) {
      transition: translate 0.2s var(--ease-brand);
    }
    .mail:hover :global(.arrow) {
      translate: 2px -2px;
    }
  }
  @container queue (max-width: 825px) {
    a {
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }
    .symbol {
      background: none;
      width: auto;
      height: 20px;
    }
    .mail :global(.arrow) {
      position: absolute;
      top: 15px;
      right: 10px;
    }
  }
  @container queue (max-width: 590px) {
    nav {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    a {
      flex-direction: row;
      align-items: center;
      gap: 10px;
      padding: 12px 10px;
      min-height: 74px;
      font-size: 13px;
    }
    .metric {
      gap: 3px;
    }
    .metric strong {
      font-size: 27px;
    }
    a:nth-child(3)::before {
      display: none;
    }
    a:nth-child(n + 3) {
      border-top: 1px solid var(--color-border);
      border-top-left-radius: 0;
      border-top-right-radius: 0;
    }
    .mail :global(.arrow) {
      display: none;
    }
    a:has(.metric > span:only-child) {
      min-height: 55px;
    }
  }
  @container queue (max-width: 383px) {
    .mail .metric > span {
      max-width: 12ch;
    }
  }
  @container queue (max-width: 352px) {
    a {
      padding-inline: 8px;
      gap: 6px;
      font-size: 12px;
    }
    .symbol :global(svg) {
      width: 16px;
    }
    .mail :global(.arrow) {
      display: none;
    }
  }
</style>
