<script lang="ts">
  import { ArrowRight, RotateCcw } from 'lucide-svelte';
  import { sessionFetch } from '$lib/auth/session';
  import { crmPath } from '$lib/paths';
  import { upcomingWeek, type DueEntry } from './week';
  import { onMount } from 'svelte';
  let { today, date = $bindable(0) }: { today: number; date?: number } = $props();
  let week = $state(upcomingWeek(new Date()));
  let upcoming = $state<DueEntry[]>([]);
  let fetching = $state(true);
  let unavailable = $state(false);
  let days: HTMLDivElement;
  const next = $derived(
    week.findIndex((entry, index) => index > 0 && upcoming.some((item) => item.day === entry.day)),
  );
  const nextItems = $derived(next > 0 ? upcoming.filter((a) => a.day === week[next]?.day) : []);
  const items = $derived(upcoming.filter((entry) => entry.day === week[date]?.day));
  let controller: AbortController | undefined;
  const id = $props.id();
  let height = $state<number>();
  let backwards = $state(false);
  async function refresh() {
    controller?.abort();
    const abort = new AbortController();
    controller = abort;
    fetching = true;
    try {
      const response = await sessionFetch(crmPath('/dashboard/agenda'), {
        signal: abort.signal,
        cache: 'no-store',
      });
      const data = response.ok ? await response.json() : null;
      if (!Array.isArray(data?.upcoming)) throw new Error('agenda');
      if (abort.signal.aborted) return;
      upcoming = data.upcoming;
      unavailable = false;
    } catch {
      if (!abort.signal.aborted) unavailable = true;
    } finally {
      if (!abort.signal.aborted) fetching = false;
    }
  }
  onMount(() => {
    let checked = Date.now();
    function sync() {
      if (document.hidden) return;
      const next = upcomingWeek(new Date());
      if (next[0]?.day !== week[0]?.day) {
        week = next;
        date = 0;
        void refresh();
      } else if (Date.now() - checked >= 60000) void refresh();
      checked = Date.now();
    }
    void refresh();
    document.addEventListener('visibilitychange', sync);
    const timer = setInterval(sync, 120000);
    return () => {
      controller?.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  });
  function choose(i: number) {
    backwards = i < date;
    date = i;
  }
  function jump(i: number) {
    choose(i);
    days.querySelectorAll('button')[i]?.focus({ preventScroll: true });
  }
  function navigate(e: KeyboardEvent, i: number) {
    const move = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!move) return;
    e.preventDefault();
    jump((i + move + 7) % 7);
  }
</script>

