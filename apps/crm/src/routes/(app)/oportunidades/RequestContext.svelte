<script lang="ts">
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import type { Snippet } from 'svelte';
  import type { OpportunityPreview, OpportunitySummary } from '@anm/types';
  import { ArrowDown, ArrowRight, Mail, Globe, Phone, Store } from 'lucide-svelte';
  import Portrait from '$lib/components/common/Portrait.svelte';
  import RequestVehicle from './RequestVehicle.svelte';
  import { full, stageLabel } from './queue';
  let {
    item,
    message,
    href,
    openMessage,
    email,
    sale,
  }: {
    item: OpportunitySummary;
    message?: OpportunityPreview['message'];
    href: string;
    openMessage?: (event: MouseEvent) => void;
    email?: Snippet;
    sale?: string;
  } = $props();
  const direct = $derived(item.origin === 'PHONE' || item.origin === 'VISIT');
  const open = $derived(item.state === 'OPEN');
  const emailOrigin = $derived(
    message?.channel === 'email' || (!message && item.origin === 'EMAIL'),
  );
</script>

<div class="context">
  <div class="summary">
    <span class="portrait-place"><Portrait name={item.buyerName} size={52} priority /></span>
    <div class="buyer">
      <h2 class:long-name={item.buyerName.length > 36}>{item.buyerName}</h2>
      {#if email}<div class="buyer-address">{@render email()}</div>{/if}
      <div class="glance">
        <span class="field-label"
          >{#if item.origin === 'PHONE'}<Phone
              size={15}
            />Telefone{:else if item.origin === 'VISIT'}<Store size={15} />No stand{:else if item.origin === 'EMAIL'}<Mail
              size={15}
            />Email direto{:else}<Globe size={15} />Pedido do site{/if}</span
        >
        <span class="stage">{stageLabel(item)}</span>
        {#if open && item.needsReply && item.hasEmail !== false}<b>Por responder</b>{/if}
        {#if item.owner}<span>A cargo de {item.owner.name}</span>{:else if open}<span
            >Sem responsável</span
          >{/if}
      </div>
    </div>
    {#if email}<a class="jump" href="#ficha" aria-label="Ver ficha e seguimento"
        >Ficha <ArrowDown size={15} /></a
      >{/if}
  </div>
  <div class="request-body">
    {#if sale}
      <a class="won" href={sale}>
        <strong>Venda registada</strong><span
          >Consultar entrega e recebimentos <ArrowRight size={15} /></span
        >
      </a>
    {:else}
      <a
        class="quote"
        class:quoted={!!message?.excerpt}
        {href}
        aria-label={direct && !message ? 'Ver acompanhamento do pedido' : 'Ler a conversa completa'}
        onclick={openMessage}
      >
        <span class="channel"
          ><ModuleIcon type="oportunidades" size={16} />{direct && !message
            ? item.origin === 'PHONE'
              ? 'Por telefone'
              : 'No stand'
            : emailOrigin
              ? item.origin === 'EMAIL'
                ? 'Email direto'
                : 'Email'
              : 'Pedido do site'}
          {#if message}<time datetime={message.receivedAt}
              >{full.format(new Date(message.receivedAt))}</time
            >{/if}
        </span>
        <strong>{item.subject}</strong>
        {#if message?.excerpt}<span class="words">{message.excerpt}</span>{/if}
        <span class="more"
          >{direct && !message ? 'Ver acompanhamento' : 'Ver conversa'}
          <ArrowRight size={15} /></span
        >
        <ArrowDown class="down" size={16} aria-hidden="true" />
      </a>
    {/if}
    {#if item.stock}<RequestVehicle {item} />
    {:else if item.vehicleLabel}<p class="model">{item.vehicleLabel}</p>
    {:else if open}<p class="model unknown">Sem viatura associada</p>{/if}
  </div>
</div>

<style>
  .context {
    color: var(--color-text);
    letter-spacing: 0;
    line-height: 1.45;
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .summary {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr) max-content;
    gap: 4px 12px;
    align-items: center;
  }
  .portrait-place {
    grid-row: 1/3;
    align-self: start;
  }
  .buyer {
    display: contents;
  }
  .buyer h2 {
    grid-area: 1/2;
    width: fit-content;
    max-width: 100%;
    margin: 0;
    font: 740 clamp(22px, 6cqi, 34px)/1.16 var(--font-display);
    letter-spacing: -0.026em;
  }
  .buyer h2.long-name {
    font-size: clamp(19px, 4cqi, 26px);
    text-wrap: balance;
  }
  .buyer-address {
    grid-area: 2/2/3/-1;
    align-self: start;
    justify-self: start;
    min-width: 0;
    max-width: 100%;
  }
  .buyer-address :global(.buyer-email) {
    display: inline-flex;
    align-items: center;
    position: relative;
    padding: 0;
    min-width: 0;
    font: 520 13px/1.5 var(--font-sans);
    letter-spacing: 0;
    overflow-wrap: anywhere;
    color: var(--color-text-muted);
    max-width: 100%;
    text-align: left;
  }
  .buyer-address :global(:is(button, a).buyer-email)::before {
    content: '';
    position: absolute;
    inset: auto 0;
    top: 50%;
    height: 44px;
    transform: translateY(-50%);
  }
  .jump {
    display: inline-flex;
    gap: 7px;
    align-items: center;
    grid-area: 1/3;
    margin: 0;
    padding: 0 10px;
    font-size: 12px;
    min-height: 44px;
    background: var(--color-bg-1);
    border-radius: 25px;
    position: relative;
    align-self: start;
  }
  .jump:hover {
    background: var(--color-bg-3);
  }
  .glance,
  .field-label,
  .channel,
  .more,
  .won span {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }
  .glance {
    grid-area: 3/1/4/-1;
    margin: 7px 0 0;
    gap: 3px 11px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--color-text-muted);
  }
  .glance .stage {
    color: var(--color-text);
    font-weight: 655;
  }
  .glance b {
    color: var(--color-warning);
  }
  .request-body {
    margin: 13px 0 14px;
    min-width: 0;
    display: grid;
    gap: 14px;
    grid-template-columns: minmax(0, 1fr);
  }
  .request-body :global(.stock-check) {
    margin: 0;
  }
  .quote,
  .won {
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-content: center;
    align-items: center;
    gap: 7px 10px;
    background: var(--color-bg-1);
    padding: 15px 16px 16px;
    border-radius: 6px 21px 21px;
    position: relative;
    font: 540 clamp(14px, 3.8cqi, 16px)/1.54 var(--font-sans);
  }
  .words {
    font-size: inherit;
    line-height: inherit;
    max-width: 70ch;
    text-wrap: pretty;
    display: -webkit-box;
    line-clamp: 4;
    -webkit-line-clamp: 4;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .quote.quoted strong,
  .channel,
  .more {
    display: none;
  }
  .quote:hover,
  .won:hover {
    background: var(--color-bg-3);
  }
  .quote :global(.down) {
    color: var(--color-text-muted);
  }
  .more,
  .won span {
    color: var(--brand-text);
    font-size: 13px;
    font-weight: 660;
  }
  .won {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 8px;
  }
  .model {
    font-size: 14px;
  }
  .unknown {
    color: var(--color-text-muted);
  }
  a:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  .quote:global([data-crm-press]) .more {
    translate: 3px;
  }
  .quote:global([data-crm-press]) :global(.down) {
    translate: 0 3px;
  }
  @media (hover: hover) {
    .quote:hover .more :global(svg) {
      translate: 2px;
    }
    .buyer-address :global(:is(button, a).buyer-email:hover) {
      text-decoration: underline;
      text-underline-offset: 0.2em;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    a,
    .more,
    a :global(svg) {
      transition:
        background 0.19s ease,
        translate 0.22s var(--ease-brand);
    }
  }
  @container reader (width < 398px) {
    .summary {
      gap: 3px 10px;
      grid-template-columns: 47px minmax(0, 1fr) max-content;
    }
    .portrait-place :global(.portrait) {
      inline-size: 47px;
    }
    .jump {
      min-height: 36px;
      margin-block: -5px;
    }
    .jump::after {
      content: '';
      position: absolute;
      inset: -5px 0;
    }
    .glance {
      gap: 2px 9px;
    }
  }
  @container reader (width < 332px) {
    .summary {
      grid-template-columns: 42px minmax(0, 1fr) max-content;
      gap: 4px 9px;
    }
    .portrait-place :global(.portrait) {
      inline-size: 42px;
    }
    .buyer-address :global(.buyer-email) {
      font-size: 12px;
    }
    .buyer h2 {
      font-size: 21px;
    }
    .quote {
      font-size: 13.5px;
      padding: 12px 14px;
      gap: 7px;
    }
  }
  @container opportunities (min-width:800px) {
    .summary {
      grid-template-columns: 52px minmax(0, 1fr) fit-content(35%) auto;
      grid-template-rows: minmax(38px, auto) auto;
      gap: 6px 14px;
      align-items: center;
    }
    .buyer h2 {
      font-size: clamp(25px, 4cqi, 36px);
      max-width: 100%;
    }
    .glance {
      grid-area: 2/2/3/5;
      margin: 0;
      font-size: 13px;
      gap: 5px 13px;
    }
    .field-label {
      display: none;
    }
    .buyer-address {
      grid-area: 1/3;
      align-self: center;
      justify-self: end;
    }
    .jump {
      grid-area: 1/4;
      align-self: center;
      margin-block: -3px;
    }
    .request-body {
      margin: 20px 0;
      gap: 16px;
    }
    .quote {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
      gap: 8px;
      padding: 19px 22px;
    }
    .quote strong,
    .quote.quoted strong {
      display: block;
      font: 695 18px/1.35 var(--font-sans);
      letter-spacing: -0.01em;
    }
    .words {
      font-size: 16px;
      line-height: 1.52;
      font-weight: 525;
      line-clamp: 5;
      -webkit-line-clamp: 5;
    }
    .channel,
    .more {
      display: flex;
    }
    .channel {
      font-size: 13px;
      color: var(--color-text-muted);
      line-height: 1.45;
      padding-bottom: 2px;
    }
    .channel time {
      margin-left: auto;
      font-variant-numeric: tabular-nums;
    }
    .more {
      margin-top: 3px;
    }
    .quote :global(.down) {
      display: none;
    }
    .request-body:not(:has(:global(.stock-check))) .model {
      color: var(--color-text-muted);
    }
  }
  @container reader (min-width:775px) {
    .request-body:has(:global(.stock-check)) {
      grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
      gap: 21px 26px;
      align-items: center;
    }
    .quote {
      align-self: stretch;
    }
    .request-body :global(.stock-check) {
      display: grid;
      gap: 10px;
    }
    .request-body :global(.stock-check img) {
      width: 100%;
      aspect-ratio: 2.48;
      max-height: 166px;
    }
  }
  @media (max-height: 700px) {
    @container opportunities (min-width:800px) {
      .request-body {
        margin: 13px 0;
        gap: 12px;
      }
      .quote {
        gap: 4px;
        padding: 12px 16px;
      }
      .quote strong,
      .quote.quoted strong {
        font-size: 16px;
      }
      .words {
        font-size: 14px;
        line-height: 1.48;
        line-clamp: 3;
        -webkit-line-clamp: 3;
      }
      .request-body :global(.stock-check img) {
        max-height: 92px;
      }
    }
  }
</style>
