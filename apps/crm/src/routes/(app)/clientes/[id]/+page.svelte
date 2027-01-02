<script lang="ts">
  import { crmPath } from '$lib/paths';
  import { brand } from '$lib/brand/config';
  import {
    ArrowRight,
    ChevronDown,
    ChevronRight,
    ClipboardPenLine,
    KeyRound,
    Mail,
    Pencil,
    PhoneIncoming,
  } from 'lucide-svelte';
  import CallNumber from '$lib/components/common/CallNumber.svelte';
  import Portrait from '$lib/components/common/Portrait.svelte';
  import ModuleIcon from '$lib/components/shell/ModuleIcon.svelte';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import Reveal from '../../oportunidades/Reveal.svelte';
  import { formatDate, formatEUR } from '$lib/utils/format';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const c = $derived(data.customer);
  const opportunities = $derived(
    [...(c.opportunities ?? [])].sort(
      (a, b) => Date.parse(b.lastActivity) - Date.parse(a.lastActivity) || a.id.localeCompare(b.id),
    ),
  );
  const active = $derived(opportunities.filter((x) => x.state === 'OPEN'));
  const past = $derived(opportunities.filter((x) => x.state !== 'OPEN'));
  const sales = $derived(
    [...c.sales].sort(
      (a, b) => Date.parse(b.saleDate) - Date.parse(a.saleDate) || a.id.localeCompare(b.id),
    ),
  );
  const purchases = $derived(sales.filter((s) => !s.cancelledAt));
  const waiting = $derived(
    purchases
      .filter((s) => s.deliveryStatus !== 'DELIVERED')
      .sort(
        (a, b) =>
          (a.deliveryDate ?? '9999').localeCompare(b.deliveryDate ?? '9999') ||
          a.id.localeCompare(b.id),
      ),
  );
  const completed = $derived(
    sales.filter((s) => s.cancelledAt || s.deliveryStatus === 'DELIVERED'),
  );
  const total = $derived(
    purchases.reduce((sum, s) => sum + Math.round(Number(s.salePrice) * 100), 0) / 100,
  );
  const add = (id: string) => crmPath('/oportunidades/novo?cliente=' + encodeURIComponent(id));
  let expandedFor = $state<string>();
  let broken = $state('');
  let notesFor = $state<string>();
  const note = $derived(c.notes?.trim() ?? '');
  const long = $derived(note.length > 134 || note.split('\n').length > 3);
  let noteHeight = $state(0);
  const folded = $derived(long && notesFor !== c.id);
</script>

