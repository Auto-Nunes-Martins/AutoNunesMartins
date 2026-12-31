<script lang="ts">
  import SelectionRail from './SelectionRail.svelte';
  import { Activity, ArrowDown, ArrowUpRight, ChevronRight } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { activityHref } from '$lib/activity/activityNavigation';
  import { activityStyle, activityContextText } from '$lib/activity/activityPresentation';
  import type { RecentActivityRow } from '$lib/server/dashboard';
  import { formatLisbonDateTime } from '$lib/utils/format';

  import type { LayoutId } from './layouts';
  let { items, view='original',photos }: { items: RecentActivityRow[]; view?: LayoutId; photos?:ReadonlyMap<string,string> } = $props();

  const filters = [
    { label: 'Tudo', matches: () => true },
    { label: 'Viaturas', matches: (event: RecentActivityRow) => event.entityType === 'vehicle' },
    {
      label: 'Negócio',
      matches: (event: RecentActivityRow) =>
        ['sale', 'customer', 'contact', 'expense'].includes(event.entityType),
    },
    { label: 'Tarefas', matches: (event: RecentActivityRow) => event.entityType === 'task' },
  ];
  const weekly = $derived(view==='agenda');
  const instruments = $derived(view==='cockpit');
  const frequency = $derived( view==='pulso' ? filters.map(filter => items.filter(filter.matches).length) : [] );
  const dayFormat = new Intl.DateTimeFormat('pt-PT',{day:'numeric', month:'long',year:'numeric',timeZone:'Europe/Lisbon'});
  function dayOf(created:string){
    const stamp=Date.parse(created);
    return Number.isFinite(stamp) ? dayFormat.format(stamp) : '';
  }
  let selected = $state(0);
  let entries = $derived(items.filter(filters[selected]!.matches));
  const id = $props.id();

  let viewport: HTMLDivElement;
  let height = $state(0);
  let content = $state(0);
  let offset = $state(0);
  const canScroll = $derived(entries.length > 0 && content > height + 4);
  const atEnd = $derived(canScroll && content <= height + offset + 4);
  function advance() {
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    // The trigger can be on screen while the events are still below the fold.
    viewport.scrollIntoView({ block: 'nearest', behavior });
    // Start the next page with the first event that wasn't completely visible.
    const firstHidden = Array.from(viewport.querySelectorAll('li')).find(
      (item) =>
        item.offsetTop > offset + 14 && item.offsetTop + item.offsetHeight > offset + height - 12,
    );
    viewport.scrollTo({
      top: atEnd ? 0 : Math.max(offset + 1, (firstHidden?.offsetTop ?? content) - 8),
      behavior,
    });
  }
  let now = $state(Date.now());

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 30000);
    return () => clearInterval(timer);
  });

  function select(index: number) {
    selected = index;
    viewport.scrollTop = 0;
    offset = 0;
  }
  function relative(date: string, now: number) {
    const minutes = Math.floor((now - Date.parse(date)) / 60000);
    if (minutes < 1) return 'Agora';
    if (minutes < 60) return 'Há ' + minutes + ' min';
    if (minutes < 1440) return 'Há ' + Math.floor(minutes / 60) + ' h';
    return formatLisbonDateTime(date)?.split(',')[0] ?? '—';
  }
</script>

