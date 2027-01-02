<script lang="ts">
  import {
    ArrowRight,
    ArrowUpRight,
    Check,
    ChevronDown,
    History,
    Mail,
    Phone,
    UserRoundCheck,
    UserRoundPlus,
  } from 'lucide-svelte';
  import { revealFeedback } from '$lib/forms/revealFeedback';
  import { tick } from 'svelte';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/auth/enhance';
  import Button from '$lib/components/common/Button.svelte';
  import type { SubmitFunction } from '@sveltejs/kit';
  import type { OpportunityDetail } from '@anm/types';
  import type { ActionData } from './$types';
  import Reveal from './Reveal.svelte';

  let {
    item,
    pending,
    saving,
    form,
    requestPhone,
    edited = $bindable(false),
    completeBuyer = false,
  }: {
    item: OpportunityDetail;
    pending: (action: string) => SubmitFunction;
    saving: string;
    form: ActionData;
    requestPhone?: () => void;
    edited?: boolean;
    completeBuyer?: boolean;
  } = $props();

  const active = $derived(item.state === 'OPEN');
  const customer = $derived(item.customer);
  const candidates = $derived(item.customers ?? []);
  const previous = $derived(item.related ?? []);
  const linked = $derived(!!customer);
  let dismissed = $state.raw<ActionData>();
  const editing = $derived(
    form !== dismissed && (form?.action === 'customer' || form?.action === 'create-customer'),
  );
  const error = $derived(editing && form && 'error' in form ? form.error : null);
  const inputs = $derived(editing && form && 'fields' in form ? form.fields : undefined);
  const dates = new Intl.DateTimeFormat('pt-PT', {
    dateStyle: 'medium',
    timeZone: 'Europe/Lisbon',
  });
  let panel = $state<'client' | 'past' | null>(null);
  let affirm = $state(false);
  let toggle = $state<HTMLButtonElement>();
  let errorNote = $state<HTMLParagraphElement>();
  let selected = $state('');
  let applied = $state.raw<ActionData>();
  const initialName = $derived(
    item.buyerName === item.buyerEmail || item.buyerName === item.contactPhone
      ? ''
      : item.buyerName,
  );
  let changes = $state<{ name?: string; phone?: string; nif?: string }>({});

  function change(field: 'name' | 'phone' | 'nif', value: string) {
    changes[field] = value;
    edited = !!(changes.phone || changes.nif || (changes.name ?? initialName) !== initialName);
  }

  $effect(() => {
    if (!editing || !form || applied === form) return;
    applied = form;
    if (error) {
      panel = 'client';
      selected = inputs?.customerId ?? '';
      void tick().then(() => errorNote?.focus());
    } else {
      panel = null;
      changes = {};
      edited = false;
      affirm = false;
      selected = '';
      void tick().then(() => toggle?.focus({ preventScroll: true }));
    }
  });

  async function prepareSale() {
    panel = 'client';
    affirm = false;
    await tick();
    const area = document.getElementById('buyer-details');
    const field = area?.querySelector<HTMLInputElement>(
      candidates.length
        ? 'input:checked,input[type=radio]'
        : (changes.name ?? initialName)
          ? 'input[name=nif]'
          : 'input[name=name]',
    );
    const target = field ?? toggle;
    if (target)
      await revealFeedback(
        target,
        area?.querySelector<HTMLButtonElement>('button[type=submit]') ?? target,
      );
  }

  function expand(name: 'client' | 'past') {
    affirm = false;
    panel = panel === name ? null : name;
  }

  function cancel() {
    dismissed = form;
    changes = {};
    edited = false;
    selected = '';
    panel = null;
    toggle?.focus();
  }
</script>

