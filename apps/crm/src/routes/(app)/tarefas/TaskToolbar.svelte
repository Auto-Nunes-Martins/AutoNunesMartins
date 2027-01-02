<script lang="ts">
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import { tick, untrack } from 'svelte';
  import { page } from '$app/state';
  import {
    CalendarDays,
    Columns3,
    History,
    Search,
    SlidersHorizontal,
    X,
    Plus,
    ChevronDown,
  } from 'lucide-svelte';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import { taskPriority } from '$lib/components/task/presentation';
  import TaskChoiceFilters from '$lib/components/task/TaskChoiceFilters.svelte';
  import ExportMenu from '$lib/components/common/ExportMenu.svelte';
  import { crmPath } from '$lib/paths';
  import type { TaskListParams } from '$lib/server/tasks';
  import type { filterNavigation } from '$lib/lists/filterNavigation';
  import Reveal from '../oportunidades/Reveal.svelte';

  let {
    total,
    remaining,
    timeline,
    filters,
    navigation,
    disabled,
    clear,
    available,
  }: {
    total: number;
    remaining: number;
    timeline: boolean;
    filters: TaskListParams;
    navigation: ReturnType<typeof filterNavigation>;
    disabled: boolean;
    clear: () => void;
    available: boolean;
  } = $props();

  let open = $state(false);
  let toggle = $state<HTMLButtonElement>(),
    search = $state<HTMLInputElement>();
  let query = $state(untrack(() => filters.q ?? ''));
  let sent: string[] = [];
  const scope = $derived(filters.scope ?? 'all');
  const attention = $derived(
    filters.attention === 'due'
      ? 'Hoje ou em atraso'
      : filters.attention === 'reminders'
        ? 'Lembretes de hoje'
        : '',
  );
  const active = $derived(
    [
      query,
      attention,
      filters.priority ? taskPriority(filters.priority).label : '',
      scope === 'general' ? 'Gerais' : '',
      filters.showScheduled ? 'Recorrentes agendadas' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  );
  $effect(() => {
    const value = filters.q ?? '';
    const index = sent.indexOf(value);
    if (index >= 0) {
      sent = sent.slice(index + 1);
      return;
    }
    query = value;
    sent = [];
  });
  function setSearch(value: string) {
    query = value;
    sent = [...sent.slice(-30), value];
    navigation.set('q', value || undefined, true);
  }
  function reset() {
    sent = [];
    query = '';
    clear();
  }
  async function expand(focus = false) {
    open = !open;
    await tick();
    if (!open) toggle?.focus({ preventScroll: true });
    else if (focus) search?.focus({ preventScroll: true });
  }
  function setScope(value: 'all' | 'mine' | 'general') {
    navigation.set('scope', value === 'all' ? undefined : value);
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (
      e.key === 'Escape' &&
      open &&
      !e.defaultPrevented &&
      document.getElementById('task-options')?.contains(document.activeElement)
    ) {
      e.preventDefault();
      void expand();
    }
  }}
