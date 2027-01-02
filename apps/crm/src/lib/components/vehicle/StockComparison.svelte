<script lang="ts">
  import {
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    Minus,
    X,
    Presentation,
    Columns2,
    RefreshCw,
    ArrowLeft,
  } from 'lucide-svelte';
  import { onDestroy } from 'svelte';
  import { crmPath } from '$lib/paths';
  import { sessionFetch } from '$lib/auth/session';
  import { prefersReducedMotion } from 'svelte/motion';
  import { formatEUR, formatInt, formatLisbonDateTime } from '$lib/utils/format';
  import Wordmark from '../brand/Wordmark.svelte';
  import ExportMenu from '../common/ExportMenu.svelte';
  import StockPhoto from './StockPhoto.svelte';
  import {
    comparisonLimit,
    exportChoices,
    fuels,
    type StockChoice,
    type CommercialVehicle,
  } from './stock';

  let {
    items,
    single = false,
    remove,
    exit,
  }: {
    items: StockChoice[];
    single?: boolean;
    remove?: (id: string) => void;
    exit?: () => void;
  } = $props();
  const reviewId = $props.id();
  let dialog = $state<HTMLDialogElement>();
  let grid = $state<HTMLDivElement>();
  let trigger = $state<HTMLButtonElement>();
  let left = $state(0),
    width = $state(0),
    total = $state(0);
  let loading = $state(false);
  let problem = $state<'stock' | 'session' | 'network'>();
  let cars = $state.raw<CommercialVehicle[]>([]);
  let request: AbortController | undefined;
  let deadline: ReturnType<typeof setTimeout>;
  const last = $derived(left + width >= total - 2);
  const over = $derived(total - width > 2);
  const canOpen = $derived(items.length > 0);
  const prices = $derived(
    cars.flatMap((v) => (v.price ? [Math.round(Number(v.price) * 100)] : [])),
  );
  const minimum = $derived(Math.min(...prices));
  const distinct = $derived(new Set(prices).size > 1);
  const fields: { label: string; value: (item: CommercialVehicle) => string | null }[] = [
    {
      label: 'Disponibilidade',
      value: (item) => (item.status === 'AVAILABLE' ? 'Disponível' : 'Reservada'),
    },
    { label: 'Ano', value: (item) => (item.year ? String(item.year) : null) },
    {
      label: 'Quilometragem',
      value: (item) => (item.mileage != null ? formatInt(item.mileage) + '\u00a0km' : null),
    },
    { label: 'Combustível', value: (item) => fuels[item.fuel] ?? null },
    {
      label: 'Caixa',
      value: (item) =>
        item.transmission === 'AUTOMATIC'
          ? 'Automática'
          : item.transmission === 'MANUAL'
            ? 'Manual'
            : null,
    },
    { label: 'Versão', value: (item) => item.specifications?.version || null },
    {
      label: 'Potência',
      value: (item) => (item.specifications?.powerHp ? item.specifications.powerHp + ' cv' : null),
    },
    {
      label: 'Cilindrada',
      value: (item) =>
        item.specifications?.engineCc ? formatInt(item.specifications.engineCc) + ' cm³' : null,
    },
    { label: 'Lugares', value: (item) => item.specifications?.seats?.toString() ?? null },
    { label: 'Portas', value: (item) => item.specifications?.doors?.toString() ?? null },
    { label: 'Carroçaria', value: (item) => item.specifications?.category || null },
    { label: 'Cor', value: (item) => item.specifications?.color || null },
    { label: 'Equipamento', value: (item) => item.specifications?.equipment?.join(' · ') || null },
  ];

  const comparison = $derived.by(() => {
    if (cars.length < 2 || prices.length < 2) return null;
    const index = cars.findIndex(
      (item) => item.price && Math.round(Number(item.price) * 100) === minimum,
    );
    const car = cars[index];
    return car ? { car } : null;
  });
  const position = $derived(Math.max(0, Math.round(left / (total / cars.length || 1))));
  const end = $derived(
    Math.min(cars.length, position + Math.round(width / (total / cars.length || 1))),
  );
  const shownFields = $derived(
    fields.filter((field) => cars.some((item) => field.value(item) != null)),
  );
  function move(direction: number) {
    const column = grid?.querySelector('th')?.getBoundingClientRect().width;
    if (!grid || !column) return;
    grid.scrollBy({
      left: column * direction,
      behavior: prefersReducedMotion.current ? 'instant' : 'smooth',
    });
  }
  function cancel() {
    request?.abort();
    clearTimeout(deadline);
    cars = [];
    left = 0;
    total = 0;
    loading = false;
    problem = undefined;
  }
  onDestroy(cancel);
  async function inspect() {
    cancel();
    if (!dialog?.open) dialog?.showModal();
    loading = true;
    const controller = new AbortController();
    request = controller;
    const selection = exportChoices(items);
    try {
      const response = await sessionFetch(crmPath('/viaturas/comparar') + '?' + selection, {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        problem =
          response.status === 409
            ? 'stock'
            : [401, 403].includes(response.status)
              ? 'session'
              : 'network';
        return;
      }
      const data: { items: CommercialVehicle[] } = await response.json();
      if (controller.signal.aborted) return;
      if (
        selection !== exportChoices(items) ||
        data.items.length !== items.length ||
        data.items.some((car, i) => car.id !== items[i]?.id)
      ) {
        problem = 'stock';
        return;
      }
      const ends = Math.min(
        ...data.items.flatMap((v) => (v.validUntil ? [Date.parse(v.validUntil)] : [])),
      );
      if (ends <= Date.now()) {
        problem = 'network';
        return;
      }
      if (Number.isFinite(ends))
        deadline = setTimeout(() => void inspect(), Math.min(ends - Date.now() + 120, 2147483647));
      cars = data.items;
    } catch {
      if (!controller.signal.aborted) problem = 'network';
    } finally {
      if (!controller.signal.aborted) loading = false;
    }
  }
  function close() {
    dialog?.close();
    cancel();
    trigger?.focus({ preventScroll: true });
  }
</script>

{#if single}
  <button
    bind:this={trigger}
    class="one"
    aria-haspopup="dialog"
    type="button"
    title="Mostrar apenas os dados comerciais ao cliente"
    onclick={inspect}><Presentation size={17} />Apresentar</button
  >
{:else}
  <section class="selection" aria-label="Comparar viaturas">
    <div class="summary" role="status">
      {#if canOpen}
        <button
          type="button"
          class="view-selection"
          popovertarget={reviewId}
          aria-label={'Rever seleção · ' + items.length + ' de ' + comparisonLimit}
        >
          <span class="size">{items.length}<span> / {comparisonLimit}</span></span><span
            class="description">{items.length === 1 ? 'selecionada' : 'selecionadas'}</span
          ><ChevronDown size={16} />
        </button>
        <div id={reviewId} popover="auto" class="review">
          <div>
            <h2>Seleção</h2>
            <button
              class="round"
              type="button"
              popovertarget={reviewId}
              popovertargetaction="hide"
              aria-label="Fechar seleção"><X size={17} /></button
            >
          </div>
          {#each items as item (item.id)}
            <div>
              <p>
                {item.brand}
                {item.model}{#if item.licensePlate}<small>{item.licensePlate}</small>{/if}
              </p>
              <button
                class="round"
                type="button"
                title="Retirar da seleção"
                aria-label={'Retirar ' + item.brand + ' ' + item.model}
                onclick={() => remove?.(item.id)}><Minus size={17} /></button
              >
            </div>
          {/each}
          <p>
            {items.length === comparisonLimit
              ? 'Para juntar outra viatura, retire uma da seleção.'
              : 'Pode juntar viaturas de várias pesquisas.'}
          </p>
        </div>
      {:else}
        <Columns2 size={17} />Escolha até {comparisonLimit} viaturas
      {/if}
    </div>
    {#if canOpen}
      <div class="chosen">
        {#each items as item (item.id)}
          <button
            type="button"
            class="drop"
            aria-label={'Retirar ' + item.brand + ' ' + item.model + ' da comparação'}
            title={'Retirar ' + item.brand + ' ' + item.model}
            onclick={() => remove?.(item.id)}
          >
            <span>{item.licensePlate || item.brand}</span><X size={14} />
          </button>
        {/each}
      </div>
      <div class="export">
        <ExportMenu
          label="Exportar seleção"
          baseHref={crmPath('/viaturas/export')}
          extraQuery={exportChoices(items)}
        />
      </div>
      <button
        type="button"
        class="inspect"
        bind:this={trigger}
        onclick={inspect}
        aria-haspopup="dialog"
        title="Mostrar apenas os dados comerciais ao cliente"
      >
        {items.length > 1 ? 'Comparar' : 'Apresentar'}<Presentation size={17} aria-hidden="true" />
      </button>
    {/if}
    <button
      type="button"
      class="close"
      title="Sair da seleção"
      aria-label="Sair da seleção"
      onclick={exit}><X size={18} /></button
    >
  </section>
{/if}
<dialog
  bind:this={dialog}
  aria-label="Comparação de viaturas"
  onclose={() => {
    if (!dialog?.open) close();
  }}
>
  <div class="presentation" style:--n={items.length}>
    <header>
      <div class="logo"><Wordmark size="sm" /></div>
      <div class="tools">
        {#if cars.length}
          <button
            type="button"
            class="round"
            onclick={inspect}
            title="Atualizar preços e disponibilidade"
            aria-label="Atualizar preços e disponibilidade"><RefreshCw size={17} /></button
          >
        {/if}
        <button type="button" class="return" onclick={close}
          ><ArrowLeft size={17} />{single ? 'Voltar à ficha' : 'Voltar ao stock'}</button
        >
      </div>
    </header>
    {#if loading}
      <div class="notice" role="status"><span> A confirmar preços e disponibilidade…</span></div>
    {:else if problem}
      <div class="notice">
        <strong role="alert"
          >{problem === 'stock'
            ? 'O stock mudou. Volte à lista para rever a seleção.'
            : problem === 'session'
              ? 'A apresentação já não está disponível.'
              : 'Não foi possível confirmar os preços.'}</strong
        >
        {#if problem === 'network'}<button type="button" class="return" onclick={inspect}
            >Tentar novamente</button
          >{/if}
      </div>
    {:else if cars.length}
      <div class="title">
        <h2>{cars.length === 1 ? 'A sua seleção' : 'Comparar viaturas'}</h2>
        {#if over}
          <div class="controls">
            <span role="status"
              >{position + 1}{end > position + 1 ? '–' + end : ''} de {cars.length}</span
            >
            <button
              class="round"
              disabled={left < 2}
              aria-label="Viatura anterior"
              onclick={() => move(-1)}><ChevronLeft size={20} /></button
            >
            <button
              class="round"
              disabled={last}
              aria-label="Viatura seguinte"
              onclick={() => move(1)}><ChevronRight size={20} /></button
            >
          </div>
        {/if}
      </div>
      {#if comparison && distinct}
        <p class="reference">
          <span>Diferenças face a</span> <b>{comparison.car.brand} {comparison.car.model}</b>
          <span class="anchor">· {formatEUR(comparison.car.price)}</span>
        </p>
      {:else if comparison}
        <p class="reference">
          {prices.length === cars.length
            ? 'Todas com o mesmo preço.'
            : 'Os preços indicados são iguais.'}
        </p>
      {/if}
      <div
        class="rail"
        bind:this={grid}
        bind:clientWidth={width}
        onscroll={(e) => (left = e.currentTarget.scrollLeft)}
      >
        <table bind:offsetWidth={total} aria-label="Dados das viaturas selecionadas">
          <thead
            ><tr>
              {#each cars as item (item.id)}
                <th scope="col">
                  <div class="picture"><StockPhoto vehicle={item} priority /></div>
                  <span class="make">{item.brand}</span><strong>{item.model}</strong>
                </th>
              {/each}
            </tr></thead
          >
          <tbody>
            <tr class="prices"
              >{#each cars as item (item.id)}
                {@const extra = item.price ? Math.round(Number(item.price) * 100) - minimum : 0}
                <td>
                  <span>{item.validUntil ? 'Preço de campanha' : 'Preço de venda'}</span>
                  <strong class:long={item.price && Number(item.price) > 99999}
                    >{item.price
                      ? formatEUR(item.price)
                      : item.priceOnRequest
                        ? 'Sob consulta'
                        : 'A confirmar'}</strong
                  >
                  {#if distinct && item.price}
                    <small class:best={extra === 0}
                      >{extra === 0
                        ? comparison?.car.id === item.id
                          ? 'Referência'
                          : 'Mesmo preço'
                        : '+ ' + formatEUR(extra / 100)}</small
                    >
                  {/if}
                  {#if item.validUntil}<small>Até {formatLisbonDateTime(item.validUntil)}</small
                    >{/if}
                </td>
              {/each}</tr
            >
            {#each shownFields as field}
              <tr
                >{#each cars as item (item.id)}
                  {@const value = field.value(item)}
                  <td class:missing={!value}
                    ><span>{field.label}</span>{value ?? 'Sem indicação'}</td
                  >
                {/each}</tr
              >
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</dialog>

<style>
  .one {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 44px;
    font: 645 13px/1.35 var(--font-sans);
    padding: 0 12px;
    color: var(--color-text);
    background: var(--color-bg-1);
    border-radius: 24px;
  }
  .one:hover {
    color: var(--brand-text);
  }
  .one:focus-visible {
    outline: 2px solid var(--brand-focus);
  }
  .one:global([data-crm-press]) {
    background: var(--color-interaction-active);
  }

  .selection,
  .summary,
  .chosen,
  button,
  header,
  .tools,
  .title,
  .controls {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .selection {
    position: sticky;
    z-index: 11;
    top: calc(var(--crm-sticky-offset, 0px) + 4px);
    justify-content: flex-end;
    min-height: 54px;
    padding: 4px 5px 4px 18px;
    background: var(--night);
    color: var(--night-text);
    border-radius: 100px;
    box-shadow: var(--shadow-panel);
    font: 630 14px/1.4 var(--font-sans);
  }
  .summary {
    margin-right: auto;
    min-width: 0;
  }
  .chosen {
    gap: 4px;
    margin-right: 10px;
  }
  .drop {
    color: var(--night-muted);
    padding: 0 10px;
    min-height: 44px;
    font: 580 13px/1.3 var(--font-sans);
    white-space: nowrap;
    max-width: 152px;
  }
  .drop span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .drop :global(svg) {
    flex: none;
  }
  button {
    justify-content: center;
    min-height: 44px;
    min-width: 44px;
    border-radius: 26px;
    cursor: pointer;
  }
  .selection .inspect {
    background: var(--action);
    color: var(--action-ink);
    padding: 0 14px;
    gap: 4px;
    flex-shrink: 0;
  }
  .selection .inspect:hover {
    background: var(--action-hover);
  }
  .selection .inspect:global([data-crm-press]) {
    background: var(--action-pressed);
  }
  .selection button:focus-visible {
    outline: 2px solid var(--night-text);
    outline-offset: 1px;
  }
  .close,
  .drop:hover {
    background: #ffffff13;
  }
  .close:hover:not(:disabled) {
    background: #ffffff2f;
  }
  .export :global(button) {
    min-height: 44px;
    background: transparent;
    color: var(--night-text);
    border: none;
    white-space: nowrap;
    border-radius: 32px !important;
  }
  .export :global(button:hover) {
    background: #ffffff1a;
  }
  .export :global([role='menu']) {
    color: var(--color-text);
  }
  dialog {
    position: fixed;
    inset: 0;
    margin: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
    overscroll-behavior: contain;
    border: 0;
    border-radius: 0;
    background: var(--color-bg-1);
    color: var(--color-text);
    padding: 0;
  }
  dialog::backdrop {
    background: var(--color-bg-1);
  }
  :global(html:has(dialog[aria-label='Comparação de viaturas'][open])) {
    overflow: hidden;
  }
  .presentation {
    margin: 0 auto;
    width: min(100%, max(760px, calc(var(--n) * 464px)));
    padding: max(9px, env(safe-area-inset-top)) 3.2vw max(24px, env(safe-area-inset-bottom));
  }
  header {
    min-height: 78px;
    position: sticky;
    top: 0;
    background: var(--color-bg-1);
    z-index: 3;
    justify-content: space-between;
  }
  .logo {
    width: 127px;
  }
  .controls {
    gap: 5px;
  }
  .round,
  .return {
    background: var(--color-bg-3);
    color: var(--color-text);
  }
  .return {
    padding: 0 17px;
    font: 645 14px/1.35 var(--font-sans);
  }
  .round:hover:not(:disabled),
  .return:hover {
    background: var(--color-interaction-hover);
    color: var(--brand-text);
  }
  .round:disabled {
    opacity: 0.42;
    cursor: default;
  }
  .title {
    justify-content: space-between;
    min-height: 64px;
    margin: 9px 0 15px;
  }
  h2 {
    font: 740 clamp(23px, 3vw, 34px)/1.25 var(--font-display);
    letter-spacing: -0.03em;
  }
  .rail {
    overflow-x: auto;
    scrollbar-width: thin;
    scroll-snap-type: x mandatory;
    margin-inline: -9px;
  }
  table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    min-width: calc(var(--n) * 225px);
  }
  th,
  td {
    font-variant-numeric: tabular-nums;
    padding: 11px 9px;
    width: calc(100% / var(--n));
    vertical-align: top;
    overflow-wrap: anywhere;
    text-align: left;
    letter-spacing: 0;
    font: 615 16px/1.4 var(--font-sans);
  }
  th {
    scroll-snap-align: start;
  }
  td {
    border-top: 1px solid var(--color-border);
  }
  td > span,
  small,
  .make {
    display: block;
    color: var(--color-text-muted);
    font: 540 13px/1.45 var(--font-sans);
  }
  td > span {
    margin-bottom: 4px;
  }
  small {
    margin-top: 5px;
  }
  small.best {
    color: var(--brand-text);
    font-weight: 655;
  }
  td.missing {
    font-weight: 480;
    color: var(--color-text-muted);
  }
  td strong {
    font: 725 clamp(18px, 2.4vw, 27px)/1.2 var(--font-display);
    letter-spacing: -0.02em;
  }
  .picture {
    aspect-ratio: 1.55;
    max-height: 302px;
    overflow: hidden;
    border-radius: 22px;
  }
  .make {
    margin: 15px 0 4px;
    font-size: 15px;
  }
  th strong {
    display: block;
    font: 690 clamp(18px, 2vw, 24px)/1.25 var(--font-display);
    letter-spacing: -0.02em;
  }
  .prices td {
    padding-block: 15px;
  }
  .notice {
    min-height: 55dvh;
    display: grid;
    place-items: center;
    align-content: center;
    gap: 16px;
    text-align: center;
    padding: 20px;
  }
  @media (max-width: 1139px) {
    .chosen {
      display: none;
    }
  }
  @media (max-width: 767px) {
    .selection {
      padding-inline-start: 13px;
      font-size: 13px;
      gap: 5px;
      top: calc(68px - var(--hidden-header, 0px));
      border-radius: 24px;
    }
    .selection .inspect {
      padding: 0 12px;
    }
    .summary > :global(svg) {
      display: none;
    }
    .export :global(button) {
      font-size: 0;
      gap: 0;
      min-width: 44px;
      padding: 0;
    }
    .export :global(button svg:first-child) {
      width: 18px;
      height: 18px;
    }
    .export :global(button svg:last-child) {
      display: none;
    }
    .presentation {
      padding-inline: 14px;
    }
    .logo {
      width: clamp(74px, 26vw, 115px);
    }
    header {
      min-height: 54px;
    }
    .tools {
      gap: 5px;
    }
    .return {
      padding: 0 13px;
      font-size: 13px;
    }
    h2 {
      font-size: clamp(20px, 5.9vw, 24px);
    }
    .title {
      min-height: 48px;
      margin: 8px 0 4px;
    }
    .rail {
      margin-inline: -6px;
    }
    table {
      min-width: calc(var(--n) * max(144px, (100vw - 16px) / 2));
    }
    th strong {
      font-size: 16px;
    }
    .picture {
      aspect-ratio: 1.49;
      border-radius: 16px;
    }
    .make {
      font-size: 13px;
      margin: 9px 0 2px;
    }
    th,
    td {
      padding: 9px 6px;
      font-size: 14px;
    }
    td strong {
      font-size: clamp(16px, 4.7vw, 21px);
    }
    td strong.long {
      font-size: clamp(15px, 4.3vw, 19px);
    }
    .prices td {
      padding-block: 11px;
    }
    td > span,
    small {
      font-size: 12px;
    }
  }
  @media (max-width: 360px) {
    .summary {
      font-size: 12px;
    }
    .selection {
      padding-left: 9px;
      gap: 3px;
    }
    .selection .inspect {
      padding-inline: 10px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .selection,
    .rail {
      animation: reveal 0.23s var(--ease-brand);
    }
    @keyframes reveal {
      from {
        opacity: 0.6;
        translate: 0 10px;
      }
    }
  }

  .controls span {
    white-space: nowrap;
    font: 645 13px/1.3 var(--font-sans);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .reference {
    display: flex;
    gap: 4px 8px;
    align-items: baseline;
    flex-wrap: wrap;
    font: 520 14px/1.45 var(--font-sans);
    color: var(--color-text-muted);
    margin: -4px 0 15px;
  }
  .reference b {
    font-weight: 655;
    color: var(--color-text);
  }

  .reference .anchor {
    font-weight: 625;
    color: var(--color-text);
  }
  @media (max-width: 767px) {
    .reference {
      display: block;
      font-size: 13px;
      margin: 3px 0 5px;
    }
    .controls {
      gap: 4px;
    }
    .controls span {
      font-size: 12px;
    }
    .rail {
      scrollbar-width: none;
    }
    .title {
      flex-wrap: wrap;
      gap: 4px;
      position: relative;
    }
    .title h2 {
      font-size: clamp(18px, 5vw, 24px);
    }
    .controls span {
      position: absolute;
      left: 1px;
      bottom: 2px;
    }
    .title:has(.controls) h2 {
      align-self: flex-start;
      line-height: 1.55;
    }
  }
  @media (max-width: 359px) {
    .controls {
      gap: 2px;
    }
  }

  .view-selection {
    padding-inline: 6px;
    gap: 8px;
    white-space: nowrap;
    line-height: 1.35;
  }
  .size {
    font-size: 16px;
    font-weight: 745;
  }
  .size span {
    display: none;
  }
  .view-selection:hover {
    color: var(--night-muted);
  }
  .review {
    max-width: min(420px, calc(100vw - 24px));
    width: 100%;
    margin: auto;
    padding: 17px;
    border: none;
    border-radius: 22px;
    background: var(--color-bg-1);
    color: var(--color-text);
    box-shadow: var(--shadow-floating);
  }
  .review::backdrop {
    background: #070b1459;
  }
  .review > div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-block: 10px;
    border-bottom: 1px solid var(--color-border);
  }
  .review > div:first-child {
    padding-top: 0;
  }
  .review h2 {
    font: 715 21px/1.26 var(--font-display);
  }
  .review > p {
    margin-top: 12px;
    color: var(--color-text-muted);
    font-weight: 540;
  }
  .review > div p {
    overflow-wrap: anywhere;
  }
  .review > div button {
    flex: none;
  }
  .review button:focus-visible,
  dialog button:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .review button.round:global([data-crm-press]),
  dialog .round:global([data-crm-press]),
  dialog .return:global([data-crm-press]) {
    color: var(--color-bg-1);
    background: var(--color-text);
  }
  .round:global([data-crm-press]) :global(svg) {
    scale: 0.78;
  }
  @media (prefers-reduced-motion: no-preference) {
    .round :global(svg) {
      transition: scale 0.18s var(--ease-brand);
    }
    .round,
    .return {
      transition:
        background 0.16s ease,
        color 0.16s ease;
    }
  }
  @media (max-width: 480px) {
    .summary .view-selection :global(svg) {
      display: block;
    }
    .summary .size span {
      display: inline;
      color: var(--night-muted);
      font-weight: 570;
      font-size: 13px;
    }
    .summary .description {
      display: none;
    }
    .view-selection {
      gap: 4px;
      padding-inline: 0;
    }
    .review {
      margin: auto auto max(11px, env(safe-area-inset-bottom));
    }
  }
  .presentation:has(th:only-child) .picture {
    aspect-ratio: 1.82;
    max-height: 374px;
  }
</style>