{#snippet fields(action: string)}
  <input type="hidden" name="action" value={action} />
  <input type="hidden" name="revision" value={item.revision} />
{/snippet}

{#if (active && (item.buyerEmail || item.contactPhone)) || customer || previous.length}
  <section class="customer" aria-label="Cliente e pedidos anteriores">
    <div class="summary">
      {#if (active && (item.buyerEmail || item.contactPhone)) || customer}
        <button
          type="button"
          class="trigger"
          bind:this={toggle}
          aria-expanded={panel === 'client'}
          aria-controls="buyer-details"
          class:completeBuyer
          onclick={() =>
            completeBuyer && panel !== 'client' ? void prepareSale() : expand('client')}
        >
          {#if linked || candidates.length}<UserRoundCheck size={16} aria-hidden="true" />
          {:else}<UserRoundPlus size={16} aria-hidden="true" />{/if}
          <span
            >{linked
              ? completeBuyer
                ? 'Rever cliente para vender'
                : 'Cliente associado'
              : completeBuyer
                ? candidates.length
                  ? 'Associar cliente para vender'
                  : 'Completar cliente para vender'
                : candidates.length
                  ? 'Associar cliente'
                  : 'Criar cliente'}</span
          >
          <ChevronDown class="indicator" size={14} aria-hidden="true" />
        </button>
      {/if}
      {#if previous.length}
        <button
          type="button"
          class="trigger"
          aria-expanded={panel === 'past'}
          aria-controls="buyer-history"
          onclick={() => expand('past')}
        >
          <History size={15} aria-hidden="true" /> Outros pedidos
          <ChevronDown class="indicator" size={14} aria-hidden="true" />
        </button>
      {/if}
    </div>

    <Reveal open={panel === 'client'} id="buyer-details">
      <div class="panel">
        {#if customer}
          <div class="links">
            <a href={crmPath('/clientes/' + customer.id)}>
              <strong>{customer.name}</strong>
              <ArrowRight size={14} />
            </a>
            <a href={'tel:' + customer.phone}><Phone size={15} />{customer.phone}</a>
          </div>
          {#if active}
            {#if affirm}
              <form method="POST" use:enhance={pending('customer')}>
                {@render fields('customer')}
                <input type="hidden" name="customerId" value="" />
                <p>
                  A ficha do cliente e as mensagens mantêm-se. Só será removida a ligação a este
                  pedido.
                </p>
                <div class="links">
                  <Button
                    type="submit"
                    variant="danger"
                    disabled={!!saving}
                    loading={saving === 'customer'}>Remover ligação</Button
                  >
                  <Button variant="ghost" disabled={!!saving} onclick={() => (affirm = false)}
                    >Cancelar</Button
                  >
                </div>
              </form>
            {:else}
              <button type="button" class="text-action" onclick={() => (affirm = true)}
                >Desassociar cliente</button
              >
            {/if}
          {/if}
        {:else if candidates.length}
          <form method="POST" use:enhance={pending('customer')} aria-busy={saving === 'customer'}>
            {@render fields('customer')}
            <fieldset disabled={!!saving}>
              <legend
                >Confirme a ficha que usa este {item.contactPhone ? 'telefone' : 'email'}</legend
              >
              {#each candidates as candidate (candidate.id)}
                <div class="match">
                  <label>
                    <input
                      type="radio"
                      name="customerId"
                      required
                      value={candidate.id}
                      bind:group={selected}
                    />
                    <span><strong>{candidate.name}</strong> · {candidate.phone}</span>
                  </label>
                  <a
                    href={crmPath('/clientes/' + candidate.id)}
                    target="_blank"
                    rel="noopener"
                    aria-label={'Ver ficha de ' + candidate.name + ' noutro separador'}
                    >Ver <ArrowUpRight size={15} /></a
                  >
                </div>
              {/each}
            </fieldset>
            <div class="links">
              <Button
                type="submit"
                disabled={!selected || !!saving}
                loading={saving === 'customer'}
              >
                <Check size={15} /> Associar cliente
              </Button>
              <Button variant="ghost" disabled={!!saving} onclick={cancel}>Cancelar</Button>
            </div>
          </form>
        {:else if active && (item.buyerEmail || item.contactPhone)}
          <form
            method="POST"
            use:enhance={pending('create-customer')}
            aria-busy={saving === 'create-customer'}
          >
            {@render fields('create-customer')}
            <p>
              A ficha ficará associada a este pedido e ao {item.contactPhone ? 'telefone' : 'email'}
              <strong>{item.contactPhone ?? item.buyerEmail}</strong>.
            </p>
            <div class="inputs">
              <label
                >Nome
                <input
                  name="name"
                  autocomplete="off"
                  minlength="2"
                  maxlength="120"
                  required
                  readonly={!!saving}
                  value={changes.name ?? inputs?.name ?? initialName}
                  oninput={(event) => change('name', event.currentTarget.value)}
                />
              </label>
              <label
                >Telefone
                <input
                  type="tel"
                  name="phone"
                  autocomplete="off"
                  maxlength="40"
                  required
                  value={changes.phone ?? inputs?.phone ?? item.contactPhone ?? ''}
                  readonly={!!saving || !!item.contactPhone}
                  oninput={(event) => change('phone', event.currentTarget.value)}
                />
              </label>
              <label
                >NIF
                <input
                  name="nif"
                  autocomplete="off"
                  inputmode="numeric"
                  pattern="[0-9]+"
                  maxlength="9"
                  required
                  readonly={!!saving}
                  value={changes.nif ?? inputs?.nif ?? ''}
                  oninput={(event) => change('nif', event.currentTarget.value)}
                />
              </label>
            </div>
            <div class="links">
              <Button type="submit" loading={saving === 'create-customer'} disabled={!!saving}
                >Criar e associar</Button
              >
              <Button variant="ghost" disabled={!!saving} onclick={cancel}>Cancelar</Button>
            </div>
            {#if requestPhone}
              <p>Pode acompanhar o pedido sem criar a ficha.</p>
              <button class="text-action" type="button" disabled={!!saving} onclick={requestPhone}>
                <Mail size={15} aria-hidden="true" /> Preparar pedido de telefone
              </button>
            {/if}
          </form>
        {/if}
        {#if error}<p class="problem" role="alert" bind:this={errorNote} tabindex="-1">
            {error}
          </p>{/if}
      </div>
    </Reveal>
    <Reveal open={panel === 'past'} id="buyer-history">
      <div class="panel">
        <p>
          {linked
            ? 'Pedidos recentes deste cliente'
            : 'Pedidos recentes com o mesmo endereço de email'}
        </p>
        <ul>
          {#each previous as entry (entry.id)}
            <li>
              <a href={crmPath('/oportunidades?id=' + encodeURIComponent(entry.id))}>
                <span
                  ><strong>{entry.vehicleLabel ?? entry.subject}</strong>
                  {entry.state === 'OPEN'
                    ? 'Em aberto'
                    : entry.state === 'LOST'
                      ? 'Perdido'
                      : entry.state === 'WON'
                        ? 'Venda registada'
                        : 'Venda sem efeito'}</span
                >
                <time datetime={entry.lastActivity}
                  >{dates.format(new Date(entry.lastActivity))}</time
                >
                <ArrowRight size={14} />
              </a>
            </li>
          {/each}
        </ul>
      </div>
    </Reveal>
    {#if editing && form && 'saved' in form && form.saved}
      <p class="feedback" role="status">
        <Check size={15} />
        {customer
          ? form.action === 'create-customer'
            ? 'Cliente criado e associado.'
            : 'Cliente associado.'
          : 'Ligação removida.'}
      </p>
    {/if}
  </section>
{/if}

<style>
  .customer button.trigger.completeBuyer {
    background: var(--color-text);
    color: var(--color-bg-1);
    padding: 10px 15px;
    border-radius: 22px;
    gap: 8px;
    line-height: 1.35;
    margin-block: 8px;
    font-weight: 670;
    text-align: left;
    min-height: 44px;
  }
  .customer button.trigger.completeBuyer[aria-expanded='true'] {
    background: var(--color-bg-3);
    color: var(--color-text);
  }
  .customer button.trigger.completeBuyer:global([data-crm-press]) :global(svg:first-child) {
    scale: 0.86;
  }
  .customer button.trigger.completeBuyer :global(svg) {
    color: inherit;
    flex: none;
  }
  @media (hover: hover) and (pointer: fine) {
    .customer button.trigger.completeBuyer:hover {
      text-decoration: none;
      background: var(--action);
      color: var(--action-ink);
    }
  }
  .customer button.trigger.completeBuyer:global([data-crm-press]) {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  .customer {
    margin-block: 0 4px;
    font-size: 14px;
    min-width: 0;
  }
  .summary,
  .links,
  .match,
  .match label,
  a,
  .text-action,
  .trigger,
  .feedback {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .summary,
  .links {
    flex-wrap: wrap;
    gap: 0 14px;
  }
  .trigger,
  .text-action,
  a {
    min-height: 40px;
    padding: 5px 0;
    color: var(--color-text-muted);
    font-weight: 560;
    font-size: 13px;
    border-radius: var(--radius-btn);
  }
  .trigger:not(.completeBuyer)[aria-expanded='true'],
  .text-action,
  strong {
    color: var(--color-text);
  }
  .trigger[aria-expanded='true'] :global(.indicator) {
    transform: rotate(180deg);
  }
  .customer :global(svg) {
    flex-shrink: 0;
  }
  .panel {
    padding: 10px 3px 14px;
    border-block-start: 1px solid var(--color-border);
  }
  p,
  legend {
    font-size: 14px;
    color: var(--color-text-muted);
    line-height: 1.55;
  }
  .inputs {
    display: grid;
    grid-template-columns: 1.5fr 1fr 1fr;
    gap: 10px;
  }
  .inputs label {
    display: grid;
    gap: 6px;
    min-width: 0;
    font-size: 13px;
    font-weight: 600;
  }
  .inputs input {
    width: 100%;
    min-width: 0;
    height: 44px;
    padding: 0 10px;
    font-size: 16px;
    font-weight: 450;
    background: var(--color-bg-0);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn);
  }
  form {
    display: grid;
    justify-items: start;
    gap: 10px;
  }
  .inputs,
  fieldset {
    width: 100%;
    min-width: 0;
  }
  .match {
    gap: 12px;
    justify-content: space-between;
  }
  .match label {
    flex: 1;
    cursor: pointer;
    min-height: 44px;
  }
  input[type='radio'] {
    accent-color: var(--color-red);
    width: 17px;
    height: 17px;
    flex: none;
  }
  li a {
    justify-content: space-between;
    border-bottom: 1px solid var(--color-border);
    padding-block: 10px;
  }
  li a span {
    display: grid;
    flex: 1;
  }
  time {
    font-size: 12px;
  }
  .feedback {
    color: var(--color-success);
  }
  .problem {
    color: var(--color-danger);
  }
  :is(a, button, input):focus-visible {
    outline: 2px solid var(--color-red-soft);
    outline-offset: 2px;
  }
  @container detail (max-width: 570px) {
    .inputs {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .inputs label:first-child {
      grid-column: 1 / -1;
    }
    .trigger,
    .text-action,
    a {
      min-height: 44px;
    }
  }
  @container detail (max-width: 346px) {
    .inputs {
      grid-template-columns: minmax(0, 1fr);
    }
    .summary,
    .links {
      gap: 2px 6px;
    }
  }
  @media (hover: hover) {
    a:hover,
    .trigger:hover,
    .text-action:hover {
      color: var(--color-text);
      text-decoration: underline;
      text-underline-offset: 0.22em;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .trigger :global(.indicator) {
      transition: transform 190ms var(--ease-brand);
    }
    .trigger,
    a {
      transition: color 140ms;
    }
  }
</style>
