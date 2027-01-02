<script lang="ts">
  import { tick } from 'svelte';
  import { ArrowLeft, ArrowRight, PhoneIncoming, Check } from 'lucide-svelte';
  import { brand } from '$lib/brand/config';
  import CustomerForm from '$lib/components/customer/CustomerForm.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import IntakeForm from '../../oportunidades/novo/IntakeForm.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  let customer = $state<CustomerForm>();
  let intake = $state<IntakeForm>();
  let transfer = $state<{
    name: string;
    phone: string;
    requestId: ReturnType<Crypto['randomUUID']>;
  }>();
  let submitting = $state(false),
    saving = $state(false),
    confirming = $state(false);
  let start = $state<HTMLButtonElement>(),
    back = $state<HTMLButtonElement>();
  let saved = $state('');
  let receipt = $state<HTMLAnchorElement>();

  async function switchToIntake() {
    if (submitting || saving || transfer || !customer || !data.intake) return;
    transfer = { ...customer.contact(), requestId: crypto.randomUUID() };
    await tick();
    back?.focus({ preventScroll: true });
    back?.scrollIntoView({ block: 'nearest' });
  }

  async function resume(href = '') {
    if (saving && !href) return;
    confirming = false;
    transfer = undefined;
    saved = href;
    await tick();
    const target = href ? receipt : start;
    target?.focus({ preventScroll: true });
    if (href) target?.closest('header')?.scrollIntoView({ block: 'start' });
    else target?.scrollIntoView({ block: 'nearest' });
  }

  function close() {
    if (saving) return;
    if (intake?.changedSinceOpening()) confirming = true;
    else void resume();
  }

  function recorded(href: string, entry: { name: string; phone: string }) {
    if (customer?.transferred(entry)) return false;
    void resume(href);
    return true;
  }
</script>

<svelte:head
  >{#if !transfer}<title>Novo cliente · {brand.name}</title>{/if}</svelte:head
>
<div class="new-customer" hidden={!!transfer} inert={!!transfer}>
  <header>
    <h1>Novo cliente</h1>
    {#if saved}
      <div class="recorded" role="status">
        <Check size={18} aria-hidden="true" />
        <span>Pedido registado. A ficha de cliente continua por guardar.</span>
        <a bind:this={receipt} href={saved}
          >Abrir pedido<ArrowRight size={17} aria-hidden="true" /></a
        >
      </div>
    {:else if data.intake}
      <button
        type="button"
        bind:this={start}
        aria-label="Registar pedido sem NIF"
        disabled={submitting}
        onclick={switchToIntake}
        ><PhoneIncoming size={17} aria-hidden="true" /><span
          >Ainda sem NIF? <b>Registar pedido</b></span
        ><ArrowRight size={17} aria-hidden="true" /></button
      >
    {/if}
  </header>
  <CustomerForm bind:this={customer} bind:submitting submitLabel="Registar cliente" />
</div>
{#if transfer}
  <div class="intake-from-customer">
    <button type="button" class="back" bind:this={back} disabled={saving} onclick={close}
      ><ArrowLeft size={17} aria-hidden="true" />Voltar à ficha</button
    >
    <p>
      {transfer.name || transfer.phone
        ? 'Só o nome e o telefone passam para o pedido.'
        : 'Os dados da ficha ficam nesta página.'}
    </p>
  </div>
  <IntakeForm
    bind:this={intake}
    bind:saving
    data={{
      currentUser: data.currentUser,
      today: data.today,
      preset: null,
      intake: data.intake,
      requestId: transfer.requestId,
    }}
    draft={transfer}
    onrecorded={recorded}
  />
  <ConfirmDialog
    protectEdits
    bind:open={confirming}
    title="Voltar à ficha de cliente?"
    message="Os dados originais da ficha continuam aqui. As alterações deste pedido não serão guardadas."
    confirmLabel="Voltar sem guardar"
    cancelLabel="Continuar pedido"
    onconfirm={() => void resume()}
  />
{/if}

<style>
  .new-customer {
    max-width: 976px;
    margin: 16px auto 40px;
    letter-spacing: 0;
    color: var(--color-text);
  }
  .new-customer[hidden] {
    display: none;
  }
  header {
    scroll-margin-block-start: 86px;
  }
  header,
  .intake-from-customer,
  .recorded {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 24px;
    margin-bottom: 17px;
  }
  h1 {
    font: 740 clamp(28px, 3.6vw, 46px)/1.15 var(--font-display);
    letter-spacing: -0.032em;
  }
  button,
  .recorded a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 46px;
    background: var(--color-bg-3);
    border-radius: 26px;
    gap: 11px;
    padding: 8px 16px;
    font: 550 14px/1.45 var(--font-sans);
    cursor: pointer;
    scroll-margin-block: 86px 104px;
  }
  button:disabled {
    cursor: wait;
    opacity: 0.62;
  }
  button b {
    font-weight: 710;
    color: var(--brand-text);
  }
  button:focus-visible,
  .recorded a:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  button:global([data-crm-press]),
  .recorded a:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  .recorded {
    max-width: 610px;
    display: grid;
    grid-template-columns: 20px minmax(0, 1fr) auto;
    gap: 12px;
    font: 600 14px/1.5 var(--font-sans);
    margin: 0;
  }
  .recorded > :global(svg) {
    color: var(--color-success);
  }
  .recorded a {
    font-weight: 690;
  }
  .intake-from-customer {
    max-width: 1070px;
    margin: 12px auto;
    justify-content: flex-start;
    gap: 9px 18px;
    font: 550 13px/1.4 var(--font-sans);
  }
  .intake-from-customer p {
    color: var(--color-text-muted);
  }
  @media (hover: hover) and (pointer: fine) {
    button:not(:disabled):hover,
    .recorded a:hover {
      background: var(--color-interaction-hover);
    }
  }
  @media (max-width: 710px) {
    header {
      margin-bottom: 11px;
    }
    header button {
      width: 100%;
      font-size: 13px;
      padding: 7px 12px;
      gap: 7px;
    }
    .recorded {
      grid-template-columns: 22px minmax(0, 1fr);
    }
    .recorded a {
      grid-column: 2;
      justify-self: start;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    button :global(svg) {
      transition:
        background 0.16s ease,
        translate 0.22s var(--ease-brand);
    }
    button:global([data-crm-press]) :global(svg:last-child) {
      translate: 3px;
    }
    .back:global([data-crm-press]) :global(svg) {
      translate: -3px;
    }
  }
</style>
