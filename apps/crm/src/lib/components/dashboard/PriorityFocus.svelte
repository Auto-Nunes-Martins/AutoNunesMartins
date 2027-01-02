<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { crmRoute } from '$lib/paths';
  import { appointmentState, lisbonClock, todayLabel } from '$lib/components/task/lisbonClock';
  import {
    ArrowUpRight,
    ArrowRight,
    CarFront,
    ChevronLeft,
    ChevronRight,
    Clock3,
    MessageCircle,
    UserRound,
  } from 'lucide-svelte';
  import type { OpportunitySummary } from '@anm/types';
  import { useMedia } from '$lib/media/presentation';
  import Portrait from '../common/Portrait.svelte';
  let {
    requests,
    link,
    user,
    personal = false,
    queue = false,
  }: {
    requests: OpportunitySummary[];
    link: (id: string) => string;
    user?: string;
    personal?: boolean;
    queue?: boolean;
  } = $props();
  const { vehicleImage } = useMedia();
  const date = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
  const pages = $derived(requests.length);
  let position = $state(0);
  let region = $state<HTMLElement>();
  let failed = $state<string[]>([]);
  const index = $derived(Math.min(position, pages - 1));
  const selected = $derived(requests[index]);
  afterNavigate(({ from }) => {
    if (!from || !region || crmRoute(from.url.pathname) !== '/oportunidades') return;
    const source = from.url.searchParams.get('id');
    const found = requests.findIndex((row) => row.id === source);
    if (found >= 0) {
      position = found;
      region.scrollLeft = found * region.clientWidth;
    }
  });
  function step(i: number) {
    if (!region || pages < 2) return;
    const next = (i + pages) % pages;
    position = next;
    region.scrollTo({
      left: next * region.clientWidth,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  function follow() {
    if (region?.clientWidth)
      position = Math.max(0, Math.round(region.scrollLeft / region.clientWidth));
  }
  // Keep the full label available on the record. A plate uniquely identifies a stock unit.
  function model(row: OpportunitySummary) {
    const label = row.vehicleLabel?.trim();
    if (!label || !row.stock?.plate || label.length <= 18) return label;
    const words = label.split(/\s+/);
    const length =
      /^(?:Alfa Romeo|Land Rover|Aston Martin|DS Automobiles|Mercedes Benz|Rolls Royce|Great Wall|Range Rover) /i.test(
        label,
      )
        ? 3
        : 2;
    return words.slice(0, length).join(' ');
  }
  function intent(item: OpportunitySummary) {
    if (item.followUp && (item.overdue || item.dueToday || !item.needsReply))
      return item.followUp.title;
    return item.subject || 'Responder ao pedido';
  }
  function timing(item: OpportunitySummary) {
    const due = item.followUp?.dueDate;
    const hour = item.followUp?.dueTime ? ' · ' + item.followUp.dueTime : '';
    if (item.overdue && item.followUp)
      return 'Em atraso' + (due ? ' · ' + date.format(new Date(due)) + hour : '');
    if (item.dueToday)
      return (
        (hour ? todayLabel(appointmentState(item.followUp, $lisbonClock)) : 'Para hoje') + hour
      );
    if (item.needsReply) return 'Por responder';
    if (due) return 'Até ' + date.format(new Date(due)) + hour;
    return item.followUp ? 'Seguimento' : 'Próximo contacto';
  }
</script>

<section
  class="priority"
  class:queue
  aria-label={queue ? 'Pedido em destaque' : 'Próximos contactos'}
>
  <div class="slides" bind:this={region} onscroll={follow}>
    {#each requests as row, i (row.id)}
      {@const art = vehicleImage(row.stock?.photo)}
      {@const shot = art.cutout && !failed.includes(art.cutout) ? art.cutout : art.src}
      {@const photo = shot && !failed.includes(shot) ? shot : null}
      {@const cut = !!photo && art.cutout === photo}
      {@const late = row.overdue && !!row.followUp}
      <a
        class="focus"
        class:queue-item={queue}
        data-record={queue ? row.id : undefined}
        class:cut
        class:no-photo={!photo}
        href={link(row.id)}
        tabindex={index === i ? 0 : -1}
        aria-hidden={i !== index ? true : undefined}
      >
        <div class="picture" class:artwork={cut}>
          {#if photo}
            <img
              src={photo}
              alt=""
              style:object-position={art.focus ?? undefined}
              loading={i ? 'lazy' : 'eager'}
              fetchpriority={i ? 'auto' : 'high'}
              onerror={() => (failed = [...failed, photo])}
            />
          {:else if row.vehicleLabel}
            <CarFront size={86} strokeWidth={1.05} />
          {:else}
            <MessageCircle size={84} strokeWidth={1.05} />
          {/if}
        </div>
        <span class="time" class:late>
          {#if late}<Clock3 size={15} strokeWidth={2.25} />{:else}<span class="signal"></span>{/if}
          {timing(row)}
        </span>
        <div class="customer person">
          <Portrait name={row.buyerName} size={queue ? 40 : 32} priority={!i} />
          <strong>{row.buyerName}</strong>
        </div>
        <h2>{intent(row)}</h2>
        <div class="model">
          {#if row.vehicleLabel}<span title={row.vehicleLabel}>{model(row)}</span>{:else}<span
              >Sem viatura associada</span
            >{/if}
          {#if row.stock?.plate}<span class="plate">{row.stock.plate}</span>{/if}
        </div>
        <div class="foot">
          <span class="proceed"
            >{queue
              ? 'Abrir pedido'
              : row.followUp
                ? 'Ver compromisso'
                : row.needsReply
                  ? 'Preparar resposta'
                  : 'Abrir pedido'}
            {#if queue}<ArrowUpRight size={17} strokeWidth={2.3} />{:else}<ArrowRight
                size={18}
                strokeWidth={2.3}
              />{/if}
          </span>
          {#if !personal}
            <span
              class="owned"
              title={row.owner?.name ? 'A cargo de ' + row.owner.name : 'Sem responsável'}
            >
              <UserRound size={14} />
              {row.owner?.id === user ? 'A meu cargo' : row.owner?.name || 'Sem responsável'}
            </span>
          {/if}
        </div>
      </a>
    {/each}
  </div>
  {#if pages > 1}
    <div class="move">
      <button type="button" aria-label="Contacto anterior" onclick={() => step(index - 1)}
        ><ChevronLeft size={18} /></button
      >
      <span class="counter" aria-hidden="true">{index + 1}<span> / {pages}</span></span>
      <button type="button" aria-label="Contacto seguinte" onclick={() => step(index + 1)}
        ><ChevronRight size={18} /></button
      >
    </div>
    <span class="sr-only" aria-live="polite">{selected?.buyerName}, {index + 1} de {pages}</span>
  {/if}
</section>

<style>
  .priority {
    --paper: var(--night-text);
    --fog: var(--night-muted);
    position: relative;
    isolation: isolate;
    overflow: hidden;
    border-radius: 26px;
    container: priority / inline-size;
    background: var(--night);
    color: var(--paper);
    font: 560 14px/1.35 var(--font-sans);
    letter-spacing: 0;
  }
  .slides {
    width: 100%;
    display: flex;
    align-items: stretch;
    overflow-x: auto;
    overflow-y: hidden;
    scroll-snap-type: x mandatory;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }
  .slides::-webkit-scrollbar {
    display: none;
  }
  .focus {
    --inset: clamp(18px, 4cqi, 34px);
    flex: 0 0 100%;
    min-width: 0;
    position: relative;
    isolation: isolate;
    overflow: hidden;
    scroll-snap-align: start;
    display: grid;
    align-content: stretch;
    align-items: start;
    gap: 0;
    grid-template-areas: 'time' 'task' 'person' 'model' 'foot';
    grid-template-rows: auto auto auto 1fr auto;
    min-height: 270px;
    padding: var(--inset);
    color: inherit;
    background:
      radial-gradient(
        ellipse at 86% 37%,
        color-mix(in srgb, var(--brand-secondary) 44%, var(--night-plate)),
        transparent 65%
      ),
      var(--night);
    text-align: left;
    text-decoration: none;
    overflow-wrap: anywhere;
    scroll-snap-stop: always;
  }
  .focus:focus-visible {
    outline: 3px solid var(--brand-bright);
    outline-offset: -4px;
    border-radius: 26px;
  }
  .picture {
    position: absolute;
    inset: 0 0 0 40%;
    z-index: -1;
    overflow: hidden;
    mask-image: linear-gradient(to right, transparent 1%, #000 46%);
    pointer-events: none;
  }
  .picture img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .focus:not(.cut) .picture::after {
    content: '';
    position: absolute;
    inset: 0;
    background:
      linear-gradient(180deg, var(--night) 0%, transparent 55%, transparent 68%, var(--night) 99%),
      linear-gradient(80deg, var(--night), transparent 58%);
  }
  .picture.artwork {
    inset: 0;
    mask-image: none;
  }
  .artwork::after {
    content: '';
    position: absolute;
    inset: auto -12% 21% 50%;
    height: 10%;
    border-radius: 50%;
    background: #08090b;
    filter: blur(7px);
    opacity: 0.66;
    transform: rotate(-4deg);
    z-index: 0;
  }
  .focus.cut::before {
    content: '';
    position: absolute;
    z-index: -2;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(
      116deg,
      transparent 0% 61%,
      color-mix(in srgb, var(--brand) 91%, var(--night)) 61.2% 63%,
      transparent 63.2% 64.1%,
      color-mix(in srgb, var(--brand) 78%, var(--night)) 64.2% 65%,
      transparent 65.2% 66.3%,
      #ffffff36 66.5%,
      #ffffff07 94%
    );
    mask-image: linear-gradient(180deg, transparent, #000 38%, #000 50%, transparent 82%);
  }
  .artwork img {
    position: absolute;
    z-index: 1;
    right: -21%;
    top: 52%;
    height: auto;
    width: 76%;
    max-width: none;
    transform: translateY(-50%);
    filter: drop-shadow(0 6px 6px #0005);
    transform-origin: 25% 60%;
    object-fit: contain;
  }
  .no-photo .picture {
    display: grid;
    place-items: center;
    left: 64%;
    opacity: 0.6;
    mask-image: none;
  }
  .no-photo .picture::after {
    display: none;
  }
  .no-photo .picture :global(svg) {
    color: var(--fog);
    max-width: 86%;
  }
  .time,
  .customer,
  .foot,
  .proceed,
  .owned {
    display: flex;
    align-items: center;
  }
  .time {
    grid-area: time;
    gap: 7px;
    min-height: 21px;
    font-weight: 650;
    font-size: 13px;
    letter-spacing: 0;
    color: var(--paper);
  }
  .priority:not(.queue) .time {
    padding-right: 105px;
  }
  .time.late {
    color: #ffb88a;
  }
  .time :global(svg),
  .owned :global(svg) {
    flex: none;
  }
  .signal {
    height: 8px;
    width: 8px;
    border-radius: 50%;
    background: var(--brand-bright);
  }
  h2 {
    grid-area: task;
    position: relative;
    font: 740 clamp(22px, 6.2cqi, 36px)/1.14 var(--font-display);
    letter-spacing: 0;
    margin: 13px 0;
    width: 67%;
    text-wrap: balance;
  }
  .customer {
    grid-area: person;
    gap: 8px;
    max-width: 54%;
  }
  .customer strong {
    font: 670 clamp(15px, 4.4cqi, 22px)/1.26 var(--font-display);
    letter-spacing: 0;
  }
  .model {
    grid-area: model;
    display: flex;
    align-items: baseline;
    gap: 3px 8px;
    flex-wrap: wrap;
    width: 49%;
    color: var(--fog);
    font-size: 13px;
    line-height: 1.4;
    margin-top: 8px;
  }
  .plate {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    letter-spacing: 0.025em;
    font-size: 12px;
  }
  .foot {
    grid-area: foot;
    justify-content: space-between;
    align-self: end;
    margin-top: 18px;
    gap: 12px;
  }
  .proceed {
    font-size: 13.5px;
    font-weight: 680;
    background: var(--action);
    color: var(--action-ink);
    padding: 0 16px;
    justify-content: center;
    min-height: 45px;
    border-radius: 99px;
    gap: 11px;
    flex: none;
  }
  .owned {
    color: var(--fog);
    gap: 5px;
    font: 580 12px/1.28 var(--font-sans);
    justify-content: flex-end;
    max-width: 42%;
  }
  .move {
    position: absolute;
    top: calc(clamp(18px, 4cqi, 34px) - 12px);
    right: calc(clamp(18px, 4cqi, 34px) - 12px);
    display: flex;
    align-items: center;
    gap: 0;
    line-height: 1;
  }
  .move button {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    color: var(--paper);
    border-radius: 50%;
    cursor: pointer;
    isolation: isolate;
    position: relative;
  }
  .move button::before {
    content: '';
    position: absolute;
    inset: 6px;
    border-radius: 50%;
    background: #ffffff16;
    z-index: -1;
  }
  .counter {
    font: 600 12px/1 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .counter span {
    color: var(--fog);
  }
  .priority .focus:global([data-crm-press]) .proceed {
    scale: 0.95;
    background: var(--action-pressed);
  }
  .priority .focus:global([data-crm-press]) img {
    scale: 0.974;
  }
  .priority .move button:global([data-crm-press])::before {
    background: #ffffff37;
    scale: 0.84;
  }
  .focus.cut h2 {
    width: 84%;
  }
  h2 {
    letter-spacing: -0.02em;
  }
  .focus.cut .time {
    color: #ffd2af;
  }
  .focus.cut .time:not(.late) {
    color: inherit;
  }
  .focus.cut::before {
    mask-image: linear-gradient(180deg, transparent 0% 16%, #000 39%, #000 56%, transparent 78%);
  }
  .focus.cut::after {
    content: '';
    position: absolute;
    inset: 66% 0 0 0;
    z-index: -2;
    background:
      radial-gradient(ellipse at 86% 20%, #ffffff24, transparent 48%),
      linear-gradient(8deg, var(--night) 17%, transparent 96%);
    mask-image: linear-gradient(175deg, transparent 16%, #000 34%);
  }
  .artwork::after {
    inset: auto -12% 18% 49%;
    height: 13%;
    filter: blur(5px);
    opacity: 0.84;
    transform: rotate(-1deg);
    background: radial-gradient(ellipse, #000 5% 42%, transparent 72%);
  }
  .focus.cut .artwork img {
    top: 56%;
    right: -19%;
    width: 71%;
  }
  .model {
    max-width: 47%;
    width: auto;
    gap: 4px;
    font-size: 14px;
  }
  .model .plate {
    display: block;
    width: 100%;
    font-size: 13px;
    font-weight: 650;
  }
  .focus {
    min-height: 256px;
  }
  .foot {
    margin-top: 13px;
  }
  .queue .focus {
    grid-template-areas: 'time' 'person' 'task' 'model' 'foot';
    grid-template-rows: auto auto auto 1fr auto;
  }
  .queue .customer {
    margin-top: 13px;
    max-width: 66%;
  }
  .queue .customer strong {
    font-size: clamp(23px, 6cqi, 34px);
    letter-spacing: 0;
  }
  .queue .focus h2 {
    width: 51%;
    font: 630 clamp(15px, 3.8cqi, 20px)/1.38 var(--font-sans);
    letter-spacing: 0;
    margin: 12px 0 0;
  }
  .queue .proceed {
    background: var(--paper);
    color: var(--night);
  }
  @media (hover: hover) {
    .focus:hover .proceed {
      background: var(--action-hover);
    }
    .queue .focus:hover .proceed {
      background: var(--action);
      color: var(--action-ink);
    }
    .focus:hover .proceed :global(svg) {
      translate: 3px;
    }
    .move button:hover::before {
      background: #ffffff24;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .picture img,
    .proceed,
    .proceed :global(svg),
    .move button::before {
      transition:
        scale 0.32s var(--ease-brand),
        translate 0.2s ease,
        background 0.17s ease,
        color 0.17s ease;
    }
    .priority .focus:global([data-crm-press]) :is(.proceed, img),
    .priority .move button:global([data-crm-press])::before {
      transition-duration: 70ms;
    }
  }
  @container priority (width < 338px) {
    .focus {
      --inset: 15px;
      min-height: 268px;
    }
    .time {
      font-size: 12px;
      gap: 5px;
      line-height: 1.3;
    }
    .focus.cut h2 {
      width: 83%;
    }
    .queue .focus.cut h2 {
      width: 56%;
    }
    .move {
      right: 1px;
      top: 3px;
    }
    .counter {
      font-size: 11px;
    }
    h2 {
      font-size: 20px;
      width: 60%;
    }
    .focus.cut .artwork img {
      right: -24%;
      width: 76%;
    }
    .model .plate {
      font-size: 12px;
    }
    .customer {
      max-width: 59%;
    }
    .proceed {
      font-size: 12px;
      gap: 7px;
      padding: 0 12px;
    }
    .owned {
      font-size: 11px;
    }
    .owned :global(svg) {
      display: none;
    }
    .model {
      font-size: 12px;
    }
    .foot {
      gap: 7px;
    }
  }
  @container priority (min-width:510px) {
    .focus {
      min-height: 318px;
    }
    h2 {
      margin-block: 24px;
      width: 53%;
    }
    .customer {
      gap: 11px;
    }
    .model {
      font-size: 14px;
    }
    .plate {
      font-size: 13px;
    }
    .focus.cut .artwork img {
      width: min(62%, 520px);
      right: -11%;
      top: 53%;
    }
    .focus.cut h2 {
      width: 65%;
    }
    .foot {
      justify-content: flex-start;
      gap: 20px;
      margin-top: 24px;
    }
    .proceed {
      font-size: 14px;
      min-height: 48px;
      padding-inline: 20px;
    }
    .time {
      font-size: 14px;
    }
  }
  @container priority (min-width:730px) {
    .focus {
      min-height: 360px;
    }
    .focus.cut .artwork img {
      width: min(58%, 660px);
      right: -7%;
    }
    .focus.cut h2 {
      width: 65%;
    }
  }

  @media (max-height: 810px) and (min-width: 880px) {
    .focus {
      min-height: 262px;
      --inset: clamp(18px, 3cqi, 26px);
    }
    h2 {
      margin-block: 12px;
      font-size: clamp(22px, 4.7cqi, 30px);
    }
    .foot {
      margin-top: 14px;
    }
    .model {
      margin-top: 4px;
    }
    .customer strong {
      font-size: clamp(16px, 3.8cqi, 21px);
    }
    .move {
      top: calc(clamp(18px, 3cqi, 26px) - 12px);
      right: calc(clamp(18px, 3cqi, 26px) - 12px);
    }
    .focus.cut .artwork img {
      max-height: 82%;
      object-fit: contain;
      right: -11%;
      top: 55%;
    }
    .focus.cut .artwork::after {
      bottom: 11%;
    }
  }
</style>