/>
<header>
  <div class="agenda-title">
    <CollectionTitle title="Tarefas">{available ? total : ''}</CollectionTitle>
    {#if available && remaining !== total}<p class="count">
        {remaining ? remaining + ' por concluir' : 'Sem tarefas pendentes'}
      </p>{/if}
  </div>
  <div class="tools">
    {#if available}<a
        class="journal"
        href="#task-activity"
        aria-label="Atividade das tarefas"
        title="Atividade das tarefas"
        ><History size={18} aria-hidden="true" /><span>Atividade</span></a
      >{/if}
    <a class="new" aria-label="Nova tarefa" href={crmPath('/tarefas/nova')}
      ><Plus size={18} aria-hidden="true" /><span
        >Nova<span class="task-word">&nbsp;tarefa</span></span
      ></a
    >
  </div>
</header>
<nav aria-label="Organização das tarefas">
  <div
    class="crm-switch crm-mode change"
    role="group"
    aria-label="Vista de tarefas"
    use:selectionTrack
  >
    <button
      type="button"
      aria-pressed={timeline}
      {disabled}
      onclick={() => navigation.set('vista', undefined)}
      ><CalendarDays size={17} aria-hidden="true" />Prazos</button
    >
    <button
      type="button"
      aria-pressed={!timeline}
      {disabled}
      onclick={() => navigation.set('vista', 'quadro')}
      ><Columns3 size={16} aria-hidden="true" />Quadro</button
    >
  </div>
  <label
    class="mine"
    class:scoped={scope !== 'all'}
    title={scope === 'all'
      ? 'As tuas tarefas e as gerais da equipa'
      : scope === 'mine'
        ? 'Só as tuas tarefas'
        : 'Tarefas gerais da equipa'}
  >
    <span>{scope === 'all' ? 'Todas' : scope === 'mine' ? 'Minhas' : 'Gerais'}</span><ChevronDown
      size={16}
      aria-hidden="true"
    />
    <select
      aria-label="Tarefas visíveis"
      value={scope}
      {disabled}
      onchange={(event) => setScope(event.currentTarget.value as 'mine' | 'all' | 'general')}
    >
      <option value="all">Minhas e gerais</option><option value="mine">Só as minhas</option><option
        value="general">Só as gerais</option
      >
    </select>
  </label>
  <button
    class="filter"
    type="button"
    aria-controls="task-options"
    aria-label="Pesquisar e filtrar tarefas"
    title="Pesquisar e filtrar tarefas"
    bind:this={toggle}
    aria-expanded={open}
    class:active={!!active}
    onclick={() => expand(true)}
    {disabled}
    ><Search size={18} aria-hidden="true" /><span>Procurar e filtrar</span><SlidersHorizontal
      size={17}
      aria-hidden="true"
    /></button
  >
</nav>
<Reveal {open} id="task-options">
  <fieldset class="refine" {disabled}>
    <legend class="sr-only">Filtros das tarefas</legend>
    <div class="heading">
      <label class="find crm-lookup"
        ><Search size={17} aria-hidden="true" />
        <input
          type="search"
          aria-label="Pesquisar tarefas"
          bind:this={search}
          value={query}
          autocomplete="off"
          placeholder="Título ou descrição"
          oninput={(e) => setSearch(e.currentTarget.value)}
          onkeydown={(e) => {
            if (e.key === 'Enter' && !e.isComposing) {
              navigation.flush();
              void expand();
            }
          }}
        />
      </label>
      <label class="pick">
        <select
          aria-label="Mostrar tarefas"
          value={filters.attention ?? ''}
          onchange={(e) => navigation.set('attention', e.currentTarget.value)}
        >
          <option value="">Qualquer prazo</option><option value="due">Hoje ou em atraso</option
          ><option value="reminders">Lembretes de hoje</option>
        </select>
        <ChevronDown size={17} aria-hidden="true" />
      </label>
    </div>
    <TaskChoiceFilters
      priority={filters.priority}
      showScheduled={!!filters.showScheduled}
      onpriority={(value) => navigation.set('priority', value)}
      onscheduled={() =>
        navigation.set('showScheduled', filters.showScheduled ? undefined : 'true')}
    />
    <div class="below">
      <ExportMenu
        baseHref={crmPath('/tarefas/export')}
        label="Exportar lista"
        extraQuery={page.url.search}
        inFlow
      />
      {#if active || scope !== 'all'}<button type="button" class="reset" onclick={reset}
          >Limpar</button
        >{/if}
      <button type="button" class="apply" onclick={() => expand()}>Ver tarefas</button>
    </div>
  </fieldset>
</Reveal>
{#if !open && active}
  <div class="summary">
    <span>{active}</span><button
      type="button"
      aria-label="Limpar pesquisa e filtros"
      title="Limpar pesquisa e filtros"
      {disabled}
      onclick={reset}><X size={16} aria-hidden="true" /></button
    >
  </div>
{/if}

<style>
  header,
  nav,
  .tools,
  .journal,
  .new,
  button,
  .find,
  .heading,
  .below,
  .summary,
  .pick {
    display: flex;
    align-items: center;
  }
  header {
    gap: 12px 20px;
    flex-wrap: wrap;
    margin: 15px 0 16px;
    min-height: 48px;
  }
  .tools {
    gap: 14px;
    margin-left: auto;
  }
  .agenda-title {
    display: contents;
  }
  .count {
    color: var(--color-text-muted);
    font: 550 14px/1.35 var(--font-sans);
  }
  button,
  .journal,
  .new {
    min-height: 44px;
    min-width: 44px;
    justify-content: center;
    gap: 8px;
    padding: 8px 15px;
    cursor: pointer;
    font: 680 14px/1.26 var(--font-sans);
    border-radius: 26px;
    letter-spacing: 0;
  }
  button:disabled {
    opacity: 0.55;
    cursor: wait;
  }
  :is(a, button):focus-visible,
  .find:focus-within,
  .pick:focus-within {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .new,
  .apply {
    background: var(--color-text);
    color: var(--color-bg-1);
    padding-inline: 19px;
  }
  nav {
    gap: 10px;
    justify-content: flex-start;
    flex-wrap: wrap;
    padding-bottom: 7px;
  }
  .change {
    flex: none;
  }
  .mine {
    margin-left: auto;
    background: var(--color-bg-3);
    min-height: 44px;
    display: inline-flex;
    flex-direction: row;
    align-items: center;
    gap: 7px;
    position: relative;
    font-size: 14px;
    font-weight: 650;
    line-height: 1.3;
    border-radius: 26px;
    padding: 7px 14px;
  }
  .mine select {
    opacity: 0;
    position: absolute;
    inset: 0;
    height: 100%;
    width: 100%;
    min-height: 0;
    cursor: pointer;
  }
  .mine select:disabled {
    opacity: 0 !important;
  }
  .mine:has(select:disabled) {
    opacity: 0.6;
  }
  .mine:focus-within {
    outline: 2px solid var(--brand-focus);
    outline-offset: 2px;
  }
  .mine.scoped,
  .filter[aria-expanded='true'],
  .filter.active {
    background: var(--brand-faint);
    color: var(--brand-text);
  }
  .filter {
    background: var(--color-bg-1);
    min-height: 44px;
    padding-inline: 18px;
  }
  .refine {
    display: grid;
    min-width: 0;
    margin: 6px 0 14px;
    gap: 14px;
    padding: 19px 22px 10px;
    background: var(--color-bg-1);
    border: 0;
    border-radius: 26px;
  }
  .refine :global(.task-choice-filters) {
    gap: 13px 28px;
  }
  .refine :global(.choices) {
    flex-wrap: wrap;
    background: none;
    padding: 0;
    box-shadow: none;
  }
  .refine :global(.choice-check) {
    display: none;
  }
  .refine :global(.filter-choice-group) {
    grid-template-columns: 100%;
    gap: 6px;
    align-content: start;
  }
  .refine :global(.filter-choice) {
    background: var(--color-bg-2);
  }
  .refine :global(.filter-choice[aria-pressed='true']) {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  .refine :global(.filter-choice) {
    min-height: 44px;
    border-radius: 24px;
    padding: 8px 13px;
    font-size: 13px;
  }
  .heading {
    display: grid;
    grid-template-columns: 1fr minmax(248px, 0.55fr);
    gap: 12px;
  }
  .pick,
  .find {
    background: var(--color-bg-2);
    position: relative;
    min-width: 0;
    gap: 9px;
    min-height: 46px;
    border-radius: 15px;
  }
  .find {
    padding-inline: 14px;
  }
  .pick :global(svg) {
    position: absolute;
    right: 13px;
    pointer-events: none;
  }
  input,
  select {
    width: 100%;
    min-width: 0;
    min-height: 46px;
    font: 550 16px/1.35 var(--font-sans);
    outline: 0;
    background: transparent;
    color: var(--color-text);
    border: none;
  }
  select {
    appearance: none;
    padding: 6px 34px 6px 13px;
    cursor: pointer;
  }
  .summary {
    gap: 8px;
    min-width: 0;
    justify-content: flex-end;
    color: var(--brand-text);
    font: 620 13px/1.35 var(--font-sans);
  }
  .summary span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .below {
    justify-content: flex-end;
    align-items: flex-start;
    gap: 10px;
    flex-wrap: wrap;
  }
  .below :global(.relative) {
    margin-right: auto;
  }
  @media (hover: hover) and (pointer: fine) {
    .journal:hover,
    .mine:hover,
    .filter:hover,
    .reset:hover {
      background: var(--color-interaction-hover);
      color: var(--color-text);
    }
    .new:hover,
    .apply:hover {
      background: var(--action);
      color: var(--action-ink);
    }
  }
  :is(button:not(.change button), a):global([data-crm-press]) {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  @media (prefers-reduced-motion: no-preference) {
    a,
    button {
      transition:
        background 0.16s ease,
        color 0.16s ease;
    }
    a :global(svg),
    button :global(svg) {
      transition: scale 0.18s var(--ease-brand);
    }
    :is(button, a):global([data-crm-press]) :global(svg) {
      scale: 0.86;
      transition-duration: 0.065s;
    }
  }
  @container tasks (width<735px) {
    header {
      margin: 11px 0 10px;
      min-height: 44px;
      gap: 6px;
    }
    .agenda-title {
      display: grid;
      gap: 1px;
    }
    .count {
      font-size: 13px;
      line-height: 1.2;
      margin: 0;
    }
    .journal span,
    .filter span,
    .filter :global(svg:last-child) {
      display: none;
    }
    nav,
    .tools {
      gap: 5px;
    }
    .tools .journal,
    .filter {
      padding: 0;
      width: 44px;
      height: 44px;
      min-height: 44px;
    }
    .new {
      padding: 8px 14px;
      gap: 6px;
      font-size: 13px;
    }
    .change button,
    .mine {
      font-size: 13px;
      padding: 7px 12px;
      gap: 6px;
    }
    .heading {
      grid-template-columns: 100%;
      gap: 8px;
    }
    .refine {
      padding: 13px;
      gap: 12px;
      border-radius: 20px;
    }
    .refine :global(.choices) {
      gap: 5px;
    }
    .refine :global(.filter-choice-group) {
      width: 100%;
    }
    .refine :global(.filter-choice-group:first-child .choices) {
      width: 100%;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .refine :global(.filter-choice-group:first-child .choices button) {
      justify-content: flex-start;
    }
    .refine :global(.filter-choice) {
      font-size: 12px;
      padding: 6px 9px;
    }
    .below {
      gap: 4px;
    }
    .below button {
      padding-inline: 10px;
      font-size: 13px;
    }
  }
  @container tasks (width<430px) {
    .change :global(svg) {
      display: none;
    }
  }
  @container tasks (width<332px) {
    nav,
    .tools {
      gap: 3px;
    }
    .mine {
      gap: 4px;
    }
    .change button,
    .mine {
      font-size: 12.5px;
      padding-inline: 9px;
    }
    .new {
      padding-inline: 11px;
    }
    .task-word {
      display: none;
    }
  }
</style>
