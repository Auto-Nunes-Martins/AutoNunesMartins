<script lang="ts">
  import { appointmentState, lisbonClock, todayLabel } from '$lib/components/task/lisbonClock';
  import type { OpportunityPreview, OpportunitySummary } from '@anm/types';
  import { ArrowRight, ChevronRight, Eye, PhoneCall, Reply } from 'lucide-svelte';
  import CallNumber from '$lib/components/common/CallNumber.svelte';
  import RequestContext from './RequestContext.svelte';
  import { taskTime } from './queue';
  let {
    item,
    preview,
    href,
    following,
    outgoing,
  }: {
    item: OpportunitySummary;
    preview?: OpportunityPreview;
    href: string;
    following?: string;
    outgoing: boolean;
  } = $props();
  const loaded = $derived(preview?.id === item.id ? preview : undefined);
  const message = $derived(loaded?.message);
  const open = $derived(item.state === 'OPEN');
  const contact = $derived(
    open
      ? loaded?.contactPhone
        ? { name: item.buyerName, phone: loaded.contactPhone }
        : loaded?.customer
      : null,
  );
  const respond = $derived(open && item.hasEmail !== false && outgoing);
  const task = $derived(item.followUp);
  const toCall = $derived(!!task && /ligar|telefon|chamada/i.test(task.title));
</script>

<section class="sample" aria-label="Pré-visualização do pedido" data-preview={item.id}>
  <nav aria-label="Ações da pré-visualização">
    <span><Eye size={16} /> Pré-visualização</span>
    {#if following}<a class="skip" href={following} aria-label="Ver pedido seguinte"
        >Pedido seguinte <ChevronRight size={17} /></a
      >{/if}
  </nav>
  <RequestContext
    {item}
    {message}
    href={href +
      (loaded?.contactPhone && !message ? '&registos=recentes#registos' : '#history-title')}
  />
  <div class="body">
    {#if task && open}
      <div class="commitment">
        <div>
          <strong>{task.title}</strong>
          <p class:overdue={item.overdue || appointmentState(task, $lisbonClock) === 'past'}>
            {#if item.overdue && task.dueDate}Em atraso · {taskTime(task.dueDate)}
            {:else if item.dueToday}{task.dueTime
                ? todayLabel(appointmentState(task, $lisbonClock))
                : 'Para hoje'}
            {:else if task.dueDate}Prazo · {taskTime(task.dueDate)}
            {:else}Sem prazo{/if}
            {#if task.dueTime}
              · {task.dueTime}{/if}
          </p>
        </div>
        {#if contact?.phone}
          <div class="direct">
            {#if contact.name !== item.buyerName}<span>{contact.name}</span>{/if}
            <CallNumber phone={contact.phone} primary={toCall} />
          </div>
        {/if}
      </div>
    {:else if contact?.phone}
      <div class="number">
        {#if contact.name !== item.buyerName}<span>{contact.name}</span>{/if}<CallNumber
          phone={contact.phone}
        />
      </div>
    {/if}
    <div class="actions">
      <a class="open" class:secondary={toCall && !!contact?.phone} {href}
        >Abrir pedido <ArrowRight size={18} /></a
      >
      {#if respond}<a href={href + '&responder=1#responder'}><Reply size={17} />Responder</a>{/if}
      {#if open}<a href={href + '#novo-contacto'}><PhoneCall size={16} />Registar contacto</a>{/if}
    </div>
  </div>
</section>

<style>
  .sample {
    color: var(--color-text);
    letter-spacing: 0;
    overflow-wrap: anywhere;
    line-height: 1.45;
  }
  nav,
  nav span,
  .actions,
  .actions a,
  .commitment,
  .number,
  .skip {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  nav {
    justify-content: space-between;
    margin-bottom: 16px;
    min-height: 44px;
    font-size: 13px;
    font-weight: 625;
    color: var(--color-text-muted);
  }
  .skip {
    min-height: 44px;
    padding-inline: 14px;
    gap: 4px;
    color: var(--color-text);
    background: var(--color-bg-1);
    border-radius: 26px;
  }
  .commitment {
    padding: 20px 22px;
    border-radius: 22px;
    background: linear-gradient(112deg, var(--night) 35%, var(--night-plate));
    color: var(--night-text);
    gap: 14px;
    justify-content: space-between;
  }
  .commitment > div:first-child {
    flex: 1 1 270px;
  }
  .commitment strong {
    font: 690 clamp(18px, 2.7cqi, 22px)/1.32 var(--font-sans);
    letter-spacing: -0.01em;
  }
  .commitment p,
  .direct > span {
    font-size: 13px;
    color: var(--night-muted);
    margin-top: 4px;
  }
  .commitment .overdue {
    color: var(--night-warning);
    font-weight: 690;
  }
  .number {
    padding-block: 8px;
  }
  .direct :global(.contact-number) {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--night-text);
    flex-wrap: wrap;
  }
  .direct :global(.contact-number small) {
    color: var(--night-muted);
  }
  .direct :global(.contact-number button) {
    width: 44px;
    height: 44px;
    background: #ffffff16;
    border-radius: 50px;
  }
  .direct :global(.contact-number a) {
    border-radius: 50px;
    padding: 0 16px;
    min-height: 46px;
    font-size: 15px;
  }
  .actions {
    padding-top: 16px;
    gap: 6px 12px;
  }
  .actions a {
    min-height: 46px;
    border-radius: 40px;
    padding-inline: 13px;
    font-size: 14px;
    font-weight: 655;
  }
  .actions .open {
    background: var(--action);
    color: var(--action-ink);
    padding-inline: 19px;
    gap: 15px;
  }
  .actions .secondary {
    background: var(--color-bg-1);
    color: var(--color-text);
  }
  a:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  @media (hover: hover) {
    .skip:hover,
    .actions a:hover {
      background: var(--color-bg-3);
    }
    .actions .open:not(.secondary):hover {
      background: var(--action-hover);
    }
    .actions a:hover :global(svg) {
      translate: 2px;
    }
    .direct :global(.contact-number button:hover) {
      background: #ffffff28;
    }
  }
  .actions a:global([data-crm-press]),
  .skip:global([data-crm-press]) {
    background: var(--brand-faint);
  }
  .actions .open:not(.secondary):global([data-crm-press]) {
    background: var(--action-pressed);
  }
  @media (prefers-reduced-motion: no-preference) {
    a,
    a :global(svg) {
      transition:
        background 0.19s ease,
        translate 0.22s var(--ease-brand);
    }
  }
  @media (max-height: 700px) {
    .commitment {
      padding: 12px 18px;
      gap: 7px;
    }
    .actions {
      padding-top: 8px;
    }
    nav {
      margin-bottom: 9px;
    }
  }
</style>
