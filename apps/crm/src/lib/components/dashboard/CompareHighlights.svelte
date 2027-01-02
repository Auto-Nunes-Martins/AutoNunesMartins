<script lang="ts">
  import { onMount } from 'svelte';
  import {
    ArrowRight,
    ArrowUpRight,
    ArrowLeftRight,
    ChevronLeft,
    ChevronRight,
    CarFront,
    SlidersHorizontal,
  } from 'lucide-svelte';
  import { PUBLIC_BACKEND_URL, PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publicVehiclePhotoUrl } from '$lib/photos/publicVehiclePhoto';
  import { publicVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import { crmPath } from '$lib/paths';
  import { formatEUR, formatKm } from '$lib/utils/format';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import type { DashboardHighlight } from '$lib/server/dashboard';

  let {
    highlights,
    selectedId = $bindable(),
    alternateId = $bindable(),
    pairOnly = $bindable(false),
    canManage = false,
    unavailable = false,
    refreshing = false,
    onRefresh,
  }: {
    highlights: DashboardHighlight[];
    selectedId?: string;
    alternateId?: string;
    pairOnly?: boolean;
    canManage?: boolean;
    unavailable?: boolean;
    refreshing?: boolean;
    onRefresh: () => void;
  } = $props();

  const fuelLabels: Record<string, string> = {
    GASOLINE: 'Gasolina',
    DIESEL: 'Gasóleo',
    HYBRID: 'Híbrido',
    PLUGIN_HYBRID: 'Híbrido plug-in',
    ELECTRIC: 'Elétrico',
    LPG: 'GPL',
  };
  let width = $state(0);
  let broken = $state<Record<string, boolean>>({});
  let asOf = $state<number>();
  onMount(() => {
    const update = () => {
      asOf = Date.now();
    };
    update();
    const timer = setInterval(update, 30000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  });
  const base = $derived(highlights.find((item) => item.id === selectedId) ?? highlights[0]);
  const alternatives = $derived(highlights.filter((row) => row.id !== base?.id));
  const other = $derived(alternatives.find((row) => row.id === alternateId) ?? alternatives[0]);
  const index = $derived(other ? alternatives.indexOf(other) : 0);
  const canShowAll = $derived(highlights.length > 2 && width >= highlights.length * 188 + 138);
  const sideBySide = $derived(canShowAll && !pairOnly);
  const pair = $derived(base && other ? [base, other] : highlights);
  const visible = $derived(sideBySide ? highlights : pair);
  const hasChoice = $derived(highlights.length > 2 && !sideBySide);
  const expired = (row: DashboardHighlight) =>
    !!row.vehicle.promotion && asOf != null && Date.parse(row.vehicle.promotion.endsAt) <= asOf;
  const refresh = $derived(visible.some(expired));
  const priceInCents = (row: DashboardHighlight) => {
    const price = row.vehicle.price;
    return !expired(row) && price != null && String(price).trim() && Number.isFinite(Number(price))
      ? Math.round(Number(price) * 100)
      : null;
  };
  const money = (cents: number) => formatEUR(cents / 100).replace(/,00(?=\s)/, '');
  const priced = $derived(visible.filter((item) => priceInCents(item) != null).length);
  const range = $derived.by(() => {
    const prices = visible.map(priceInCents);
    if (prices.length < 2 || prices.some((n) => n == null)) return null;
    const valid = prices as number[];
    return Math.max(...valid) - Math.min(...valid);
  });
  const specs = $derived(
    [
      { caption: 'Ano', values: visible.map(({ vehicle: v }) => (v.year ? String(v.year) : null)) },
      {
        caption: 'Quilómetros',
        values: visible.map(({ vehicle: v }) => (v.mileage == null ? null : formatKm(v.mileage))),
      },
      {
        caption: 'Combustível',
        values: visible.map(({ vehicle: v }) => fuelLabels[v.fuel] ?? null),
      },
      {
        caption: 'Caixa',
        values: visible.map(({ vehicle: v }) =>
          v.transmission === 'AUTOMATIC'
            ? 'Automática'
            : v.transmission === 'MANUAL'
              ? 'Manual'
              : null,
        ),
      },
      {
        caption: 'Estado',
        values: visible.map(({ vehicle: v }) =>
          v.availability === 'RESERVED'
            ? 'Reservada'
            : v.availability === 'AVAILABLE'
              ? 'Disponível'
              : null,
        ),
      },
    ].filter((spec) => spec.values.some((value) => value !== null)),
  );
  function choose(step: number) {
    if (!hasChoice) return;
    const target = alternatives[(index + step + alternatives.length) % alternatives.length];
    if (target) alternateId = target.id;
  }
  function swap() {
    if (!base || !other) return;
    const previous = base.id;
    selectedId = other.id;
    alternateId = previous;
  }
  function arrow(e: KeyboardEvent) {
    if (
      !hasChoice ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      !['ArrowLeft', 'ArrowRight'].includes(e.key)
    )
      return;
    e.preventDefault();
    choose(e.key === 'ArrowRight' ? 1 : -1);
  }
  let gesture: { id: number; x: number; y: number } | undefined;
  let shift = $state(0);
  let blockClick = 0;
  function start(e: PointerEvent & { currentTarget: HTMLAnchorElement }) {
    if (e.button !== 0 || !hasChoice || !e.isPrimary) return;
    gesture = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    blockClick = 0;
  }
  function drag(e: PointerEvent) {
    if (!gesture || gesture.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x;
    const dy = e.clientY - gesture.y;
    shift = Math.abs(dx) > Math.max(6, Math.abs(dy) * 1.5) ? Math.tanh(dx / 64) * 16 : 0;
    if (shift) blockClick = Date.now() + 420;
  }
  function end(e: PointerEvent, commit = false) {
    if (!gesture || gesture.id !== e.pointerId) return;
    if (commit && Math.abs(shift) > 8) choose(shift < 0 ? 1 : -1);
    if (shift || !commit) blockClick = Date.now() + 420;
    gesture = undefined;
    shift = 0;
  }
</script>

<section class="duet" aria-label="Comparar destaques do site" bind:clientWidth={width}>
  <header>
    <h2>Destaques do site <span>{highlights.length}</span></h2>
    {#if canShowAll}
      <button type="button" class="scope" onclick={() => (pairOnly = !pairOnly)}
        >{sideBySide ? 'Duas a duas' : 'Ver todas'}</button
      >
    {/if}
    {#if canManage}
      <a class="manage" href={crmPath('/site/destaques')} aria-label="Gerir destaques"
        ><SlidersHorizontal size={17} aria-hidden="true" />Gerir</a
      >
    {/if}
  </header>
  {#if !base}
    <div class="absence">
      <p role="status">
        {unavailable
          ? 'Não foi possível consultar os destaques.'
          : 'Ainda não há viaturas em destaque.'}
      </p>
      {#if unavailable}<button type="button" disabled={refreshing} onclick={onRefresh}
          >{refreshing ? 'A atualizar…' : 'Tentar novamente'}</button
        >
      {:else}<a href={crmPath('/viaturas')}
          >Ver viaturas <ArrowRight size={17} aria-hidden="true" /></a
        >{/if}
    </div>
  {:else}
    {#if hasChoice}
      <div class="select">
        <button
          type="button"
          class="swap"
          onclick={swap}
          title="Trocar posição das viaturas"
          aria-label="Trocar posição das viaturas"
          ><ArrowLeftRight size={17} aria-hidden="true" />Trocar</button
        >
        <div role="group" aria-label="Segunda viatura">
          <button
            type="button"
            aria-label="Comparar com a anterior"
            onkeydown={arrow}
            onclick={() => choose(-1)}><ChevronLeft size={18} aria-hidden="true" /></button
          >
          <span>{index + 1} de {alternatives.length}</span>
          <button
            type="button"
            aria-label="Comparar com a seguinte"
            onkeydown={arrow}
            onclick={() => choose(1)}><ChevronRight size={18} aria-hidden="true" /></button
          >
        </div>
      </div>
    {/if}
    <div
      role="table"
      class="comparison"
      aria-label="Características dos destaques"
      class:solo={visible.length === 1}
      class:duo={visible.length === 2}
      style:--n={visible.length}
    >
      <div role="row" class="identities">
        <div role="columnheader" class="summary">
          {#if !other}<span>Uma viatura em destaque</span>
          {:else if range === null}<span
              >{sideBySide
                ? priced + ' de ' + visible.length + ' com preço'
                : 'Comparação de preço indisponível'}</span
            >
          {:else if range === 0}<b>Mesmo preço</b>
          {:else}<span>{sideBySide ? 'Diferença entre os extremos' : 'Diferença'}</span><b
              >{money(range)}</b
            >{/if}
          {#if !hasChoice && other && !sideBySide}
            <button
              type="button"
              class="swap"
              onclick={swap}
              title="Trocar posição das viaturas"
              aria-label="Trocar posição das viaturas"
              ><ArrowLeftRight size={17} aria-hidden="true" /></button
            >
          {/if}
        </div>
        {#each visible as item, i}
          {@const v = item.vehicle}
          {@const photo = v.photos[item.photoIndex] ?? v.photos[0]}
          {@const name = v.brand + ' ' + v.model}
          <div class="identity" role="columnheader">
            <a
              class="record"
              href={crmPath('/viaturas/' + item.id)}
              aria-label={'Ver ficha de ' +
                name +
                (item.licensePlate ? ' · ' + item.licensePlate : '')}
              ondragstart={(e) => e.preventDefault()}
              class:touch={hasChoice && i === 1}
              onpointerdown={(e) => {
                if (i === 1) start(e);
              }}
              onpointermove={drag}
              onpointerup={(e) => end(e, true)}
              onpointercancel={(e) => end(e)}
              onlostpointercapture={(e) => end(e)}
              onclick={(e) => {
                if (e.detail && i === 1 && Date.now() < blockClick) e.preventDefault();
              }}
            >
              <span
                class="photo"
                class:dragging={!!shift}
                style:--offset={(i === 1 ? shift : 0) + 'px'}
              >
                {#key item.id}
                  {#if photo && !broken[photo]}
                    <img
                      class="wash"
                      alt=""
                      aria-hidden="true"
                      src={publicVehiclePhotoUrl(PUBLIC_BACKEND_URL, photo, 800)}
                      draggable="false"
                    />
                    <img
                      alt=""
                      src={publicVehiclePhotoUrl(PUBLIC_BACKEND_URL, photo, 800)}
                      draggable="false"
                      onerror={() => (broken[photo] = true)}
                    />
                  {:else}<CarFront size={36} strokeWidth={1.4} aria-hidden="true" />{/if}
                {/key}
              </span>
              <span class="identification">
                <span class="label"
                  ><strong>{name}</strong><ArrowRight size={18} aria-hidden="true" /></span
                >
                {#if item.licensePlate}<VehiclePlate plate={item.licensePlate} />{/if}
              </span>
            </a>
          </div>
        {/each}
      </div>
      <div role="row" class="price">
        <div role="rowheader">Preço</div>
        {#each visible as item}
          {@const price = priceInCents(item)}
          {@const campaign = item.vehicle.promotion}
          <div role="cell">
            {#if price != null}
              <strong class:long={money(price).length >= 12}>{money(price)}</strong>
              {#if campaign}<small
                  >Em campanha <s>{money(Math.round(Number(campaign.referencePrice) * 100))}</s
                  ></small
                >{/if}
            {:else}<span>{expired(item) ? 'A confirmar' : 'Sob consulta'}</span>{/if}
          </div>
        {/each}
      </div>
      {#each specs as spec}
        <div role="row" class="spec">
          <div role="rowheader">{spec.caption}</div>
          {#each spec.values as value}
            <div role="cell">{value ?? 'Sem indicação'}</div>
          {/each}
        </div>
      {/each}
      <div role="row" class="links">
        <div role="rowheader" class="sr-only">Ligações</div>
        {#each visible as item}
          <div role="cell">
            <a
              href={crmPath('/viaturas/' + item.id)}
              aria-label={'Ver ficha de ' + item.vehicle.brand + ' ' + item.vehicle.model}
              >Ver ficha <ArrowRight size={16} aria-hidden="true" /></a
            >
            {#if item.vehicle.slug}
              <a
                class="external"
                href={publicVehicleUrl(PUBLIC_WEBSITE_URL, item.vehicle.slug)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={'Ver no site · ' + item.vehicle.brand + ' ' + item.vehicle.model}
              >
                Ver no site <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            {/if}
          </div>
        {/each}
      </div>
    </div>
    <p class="sr-only" aria-live="polite" aria-atomic="true">
      {visible.map((r) => r.vehicle.brand + ' ' + r.vehicle.model).join(', ')}
    </p>
    {#if refresh}
      <button type="button" class="refresh" disabled={refreshing} onclick={onRefresh}
        >{refreshing ? 'A atualizar…' : 'Campanha terminada · Atualizar preços'}</button
      >
    {:else if !other}
      <p class="insufficient">Para comparar, é preciso ter pelo menos dois destaques.</p>
    {/if}
  {/if}
</section>

<style>
  .duet {
    min-width: 0;
    container: duet/inline-size;
    font: 550 14px/1.35 var(--font-sans);
    font-variant-numeric: tabular-nums;
    --line: var(--color-border);
    --muted: var(--color-text-muted);
  }
  header,
  header a,
  h2,
  button,
  .select,
  .select > div,
  .absence a,
  .label,
  .links a {
    display: flex;
    align-items: center;
  }
  header {
    gap: 6px;
    min-height: 44px;
    margin-bottom: 12px;
  }
  h2 {
    flex: 1;
    gap: 10px;
    font: 700 clamp(16px, 1.55cqi, 23px)/1.25 var(--font-sans);
    letter-spacing: -0.02em;
  }
  h2 span {
    color: var(--muted);
    font: 580 0.88em/1 var(--font-numeric);
  }
  button,
  header a,
  .links a,
  .absence a {
    min-height: 44px;
    min-width: 44px;
    justify-content: center;
    gap: 7px;
    font: 615 14px/1.25 var(--font-sans);
    border-radius: 24px;
    color: var(--color-text);
  }
  a,
  button {
    outline-offset: 3px;
  }
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--brand-focus);
  }
  :is(button, header a, .links a, .absence a):global([data-crm-press]) {
    background: var(--color-bg-3);
  }
  .manage,
  .scope,
  .swap {
    padding: 0 12px;
  }
  .manage,
  .select > div,
  .summary .swap {
    background: var(--color-bg-1);
  }
  .select {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--gap);
    margin: 0 0 8px;
  }
  .select > div {
    justify-content: space-between;
    border-radius: 26px;
    gap: 2px;
    font: 600 14px/1 var(--font-numeric);
    white-space: nowrap;
    max-width: 230px;
  }
  .select .swap {
    justify-self: start;
  }
  .comparison,
  .select {
    --gap: clamp(12px, 1.45cqi, 24px);
  }
  .comparison {
    display: grid;
    gap: 0;
    --axis: clamp(142px, 14cqi, 186px);
  }
  [role='row'] {
    display: grid;
    grid-template-columns: var(--axis) repeat(var(--n), minmax(0, 1fr));
    gap: var(--gap);
    align-items: center;
  }
  .identities {
    align-items: stretch;
    padding-bottom: 15px;
  }
  .summary {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;
    color: var(--muted);
    gap: 5px;
    font-weight: 550;
  }
  .summary .swap {
    margin-top: 8px;
  }
  .summary b {
    font: 650 clamp(17px, 1.7cqi, 23px)/1.2 var(--font-numeric);
    color: var(--color-text);
    white-space: nowrap;
  }
  .identity {
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 9px;
  }
  .record {
    margin-bottom: auto;
    display: block;
    width: 100%;
    border-radius: 18px 18px 3px 3px;
  }
  .comparison:not(.duo, .solo) .record {
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  .comparison:not(.duo, .solo) .identification {
    flex: 1;
  }
  .comparison:not(.duo, .solo) .label {
    margin-bottom: auto;
  }
  .identification {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
  }
  .photo {
    display: grid;
    place-items: center;
    position: relative;
    isolation: isolate;
    width: 100%;
    height: auto;
    max-height: clamp(142px, 23dvh, 256px);
    aspect-ratio: 1.75;
    border-radius: 18px;
    background: var(--color-bg-2);
    color: var(--muted);
    overflow: hidden;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    min-height: 0;
    user-select: none;
    pointer-events: none;
  }
  img.wash {
    position: absolute;
    inset: 0;
    z-index: -1;
    object-fit: cover;
    filter: blur(16px);
    opacity: 0.64;
  }
  .touch {
    touch-action: pan-y pinch-zoom;
    -webkit-user-drag: none;
    user-select: none;
  }
  .label {
    width: 100%;
    align-items: baseline;
    gap: 5px;
    justify-content: space-between;
    padding-top: 11px;
  }
  .label strong {
    font: 725 clamp(16px, 1.65cqi, 25px)/1.22 var(--font-sans);
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
    text-wrap: pretty;
  }
  .label :global(svg) {
    flex: none;
    align-self: start;
    margin-top: 3px;
  }
  .identity :global(.plate) {
    font-size: 13px;
  }
  .price,
  .spec,
  .links {
    border-top: 1px solid var(--line);
    padding-block: 10px;
    min-height: 44px;
  }
  [role='rowheader'] {
    color: var(--muted);
    font-weight: 550;
    min-width: 0;
  }
  [role='cell'] {
    font-weight: 600;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .price {
    align-items: baseline;
    min-height: 54px;
  }
  .price [role='cell'] {
    display: flex;
    flex-wrap: wrap;
    gap: 5px 12px;
    align-items: baseline;
  }
  .price strong {
    font: 660 clamp(18px, 2.1cqi, 32px)/1.15 var(--font-numeric);
    letter-spacing: -0.015em;
    white-space: nowrap;
  }
  .price small {
    color: var(--brand-text);
    font-size: 13px;
    display: inline-flex;
    flex-wrap: wrap;
    gap: 3px 7px;
  }
  .price s {
    color: var(--muted);
    white-space: nowrap;
  }
  .links [role='cell'] {
    display: flex;
    gap: 0 15px;
    align-items: center;
    flex-wrap: wrap;
  }
  .links [role='cell']:nth-child(2) {
    grid-column: 2;
  }
  .links a {
    border-radius: 6px;
  }
  .links .external {
    color: var(--muted);
    font-weight: 540;
  }
  .refresh {
    padding-inline: 15px;
    background: var(--color-bg-1);
  }
  .absence,
  .insufficient {
    padding: 26px 0 40px;
    color: var(--muted);
    display: grid;
    justify-items: start;
    gap: 8px;
  }
  .comparison.solo {
    max-width: 690px;
  }
  @media (hover: hover) and (pointer: fine) {
    button:hover,
    .manage:hover {
      background: var(--color-bg-2);
    }
    .record:hover .label,
    .links a:hover,
    .absence a:hover {
      color: var(--brand-text);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .record img {
      translate: var(--offset) 0;
      transition:
        translate 0.18s ease,
        filter 0.18s;
      animation: arrive 0.2s ease-out;
    }
    .record .dragging img {
      transition: none;
    }
    .record:global([data-crm-press]) img:not(.wash) {
      filter: brightness(0.85);
    }
    .label,
    a,
    button {
      transition:
        background-color 0.16s,
        color 0.16s;
    }
    @keyframes arrive {
      from {
        opacity: 0.68;
        translate: 7px 0;
      }
    }
  }
  @container duet (width>=780px) {
    :is(.duo, .solo) .record {
      display: grid;
      grid-template-columns: 52% minmax(0, 1fr);
      align-items: center;
      gap: clamp(12px, 1.3cqi, 23px);
    }
    :is(.duo, .solo) .label {
      align-items: baseline;
      display: block;
      padding: 0;
    }
    :is(.duo, .solo) .label :global(svg) {
      display: inline-block;
      vertical-align: -2px;
      margin: 0 0 0 4px;
    }
    .duo .label strong,
    .solo .label strong {
      font-size: clamp(17px, 1.5cqi, 24px);
    }
    .duo .photo,
    .solo .photo {
      aspect-ratio: 1.55;
      border-radius: 16px;
    }
    .duo .identity,
    .solo .identity {
      justify-content: center;
    }
    .duo .record,
    .solo .record {
      margin: 0;
    }
    .duo .identification,
    .solo .identification {
      gap: 12px;
    }
  }
  @container duet (width>=780px) {
    .comparison:not(.duo, .solo) .label strong {
      font-size: clamp(16px, 1.28cqi, 20px);
    }
    .comparison:not(.duo, .solo) .price strong.long {
      font-size: clamp(16px, 1.62cqi, 23px);
    }
  }
  @container duet (width<780px) {
    header {
      margin-bottom: 9px;
    }
    .comparison,
    .select {
      --gap: clamp(10px, 3.8cqi, 20px);
    }
    [role='row'] {
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
      row-gap: 2px;
    }
    .summary,
    [role='rowheader'] {
      grid-column: 1/-1;
    }
    .summary {
      grid-row: 2;
      flex-direction: row;
      align-items: center;
      gap: 7px;
      min-height: 42px;
    }
    .summary .swap {
      margin: 0 0 5px auto;
    }
    .summary b {
      font-size: 16px;
    }
    .links [role='cell']:nth-child(2) {
      grid-column: auto;
    }
    .identities {
      padding-bottom: 0;
    }
    .identity {
      gap: 7px;
      margin-bottom: 8px;
    }
    .record {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .identification {
      flex: 1;
    }
    .label {
      margin-bottom: auto;
    }
    .photo {
      border-radius: 14px;
      aspect-ratio: 1.5;
      max-height: 180px;
    }
    .label {
      padding-top: 8px;
    }
    .label strong {
      font-size: clamp(15px, 4.6cqi, 20px);
    }
    .label :global(svg) {
      width: 16px;
      height: 16px;
      margin-top: 1px;
    }
    .price,
    .spec {
      padding-block: 8px;
    }
    [role='rowheader'] {
      font-size: 12px;
      line-height: 1.4;
    }
    .price strong {
      font-size: clamp(19px, 6cqi, 24px);
    }
    .price strong.long {
      font-size: clamp(16px, 5.25cqi, 23px);
    }
    .links {
      padding-block: 3px;
    }
    .links a {
      font-size: 13px;
    }
    .links [role='cell'] {
      gap: 0 12px;
    }
    .price small {
      font-size: 12px;
    }
    .solo .summary {
      display: none;
    }
  }
  @container duet (width<335px) {
    .select > div {
      font-size: 12px;
    }
    .select > div button {
      outline-offset: -3px;
    }
    .select .swap {
      padding: 0 5px;
    }
    .label {
      gap: 3px;
    }
    .label strong {
      font-size: 14px;
    }
    .identity :global(.plate) {
      font-size: 12px;
    }
    .summary {
      font-size: 13px;
    }
    .spec {
      padding-block: 6px;
    }
    .price strong.long {
      font-size: clamp(14px, 5.6cqi, 18px);
    }
  }
  @media (max-height: 690px) and (min-width: 840px) {
    .photo {
      max-height: 140px;
    }
    .price,
    .spec {
      padding-block: 6px;
      min-height: 36px;
    }
    .identities {
      padding-bottom: 10px;
    }
    .identity {
      gap: 5px;
    }
    .label {
      padding-top: 7px;
    }
    .label strong {
      font-size: 17px;
    }
  }
</style>