<section class="week" aria-label="Agenda dos próximos sete dias">
  <div class="days" bind:this={days} role="group" aria-label="Escolher o dia" style:--day={date}>
    {#each week as cell, i (cell.day)}
      {@const count = i === 0 ? today : upcoming.filter((a) => a.day === cell.day).length}
      <button
        type="button"
        aria-pressed={i === date}
        aria-controls={i ? id : 'dia'}
        onclick={() => choose(i)}
        aria-label={cell.label +
          (i === 0
            ? ', hoje'
            : unavailable || fetching
              ? ''
              : ', ' + count + (count === 1 ? ' prazo' : ' prazos'))}
        onkeydown={(e) => navigate(e, i)}
      >
        <span>{cell.text}</span><b>{cell.number}</b>
        <span class="dots" aria-hidden="true"
          >{#each Array(Math.min(3, count)) as _}<i></i>{/each}</span
        >
      </button>
    {/each}
  </div>
  <div
    class="page"
    class:backwards
    {id}
    style:height={height === undefined ? undefined : height + 'px'}
    aria-live="polite"
  >
    <div bind:offsetHeight={height}>
      {#if date === 0 && today < 2 && !unavailable && next > 0 && nextItems[0]}
        <button class="next" type="button" aria-controls={id} onclick={() => jump(next)}>
          <span>
            <small>Próximo prazo · {week[next]?.label}</small>
            <b>{nextItems[0].time ? nextItems[0].time + ' · ' : ''}{nextItems[0].title}</b>
          </span>
          {#if nextItems.length > 1}<small>+{nextItems.length - 1}</small>{/if}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      {:else if date > 0}
        {#key date}
          <div class="sheet">
            <div class="heading">
              <b>{week[date]?.label}</b>
              <button
                type="button"
                class="return"
                onclick={() => jump(0)}
                aria-label="Voltar a hoje">Hoje</button
              >
              <button
                type="button"
                aria-label="Atualizar prazos"
                disabled={fetching}
                onclick={refresh}><RotateCcw size={17} aria-hidden="true" /></button
              >
            </div>
            {#if unavailable && !fetching}<p>Não foi possível consultar os prazos.</p>
            {:else if fetching && !items.length}<p>A consultar os prazos…</p>
            {:else if !items.length}<p>Sem tarefas com prazo neste dia.</p>
            {:else}
              <ul>
                {#each items as item (item.id)}
                  <li>
                    <a href={crmPath('/tarefas/' + encodeURIComponent(item.id) + '/editar')}
                      ><span class="slot"
                        >{#if item.time}<time datetime={item.day + 'T' + item.time}
                            >{item.time}</time
                          >{:else}Sem hora{/if}</span
                      ><span class="assignment"
                        >{item.title}<small>{item.shared ? 'Geral' : 'A meu cargo'}</small></span
                      ><ArrowRight size={16} aria-hidden="true" /></a
                    >
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/key}
      {/if}
    </div>
  </div>
</section>

<style>
  .next {
    display: flex;
    align-items: center;
    text-align: left;
    gap: 12px;
    padding: 20px 10px 20px 0;
    width: 100%;
    border-bottom: 1px solid var(--dash-line);
  }
  .next span {
    flex: auto;
    display: grid;
    min-width: 0;
    gap: 7px;
  }
  .next b {
    font: 560 clamp(15px, 3.8cqi, 21px)/1.3 var(--font-sans);
    letter-spacing: -0.02em;
    color: var(--color-text);
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow: hidden;
  }
  .next :global(svg) {
    flex: none;
    color: var(--color-text-muted);
  }
  .next:hover :global(svg) {
    color: var(--color-red-soft);
  }
  .week {
    min-width: 0;
    container: week / inline-size;
  }
  .days {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    position: relative;
    isolation: isolate;
    border-bottom: 1px solid var(--dash-line);
    padding: 0 0 10px;
  }
  .days::before {
    content: '';
    position: absolute;
    inset: 0 auto 10px 0;
    width: calc(100% / 7);
    translate: calc(var(--day) * 100%) 0;
    z-index: -1;
    background: linear-gradient(
      to top,
      color-mix(in srgb, var(--color-red-soft) 12%, transparent),
      transparent
    );
    border-bottom: 2px solid var(--color-red-soft);
  }
  button {
    background: none;
    box-shadow: none;
    border: 0;
    color: inherit;
    min-width: 0;
  }
  .days button {
    display: grid;
    justify-items: center;
    gap: 6px;
    padding: clamp(12px, 2.1cqi, 20px) 0;
    position: relative;
  }
  .days .dots i {
    background: var(--color-text-muted);
  }
  .days button[aria-pressed='true'] span {
    opacity: 1;
    color: var(--color-red-soft);
  }
  .days span {
    font: 620 11px/1.2 var(--font-sans);
    letter-spacing: 0.07em;
    text-transform: uppercase;
    opacity: 0.76;
  }
  .days b {
    letter-spacing: -0.05em;
    font: 600 clamp(21px, 5.4cqi, 41px)/1.08 var(--font-sans);
    font-variant-numeric: lining-nums tabular-nums;
  }
  .days .dots {
    height: 4px;
    display: flex;
    gap: 3px;
    opacity: 1;
  }
  .dots i {
    height: 4px;
    width: 4px;
    background: var(--color-red-soft);
    border-radius: 50%;
  }
  button[aria-pressed='true'] {
    color: var(--color-text);
  }
  .days button[aria-pressed='true'] i {
    background: var(--color-red-soft);
  }
  button:focus-visible {
    outline: 2px solid var(--color-red-soft);
    outline-offset: -2px;
  }
  .page {
    overflow: clip;
    --x: 10px;
  }
  .page.backwards {
    --x: -10px;
  }
  .sheet {
    padding: 10px 0 14px;
    border-bottom: 1px solid var(--dash-line);
  }
  .heading,
  li a {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .heading {
    justify-content: space-between;
  }
  .heading b {
    flex: 1;
    min-width: 0;
    font: 695 clamp(15px, 3cqi, 20px)/1.3 var(--font-sans);
    text-wrap: balance;
  }
  .heading {
    gap: 6px;
  }
  .heading button.return {
    min-width: 62px;
    font: 680 13px/1 var(--font-sans);
    color: var(--brand-text);
    border-radius: 24px;
  }
  .heading b::first-letter {
    text-transform: uppercase;
  }
  .heading button {
    display: grid;
    place-items: center;
    width: 42px;
    height: 40px;
  }
  .heading button:disabled :global(svg) {
    opacity: 0.5;
  }
  p {
    color: var(--color-text-muted);
    font: 470 14px/1.45 var(--font-sans);
  }
  ul {
    max-height: 234px;
    overflow: auto;
    scrollbar-width: thin;
    padding: 0;
    list-style: none;
  }
  li a {
    min-height: 44px;
    font: 540 14px/1.4 var(--font-sans);
    color: var(--color-text);
    border-top: 1px dashed var(--dash-line);
    padding: 7px;
  }
  li span {
    overflow-wrap: anywhere;
    flex: 1;
  }
  small {
    font-size: 12px;
    color: var(--color-text-muted);
  }
  li a:focus-visible {
    outline-offset: -2px;
  }
  @media (hover: hover) {
    button[aria-pressed='false']:hover,
    li a:hover,
    .heading button:hover {
      background: var(--color-interaction-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .days::before {
      transition: translate 0.46s var(--ease-brand);
    }
    button,
    li a {
      transition:
        background-color 0.28s,
        color 0.3s;
    }
    .dots i,
    .days b {
      transition:
        translate 0.36s var(--ease-brand),
        background-color 0.26s;
    }
    .days button[aria-pressed='false']:hover b {
      translate: 0 -2px;
    }
    .next :global(svg) {
      transition:
        translate 0.36s var(--ease-brand),
        color 0.3s;
    }
    .next:hover :global(svg) {
      translate: 2px -2px;
    }
    .sheet,
    .next {
      animation: turn 0.38s var(--ease-brand) both;
    }
    .page {
      transition: height 0.4s var(--ease-brand);
    }
    @keyframes turn {
      from {
        opacity: 0;
        translate: var(--x) 3px;
      }
    }
  }
  @container week (width<355px) {
    .days span {
      font-size: 10px;
    }
    .days button {
      gap: 4px;
    }
  }
  .sheet li a {
    display: grid;
    grid-template-columns: 66px minmax(0, 1fr) 18px;
    gap: 7px;
    min-height: 56px;
    padding: 8px 4px;
    border-top: 1px solid var(--dash-line);
  }
  .sheet li a .slot {
    font-size: 12px;
    line-height: 1.35;
    color: var(--color-text-muted);
    font-weight: 550;
  }
  .sheet li a time {
    font: 650 17px/1.3 var(--font-numeric);
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
  }
  .sheet li a .assignment {
    display: grid;
    gap: 4px;
    line-height: 1.4;
    font-weight: 625;
    overflow-wrap: anywhere;
    white-space: normal;
  }
  .assignment small {
    font-weight: 550;
    color: var(--color-text-muted);
    margin: 0;
    justify-self: start;
  }
  .heading button {
    min-width: 44px;
    min-height: 44px;
  }
  @container week (width<308px) {
    .days {
      margin-inline: calc((100cqi - 308px) / 2);
    }
  }
</style>
