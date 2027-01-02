<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import {
    Phone,
    UsersRound,
    ChevronRight,
    CalendarDays,
    Clock3,
    Check,
    X,
    ArrowRight,
    Store,
  } from 'lucide-svelte';
  import { customerCreateSchema, type IntakeMatches } from '@anm/types';
  import { toast } from 'svelte-sonner';
  import { brand } from '$lib/brand/config';
  import { crmPath } from '$lib/paths';
  import { enhance } from '$lib/auth/enhance';
  import { sessionFetch } from '$lib/auth/session';
  import {
    formFeedback,
    isFormDirty,
    markFormSaved,
    refreshFormFeedback,
    showFormErrors,
  } from '$lib/forms/formFeedback';
  import { revealFeedback } from '$lib/forms/revealFeedback';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import Button from '$lib/components/common/Button.svelte';
  import Portrait from '$lib/components/common/Portrait.svelte';
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import IntakeVehicle from './IntakeVehicle.svelte';
  import Reveal from '../Reveal.svelte';
  import type { PageData } from './$types';

  type IntakeData = Pick<PageData, 'today' | 'requestId' | 'preset' | 'currentUser' | 'intake'>;
  type Contact = { name: string; phone: string };
  let {
    data,
    draft,
    onrecorded,
    saving = $bindable(false),
  }: {
    data: IntakeData;
    draft?: Contact;
    onrecorded?: (href: string, contact: Contact) => boolean;
    saving?: boolean;
  } = $props();
  export function changedSinceOpening() {
    return form ? isFormDirty(form) : false;
  }

  const path = crmPath('/oportunidades/novo');
  const requestId = untrack(() => data.requestId);
  const tomorrow = $derived(
    new Date(Date.parse(data.today + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10),
  );
  let form = $state<HTMLFormElement>();
  let reviewBox = $state<HTMLElement>();
  const preset = untrack(() => data.preset);
  const source = preset?.contact;
  const start = untrack(() => draft);
  let phone = $state(source?.phone ?? start?.phone ?? ''),
    name = $state(start?.name ?? ''),
    subject = $state('');
  let origin = $state<'PHONE' | 'VISIT'>('PHONE');
  let follow = $state<'' | 'call' | 'visit'>('');
  let date = $state(untrack(() => data.today)),
    time = $state('');
  let checking = $state(false),
    unavailable = $state(false),
    forceCheck = $state(0);
  let matches = $state<IntakeMatches | null>(source?.matches ?? null),
    link = $state<string | null>(source?.id ?? null);
  let needsChoice = $state(false);
  let saved = $state('');
  const selected = $derived(matches?.customers.find((c) => c.id === link));
  const review = $derived(!!(matches && (matches.customers.length || matches.requests.length)));
  const resolved = $derived(!!(matches && (selected || link === '')));
  const followLabel = $derived(
    follow === 'call' ? 'Ligar' : follow === 'visit' ? 'Receber visita' : '',
  );
  const displayDate = $derived(
    date === data.today
      ? 'hoje'
      : date === tomorrow
        ? 'amanhã'
        : date
          ? date.split('-').reverse().join('/')
          : '',
  );
  let attempt = 0;
  function changed() {
    void tick().then(() => {
      if (form?.isConnected) refreshFormFeedback(form);
    });
  }
  function select(value: string | null) {
    link = value;
    needsChoice = false;
    changed();
  }
  function plan(kind: 'call' | 'visit') {
    follow = follow === kind ? '' : kind;
    changed();
  }
  async function reviewNumber() {
    needsChoice = true;
    await tick();
    if (reviewBox) await revealFeedback(reviewBox);
  }
  $effect(() => {
    const parsed = customerCreateSchema.shape.phone.safeParse(phone);
    forceCheck;
    const token = ++attempt;
    if (token === 1 && source && source.phone === phone) return;
    matches = null;
    link = null;
    needsChoice = false;
    unavailable = false;
    checking = false;
    if (!parsed.success) return;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      checking = true;
      try {
        const response = await sessionFetch(path + '/verificar', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ phone: parsed.data }),
          signal: ctl.signal,
        });
        if (!response.ok) throw Error();
        const result: IntakeMatches = await response.json();
        if (token === attempt && !ctl.signal.aborted) matches = result;
      } catch {
        if (token === attempt && !ctl.signal.aborted) unavailable = true;
      } finally {
        if (token === attempt && !ctl.signal.aborted) checking = false;
      }
    }, 290);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  });
  async function openSaved() {
    if (!saved) return;
    await goto(saved, { replaceState: true, invalidateAll: true });
  }
