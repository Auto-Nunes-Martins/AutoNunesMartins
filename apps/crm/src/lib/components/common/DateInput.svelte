<script lang="ts">
  import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-svelte';
  import { tick } from 'svelte';
  import DateEntry from './DateEntry.svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';
  type Props = Omit<HTMLInputAttributes, 'type' | 'value'> & { value?: string | null; oncommit?: (iso: string) => void };
  // This Svelte component forwards native input attributes. Only the linter compiles it as a custom element.
  // svelte-ignore custom_element_props_identifier
  let { value = $bindable(''), ...props }: Props = $props();
  let input = $state<HTMLInputElement>(null!);
  let trigger: HTMLButtonElement;
  let panel: HTMLDivElement;
  let grid: HTMLDivElement;
  let turn: Animation | undefined;
  let open = $state(false);
  let hasDraft = $state(false);
  let month = $state(new Date().getMonth());
  let year = $state(new Date().getFullYear());
  let left = $state(0);
  let edge = $state(0);
  let above = $state(false);
  let availableHeight = $state(0);
  let originX = $state(0);
  const months = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  const uid = $props.id();
  function portal(node: HTMLElement) {
    // Keep popovers inside a modal's active subtree so they stay interactive.
    if (node.closest('dialog')) return;
    document.body.appendChild(node);
    return {
      destroy() {
        node.remove();
      },
    };
  }
  const iso = (y: number, m: number, day: number) =>
    `${String(y).padStart(4, '0')}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const today = () => {
    const now = new Date();
    return iso(now.getFullYear(), now.getMonth(), now.getDate());
  };
  const days = $derived(
    Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => i + 1),
  );
  const offset = $derived((new Date(year, month, 1).getDay() + 6) % 7);
  const weeks = $derived(Math.ceil((offset + days.length) / 7));
  const minYear = $derived(props.min ? Number(String(props.min).slice(0, 4)) : 1900);
  const maxYear = $derived(props.max ? Number(String(props.max).slice(0, 4)) : 2100);
  const years = $derived(
    Array.from({ length: Math.max(0, maxYear - minYear + 1) }, (_, i) => minYear + i),
  );
  function allowed(date: string) {
    if (props.min && date < String(props.min)) return false;
    if (props.max && date > String(props.max)) return false;
    if (props.step && props.step !== 'any') {
      const step = Number(props.step);
      const difference =
        (Date.parse(date) - Date.parse(String(props.min || '1970-01-01'))) / 86400000;
      if (step > 0 && Math.abs(difference / step - Math.round(difference / step)) > 0.000001)
        return false;
    }
    return true;
  }
  function close() {
    panel?.hidePopover();
  }
  const motionAllowed = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function choose(date: string, day?: HTMLButtonElement) {
    if (date && !allowed(date)) return;
    input.value = date;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    if (day && motionAllowed()) {
      day.animate([{scale: '.9'}, {scale: '1.09', offset: .46}, {scale: '1'}],
        {duration: 155, easing: 'ease-out'});
      trigger.querySelector('svg')?.animate([{scale: '.9'}, {scale: '1.12', offset: .48}, {scale: '1'}],
        {duration: 240, easing: 'ease-out'});
    }
    close();
    input.focus();
  }
  function moveTo(date: Date) {
    const direction = Math.sign((date.getFullYear() - year) * 12 + date.getMonth() - month);
    if (!direction) return;
    year = date.getFullYear();
    month = date.getMonth();
    turn?.cancel();
    if (motionAllowed()) {
      turn = grid.animate([
        {transform: `translateX(${direction * 12}px)`, opacity: .65},
        {transform: 'none', opacity: 1},
      ], {duration: 215, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards'});
    }
  }
  function shift(amount: number) {
    moveTo(new Date(year, month + amount, 1));
  }
  function positionPanel(chooseSide = true) {
    const rect = input.getBoundingClientRect();
    const button = trigger.getBoundingClientRect();
    const height = panel.scrollHeight + panel.offsetHeight - panel.clientHeight;
    const belowSpace = innerHeight - rect.bottom - 20;
    const aboveSpace = rect.top - 20;
    if (chooseSide) above = height > belowSpace && aboveSpace > belowSpace;
    availableHeight = Math.max(0, above ? aboveSpace : belowSpace);
    left = Math.max(12, Math.min(button.right - panel.offsetWidth, innerWidth - panel.offsetWidth - 12));
    edge = above ? innerHeight - rect.top + 8 : rect.bottom + 8;
    originX = Math.max(0, Math.min(panel.offsetWidth, button.left + button.width / 2 - left));
  }
  async function show() {
    if (props.disabled || props.readonly) return;
    if (open) {
      close();
      return;
    }
    hasDraft = !!input.value;
    const selected = /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value! : today();
    year = Number(selected.slice(0, 4));
    month = Number(selected.slice(5, 7)) - 1;
    await tick();
    panel.showPopover();
    positionPanel();
    requestAnimationFrame(() =>
      (
        panel.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ||
        panel.querySelector<HTMLButtonElement>('.date-day:not(:disabled)')
      )?.focus(),
    );
  }
  $effect(() => {
    if (!open) return;
    void month;
    void year;
    positionPanel(false);
  });
  function navigate(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      if (CSS.supports('selector(select:open)') && panel.querySelector('select:open')) return;
      event.preventDefault();
      event.stopPropagation();
      close();
      input.focus();
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.dataset.day) return;
    const delta = (
      { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>
    )[event.key];
    if (!delta) return;
    event.preventDefault();
    const date = new Date(year, month, Number(target.dataset.day) + delta);
    if (!allowed(iso(date.getFullYear(), date.getMonth(), date.getDate()))) return;
    moveTo(date);
    void tick().then(() =>
      panel.querySelector<HTMLButtonElement>(`[data-day="${date.getDate()}"]`)?.focus(),
    );
  }
  function inputKeydown(event: KeyboardEvent & {currentTarget: EventTarget & HTMLInputElement}) {
    props.onkeydown?.(event);
    if (!event.defaultPrevented && event.altKey && event.key === 'ArrowDown') {
      event.preventDefault();
      void show();
    }
  }
</script>

<svelte:window
  onresize={close}
  onscroll={() => {
    if (open) positionPanel();
  }}
/>
<span class="crm-date-control">
  <DateEntry {...props} bind:input bind:value {allowed} onkeydown={inputKeydown} />
  <button
    bind:this={trigger}
    type="button"
    class="date-trigger"
    aria-label="Escolher data"
    aria-controls={uid}
    aria-expanded={open}
    disabled={!!props.disabled || !!props.readonly}
    onclick={show}><CalendarDays size={17} aria-hidden="true" /></button
  >
</span>
<div
  id={uid}
  bind:this={panel}
  use:portal
  class="crm-date-popover"
  class:above
  popover="auto"
  role="dialog"
  tabindex="-1"
  aria-label="Escolher data"
  style:left={`${left}px`}
  style:top={above ? 'auto' : `${edge}px`}
  style:bottom={above ? `${edge}px` : 'auto'}
  style:max-height={availableHeight ? `${availableHeight}px` : undefined}
  style:--calendar-origin-x={`${originX}px`}
  ontoggle={(event) => (open = event.newState === 'open')}
  onkeydown={navigate}
>
  <div class="date-heading">
    <button
      type="button"
      aria-label="Mês anterior"
      disabled={year <= minYear && month === 0}
      onclick={() => shift(-1)}><ChevronLeft size={17} /></button
    >
    <select aria-label="Mês" value={month} onchange={event => moveTo(new Date(year, Number(event.currentTarget.value), 1))}
      >{#each months as name, index}<option value={index}>{name}</option>{/each}</select
    >
    <select aria-label="Ano" value={year} onchange={event => moveTo(new Date(Number(event.currentTarget.value), month, 1))}
      >{#each years as item}<option value={item}>{item}</option>{/each}</select
    >
    <button
      type="button"
      aria-label="Mês seguinte"
      disabled={year >= maxYear && month === 11}
      onclick={() => shift(1)}><ChevronRight size={17} /></button
    >
  </div>
  <div class="date-week" aria-hidden="true">
    {#each ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as day}<span>{day}</span>{/each}
  </div>
  <div class="date-grid-frame" style:--weeks={weeks}>
  <div class="date-days" bind:this={grid}>
    {#each days as day}
      {@const date = iso(year, month, day)}
      <button
        type="button"
        class="date-day"
        class:today={date === today()}
        data-day={day}
        style:grid-column={day === 1 ? offset + 1 : undefined}
        aria-label={`${day} de ${months[month]} de ${year}`}
        aria-pressed={value === date}
        aria-current={date === today() ? 'date' : undefined}
        disabled={!allowed(date)}
        onclick={event => choose(date, event.currentTarget)}>{day}</button
      >
    {/each}
  </div>
  </div>
  <div class="date-footer">
    <button type="button" disabled={!allowed(today())} onclick={() => choose(today())}>Hoje</button>
    {#if !props.required}<button type="button" disabled={!value && !hasDraft} onclick={() => choose('')}
        >Limpar</button
      >{/if}
  </div>
</div>

<style>
  .crm-date-control {
    display: block;
    position: relative;
    min-width: 0;
    width: 100%;
  }
  .crm-date-control :global(.date-entry) {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    height: 44px;
    min-height: 44px;
    padding: 8px 44px 8px 12px !important;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    background: var(--color-bg-0);
    color: var(--color-text);
    letter-spacing: normal;
    text-transform: none;
    outline: none;
  }
  .crm-date-control :global(.date-entry:focus:not([aria-invalid='true'])) {
    border-color: var(--color-text-muted);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-text-muted) 13%, transparent);
  }
  .crm-date-control :global(.date-entry:disabled) {
    opacity: 0.6;
    cursor: not-allowed;
  }
  .crm-date-control :global(input::-webkit-calendar-picker-indicator) {
    display: none;
  }
  .date-trigger {
    position: absolute;
    right: 0;
    top: 50%;
    translate: 0 -50%;
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    color: var(--color-text-muted);
    background: transparent;
    border: 0;
    border-radius: var(--crm-field-radius, var(--radius-btn));
    cursor: pointer;
  }
  .date-trigger:hover {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  .date-trigger:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .crm-date-popover {
    position: fixed;
    margin: 0;
    width: 288px;
    max-width: calc(100vw - 24px);
    padding: 12px;
    box-sizing: border-box;
    color: var(--color-text);
    background: var(--color-bg-1);
    border: 1px solid var(--color-border-strong);
    border-radius: 8px;
    box-shadow: 0 16px 48px #0004;
    font: 13px var(--font-sans);
    text-transform: none;
    letter-spacing: normal;
  }
  :global([data-theme='light']) .crm-date-popover {
    background: var(--color-bg-elevated);
    box-shadow: var(--shadow-floating);
  }
  @media (prefers-reduced-motion: no-preference) {
    @supports (transition-behavior: allow-discrete) {
      .crm-date-popover {
        --calendar-offset: -6px;
        transform-origin: var(--calendar-origin-x) top;
        transform: translateY(var(--calendar-offset)) scale(.94, .82);
        opacity: 0;
        pointer-events: none;
        transition: transform 160ms ease-in, opacity 160ms ease-in,
          display 160ms allow-discrete, overlay 160ms allow-discrete;
      }
      .crm-date-popover.above {
        --calendar-offset: 6px;
        transform-origin: var(--calendar-origin-x) bottom;
      }
      .crm-date-popover:popover-open {
        transform: none;
        opacity: 1;
        pointer-events: auto;
        transition-duration: 240ms;
        transition-timing-function: var(--ease-brand);
      }
      @starting-style {
        .crm-date-popover:popover-open {
          transform: translateY(var(--calendar-offset)) scale(.94, .82);
          opacity: 0;
        }
      }
    }
  }
  .date-heading {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) 82px 28px;
    align-items: center;
    gap: 3px;
    margin-bottom: 12px;
  }
  @media (prefers-reduced-motion: reduce) {
    .crm-date-popover { transition: none !important; }
  }
  .date-heading button {
    display: grid;
    place-items: center;
    padding: 0;
    height: 32px;
  }
  .date-heading select {
    height: 32px !important;
    min-height: 32px !important;
    padding: 4px 34px 4px 10px !important;
    font-size: 12px !important;
    background-color: var(--color-bg-0);
    color: inherit;
    border: 1px solid var(--color-border);
    border-radius: 4px;
  }
  @supports (appearance: base-select) {
    .date-heading select {
      padding-inline: 10px !important;
      gap: 6px;
    }
  }
  .date-week,
  .date-days {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 2px;
  }
  .date-week {
    color: var(--color-text-muted);
    text-align: center;
    font-size: 10px;
    padding-bottom: 6px;
  }
  .crm-date-popover button {
    color: inherit;
    background: transparent;
    border: 0;
    border-radius: 4px;
    cursor: pointer;
    font: inherit;
  }
  .date-grid-frame {
    height: calc(var(--weeks) * 36px - 2px);
    overflow: clip;
    overflow-clip-margin: 3px;
  }
  .date-days {
    height: 100%;
    grid-template-rows: repeat(var(--weeks), minmax(0, 1fr));
  }
  @media (prefers-reduced-motion: no-preference) {
    .crm-date-popover:popover-open .date-grid-frame { transition: height 215ms var(--ease-brand); }
  }
  .date-day {
    min-height: 0;
    padding: 0;
  }
  .crm-date-popover button:hover {
    background: var(--color-interaction-hover);
  }
  .date-day.today {
    box-shadow: inset 0 0 0 1px var(--color-border-strong);
  }
  .date-day[aria-pressed='true'] {
    background: var(--action);
    color: var(--action-ink);
  }
  .crm-date-popover button:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }
  .date-footer {
    display: flex;
    justify-content: space-between;
    border-top: 1px solid var(--color-border);
    padding-top: 8px;
    margin-top: 10px;
  }
  .date-footer button {
    padding: 6px 10px;
    font-size: 12px;
  }
  button:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 2px;
  }
</style>
