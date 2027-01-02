<script lang="ts">
  import Portrait from '../common/Portrait.svelte';
  import { tick, untrack } from 'svelte';
  import { flip } from 'svelte/animate';
  import { cubicOut } from 'svelte/easing';
  import { slide } from 'svelte/transition';
  import { CalendarCheck, Check, ChevronRight, LoaderCircle, Search, Wallet } from 'lucide-svelte';
  import { receiptMethods } from '@anm/types';
  import type { SubmitFunction } from '@sveltejs/kit';
  import { sessionFetch } from '$lib/auth/session';
  import { enhance } from '$lib/auth/enhance';
  import { crmPath } from '$lib/paths';
  import { reducedMotion } from '$lib/stores/reducedMotion';
  import { formatEUR } from '$lib/utils/format';
  import type { VehicleDetailResponse } from '$lib/server/vehicles';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';

  type Customer = NonNullable<VehicleDetailResponse['reservation']>['customer'];
  let {
    reservation,
    vehicleLabel,
    stateOnly = false,
    open = $bindable(false),
  }: {
    reservation: VehicleDetailResponse['reservation'];
    vehicleLabel: string;
    stateOnly?: boolean;
    open?: boolean;
  } = $props();

  const uid = $props.id();
  let dialog: HTMLDialogElement;
  let searchInput = $state<HTMLInputElement>();
  let reasonInput = $state<HTMLTextAreaElement>();
  let selected = $state<Customer | null>(null);
  let query = $state(''),
    items = $state<Customer[]>([]),
    lookup = $state(''),
    searching = $state(false);
  let withSignal = $state(false),
    cancelling = $state(false),
    busy = $state(false),
    problem = $state('');
  let key = $state(''),
    today = $state(''),
    amount = $state(''),
    method = $state(''),
    reference = $state(''),
    date = $state('');
  const people = $derived(selected ? [selected] : items);
  const duration = $derived($reducedMotion ? 0 : 210);

  $effect(() => {
    if (open && !dialog.open)
      untrack(() => {
        selected = null;
        items = [];
        query = problem = amount = method = reference = '';
        withSignal = cancelling = false;
        key = crypto.randomUUID();
        date = today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(
          new Date(),
        );
        dialog.showModal();
        if (!reservation) tick().then(() => searchInput?.focus({ preventScroll: true }));
      });
    else if (!open && dialog.open) dialog.close();
  });

  $effect(() => {
    const term = query.trim();
    lookup = '';
    items = [];
    searching = false;
    if (!open || !term || selected || reservation) return;
    const controller = new AbortController();
    searching = true;
    const timer = setTimeout(async () => {
      try {
        const response = await sessionFetch(
          crmPath('/clientes/pesquisar?q=' + encodeURIComponent(term)),
          { signal: controller.signal },
        );
        if (!response.ok) throw Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        items = data.items;
        lookup = data.items.length ? '' : 'Nenhum cliente encontrado.';
      } catch {
        if (!controller.signal.aborted) lookup = 'Pesquisa indisponível. Volte a pesquisar.';
      } finally {
        if (!controller.signal.aborted) searching = false;
      }
    }, 140);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  });

  function dismiss() {
    if (!busy) open = false;
  }
  async function pick(customer: Customer) {
    if (selected) {
      selected = null;
      await tick();
      searchInput?.focus();
    } else {
      selected = customer;
    }
  }
  async function askToCancel() {
    cancelling = true;
    await tick();
    reasonInput?.focus();
  }
  const save: SubmitFunction = ({ cancel }) => {
    if (busy) {
      cancel();
      return;
    }
    busy = true;
    problem = '';
    return async ({ result, update }) => {
      try {
        if (result.type === 'success') {
          await update({ reset: false });
          open = false;
        } else if (result.type === 'redirect') await update();
        else
          problem = String(
            (result.type === 'failure' && result.data?.reservationError) ||
              'Não foi possível confirmar a operação. Tente novamente.',
          );
      } finally {
        busy = false;
      }
    };
  };
</script>

<dialog
  bind:this={dialog}
  class="reserve-dialog crm-dialog-motion"
  aria-labelledby={uid + '-title'}
  oncancel={(event) => {
    event.preventDefault();
    dismiss();
  }}