<svelte:head><title>{c.name} · Clientes · {brand.name}</title></svelte:head>
{#snippet request(row: (typeof opportunities)[number])}
  <a class="enquiry jump" href={crmPath('/oportunidades?id=' + encodeURIComponent(row.id))}>
    <span class="glyph"><ModuleIcon type="oportunidades" size={20} /></span>
    <div>
      <div class="eyebrow">
        <strong
          >{row.state === 'OPEN'
            ? 'Pedido em aberto'
            : row.state === 'LOST'
              ? 'Pedido perdido'
              : row.state === 'WON'
                ? 'Venda registada'
                : 'Venda sem efeito'}</strong
        >
        <time datetime={row.lastActivity} title="Última atividade"
          >{formatDate(row.lastActivity)}</time
        >
      </div>
      <h3>{row.vehicleLabel ?? row.subject}</h3>
      {#if row.vehicleLabel}<p>{row.subject}</p>{/if}
      {#if row.state === 'OPEN' && row.stage && row.stage !== 'Novo pedido'}<p>
          Etapa · {row.stage}
        </p>{/if}
    </div>
    <ChevronRight size={18} aria-hidden="true" />
  </a>
{/snippet}
{#snippet sale(row: (typeof sales)[number], cover = false)}
  {@const pending = !row.cancelledAt && row.deliveryStatus !== 'DELIVERED'}
  {@const car = row.vehicle}
  <a
    class="purchase jump"
    class:cover
    class:pending
    href={crmPath('/vendas/' + row.id + (pending ? '#entrega' : ''))}
  >
    {#if cover}
      <div class="photo">
        {#await data.picture}
          <ModuleIcon type="viaturas" size={30} />
        {:then pic}
          {#if pic?.id === car.id && pic.url && broken !== pic.url}
            <img alt="" src={pic.url} onerror={() => (broken = pic.url)} fetchpriority="high" />
          {:else}<ModuleIcon type="viaturas" size={30} />{/if}
        {/await}
      </div>
    {:else}
      <span class="glyph"
        >{#if pending}<KeyRound size={18} aria-hidden="true" />{:else}<ModuleIcon
            type="vendas"
            size={19}
          />{/if}</span
      >
    {/if}
    <div class="sale-copy">
      <div class="eyebrow">
        <strong
          >{row.cancelledAt
            ? 'Venda anulada'
            : pending
              ? row.deliveryStatus === 'SCHEDULED'
                ? row.deliveryDate
                  ? 'Entrega a ' + formatDate(row.deliveryDate)
                  : 'Entrega agendada'
                : 'Entrega por marcar'
              : purchases[0]?.id === row.id
                ? 'Última compra · Entregue'
                : 'Entregue'}</strong
        >
        {#if !pending && row.deliveryDate && !row.cancelledAt}<time datetime={row.deliveryDate}
            >{formatDate(row.deliveryDate)}</time
          >{/if}
      </div>
      <h3>{car.brand} {car.model}</h3>
      <div class="spec">
        {#if car.licensePlate}{#if cover}<VehiclePlate plate={car.licensePlate} />{:else}<span
              >{car.licensePlate}</span
            >{/if}{/if}<span>Ano {car.year}</span>{#if car.vin}<span>VIN {car.vin}</span>{/if}
      </div>
      <div class="figures">
        <time datetime={row.saleDate}>Venda de {formatDate(row.saleDate)}</time>
        <strong>{formatEUR(row.salePrice)}</strong>
      </div>
    </div>
    <ArrowRight size={18} aria-hidden="true" />
  </a>
{/snippet}
<section class="client-file">
  <header>
    <Portrait name={c.name} size={66} priority />
    <div class="person">
      <h1>{c.name}</h1>
      <p>
        {c.lastContactDate
          ? 'Contacto ou compra · ' + formatDate(c.lastContactDate)
          : 'Ficha de ' + formatDate(c.createdAt)}
      </p>
    </div>
    <a class="edit" href={crmPath('/clientes/' + c.id + '/editar')}
      ><Pencil size={16} aria-hidden="true" />Editar</a
    >
    <div class="channels">
      {#if c.phone}<CallNumber phone={c.phone} primary />{/if}
      {#if c.email}<a class="mail" href={'mailto:' + c.email}
          ><Mail size={17} aria-hidden="true" /><bdi
            >{#each c.email.split(/(?=[.@+_-])/) as part, i}{#if i}<wbr />{/if}{part}{/each}</bdi
          ></a
        >{/if}
      {#if !c.phone && !c.email}<p>Adicione um contacto na ficha.</p>{/if}
      <a class="add" href={add(c.id)}><PhoneIncoming size={17} aria-hidden="true" />Novo pedido</a>
    </div>
  </header>
  <div class="workspace" class:withMemo={!!note}>
    <div class="work" id="em-curso" tabindex="-1">
      {#if active.length || waiting.length}
        <h2>Em curso <span>{active.length + waiting.length}</span></h2>
        <div class="case">
          {#each active as row (row.id)}{@render request(row)}{/each}
          {#each waiting as row, index (row.id)}{@render sale(row, index === 0)}{/each}
        </div>
      {:else}
        <p class="settled">Sem pedidos ou entregas em aberto.</p>
      {/if}
    </div>
    <aside>
      {#if note}
        <section class="memo">
          <h2>
            <ClipboardPenLine size={18} aria-hidden="true" />Nota interna{#if long}
              <button
                type="button"
                class="unlock"
                aria-controls="customer-memo"
                aria-expanded={notesFor === c.id}
                onclick={() => (notesFor = notesFor === c.id ? undefined : c.id)}
                >{notesFor === c.id ? 'Recolher' : 'Ler tudo'}<ChevronDown
                  size={16}
                  aria-hidden="true"
                /></button
              >
            {/if}
          </h2>
          {#if folded}<span class="sr-only">{note.replace(/\s+/g, ' ').slice(0, 112)}…</span>{/if}
          <div
            id="customer-memo"
            class="memo-content"
            class:folded
            aria-hidden={folded}
            style:--measured={noteHeight ? noteHeight + 'px' : undefined}
          >
            <p bind:offsetHeight={noteHeight}>{note}</p>
          </div>
        </section>
      {/if}
      <div class="profile">
        <h2>Dados do cliente</h2>
        <dl>
          <dt>NIF</dt>
          <dd>{c.nif}</dd>
          {#if c.address}<dt>Morada</dt>
            <dd>{c.address}</dd>{/if}
          <dt>Registo</dt>
          <dd>{formatDate(c.createdAt)}</dd>
        </dl>
      </div>
    </aside>
    <div class="history">
      <div class="totals">
        <h2>Compras <span>{purchases.length}</span></h2>
        {#if purchases.length > 1}<div>
            Total de compras <strong>{formatEUR(total)}</strong>
          </div>{/if}
      </div>
      {#if waiting.length && completed.length && purchases.length > 1}<p class="legend">
          {waiting.length === 1 ? 'Inclui a compra' : 'Inclui as compras'} a aguardar entrega.
        </p>{/if}
      {#each completed as row (row.id)}{@render sale(
          row,
          !waiting.length && row.id === purchases[0]?.id,
        )}{/each}
      {#if !sales.length}<p class="legend">Este cliente ainda não tem compras registadas.</p>{/if}
      {#if past.length}
        <button
          class="earlier"
          type="button"
          aria-expanded={expandedFor === c.id}
          aria-controls="earlier-leads"
          onclick={() => (expandedFor = expandedFor === c.id ? undefined : c.id)}
        >
          <ModuleIcon type="oportunidades" size={18} />{expandedFor === c.id
            ? 'Recolher pedidos anteriores'
            : 'Ver pedidos anteriores'} · {past.length}
          <ChevronDown size={17} aria-hidden="true" />
        </button>
        <Reveal open={expandedFor === c.id} id="earlier-leads">
          {#each past as row (row.id)}{@render request(row)}{/each}
        </Reveal>
      {/if}
    </div>
  </div>
</section>

<style>
  .client-file {
    container: client/inline-size;
    max-width: 1180px;
    margin: 17px auto 42px;
    font: 530 14px/1.48 var(--font-sans);
    color: var(--color-text);
    letter-spacing: 0;
    overflow-wrap: anywhere;
    --faint: var(--color-text-muted);
  }
  header {
    display: grid;
    grid-template-columns: 66px minmax(0, 1fr) auto;
    grid-template-areas: 'avatar person edit' '. channels channels';
    gap: 13px 18px;
    align-items: center;
    margin-bottom: 30px;
  }
  .person {
    grid-area: person;
  }
  .person p {
    margin-top: 5px;
    font-size: 13px;
    color: var(--faint);
  }
  h1,
  h2,
  h3 {
    font-family: var(--font-display);
    font-weight: 750;
    letter-spacing: -0.025em;
    line-height: 1.2;
  }
  h1 {
    font-size: clamp(28px, 4cqi, 49px);
  }
  .edit {
    grid-area: edit;
    flex-direction: row;
    white-space: nowrap;
  }
  .edit,
  .add,
  .mail,
  .channels,
  .earlier,
  h2,
  .figures,
  .totals,
  .eyebrow,
  .spec {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .edit,
  .add,
  .mail,
  .earlier {
    min-height: 44px;
    font-weight: 650;
    font-size: 14px;
    cursor: pointer;
  }
  .channels {
    grid-area: channels;
    flex-wrap: wrap;
    gap: 8px 20px;
  }
  .channels :global(.contact-number a),
  .channels :global(.contact-number button) {
    border-radius: 26px;
  }
  .channels :global(.contact-number button) {
    background: var(--color-bg-1);
  }
  .mail bdi {
    min-width: 0;
    text-wrap: balance;
  }
  .mail {
    font-weight: 560;
    overflow-wrap: anywhere;
    min-width: 0;
    max-width: 100%;
  }
  .add,
  .edit {
    background: var(--color-bg-1);
    padding: 9px 16px;
    border-radius: 26px;
  }
  .add {
    margin-left: auto;
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  .workspace {
    display: grid;
    grid-template-columns: minmax(0, 1.42fr) minmax(0, 1fr);
    grid-template-areas: 'work aside' 'history aside';
    gap: 25px clamp(32px, 5cqi, 74px);
    align-items: start;
  }
  .work {
    grid-area: work;
    scroll-margin-block: calc(var(--crm-sticky-offset, 76px) + 10px) 94px;
  }
  .history {
    grid-area: history;
  }
  aside {
    grid-area: aside;
    display: grid;
    gap: 22px;
    align-content: start;
  }
  h2 {
    font-size: clamp(20px, 2.1cqi, 27px);
    gap: 10px;
  }
  h2 span {
    font: 620 0.9em/1.2 var(--font-numeric);
    color: var(--brand-text);
  }
  h3 {
    font-size: clamp(17px, 1.7cqi, 21px);
    line-height: 1.31;
    letter-spacing: -0.015em;
  }
  p,
  .eyebrow,
  .figures time,
  .legend,
  .spec,
  .settled {
    color: var(--faint);
  }
  .memo {
    padding: 21px 23px;
    background: var(--color-bg-1);
    border-radius: 7px 25px 25px;
  }
  .memo h2,
  .profile h2 {
    font-size: 18px;
  }
  .memo h2 :global(svg) {
    color: var(--brand-text);
  }
  .memo .unlock {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    gap: 6px;
    cursor: pointer;
    font: 680 13px/1.26 var(--font-sans);
    color: var(--brand-text);
  }
  .memo .unlock:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .memo .unlock[aria-expanded='true'] :global(svg) {
    rotate: 180deg;
  }
  .memo-content {
    overflow: clip;
    height: var(--measured, auto);
    margin-top: 8px;
    line-height: 1.55;
  }
  .memo-content.folded {
    height: min(3lh, var(--measured, 3lh));
    mask-image: linear-gradient(to bottom, #000 73%, transparent 103%);
  }
  @media (prefers-reduced-motion: no-preference) {
    .memo-content {
      transition: height 246ms var(--ease-brand);
    }
    .memo h2 :global(svg) {
      transition: rotate 0.2s var(--ease-brand);
    }
  }
  .memo p {
    margin: 0;
    white-space: pre-wrap;
    line-height: 1.56;
    color: var(--color-text);
  }
  dl {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 10px 24px;
    margin-top: 12px;
  }
  dt {
    color: var(--faint);
  }
  dd {
    font-weight: 635;
    font-variant-numeric: tabular-nums;
  }
  .jump {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 18px;
    align-items: center;
    gap: 15px;
    min-height: 77px;
    position: relative;
    padding: 16px 0;
    isolation: isolate;
    border-radius: 21px;
  }
  .glyph {
    background: var(--color-bg-1);
    color: var(--faint);
    border-radius: 50%;
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
  }
  .case .enquiry .glyph,
  .case .enquiry .eyebrow strong {
    color: var(--brand-text);
  }
  .eyebrow,
  .spec,
  .figures time {
    font-size: 13px;
  }
  .eyebrow {
    gap: 4px 12px;
    flex-wrap: wrap;
    margin-bottom: 4px;
  }
  .eyebrow strong {
    font-weight: 700;
  }
  .jump p {
    margin-top: 4px;
    line-height: 1.41;
  }
  .jump::before {
    content: '';
    position: absolute;
    inset: 1px -10px;
    border-radius: 20px;
    z-index: -1;
  }
  .purchase.cover {
    grid-template-columns: clamp(136px, 20cqi, 236px) minmax(0, 1fr) 18px;
    padding: 13px 16px 13px 13px;
    background: var(--color-bg-1);
    margin-block: 5px;
  }
  .jump.purchase.pending .eyebrow strong {
    color: var(--color-info);
  }
  .photo {
    display: grid;
    place-items: center;
    position: relative;
    overflow: hidden;
    border-radius: 16px;
    align-self: stretch;
    min-height: 126px;
    background: var(--color-bg-3);
    color: var(--faint);
  }
  .photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    position: absolute;
    inset: 0;
  }
  .sale-copy .spec {
    margin-top: 6px;
    gap: 4px 10px;
    color: var(--faint);
  }
  .figures,
  .totals {
    flex-wrap: wrap;
    justify-content: space-between;
  }
  .figures strong,
  .totals strong {
    font: 635 18px/1.38 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
    color: var(--color-text);
  }
  .figures {
    margin-top: 5px;
    gap: 4px 10px;
  }
  .figures time {
    font-size: 12px;
  }
  .spec {
    flex-wrap: wrap;
    gap: 0 12px;
  }
  .spec span {
    font: 480 13px/1.4 var(--font-numeric);
  }
  .totals {
    margin-bottom: 7px;
  }
  .totals div {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    color: var(--faint);
    font-size: 13px;
  }
  .totals strong {
    font-size: 23px;
  }
  .legend,
  .settled {
    font-size: 13px;
  }
  .jump + .jump:not(.cover) {
    border-top: 1px solid var(--color-border);
    border-radius: 0;
  }
  .earlier {
    margin-top: 12px;
    color: var(--brand-text);
    border-radius: 8px;
    padding: 0 4px;
  }
  .earlier[aria-expanded='true'] :global(svg:last-child) {
    rotate: 180deg;
  }
  .client-file :is(a, button):focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  .client-file :is(.add, .edit, .mail, .earlier):global([data-crm-press]) {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  .jump:global([data-crm-press])::before {
    background: var(--color-interaction-active);
  }
  @media (hover: hover) and (pointer: fine) {
    .edit:hover,
    .channels :global(.contact-number button:hover) {
      background: var(--color-bg-3);
    }
    .add:hover {
      background: var(--action);
      color: var(--action-ink);
    }
    .mail:hover,
    .earlier:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    .jump:hover::before {
      background: var(--color-interaction-hover);
    }
    .jump:hover > :global(svg) {
      color: var(--brand-text);
    }
    .jump.cover:hover::before {
      inset: 0;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    :is(.jump, .add, .edit, .earlier, .mail) :global(svg),
    .add,
    .edit,
    .jump::before {
      transition:
        background 0.19s,
        color 0.17s,
        rotate 0.2s var(--ease-brand),
        translate 0.2s var(--ease-brand);
    }
    .jump:global([data-crm-press]) > :global(svg) {
      translate: 3px;
    }
  }
  @container client (width < 844px) {
    .workspace {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas: 'work' 'aside' 'history';
      gap: 22px;
    }
    aside {
      grid-template-columns: 1fr 1fr;
    }
    aside:not(:has(.memo)) {
      grid-template-columns: 1fr;
    }
    .workspace .work:has(.settled) {
      order: 1;
    }
    header {
      margin-bottom: 18px;
    }
    .channels {
      gap: 2px 9px;
    }
    .channels .mail {
      order: 2;
    }
  }
  @container client (width < 598px) {
    header {
      grid-template-columns: 50px minmax(0, 1fr) auto;
      grid-template-areas: 'avatar person edit' 'channels channels channels';
      gap: 10px;
    }
    header > :global(.portrait) {
      --size: 50px !important;
    }
    header .edit {
      font-size: 13px;
      padding: 7px 10px;
      gap: 5px;
    }
    h1 {
      font-size: clamp(24px, 6.8cqi, 30px);
    }
    .person p {
      font-size: 12px;
      line-height: 1.4;
    }
    aside {
      display: contents;
    }
    .workspace {
      grid-template-areas: 'work' 'profile' 'history';
    }
    .workspace.withMemo {
      grid-template-areas: 'memo' 'work' 'profile' 'history';
      gap: 18px;
    }
    .memo {
      grid-area: memo;
    }
    .profile {
      grid-area: profile;
    }
    .add {
      padding: 8px 11px;
      font-size: 13px;
      gap: 6px;
      margin-left: 0;
    }
    .channels {
      justify-content: space-between;
    }
    .channels :global(.contact-number a) {
      padding-inline: 13px;
      gap: 6px;
    }
    .channels .mail {
      width: 100%;
      font-size: 13px;
      min-width: 0;
      flex: 1 0 100%;
    }
    .channels .mail :global(svg) {
      flex: none;
    }
    .channels :global(.contact-number) {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 44px;
      min-width: 0;
      max-width: 100%;
    }
    .channels :global(.international.primary a) {
      padding-inline: 11px;
      gap: 2px 6px;
    }
    .channels :global(.international.primary bdi) {
      font-family: var(--font-numeric);
      font-weight: 590;
      font-size: 1.04em;
    }
    .channels :global(.contact-number small) {
      grid-column: 1/-1;
    }
    .channels :global(.contact-number a) {
      padding-block: 7px;
      min-width: 0;
    }
    .memo {
      padding: 12px 14px;
      border-radius: 4px 19px 19px;
    }
    .memo h2 {
      font-size: 14px;
      letter-spacing: 0;
    }
    .memo-content,
    .memo p {
      font-size: 13px;
      line-height: 1.45;
    }
    .memo-content {
      margin-top: 5px;
    }
    .profile {
      order: 2;
    }
    .jump {
      grid-template-columns: 32px minmax(0, 1fr) 16px;
      gap: 10px;
      padding-block: 12px;
    }
    .jump .glyph {
      width: 32px;
      height: 32px;
    }
    .purchase.cover {
      grid-template-columns: minmax(84px, 31%) minmax(0, 1fr) 16px;
      margin-inline: 0;
      padding: 9px 10px;
      gap: 10px;
    }
    .photo {
      min-height: 96px;
      align-self: center;
      aspect-ratio: 1;
    }
    .sale-copy :global(.vehicle-plate) {
      font-size: 13px;
    }
    .eyebrow {
      line-height: 1.3;
    }
    .eyebrow,
    .spec span,
    .jump p,
    .figures time {
      font-size: 12.5px;
    }
    .figures strong {
      font-size: 17px;
    }
    .totals strong {
      font-size: 20px;
    }
  }
  @container client (width < 350px) {
    header {
      grid-template-columns: 43px minmax(0, 1fr) auto;
      gap: 10px 8px;
    }
    header > :global(.portrait) {
      --size: 43px !important;
    }
    header .edit {
      padding-inline: 7px;
      gap: 4px;
      font-size: 12px;
    }
    .channels {
      align-items: center;
      gap: 4px;
    }
    .channels .mail {
      display: flex;
      width: 100%;
      flex: 1 0 100%;
      min-width: 0;
    }
    .channels .add {
      order: 1;
      flex: 1 0 100%;
      justify-content: center;
    }
    .purchase.cover {
      grid-template-columns: 80px minmax(0, 1fr) 15px;
      gap: 8px;
    }
    .photo {
      min-height: 80px;
    }
    .purchase.cover h3 {
      font-size: 16px;
    }
    .jump .spec {
      font-size: 12px;
    }
  }
</style>