</script>

<svelte:head><title>Novo pedido · {brand.name}</title></svelte:head>
<section class="intake">
  <header>
    <h1>Novo pedido</h1>
    <span class="by" title={data.currentUser.name}
      ><Portrait name={data.currentUser.name} size={29} /><span
        >A meu cargo<span class="sr-only"> · {data.currentUser.name}</span></span
      ></span
    >
  </header>
  {#if !data.intake}
    <p>O registo de chamadas e visitas não está disponível nesta versão do servidor.</p>
    <Button href={crmPath('/tarefas/nova')}>Criar tarefa de seguimento</Button>
  {:else}
    <form
      class="crm-composed"
      bind:this={form}
      method="POST"
      action={path}
      novalidate
      use:formFeedback
      use:enhance={({ cancel, formElement }) => {
        if (saving || saved) {
          cancel();
          return;
        }
        if (review && !resolved) {
          cancel();
          void reviewNumber();
          return;
        }
        saving = true;
        return async ({ result }) => {
          if (!formElement.isConnected) return;
          if (result.type === 'redirect') {
            saved = result.location;
            markFormSaved(formElement);
            toast.success(follow ? 'Pedido e seguimento registados.' : 'Pedido registado.');
            try {
              if (onrecorded?.(saved, { name: selected?.name ?? name, phone })) return;
              await openSaved();
            } finally {
              saving = false;
            }
            return;
          }
          saving = false;
          await tick();
          if (!formElement.isConnected) return;
          if (result.type === 'failure' && result.data?.matches) {
            attempt++;
            checking = false;
            unavailable = false;
            matches = result.data.matches as IntakeMatches;
            link = null;
            await reviewNumber();
            return;
          }
          showFormErrors(
            formElement,
            result.type === 'failure'
              ? (result.data ?? {})
              : { error: 'Sem confirmação. Tente de novo para recuperar o pedido.' },
          );
        };
      }}
    >
      <input type="hidden" name="requestId" value={requestId} />
      <fieldset data-save-lock disabled={saving}>
        <div class="person" inert={!!saved}>
          <div
            class="crm-switch sources"
            use:selectionTrack
            role="group"
            aria-label="Como chegou o pedido"
          >
            <button
              type="button"
              aria-pressed={origin === 'PHONE'}
              onclick={() => {
                origin = 'PHONE';
                changed();
              }}><Phone size={17} aria-hidden="true" />Telefone</button
            >
            <button
              type="button"
              aria-pressed={origin === 'VISIT'}
              onclick={() => {
                origin = 'VISIT';
                changed();
              }}><Store size={18} aria-hidden="true" />No stand</button
            >
          </div>
          <input type="hidden" name="origin" value={origin} />
          {#if preset?.warning}<p class="changed-source" role="status">{preset.warning}</p>{/if}
          <div class="contact">
            <label class="number"
              >Telefone
              <input
                bind:value={phone}
                name="phone"
                type="tel"
                inputmode="tel"
                maxlength="40"
                autocomplete="off"
                placeholder="Número de contacto"
                required
              />
            </label>
            <label
              >Nome <span>(opcional)</span>
              <input
                name="name"
                readonly={!!selected}
                value={selected?.name ?? name}
                oninput={(e) => (name = e.currentTarget.value)}
                placeholder="Como se chama?"
                autocomplete="off"
                maxlength="120"
              />
            </label>
          </div>
          <input type="hidden" name="customerId" value={selected?.id ?? ''} />
          <input type="hidden" name="reviewed" value={resolved ? (matches?.reviewed ?? '') : ''} />
          <div class="response" role="status">
            {#if checking}A confirmar o número…{:else if unavailable}Sem confirmação do número. <button
                type="button"
                onclick={() => forceCheck++}>Voltar a verificar</button
              >{/if}
          </div>
          <Reveal open={review}>
            <section
              class="review"
              tabindex="-1"
              bind:this={reviewBox}
              aria-label="Rever contactos"
              class:needsChoice
            >
              {#if matches && review}
                {#if resolved}
                  <button type="button" class="change" onclick={() => select(null)}>
                    <Check size={17} aria-hidden="true" />{selected
                      ? 'Ficha associada'
                      : 'Sem associação'}{#if matches.requests.length}
                      · {matches.requests.length}
                      {matches.requests.length === 1 ? 'pedido aberto' : 'pedidos abertos'}{/if}
                    <span>Rever</span>
                  </button>
                {:else}
                  <h2>Já temos este número</h2>
                  {#if needsChoice}<p role="alert">Escolha uma opção antes de guardar.</p>{/if}
                  {#each matches.requests as request (request.id)}
                    <a
                      class="open-link"
                      href={crmPath('/oportunidades?id=' + encodeURIComponent(request.id))}
                    >
                      <ModuleIcon type="oportunidades" size={20} />
                      <span
                        ><small>Pedido aberto · {request.buyerName}</small><b
                          >{request.vehicleLabel || request.subject}</b
                        ></span
                      >
                      <ChevronRight size={17} aria-hidden="true" />
                    </a>
                  {/each}
                  {#if matches.customers.length}<p>Associar a uma destas fichas?</p>{/if}
                  {#each matches.customers as c (c.id)}
                    <button type="button" class="suggestion" onclick={() => select(c.id)}>
                      <Portrait name={c.name} size={32} /><span
                        ><b>{c.name}</b><small>{c.phone}</small></span
                      ><ChevronRight size={17} aria-hidden="true" />
                    </button>
                  {/each}
                  <button type="button" class="separate" onclick={() => select('')}
                    >Registar pedido em separado</button
                  >
                {/if}
              {/if}
            </section>
          </Reveal>
          <div class="interest">
            <label
              >Assunto
              <textarea
                bind:value={subject}
                name="subject"
                required
                placeholder="Em que está interessado?"
                rows="2"
                maxlength="120"
              ></textarea>
            </label>
            <IntakeVehicle initial={preset?.vehicle} {changed} disabled={saving} />
          </div>
        </div>
        <div class="next">
          <section inert={!!saved} class="booking" aria-label="Seguimento">
            <div class="heading">
              <h2>Próximo passo</h2>
              <span>Opcional</span>
            </div>
            <input type="hidden" name="follow" value={follow} />
            <div class="options">
              <button type="button" aria-pressed={follow === 'call'} onclick={() => plan('call')}
                ><Phone size={16} aria-hidden="true" />Chamada</button
              >
              <button type="button" aria-pressed={follow === 'visit'} onclick={() => plan('visit')}
                ><UsersRound size={17} aria-hidden="true" />Visita</button
              >
            </div>
            <Reveal open={!!follow}>
              <div class="schedule">
                <div class="shortcuts">
                  <button
                    type="button"
                    aria-pressed={date === data.today}
                    onclick={() => {
                      date = data.today;
                      changed();
                    }}>Hoje</button
                  >
                  <button
                    type="button"
                    aria-pressed={date === tomorrow}
                    onclick={() => {
                      date = tomorrow;
                      changed();
                    }}>Amanhã</button
                  >
                  <button
                    class="forget"
                    type="button"
                    aria-label="Retirar seguimento"
                    title="Retirar seguimento"
                    onclick={() => {
                      follow = '';
                      changed();
                    }}><X size={17} aria-hidden="true" /></button
                  >
                </div>
                <div class="when">
                  <label
                    ><CalendarDays size={16} aria-hidden="true" />Dia<input
                      type="date"
                      name="date"
                      bind:value={date}
                      disabled={!follow}
                      required
                    /></label
                  >
                  {#if data.intake.appointments}
                    <label
                      ><Clock3 size={16} aria-hidden="true" />Hora <span>Lisboa</span><input
                        type="time"
                        name="time"
                        bind:value={time}
                        disabled={!follow}
                      /></label
                    >
                  {/if}
                </div>
              </div>
            </Reveal>
            <p class="plan" aria-live="polite">
              {#if follow}<Check size={17} aria-hidden="true" /><span
                  >{followLabel} {displayDate}{time ? ' às ' + time : ''} · Na minha agenda</span
                >
              {:else}Sem tarefa por agora. É possível marcar depois.{/if}
            </p>
          </section>
          <div class="submit">
            {#if saved}<Button type="button" onclick={openSaved} loading={saving}
                >Abrir pedido</Button
              >
            {:else}<Button type="submit" size="lg" loading={saving}
                >{saving
                  ? 'A guardar…'
                  : follow
                    ? 'Guardar e agendar'
                    : 'Guardar pedido'}<ArrowRight size={19} aria-hidden="true" /></Button
              >{/if}
            <p>Registo interno · Sem envio de mensagens</p>
          </div>
        </div>
      </fieldset>
    </form>
  {/if}
</section>

<style>
  .intake {
    max-width: 1070px;
    margin: 12px auto 42px;
    color: var(--color-text);
    --field: var(--color-bg-2);
  }
  h1,
  h2 {
    font-family: var(--font-display);
    font-weight: 760;
    letter-spacing: -0.037em;
    line-height: 1.15;
    overflow-wrap: anywhere;
  }
  h1 {
    font-size: clamp(28px, 4.4vw, 47px);
  }
  h2 {
    font-size: 21px;
  }
  header,
  .heading,
  .by,
  button,
  .open-link,
  .plan,
  .shortcuts {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  header,
  .heading {
    justify-content: space-between;
  }
  header {
    margin-bottom: 20px;
    gap: 16px;
  }
  .by {
    max-width: 46%;
    font: 630 13px/1.35 var(--font-sans);
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
  }
  fieldset {
    display: grid;
    grid-template-columns: minmax(0, 1.34fr) minmax(350px, 1fr);
    align-items: start;
    gap: clamp(20px, 3vw, 44px);
    min-width: 0;
  }
  .person,
  .next,
  .contact,
  .interest,
  .schedule {
    display: grid;
    min-width: 0;
    gap: 16px;
  }
  .person {
    background: var(--color-bg-1);
    border-radius: 26px;
    padding: 24px;
    gap: 0;
  }
  button,
  .open-link {
    min-height: 44px;
    font: 660 14px/1.38 var(--font-sans);
    border-radius: var(--radius-btn);
    cursor: pointer;
  }
  button:focus-visible,
  .open-link:focus-visible,
  .review:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  button:global([data-crm-press]),
  .open-link:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  button:global([data-crm-press]) :global(svg),
  .open-link:global([data-crm-press]) :global(svg) {
    scale: 0.86;
  }
  .sources {
    display: grid;
    grid-template-columns: 1fr 1fr;
    width: 100%;
    margin-bottom: 22px;
    border-radius: 33px;
    background: var(--field);
  }
  .changed-source {
    margin: 0 0 16px;
    color: var(--color-warning);
  }
  .contact {
    grid-template-columns: 1fr 1fr;
  }
  label {
    font: 670 13px/1.35 var(--font-sans);
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    column-gap: 6px;
    row-gap: 7px;
    min-width: 0;
  }
  label span,
  .heading span {
    font-size: 12px;
    font-weight: 510;
    color: var(--color-text-muted);
  }
  input:not([type='hidden']),
  textarea {
    width: 100%;
    max-width: 100%;
    min-width: 0;
    min-height: 48px;
    font: 520 16px/1.36 var(--font-sans);
    font-variant-numeric: tabular-nums;
    padding: 11px 13px;
    margin: 0;
    background: var(--field);
    color: var(--color-text);
    border-radius: 14px;
    outline: none;
    border: 1px solid transparent;
  }
  .number input[type='tel'] {
    font: 600 19px/1.35 var(--font-numeric);
    padding-block: 9px;
  }
  input[type='tel']::placeholder,
  textarea::placeholder {
    font: 500 16px/1.4 var(--font-sans);
  }
  textarea {
    resize: vertical;
    min-height: 72px;
  }
  @media (hover: hover) and (pointer: fine) {
    input:not([type='hidden']):hover:not(:focus),
    textarea:hover:not(:focus) {
      border-color: var(--crm-field-hover);
    }
  }
  input:not([type='hidden']):focus,
  textarea:focus {
    border-color: var(--brand-focus);
    box-shadow: 0 0 0 3px var(--brand-faint);
  }
  .interest {
    margin-top: 19px;
    gap: 8px;
  }
  .response:not(:empty) {
    padding: 8px 0 0;
    color: var(--color-text-muted);
    font-size: 13px;
  }
  .response button,
  .separate {
    color: var(--brand-text);
  }
  .review {
    padding: 14px;
    margin: 13px 3px 4px;
    display: grid;
    gap: 4px;
    background: var(--color-bg-2);
    border-radius: 20px;
  }
  .review h2 {
    font-size: 17px;
  }
  .review p {
    font-size: 13px;
    margin-top: 8px;
  }
  .needsChoice [role='alert'] {
    color: var(--color-danger);
    font-weight: 650;
  }
  .review:has(.change) {
    padding: 1px 12px;
  }
  .suggestion,
  .open-link {
    padding: 7px 8px;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 11px;
    text-align: left;
    background: var(--color-bg-1);
  }
  .open-link {
    padding-inline: 13px;
  }
  .change {
    padding: 6px 0;
    text-align: left;
  }
  .change :global(svg) {
    flex: none;
  }
  .change span {
    margin-left: auto;
    color: var(--brand-text);
  }
  .review :is(b, small) {
    display: block;
    overflow-wrap: anywhere;
  }
  .review small {
    font-size: 12px;
    font-weight: 530;
    color: var(--color-text-muted);
  }
  .next {
    position: sticky;
    top: calc(var(--crm-sticky-offset, 76px) + 10px);
    gap: 18px;
  }
  .booking {
    padding: 24px;
    min-width: 0;
    background: var(--color-bg-1);
    border-radius: 26px;
  }
  .options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    align-items: end;
    margin-top: 17px;
  }
  .options button {
    justify-content: center;
    min-height: 48px;
    border-radius: 99px;
    background: var(--field);
  }
  .options button[aria-pressed='true'] {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  .shortcuts button {
    border-radius: 22px;
    padding: 0 11px;
    font-size: 13px;
    font-weight: 620;
  }
  .shortcuts button[aria-pressed='true'] {
    color: var(--brand-text);
    background: var(--brand-faint);
    font-weight: 720;
  }
  .shortcuts .forget {
    margin-left: auto;
    width: 44px;
    justify-content: center;
    color: var(--color-text-muted);
  }
  .schedule {
    padding: 12px 0 4px;
    gap: 12px;
  }
  .when {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 10px;
  }
  .when label {
    flex: 1 1 max(108px, 6.75rem);
    padding: 2px;
    gap: 5px;
  }
  .when label:first-child {
    flex: 1.3 1 max(153px, 9.6rem);
  }
  .when input:not([type='hidden']) {
    padding: 6px 9px;
    width: 100%;
  }
  .plan,
  p {
    font-size: 13px;
    line-height: 1.48;
  }
  .plan {
    margin-top: 14px;
    color: var(--color-text-muted);
  }
  .plan:has(span) {
    font-weight: 660;
    color: var(--color-text);
  }
  .plan :global(svg) {
    color: var(--color-success);
    flex: none;
  }
  .submit {
    display: grid;
    gap: 10px;
    text-align: center;
    padding: 0 5px;
  }
  .submit :global(.crm-action) {
    width: 100%;
    display: flex;
    justify-content: space-between;
    padding-inline: 24px;
    font: 700 15px/1 var(--font-sans);
    min-height: 52px;
  }
  .submit p {
    font-size: 12px;
    font-weight: 540;
    color: var(--color-text-muted);
  }
  @media (hover: hover) and (pointer: fine) {
    .review :is(button, a):hover,
    .shortcuts button:hover,
    .options button[aria-pressed='false']:hover {
      background: var(--color-interaction-hover);
    }
  }
  @media (max-width: 980px) {
    fieldset {
      grid-template-columns: minmax(0, 1.2fr) minmax(308px, 1fr);
      gap: 18px;
    }
    .person,
    .booking {
      padding: 19px;
    }
    .contact {
      grid-template-columns: 1fr;
    }
  }
  @media (max-width: 765px) {
    .intake {
      margin-top: 7px;
      max-width: 540px;
    }
    fieldset,
    .next {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
      position: static;
    }
    header {
      margin-bottom: 14px;
      gap: 6px;
    }
    .person,
    .booking {
      padding: 16px;
      border-radius: 22px;
    }
    .sources {
      margin: 0 0 15px;
    }
    .sources button {
      padding-inline: 6px;
    }
    .contact {
      gap: 12px;
    }
    .interest {
      margin-top: 12px;
      gap: 4px;
    }
    .interest textarea {
      min-height: 64px;
      padding-block: 9px;
    }
    .person {
      padding-bottom: 7px;
    }
    .options {
      margin-top: 12px;
    }
    .booking h2 {
      font-size: 19px;
    }
    .plan {
      margin-top: 10px;
      line-height: 1.32;
    }
    .submit {
      padding: 0 1px;
    }
  }
  @media (max-width: 365px) {
    .by {
      font-size: 12px;
      gap: 6px;
      max-width: 39%;
    }
    .options button {
      gap: 6px;
      font-size: 13px;
    }
    .person,
    .booking {
      padding-inline: 13px;
    }
    h1 {
      font-size: 26px;
    }
    .when {
      gap: 10px 4px;
    }
    .when label {
      padding-inline: 0;
    }
    .when label span {
      font-size: 11px;
    }
    .when input:not([type='hidden']) {
      padding-inline: 6px;
      font-size: 16px;
    }
    .when :global(svg) {
      display: none;
    }
    .sources button {
      font-size: 13px;
    }
  }
  @media (max-height: 500px) {
    .next {
      position: static;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    button,
    .open-link,
    input,
    textarea,
    .review,
    button :global(svg) {
      transition:
        background 0.2s ease,
        color 0.18s ease,
        scale 0.2s var(--ease-brand),
        border-color 0.18s,
        box-shadow 0.16s;
    }
  }
</style>
