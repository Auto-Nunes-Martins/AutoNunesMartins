<script lang="ts">
  import { focusSaleControl, settleSaleEditor } from '$lib/components/sale/focusSaleControl';
  import { tick } from 'svelte';
  import { page } from '$app/state';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion } from 'svelte/motion';
  import { lisbonClock } from '$lib/components/task/lisbonClock';
  import { deliveryDateError } from '@anm/types/sale';
  import { afterNavigate, invalidateAll } from '$app/navigation';
  import { crmPath } from '$lib/paths';
  import { saleBalance } from '$lib/components/sale/saleBalance';
  import { checkSaleChange } from '$lib/components/sale/checkSaleChange';
  import {
    confirmsChange,
    saleState,
    type SaleChange,
  } from '$lib/components/sale/saleConfirmation';
  import { KeyRound, ChevronDown } from 'lucide-svelte';
  import { enhance } from '$lib/components/sale/enhanceSaleSection';
  import { formatEUR } from '$lib/utils/format';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import DocumentTaskCard from '$lib/components/sale/DocumentTaskCard.svelte';
  import type { PageData, ActionData } from './$types';

  let {
    sale,
    form,
    mayEditCar,
  }: { sale: PageData['sale']; form?: ActionData; mayEditCar: boolean } = $props();
  let editing = $state(false);
  let busy = $state(false);
  let problem = $state('');
  let saved = $state(false);
  let toggle = $state<HTMLButtonElement>();
  let editor = $state<HTMLFormElement>();
  let checking = $state<SaleChange | null>(null);
  const balance = $derived(saleBalance(sale));
  const when = $derived(sale.deliveryDate?.slice(0, 10) ?? '');
  const today = $derived($lisbonClock.day);
  const tomorrow = $derived(
    new Date(Date.parse(today + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10),
  );
  let desired = $state<PageData['sale']['deliveryStatus']>('PENDING');
  let date = $state('');
  const invalidDay = $derived(desired === 'DELIVERED' && date > today);
  const late = $derived(sale.deliveryStatus === 'SCHEDULED' && !!when && when < today);
  const label = $derived(
    sale.deliveryStatus === 'DELIVERED'
      ? 'Entregue'
      : sale.deliveryStatus === 'PENDING'
        ? 'Entrega por marcar'
        : late
          ? 'Data de entrega ultrapassada'
          : 'Entrega agendada',
  );
  const readableDay = $derived(
    when
      ? new Intl.DateTimeFormat('pt-PT', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: 'Europe/Lisbon',
        }).format(new Date(when + 'T12:00:00Z'))
      : '',
  );
  const day = $derived(
    [when === today ? 'Hoje' : when === tomorrow ? 'Amanhã' : '', readableDay]
      .filter(Boolean)
      .join(' · '),
  );
  let directEntry = $state(false);
  const motion = $derived({
    duration: prefersReducedMotion.current || directEntry ? 0 : 210,
    easing: cubicOut,
  });
  afterNavigate(({ to, from, type }) => {
    if (
      type === 'popstate' ||
      to?.url.searchParams.get('marcar') !== '1' ||
      to.url.hash ||
      sale.deliveryStatus !== 'PENDING' ||
      editing ||
      from?.url.href === to.url.href
    )
      return;
    // Open once the router has reset its focus. Revalidation
    // of this sale is not navigation, so saving never re-opens the editor.
    if (toggle?.isConnected && page.url.searchParams.get('marcar') === '1') void change(true, true);
  });
  async function change(open: boolean, direct = false) {
    if (busy) return;
    directEntry = direct;
    editing = open;
    problem = '';
    if (open) {
      desired = sale.deliveryStatus;
      date = when;
      saved = false;
      checking = null;
    }
    await tick();
    if (direct) {
      // Let the layout reach its full height before aligning a short page.
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const section = editor?.closest('.delivery');
      const focused = document.activeElement;
      if (
        !editor?.isConnected ||
        !editing ||
        !section ||
        page.url.hash ||
        page.url.searchParams.get('marcar') !== '1' ||
        (focused !== document.body &&
          focused !== section &&
          focused?.closest('input,button,select,a,textarea'))
      )
        return;
      if (innerWidth < 768) {
        const ribbon = editor
          .closest('.sale-record')
          ?.querySelector<HTMLElement>('[data-sale-ribbon]');
        window.scrollBy({
          top: section.getBoundingClientRect().top - (ribbon?.offsetHeight ?? 61) - 70,
          behavior: 'instant',
        });
      } else if (section.getBoundingClientRect().bottom > innerHeight - 20) {
        section.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
      directEntry = false;
    }
    if (open) focusSaleControl(editor?.querySelector<HTMLElement>('select'), editor);
    else focusSaleControl(toggle);
  }
  async function confirm(changeInfo: SaleChange) {
    if (!editor?.isConnected) return;
    if (confirmsChange(saleState(sale), sale.id, changeInfo)) {
      busy = false;
      await change(false);
      saved = true;
    } else {
      checking = null;
      problem = 'O estado da venda mudou. Reveja a entrega antes de guardar.';
    }
  }
  async function verify(attempt: SaleChange) {
    const id = sale.id;
    busy = true;
    try {
      const answer = await checkSaleChange(id, attempt);
      if (!editor?.isConnected || sale.id !== id) return;
      if (answer === 'unknown') {
        checking = attempt;
        problem =
          'A atualização está por confirmar. Verifique a entrega antes de voltar a guardar.';
      } else {
        await invalidateAll();
        await tick();
        await confirm(attempt);
      }
    } finally {
      busy = false;
    }
  }
</script>

<section class="follow-up" aria-label="Acompanhamento da venda">
  <div class="delivery" id="entrega" tabindex="-1">
    <div class="heading" class:late class:delivered={sale.deliveryStatus === 'DELIVERED'}>
      <div class="current">
        <span class="icon"><KeyRound size={20} aria-hidden="true" /></span>
        <div>
          <h2>{label}</h2>
          {#if when}
            <time datetime={when}>{day}</time>
          {:else if sale.deliveryStatus === 'SCHEDULED'}<small>Data por indicar</small>{/if}
        </div>
      </div>
      {#if !editing}
        <button
          bind:this={toggle}
          type="button"
          class="adjust"
          aria-label={sale.deliveryStatus === 'PENDING' ? 'Marcar entrega' : 'Alterar entrega'}
          aria-expanded="false"
          disabled={busy}
          onclick={() => change(true)}
        >
          {sale.deliveryStatus === 'PENDING' ? 'Marcar' : 'Alterar'}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      {/if}
    </div>
    {#if editing}
      <div
        transition:slide={motion}
        inert={!editing}
        onintroend={(event) => settleSaleEditor(event.currentTarget)}
      >
        <form
          class="crm-composed"
          bind:this={editor}
          method="POST"
          action={crmPath('/vendas/' + encodeURIComponent(sale.id)) + '?/delivery'}
          aria-busy={busy}
          use:enhance={({ cancel, formElement, formData }) => {
            if (
              busy ||
              checking ||
              !formElement.isConnected ||
              formElement.closest('[hidden],[inert]')
            ) {
              cancel();
              return;
            }
            const attempt: SaleChange = {
              type: 'delivery',
              status: String(formData.get('deliveryStatus')),
              date: String(formData.get('deliveryDate') ?? ''),
            };
            const issue = deliveryDateError(attempt.status, attempt.date);
            if (issue) {
              cancel();
              problem = issue;
              focusSaleControl(formElement.querySelector<HTMLElement>('[name=deliveryDate]'));
              return;
            }
            busy = true;
            problem = '';
            return async ({ result, update }) => {
              if (!formElement.isConnected) return;
              try {
                if (result.type === 'success') {
                  await update({ reset: false });
                  await tick();
                  await confirm(attempt);
                } else if (result.type === 'redirect') await update();
                else if (result.type === 'failure' && result.status < 500) {
                  problem = String(
                    result.data?.error || 'Não foi possível guardar a entrega. Reveja os campos.',
                  );
                } else await verify(attempt);
              } catch {
                checking = attempt;
                problem = 'É preciso confirmar a atualização da entrega.';
              } finally {
                busy = false;
                if (problem) {
                  await tick();
                  focusSaleControl(editor?.querySelector<HTMLElement>('[role=alert]'));
                }
              }
            };
          }}
        >
          <fieldset class="fields" disabled={busy || !!checking}>
            <label
              >Estado
              <span class="select"
                ><select name="deliveryStatus" bind:value={desired}>
                  <option value="PENDING">Por marcar</option>
                  <option value="SCHEDULED">Agendada</option>
                  <option value="DELIVERED">Entregue</option>
                </select><ChevronDown size={17} aria-hidden="true" /></span
              >
            </label>
            <label>Data de entrega<DateInput name="deliveryDate" bind:value={date} /></label>
          </fieldset>
          {#if invalidDay}
            <div class="future" role="alert">
              Para dar a entrega como concluída, escolha hoje ou um dia anterior.
              <button
                type="button"
                disabled={busy || !!checking}
                onclick={async () => {
                  date = today;
                  await tick();
                  focusSaleControl(editor?.querySelector('[name=deliveryDate]'), editor);
                }}>Usar hoje</button
              >
            </div>
          {/if}
          {#if !sale.receiptsReviewed || balance.remaining !== 0 || sale.documents?.length}
            <div class="readiness">
              {#if !sale.receiptsReviewed || balance.remaining !== 0}<span
                  >{balance.title}{sale.receiptsReviewed
                    ? ' · ' + formatEUR(Math.abs(balance.remaining) / 100)
                    : ''}</span
                >{/if}
              {#if sale.documents?.length}<span>Em falta · {sale.documents.join(' · ')}</span>{/if}
              {#if desired === 'DELIVERED' && (!sale.receiptsReviewed || balance.remaining !== 0)}
                <small>Registar a entrega mantém os recebimentos como estão.</small>
              {/if}
            </div>
          {/if}
          {#if problem}<p role="alert" tabindex="-1">{problem}</p>{/if}
          <div class="actions">
            <Button variant="ghost" disabled={busy} onclick={() => change(false)}>Cancelar</Button>
            {#if checking}
              <Button loading={busy} onclick={() => checking && verify(checking)}
                >Verificar entrega</Button
              >
            {:else}
              <Button
                type="submit"
                loading={busy}
                disabled={invalidDay || (desired === sale.deliveryStatus && date === when)}
                >Atualizar entrega</Button
              >
            {/if}
          </div>
        </form>
      </div>
    {/if}
    {#if saved}<p role="status">Entrega atualizada.</p>{/if}
  </div>
  {#if sale.documents?.length || sale.documentTaskCreated}
    {#key sale.id + (sale.deliveryDate ?? '')}
      <DocumentTaskCard
        documents={sale.documents}
        vehicleId={sale.vehicle.id}
        {mayEditCar}
        deliveryDate={sale.deliveryDate}
        taskId={sale.documentTaskId}
        created={sale.documentTaskCreated}
        error={form && 'documentTaskError' in form ? form.documentTaskError : undefined}
      />
    {/key}
  {/if}
</section>

<style>
  .follow-up,
  .delivery {
    min-width: 0;
  }
  .follow-up {
    container: follow / inline-size;
  }
  .delivery {
    padding-block: 3px 12px;
  }
  .delivery:target {
    outline: none;
  }
  .heading,
  .current,
  .adjust,
  .actions,
  .future {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .heading {
    justify-content: space-between;
  }
  .current {
    gap: 12px;
    min-height: 44px;
  }
  .heading .current h2 {
    font: 670 16px/1.35 var(--font-display);
    letter-spacing: -0.009em;
  }
  .icon {
    display: grid;
    place-items: center;
    flex: none;
    width: 39px;
    height: 39px;
    border-radius: 50%;
    background: var(--color-bg-0);
    color: var(--brand-text);
  }
  .late .icon,
  .late h2,
  .future {
    color: var(--color-warning);
  }
  .delivered .icon {
    color: var(--color-success);
  }
  time,
  .current small {
    display: block;
    color: var(--muted);
    font: 560 14px/1.42 var(--font-sans);
  }
  .adjust {
    flex: none;
    min-height: 44px;
    font-size: 13px;
    font-weight: 650;
    color: var(--color-text);
    cursor: pointer;
    padding: 0 12px;
    gap: 5px;
    border-radius: 24px;
    background: var(--color-bg-0);
  }
  .adjust:global([data-crm-press]) {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(176px, 100%), 1fr));
    gap: 12px;
    min-width: 0;
  }
  form {
    padding: 16px 0 4px;
    --crm-field-radius: 12px;
  }
  label {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    min-width: 0;
    gap: 6px;
    font-size: 14px;
    font-weight: 600;
  }
  label :global(input.date-entry),
  select {
    min-width: 0;
    width: 100%;
    height: 46px;
    padding-inline: 12px;
    border: 1px solid transparent;
    border-radius: 12px;
    color: var(--color-text);
    background-color: var(--color-bg-0);
    font: 530 16px/1.3 var(--font-sans);
  }
  .select {
    position: relative;
  }
  .select select {
    appearance: none;
    cursor: pointer;
    padding-right: 38px;
  }
  .select :global(svg) {
    position: absolute;
    inset: auto 13px 15px auto;
    pointer-events: none;
    color: var(--color-text-muted);
  }
  .select select:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .readiness {
    display: grid;
    gap: 4px;
    padding-top: 12px;
    font-size: 14px;
    font-weight: 610;
  }
  .readiness small {
    font-weight: 500;
    color: var(--muted);
    font-size: 13px;
  }
  .future {
    margin-top: 8px;
    justify-content: space-between;
    line-height: 1.35;
  }
  .future button {
    min-height: 44px;
    white-space: nowrap;
    cursor: pointer;
    font-weight: 640;
  }
  .actions {
    gap: 6px;
    flex-wrap: wrap;
    justify-content: flex-end;
    margin-top: 16px;
  }
  .actions :global(.crm-action) {
    max-width: 100%;
    white-space: normal;
    height: auto;
    min-height: 44px;
    font-size: 14px;
    line-height: 1.3;
    padding: 10px 12px;
  }
  [role='alert'] {
    color: var(--color-danger);
    margin-bottom: 10px;
  }
  [role='status'] {
    color: var(--color-success);
    font-size: 13px;
    margin-top: 8px;
  }
  @container sale (max-width:850px) {
    .delivery {
      padding-block: 0;
    }
    .icon,
    .adjust {
      background: var(--color-bg-1);
    }
    form {
      margin-top: 12px;
      padding: 16px;
      border-radius: 18px;
      background: var(--color-bg-1);
    }
  }
  @container follow (max-width:348px) {
    .current {
      gap: 7px;
    }
    .heading .current h2 {
      font-size: 14px;
    }
    .icon {
      width: 32px;
      height: 32px;
    }
    time,
    .current small {
      font-size: 12px;
    }
    .adjust {
      font-size: 12px;
      padding-inline: 9px;
      gap: 3px;
    }
    .actions :global(.crm-action) {
      font-size: 13px;
      padding: 10px 8px;
    }
  }
  @media (hover: hover) and (pointer: fine) {
    .adjust:hover,
    .future button:hover {
      color: var(--brand-text);
    }
    .select select:hover {
      border-color: var(--color-border-strong);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .adjust :global(svg) {
      transition: transform 190ms var(--ease);
    }
    .adjust {
      transition:
        color 0.14s ease,
        background 0.14s ease;
    }
  }
</style>