>
  <header>
    <div class="heading-mark"><CalendarCheck size={21} aria-hidden="true" /></div>
    <div>
      <h2 id={uid + '-title'}>
        {reservation ? 'Reserva da viatura' : stateOnly ? 'Completar reserva' : 'Reservar viatura'}
      </h2>
      <p>{vehicleLabel}</p>
    </div>
    <DialogDismiss ondismiss={dismiss} disabled={busy} />
  </header>
  <form method="POST" action={reservation ? '?/cancelReservation' : '?/reserve'} use:enhance={save}>
    <fieldset class="body" disabled={busy}>
      <input type="hidden" name="reservationId" value={reservation?.id ?? key} />
      {#if reservation}
        <div class="saved"><span>Cliente</span><strong>{reservation.customer.name}</strong></div>
        <div class="saved">
          <span>Sinal recebido</span><strong
            >{Number(reservation.deposit) > 0
              ? formatEUR(reservation.deposit)
              : 'Sem sinal'}</strong
          >
        </div>
        {#if cancelling}
          <label class="field" transition:slide={{ duration }}>
            {Number(reservation.deposit) > 0
              ? 'Motivo e destino do sinal'
              : 'Motivo do cancelamento'}
            <textarea
              bind:this={reasonInput}
              name="reason"
              required
              minlength="3"
              maxlength="500"
              rows="2"
            ></textarea>
          </label>
        {/if}
      {:else}
        <input type="hidden" name="customerId" value={selected?.id ?? ''} />
        {#if stateOnly}<p class="old-status">
            A viatura já está marcada como reservada, sem registo de cliente ou sinal. Confirme os
            dados da reserva antes de os associar.
          </p>{/if}
        <div class="buyer">
          <span class="caption" id={uid + '-customer'}>Cliente</span>
          {#if !selected}
            <div class="search-wrap" transition:slide={{ duration, easing: cubicOut }}>
              <div class="search-field">
                {#if searching}<LoaderCircle size={16} class="spinner" />{:else}<Search
                    size={16}
                  />{/if}
                <input
                  type="search"
                  bind:this={searchInput}
                  bind:value={query}
                  maxlength="120"
                  autocomplete="off"
                  aria-labelledby={uid + '-customer'}
                  placeholder="Nome, NIF ou telefone"
                />
              </div>
            </div>
          {/if}
          <div class="people" class:chosen={!!selected}>
            {#each people as person (person.id)}
              <div animate:flip={{ duration, easing: cubicOut }}>
                <button
                  class="person"
                  class:current={!!selected}
                  type="button"
                  disabled={busy}
                  aria-label={selected
                    ? 'Trocar cliente, ' + person.name
                    : 'Selecionar ' + person.name}
                  onclick={() => pick(person)}
                >
                  <Portrait name={person.name} size={36} />
                  <span class="identity"
                    ><strong>{person.name}</strong><small>NIF {person.nif}</small></span
                  >
                  {#if selected}<span class="change">Trocar</span>{:else}<ChevronRight
                      size={15}
                    />{/if}
                </button>
              </div>
            {/each}
          </div>
          <span role="status" class:sr-only={searching || !lookup}
            >{searching ? 'A pesquisar clientes' : lookup}</span
          >
        </div>

        <div class="deposit">
          <label class="toggle">
            <Wallet size={17} aria-hidden="true" /><span>Recebi um sinal</span>
            <input
              type="checkbox"
              name="withSignal"
              bind:checked={withSignal}
              aria-controls={uid + '-payment'}
            />
            <span class="switch" aria-hidden="true"><i></i></span>
          </label>
          {#if withSignal}
            <div id={uid + '-payment'} transition:slide={{ duration, easing: cubicOut }}>
              <div class="payment">
                <label class="field"
                  >Valor do sinal<NumericInput
                    name="amount"
                    unit="€"
                    placeholder="0,00"
                    required
                    min={0.01}
                    bind:value={amount}
                  /></label
                >
                <label class="field"
                  >Data do recebimento<DateInput
                    name="receivedOn"
                    bind:value={date}
                    max={today}
                    required
                  /></label
                >
                <label class="field"
                  >Meio de pagamento<select name="method" bind:value={method} required
                    ><option value="" disabled>Selecionar meio</option
                    >{#each Object.entries(receiptMethods) as [value, label]}<option {value}
                        >{label}</option
                      >{/each}</select
                  ></label
                >
                <label class="field"
                  ><span>Referência <small>(opcional)</small></span><input
                    name="reference"
                    bind:value={reference}
                    maxlength="120"
                  /></label
                >
              </div>
            </div>
          {/if}
        </div>
      {/if}
      {#if problem}<p role="alert">{problem}</p>{/if}
    </fieldset>
    <footer>
      {#if reservation && !cancelling}
        <Button size="sm" variant="ghost" onclick={askToCancel}>Cancelar reserva</Button>
        <Button variant="outline" onclick={dismiss}>Fechar</Button>
      {:else}
        <Button variant="ghost" onclick={dismiss} disabled={busy}>Fechar</Button>
        {#if cancelling}
          <Button type="submit" variant="danger" loading={busy} disabled={busy}
            >Confirmar cancelamento</Button
          >
        {:else}
          <Button type="submit" disabled={!selected || !key || busy} loading={busy}
            ><Check size={16} />{stateOnly ? 'Associar dados' : 'Confirmar reserva'}</Button
          >
        {/if}
      {/if}
    </footer>
  </form>
</dialog>

<style>
  .reserve-dialog {
    margin: auto;
    width: min(32rem, calc(100vw - 1.5rem));
    max-width: 100%;
    max-height: calc(100dvh - 1.5rem);
    overflow: auto;
    overscroll-behavior: contain;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-card);
    background: var(--color-bg-elevated);
    color: var(--color-text);
    box-shadow: var(--shadow-floating);
    color-scheme: inherit;
  }
  .reserve-dialog::backdrop {
    background: rgb(0 0 0 / 0.58);
  }
  :global(html:has(.reserve-dialog:modal)) {
    overflow: hidden;
  }
  header,
  .body,
  footer {
    padding-inline: clamp(1rem, 4vw, 1.5rem);
  }
  header {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.8rem;
    padding-block: 1.25rem;
    padding-right: 3rem;
    border-bottom: 1px solid var(--color-border);
    background: linear-gradient(110deg, var(--color-bg-2), transparent);
  }
  .heading-mark {
    display: grid;
    place-items: center;
    flex: none;
    width: 2.45rem;
    height: 2.45rem;
    border-radius: var(--radius-btn);
    background: var(--color-bg-2);
    color: var(--color-text-muted);
  }
  .heading-mark {
    border: 1px solid var(--color-border);
    color: var(--color-text);
  }
  h2 {
    font: 650 1.25rem/1.2 var(--font-display);
  }
  header p,
  .identity small,
  .field small,
  .buyer [role='status'] {
    font-size: 0.79rem;
    color: var(--color-text-muted);
  }
  header p {
    margin-top: 0.25rem;
    overflow-wrap: anywhere;
  }
  .body {
    display: grid;
    min-width: 0;
    gap: 1.2rem;
    padding-block: 1.25rem;
  }
  .caption,
  .field,
  .saved span {
    font-size: 0.85rem;
    font-weight: 500;
    color: var(--color-text-muted);
  }
  .caption {
    display: block;
    margin-bottom: 0.45rem;
  }
  .field {
    display: grid;
    align-content: start;
    gap: 0.4rem;
    min-width: 0;
  }
  .field :global(input:not([type='hidden'])),
  .field select,
  .field textarea,
  .search-field {
    width: 100%;
    min-width: 0;
    min-height: 2.75rem;
    padding: 0.6rem 0.8rem;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-btn);
    background: var(--color-bg-1);
    color: var(--color-text);
    font: 450 0.94rem/1.35 var(--font-sans);
    transition:
      border-color 0.16s ease,
      box-shadow 0.16s ease;
  }
  .field :global(input:focus-visible),
  .field select:focus-visible,
  .field textarea:focus-visible,
  .search-field:focus-within {
    outline: none;
    border-color: var(--color-text-muted);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-text-muted) 20%, transparent);
  }
  .field select:invalid,
  .search-field input::placeholder {
    color: var(--color-text-muted);
  }
  .field textarea {
    resize: vertical;
  }
  .search-field,
  .person,
  .toggle,
  footer,
  .saved {
    display: flex;
    align-items: center;
    gap: 0.65rem;
  }
  .search-field {
    color: var(--color-text-muted);
  }
  .search-field input {
    width: 100%;
    min-width: 0;
    color: var(--color-text);
    outline: none;
  }
  .people {
    max-height: min(13rem, 28dvh);
    overflow-y: auto;
  }
  .people:not(:empty):not(.chosen) {
    margin-top: 0.45rem;
  }
  .person {
    width: 100%;
    padding: 0.5rem 0.65rem;
    text-align: left;
    border-radius: var(--radius-btn);
    cursor: pointer;
  }
  .person:hover,
  .person:focus-visible,
  .person.current {
    background: var(--color-bg-2);
  }
  .person:focus-visible,
  .toggle:has(input:focus-visible) {
    outline: 2px solid var(--color-text-muted);
    outline-offset: -2px;
  }
  .person.current {
    background: linear-gradient(105deg, var(--color-bg-2), var(--color-bg-1));
    border: 1px solid var(--color-border);
  }
  .identity {
    display: grid;
    min-width: 0;
    flex: 1;
    overflow-wrap: anywhere;
  }

  .change {
    font-size: 0.8rem;
  }
  .deposit {
    border-top: 1px solid var(--color-border);
    padding-top: 0.65rem;
  }
  .toggle {
    min-height: 2.75rem;
    font-weight: 550;
    cursor: pointer;
    position: relative;
  }
  .toggle input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    right: 1rem;
  }
  .switch {
    margin-left: auto;
    width: 2.35rem;
    padding: 3px;
    border-radius: 2rem;
    background: var(--color-border-strong);
    transition: background 0.2s ease;
  }
  .switch i {
    display: block;
    width: 0.95rem;
    height: 0.95rem;
    border-radius: 50%;
    background: white;
    transition: transform 0.2s var(--ease-brand);
  }
  input:checked + .switch {
    background: var(--action);
  }
  input:checked + .switch i {
    background: var(--action-ink);
  }
  input:checked + .switch i {
    transform: translateX(1rem);
  }
  .payment {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.9rem;
    padding: 0.8rem 0 0.25rem;
  }
  footer {
    justify-content: flex-end;
    flex-wrap: wrap;
    padding-block: 0.9rem;
    border-top: 1px solid var(--color-border);
  }
  .saved {
    justify-content: space-between;
    gap: 1rem;
  }
  .saved strong {
    text-align: end;
    overflow-wrap: anywhere;
  }
  [role='alert'] {
    font-size: 0.875rem;
    color: var(--color-danger);
  }
  @media (max-width: 420px) {
    .payment {
      grid-template-columns: 1fr;
    }
    .search-field input,
    .field :global(input:not([type='hidden'])),
    .field select,
    .field textarea {
      font-size: 1rem;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .search-field :global(.spinner) {
      animation: spin 0.9s linear infinite;
    }
  }
  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .switch,
    .switch i {
      transition: none;
    }
  }

  .reserve-dialog {
    border: none;
    max-height: calc(100dvh - 26px);
    border-radius: 24px;
  }
  .reserve-dialog header {
    background: none;
    gap: 12px;
  }
  .reserve-dialog .heading-mark {
    border: none;
    background: var(--brand-faint);
    border-radius: 50%;
    color: var(--brand-text);
  }
  .reserve-dialog h2 {
    font: 715 21px/1.23 var(--font-display);
    letter-spacing: -0.02em;
  }
  .old-status {
    font: 530 14px/1.45 var(--font-sans);
    color: var(--color-text-muted);
  }
  .reserve-dialog .search-field {
    border-radius: 26px;
    min-height: 48px;
  }
  .reserve-dialog .search-field:focus-within {
    outline: 2px solid var(--brand-focus);
    outline-offset: 1px;
  }
  .reserve-dialog .body {
    gap: 15px;
  }
  footer {
    position: sticky;
    bottom: -1px;
    z-index: 2;
    background: var(--color-bg-elevated);
  }
  @media (max-width: 600px) {
    .reserve-dialog {
      width: 100%;
      margin: auto 0 0;
      border-radius: 22px 22px 0 0;
      max-height: calc(100dvh - max(14px, env(safe-area-inset-top)));
    }
    footer {
      padding-bottom: max(18px, env(safe-area-inset-bottom));
    }
  }
</style>