<section class="journal" data-design={view} class:quiet={!items.length} aria-label="Atividade recente">
  <header>
    <h2>Atividade recente</h2>
    <a href={crmPath('/atividade')}>Histórico <ArrowUpRight size={15} aria-hidden="true" /></a>
  </header>

  {#if items.length}
    <div class="filters" class:frequencies={view==='pulso'} role="group" aria-label="Filtrar atividade recente">
      {#if view!=='pulso'}<SelectionRail value={selected} />{/if}
      {#each filters as filter, index}
        <button
          type="button"
          aria-controls={id}
          aria-pressed={selected === index}
          onclick={() => select(index)}>{filter.label}
            {#if view==='pulso'}
              <strong class="quantity">{frequency[index]}</strong>
              <i class="level" aria-hidden="true" style:--fraction={(frequency[index]??0)/items.length}></i>
            {/if}
          </button
        >
      {/each}
      <span class="count" role="status">
        {#if canScroll}
          <button
            type="button"
            class:atEnd
            aria-controls={id}
            aria-label={atEnd ? 'Voltar ao início da atividade' : 'Mais eventos da atividade'}
            title={atEnd ? 'Voltar ao início' : 'Mostrar mais eventos'}
            onclick={advance}
          >
            {entries.length} <span class="unit">eventos</span>
            <ArrowDown size={14} aria-hidden="true" />
          </button>
        {:else}
          {entries.length} <span class="unit">{entries.length === 1 ? 'evento' : 'eventos'}</span>
        {/if}
      </span>
    </div>
  {/if}

  <div class="read-progress" aria-hidden="true">
    <i style:--progress={canScroll ? Math.min(1, (offset + height) / content) : 0}></i>
  </div>
  <div class="pane" class:above={offset > 4} class:below={canScroll && !atEnd}>
    <!-- Keep the overflow area scrollable by keyboard even when no entries have links. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="scroll"
      {id}
      role="group"
      aria-label="Eventos recentes"
      tabindex={canScroll ? 0 : -1}
      bind:this={viewport}
      bind:clientHeight={height}
      onscroll={() => (offset = viewport.scrollTop)}
    >
      {#key selected}
        {#if entries.length}
          <ol bind:clientHeight={content}>
            {#each entries as item, index (item.id)}
              {@const style = activityStyle(item.type, item.semanticAction)}
              {@const Icon = style.icon}
              {@const href = activityHref(item)}
              {@const context = activityContextText(item)}
              {@const exact = formatLisbonDateTime(item.createdAt)}
              {@const day=weekly?dayOf(item.createdAt):''}
              {@const shot=view==='galeria' && item.entityType==='vehicle' && photos?.get(item.entityId)}
              <li style:--order={Math.min(index, 4)}>
                {#if day && (!index || dayOf(entries[index-1]!.createdAt)!==day)}
                  <h3>{day}</h3>
                {/if}
                {#snippet body()}
                  <span class="mark">
                    <Icon size={view==='galeria'?21:17} strokeWidth={1.6} aria-hidden="true" />
                    {#if shot}
                      <img src={shot} alt="" loading="lazy" decoding="async" onerror={(e)=>e.currentTarget.setAttribute('hidden','')}/>
                    {/if}
                  </span>
                  <div class="detail">
                    <strong>{item.message}</strong>
                    {#if context}<p>{context}</p>{/if}
                    <small>{item.actor?.name || 'Sistema'}</small>
                  </div>
                  <time
                    datetime={item.createdAt}
                    title={exact ?? undefined}
                    aria-label={exact ?? undefined}>{(instruments || weekly) && exact ? exact.slice(-5) : relative(item.createdAt, now)}{#if instruments && exact}<span class="stamp">{exact.slice(0,5)}</span>{/if}</time
                  >
                {/snippet}
                {#if href}<a class="entry" {href}
                    >{@render body()}<ChevronRight size={15} aria-hidden="true" /></a
                  >
                {:else}<div class="entry">{@render body()}</div>{/if}
              </li>
            {/each}
          </ol>
        {:else}
          <div class="empty">
            <Activity size={24} aria-hidden="true" />
            {#if items.length}
              Sem atividade recente nesta categoria
              <button
                type="button"
                onclick={() => {
                  select(0);
                  viewport.focus();
                }}>Mostrar tudo</button
              >
            {:else}Sem atividade recente{/if}
          </div>
        {/if}
      {/key}
    </div>
  </div>
</section>

<style>
  .journal {
    container: journal / inline-size;
    min-width: 0;
    min-height: var(--journal-height, 440px);
    max-height: 470px;
    display: flex;
    flex-direction: column;
  }
  @container journal (width < 315px) {
    .count .unit {
      display: none;
    }
    .count button {
      gap: 1px;
    }
  }
  .journal.quiet {
    min-height: 174px;
  }
  header,
  header a,
  small,
  .entry,
  .empty {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  header {
    justify-content: space-between;
    min-height: 40px;
  }
  h2 {
    font: 650 var(--dash-title, 18px)/1.3 var(--font-sans);
    letter-spacing: -0.025em;
  }
  .count {
    margin-left: auto;
    color: var(--color-text-muted);
    white-space: nowrap;
    font: 400 12px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
  }
  header a,
  button {
    color: var(--color-text-muted);
    font: 500 13px/1.35 var(--font-sans);
    min-height: 40px;
    box-shadow: none;
  }
  header a,
  .empty button {
    padding-block: 8px;
    gap: 5px;
  }
  .filters {
    position: relative;
    display: flex;
    align-items: center;
    gap: clamp(16px, 3cqi, 26px);
    border-bottom: 1px solid var(--color-border);
  }
  .count button {
    display: flex;
    align-items: center;
    font: inherit;
    gap: 4px;
  }
  .count .atEnd :global(svg) {
    rotate: 180deg;
  }
  .filters > button {
    position: relative;
    height: 41px;
  }
  button[aria-pressed='true'] {
    color: var(--color-text);
  }
  .read-progress {
    position: relative;
  }
  .read-progress i {
    position: absolute;
    inset: auto 0 0;
    height: 1px;
    background: var(--color-text-faint);
    transform-origin: left;
    transform: scaleX(var(--progress));
  }
  .pane {
    flex: 1;
    position: relative;
  }
  .pane.above {
    --fade-start: 14px;
  }
  .pane.below {
    --fade-end: 20px;
  }
  .scroll {
    position: absolute;
    inset: 0;
    scroll-snap-type: y proximity;
    scroll-margin-block: 80px 26px;
    overflow-y: auto;
    scroll-padding-block: 14px 20px;
    scrollbar-gutter: stable;
    mask-image: linear-gradient(
      transparent,
      black var(--fade-start, 0px),
      black calc(100% - var(--fade-end, 0px)),
      transparent
    );
  }
  ol {
    margin: 0;
    list-style: none;
    padding: 8px 0;
  }
  li {
    position: relative;
    scroll-snap-align: start;
  }
  li:last-child {
    scroll-snap-align: end;
  }
  li:not(:last-child)::after {
    content: '';
    pointer-events: none;
    position: absolute;
    inset: 40px auto auto 15px;
    width: 1px;
    height: calc(100% - 33px);
    background: var(--color-border);
  }
  .entry {
    border-radius: var(--radius-btn);
    padding: 11px 6px 11px 0;
    min-height: 66px;
    gap: 12px;
  }
  div.entry {
    padding-right: 31px;
  }
  .mark {
    display: grid;
    place-items: center;
    width: 31px;
    height: 31px;
    background: var(--color-bg-2);
    border-radius: var(--radius-btn);
    margin-top: 1px;
    flex-shrink: 0;
    align-self: start;
    color: var(--color-text-muted);
  }
  li:first-child .mark {
    color: var(--color-text);
    background: var(--color-bg-3);
    box-shadow: inset 0 0 0 1px var(--color-border-strong);
  }
  .detail {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  strong {
    display: block;
    font: 550 clamp(13px, 2.4cqi, 15px)/1.45 var(--font-sans);
    letter-spacing: -0.012em;
  }
  small,
  p {
    margin: 2px 0 0;
    font: 400 12px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  time {
    align-self: flex-start;
    font: 400 12px/1.5 var(--font-sans);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }
  .entry > :global(svg) {
    color: var(--color-text-faint);
    flex-shrink: 0;
    align-self: flex-start;
    margin-top: 1px;
  }
  @container journal (width < 380px) {
    .entry {
      gap: 8px;
    }
    .entry > :global(svg) {
      display: none;
    }
    div.entry {
      padding-right: 6px;
    }
  }
  .empty {
    color: var(--color-text-muted);
    min-height: 100%;
    justify-content: center;
    font-size: 13px;
    text-align: center;
    padding: 20px;
    flex-direction: column;
  }
  .empty button {
    color: var(--color-text);
  }
  .scroll:focus-visible,
  .entry:focus-visible {
    outline-offset: -3px;
  }
  a:is(:hover, :focus-visible),
  button:not([aria-pressed='true']):hover {
    color: var(--color-text);
  }
  a.entry:is(:hover, :focus-visible) {
    background-color: color-mix(in srgb, var(--color-interaction-hover) 55%, transparent);
  }
  a.entry:is(:hover, :focus-visible) .mark {
    color: var(--color-text);
    background: var(--color-bg-3);
  }
  a.entry:is(:hover, :focus-visible) > :global(svg) {
    color: var(--color-text);
    translate: 2px 0;
  }
  a.entry:active {
    background: var(--color-interaction-active);
  }
  @container journal (max-width: 326px) {
    .filters button {
      font-size: 12px;
    }
    .filters {
      gap: 8px;
    }
  }
  @container journal (max-width: 294px) {
    h2 {
      font-size: 18px;
    }
    header a {
      font-size: 12px;
    }
    .filters {
      flex-wrap: wrap;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .read-progress i {
      transition: transform 270ms var(--ease-brand);
    }
    .count :global(svg) {
      transition:
        rotate 260ms var(--ease-brand),
        translate 180ms var(--ease-brand);
    }
    .count button:hover :global(svg) {
      translate: 0 2px;
    }
    .count button.atEnd:hover :global(svg) {
      translate: 0 -2px;
    }

    a,
    button,
    .mark,
    .entry > :global(svg) {
      transition:
        background-color 260ms,
        color 240ms,
        translate 180ms var(--ease-brand);
    }
    li {
      animation: reveal 420ms var(--ease-brand) calc(var(--order) * 22ms) backwards;
    }
    @keyframes reveal {
      from {
        opacity: 0.25;
        transform: translateY(9px);
      }
    }
  }

  /* The days in a diary are read in sequence. The console uses a tighter
     fixed-width time column, so the message always starts in the same place. */
  [data-design='agenda'] li::after, [data-design='cockpit'] li::after,
  [data-design='galeria'] li::after {display:none;}
  h3{display:flex;align-items:center;gap:14px;font:italic 480 20px/1.2 var(--editorial);margin:18px 0 6px;}
  h3::after{content:'';flex:1;height:1px;background:var(--color-border-strong);}
  [data-design='agenda'] ol {padding-inline-end:6px;}
  [data-design='agenda'] .entry {border-bottom:1px dotted var(--color-border-strong);padding-block:15px;border-radius:0;}
  [data-design='agenda'] .entry time,[data-design='cockpit'] time{order:-1;min-width:42px;padding-top:1px;}
  [data-design='agenda'] .entry time {font:500 17px/1.3 var(--editorial);font-variant-numeric:lining-nums;color:var(--color-text);}
  [data-design='agenda'] .entry .mark {display:none;}
  [data-design='agenda'] strong {font-weight:550;font-size:14px;}
  [data-design='cockpit'] .entry{border-bottom:1px solid var(--color-border);padding:10px 4px;gap:10px;min-height:59px;}
  [data-design='cockpit'] .entry .mark {width:23px;background:transparent;box-shadow:none;height:20px;align-self:start;}
  [data-design='cockpit'] li:first-child .mark,[data-design='cockpit'] a.entry:hover .mark{color:var(--color-red-soft);}
  [data-design='cockpit'] .entry time {font:500 12px/1.45 ui-monospace,Consolas,monospace;color:var(--color-text);}
  .stamp{display:block;color:var(--color-text-muted);font-size:11px;margin-top:3px;}
  @container journal (width>=475px) {
    [data-design='galeria'] ol{grid-template-columns:repeat(2,minmax(0,1fr));}
  }
  [data-design='galeria'] ol {display:grid;gap:10px;padding-block:12px;}
  [data-design='galeria'] li {background:var(--color-bg-1);border-radius:var(--radius-btn);}
  [data-design='galeria'] .entry{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:auto 1fr;gap:6px 12px;align-items:start;padding:14px;min-height:106px;height:100%;}
  [data-design='galeria'] .entry .mark{position:relative;grid-row:1/3;align-self:stretch;width:50px;height:auto;min-height:58px;overflow:hidden;background:linear-gradient(150deg,var(--color-bg-3),var(--color-bg-2));box-shadow:none;}
  .mark img {position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}
  [data-design='galeria'] .entry .detail{grid-area:2/2/3/-1;}
  [data-design='galeria'] .entry small{margin-top:5px;}
  [data-design='galeria'] .entry time{font-weight:530;font-size:11px;}
  [data-design='galeria'] a.entry:hover time{color:var(--color-text);}
  [data-design='panorama'] li .mark{border-radius:50%;background:none;box-shadow:0 0 0 1px var(--color-border-strong);}
  [data-design='panorama'] li:first-child .mark{color:var(--color-text);background:var(--color-bg-3);}
  [data-design='panorama'] .entry{padding-left:2px;gap:14px;min-height:78px;}
  [data-design='panorama'] li::after{left:17px;top:44px;}
  [data-design='panorama'] a.entry:is(:hover,:focus-visible) .mark {box-shadow:0 0 0 1px var(--color-red-soft);}
  [data-design='panorama'] time{font:600 14px/1.35 'Barlow Condensed',var(--font-sans);text-transform:uppercase;letter-spacing:.045em;}
  [data-design='pulso'] .filters.frequencies{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:0;gap:6px;margin-block:8px 0;}
  .filters.frequencies > button {height:auto;min-height:63px;position:relative;display:grid;justify-items:start;gap:3px;white-space:nowrap;background:var(--color-bg-2);border-radius:5px;padding:8px clamp(4px,2cqi,14px) 9px;overflow:hidden;font-size:clamp(11px,3cqi,13px);}
  .frequencies > button:is(:hover,[aria-pressed='true']){background:var(--color-bg-3);}
  .quantity{font:590 20px/1.3 var(--font-sans);font-variant-numeric:tabular-nums;}
  .level{position:absolute;bottom:0;left:0;height:2px;width:100%;transform-origin:left;scale:var(--fraction) 1;background:currentColor;}
  [aria-pressed='true'] .level{background:var(--color-red-soft);}
  .frequencies .count {grid-column:1/-1;min-height:32px;display:flex;align-items:center;}
  .frequencies .count button{min-height:32px;}
  [data-design='pulso'] .mark{border-radius:50%;}
  @media(prefers-reduced-motion:no-preference) {
    .mark img,.level{transition:scale .45s var(--ease-brand);}
    .entry:hover img{scale:1.04;}
    .entry .mark{transition:background-color .24s,color .24s,box-shadow .3s var(--ease-brand);}
  }
</style>
