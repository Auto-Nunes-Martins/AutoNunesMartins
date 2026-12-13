<script lang="ts">
  import FilterChoice from '$lib/components/common/FilterChoice.svelte';
  import FilterChoiceGroup from '$lib/components/common/FilterChoiceGroup.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { crmPath } from '$lib/paths';
  import { activityHref as hrefFor } from '$lib/activity/activityNavigation';
  import { untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import {
    Activity,
    ArrowRightLeft,
    Car,
    CheckCircle2,
    CircleDollarSign,
    ListPlus,
    PencilLine,
    Receipt,
    Trash2,
    User as UserIcon,
    UserCog,
    UserPlus,
    Wallet,
  } from 'lucide-svelte';
  import ListHeading from '$lib/components/common/ListHeading.svelte';
  import DatePresets from '$lib/components/common/DatePresets.svelte';
  import ListFilterBar from '$lib/components/common/ListFilterBar.svelte';
  import Panel from '$lib/components/common/Panel.svelte';
  import PanelHeader from '$lib/components/brand/PanelHeader.svelte';
  import Pagination from '$lib/components/common/Pagination.svelte';
  import EmptyState from '$lib/components/common/EmptyState.svelte';
  import { formatDate, formatDateLong } from '$lib/utils/format';
  import { activityStyle as styleFor, activityContextText } from '$lib/activity/activityPresentation';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();

  function relativeTime(iso: string): string {
    const ms = Date.now() - new Date(iso).getTime();
    const sec = Math.floor(ms / 1000);
    if (sec < 60) return 'agora';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}min`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h`;
    const day = Math.floor(hr / 24);
    if (day < 7) return `${day}d`;
    return formatDate(iso);
  }

  // ─── Filter state ──────────────────────────────────────────────────────
  // Initial values come from the URL (so filters are deep-linkable + the
  // back button restores them). Changes are debounced into the URL via goto.
  const initial = untrack(() => data.params);
  let actorId = $state(initial.actorId ?? '');
  let entityType = $state(initial.entityType ?? '');
  // The `type` query param is a comma-separated list; convert to a Set for UI.
  let selectedTypes = $state<Set<string>>(new Set((initial.type ?? '').split(',').filter(Boolean)));
  let q = $state(initial.q ?? '');
  let from = $state(initial.from ?? '');
  let to = $state(initial.to ?? '');
  $effect(() => {
    const params = data.params;
    actorId = params.actorId ?? '';
    entityType = params.entityType ?? '';
    selectedTypes = new Set((params.type ?? '').split(',').filter(Boolean));
    q = params.q ?? '';
    from = params.from ?? '';
    to = params.to ?? '';
  });

  function toggleType(t: string) {
    if (selectedTypes.has(t)) selectedTypes.delete(t);
    else selectedTypes.add(t);
    selectedTypes = new Set(selectedTypes); // trigger reactivity
  }

  function applyFilters() {
    const usp = new URLSearchParams();
    if (actorId) usp.set('actorId', actorId);
    if (entityType) usp.set('entityType', entityType);
    if (selectedTypes.size > 0) usp.set('type', Array.from(selectedTypes).join(','));
    if (q.trim()) usp.set('q', q.trim());
    if (from) usp.set('from', from);
    if (to) usp.set('to', to);
    // Reset to page 1 when filters change
    const qs = usp.toString();
    goto(qs ? crmPath(`/atividade?${qs}`) : crmPath('/atividade'), {
      keepFocus: true,
      noScroll: true,
    });
  }

  function clearFilters() {
    actorId = '';
    entityType = '';
    selectedTypes = new Set();
    q = '';
    from = '';
    to = '';
    goto(crmPath('/atividade'), { keepFocus: true, noScroll: true });
  }

  // Group rows by date header (today / yesterday / specific date) for scannability.
  function dateBucket(iso: string): string {
    const d = new Date(iso);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
    if (sameDay(d, today)) return 'Hoje';
    if (sameDay(d, yesterday)) return 'Ontem';
    return formatDateLong(d);
  }

  // Build groups [{bucket, rows[]}] from the flat items list, preserving order.
  const groups = $derived.by(() => {
    const out: { bucket: string; rows: typeof data.result.items }[] = [];
    for (const row of data.result.items) {
      const bucket = dateBucket(row.createdAt);
      const last = out[out.length - 1];
      if (last && last.bucket === bucket) last.rows.push(row);
      else out.push({ bucket, rows: [row] });
    }
    return out;
  });

  // Convenience: list of activity types grouped by entity (for the filter chips)
  const TYPE_GROUPS: { label: string; types: string[] }[] = [
    {
      label: 'Viaturas',
      types: ['VEHICLE_ADDED', 'VEHICLE_UPDATED', 'VEHICLE_STATUS_CHANGED', 'VEHICLE_DELETED'],
    },
    { label: 'Vendas', types: ['SALE_CREATED', 'SALE_UPDATED'] },
    { label: 'Clientes', types: ['CUSTOMER_ADDED', 'CUSTOMER_UPDATED'] },
    { label: 'Tarefas', types: ['TASK_CREATED', 'TASK_STATUS_CHANGED', 'TASK_COMPLETED'] },
    { label: 'Despesas', types: ['EXPENSE_ADDED', 'EXPENSE_UPDATED'] },
  ];

  const entities = [
    { value: 'vehicle', label: 'Viatura' },
    { value: 'sale', label: 'Venda' },
    { value: 'customer', label: 'Cliente' },
    { value: 'task', label: 'Tarefa' },
    { value: 'expense', label: 'Despesa' },
  ];

  const hasAnyFilter = $derived(
    Boolean(actorId || entityType || selectedTypes.size > 0 || q.trim() || from || to),
  );
</script>

<svelte:head>
  <title>Atividade · Auto Nunes Martins</title>
</svelte:head>

<section class="list-frame pt-8 pb-12 space-y-6">
  <ListHeading title="Atividade" detail={data.result.total + (data.result.total === 1 ? ' evento' : ' eventos')} />

  <ListFilterBar
    label="Pesquisar atividade"
    placeholder="Pesquisar por viatura, cliente ou ação…"
    searchId="actv-q"
    value={q}
    onSearch={(value) => q = value}
    onCommit={applyFilters}
    onBlur={applyFilters}
    onClear={hasAnyFilter ? clearFilters : undefined}
    active={[
      [data.users.find((user) => user.id === actorId)?.name, () => {actorId = ''; applyFilters();}],
      [entities.find((entity) => entity.value === entityType)?.label, () => {entityType = ''; applyFilters();}],
      [from && 'Desde ' + formatDate(from), () => {from = ''; applyFilters();}],
      [to && 'Até ' + formatDate(to), () => {to = ''; applyFilters();}],
      ...Array.from(selectedTypes, (type): [string, () => void] => [styleFor(type).label, () => {toggleType(type); applyFilters();}]),
    ]}
  >
    <DatePresets {from} {to} onChange={(start, end) => { from = start; to = end; applyFilters(); }} />
    <div class="list-filter-fields">
      <label class:applied={!!actorId}>
        <span class="crm-field-caption">Utilizador</span>
        <select id="actv-actor" bind:value={actorId} onchange={applyFilters} class="crm-filter-select list-filter-control">
          <option value="">Todos</option>
          {#each data.users as u (u.id)}
            <option value={u.id}>{u.name}</option>
          {/each}
        </select>
      </label>
      <label class:applied={!!entityType}>
        <span class="crm-field-caption">Entidade</span>
        <select id="actv-entity" bind:value={entityType} onchange={applyFilters} class="crm-filter-select list-filter-control">
          <option value="">Todas</option>
          {#each entities as entity (entity.value)}
            <option value={entity.value}>{entity.label}</option>
          {/each}
        </select>
      </label>
      <label class:applied={!!from}>
        <span class="crm-field-caption">Desde</span>
        <DateInput id="actv-from" value={from} oncommit={date => { from = date; applyFilters(); }} class="list-filter-control" />
      </label>
      <label class:applied={!!to}>
        <span class="crm-field-caption">Até</span>
        <DateInput id="actv-to" value={to} oncommit={date => { to = date; applyFilters(); }} class="list-filter-control" />
      </label>
    </div>
    <!-- Activity-type chips (grouped per entity) -->
    <details open={selectedTypes.size > 0}>
      <summary
        class="crm-text-disclosure"
      >
        Tipo de ação · {selectedTypes.size ? `${selectedTypes.size} selecionados` : 'Todos'}
      </summary>
      <div class="grid gap-3 pt-3">
        {#each TYPE_GROUPS as group (group.label)}
          <FilterChoiceGroup label={group.label}>
            {#each group.types as t (t)}
              {@const s = styleFor(t)}
              {@const Icon = s.icon}
              {@const active = selectedTypes.has(t)}
              <FilterChoice
                selected={active}
                onclick={() => {
                  toggleType(t);
                  applyFilters();
                }}
                title={s.label}
              >
                <Icon class="h-3 w-3" style="color: {s.color};" />
                {s.label}
              </FilterChoice>
            {/each}
          </FilterChoiceGroup>
        {/each}
      </div>
    </details>
  </ListFilterBar>

  <!-- Activity list -->
  <Panel>
    <PanelHeader icon={Activity} title="Eventos" />

    {#if data.result.items.length === 0}
      <EmptyState
        icon={Activity}
        title="Sem eventos"
        description={hasAnyFilter
          ? 'Nenhum evento corresponde aos filtros activos.'
          : 'O registo de atividade está vazio.'}
      />
    {:else}
      {#each groups as group (group.bucket)}
        <!-- Date header -->
        <div
          class="px-5 py-2.5 crm-field-caption bg-[var(--color-bg-2)] border-y border-[var(--color-border)] flex items-center gap-2"
        >
          <span class="h-1 w-1 rounded-full bg-[var(--color-red)]"></span>
          {group.bucket}
          <span class="text-[var(--color-text-faint)]">·</span>
          <span class="num-value text-[10px]">{group.rows.length}</span>
        </div>
        <ul class="crm-list-stack space-y-1.5">
          {#each group.rows as item (item.id)}
            {@const s = styleFor(item.type, item.semanticAction)}
            {@const Icon = s.icon}
            {@const href = hrefFor(item)}
            {@const actorLabel = item.actor?.name ?? 'Sistema'}
            <li>
              {#if href}
                <a
                  {href}
                  class="crm-list-card row-link grid items-center gap-3 md:gap-4 grid-cols-[36px_1.5px_minmax(0,1fr)_auto] md:grid-cols-[36px_1.5px_minmax(0,1fr)_auto_auto] group"
                >
                  <span
                    class="inline-flex items-center justify-center h-9 w-9 rounded-full"
                    style="background: color-mix(in oklab, {s.color} 12%, transparent);"
                  >
                    <Icon class="h-4 w-4" style="color: {s.color};" />
                  </span>
                  <span class="block h-7 w-[1.5px]" style="background: {s.color}; opacity: 0.55;"
                  ></span>
                  <div class="min-w-0">
                    <div
                      class="text-[14px] text-[var(--color-text)] break-words group-hover:text-[var(--color-red)] transition-colors"
                    >
                      {item.message}{#if activityContextText(item)}<span
                          class="block text-[12px] font-normal text-[var(--color-text-muted)] mt-1"
                          title={activityContextText(item) ?? undefined}
                          >{activityContextText(item)}</span
                        >{/if}
                    </div>
                    <div
                      class="text-xs text-[var(--color-text-muted)] mt-0.5"
                    >
                      {s.label}
                      <span class="block md:hidden mt-1 normal-case tracking-normal"
                        >Por {actorLabel}</span
                      >
                    </div>
                  </div>
                  <span
                    class="hidden md:flex text-xs text-[var(--color-text-muted)] items-center gap-1.5"
                    title={`Por ${actorLabel}`}
                  >
                    <UserIcon class="h-3 w-3 opacity-70" />
                    {actorLabel}
                  </span>
                  <span
                    class="num-value text-[11px] text-[var(--color-text-faint)] text-right min-w-[60px]"
                  >
                    {relativeTime(item.createdAt)}
                  </span>
                </a>
              {:else}
                <div
                  class="crm-list-card grid items-center gap-3 md:gap-4 grid-cols-[36px_1.5px_minmax(0,1fr)_auto] md:grid-cols-[36px_1.5px_minmax(0,1fr)_auto_auto]"
                >
                  <span
                    class="inline-flex items-center justify-center h-9 w-9 rounded-full"
                    style="background: color-mix(in oklab, {s.color} 12%, transparent);"
                  >
                    <Icon class="h-4 w-4" style="color: {s.color};" />
                  </span>
                  <span class="block h-7 w-[1.5px]" style="background: {s.color}; opacity: 0.55;"
                  ></span>
                  <div class="min-w-0">
                    <div class="text-[14px] text-[var(--color-text)] break-words">
                      {item.message}{#if activityContextText(item)}<span
                          class="block text-[12px] font-normal text-[var(--color-text-muted)] mt-1"
                          title={activityContextText(item) ?? undefined}
                          >{activityContextText(item)}</span
                        >{/if}
                    </div>
                    <div
                      class="text-xs text-[var(--color-text-muted)] mt-0.5"
                    >
                      {s.label}
                      <span class="block md:hidden mt-1 normal-case tracking-normal"
                        >Por {actorLabel}</span
                      >
                    </div>
                  </div>
                  <span
                    class="hidden md:flex text-xs text-[var(--color-text-muted)] items-center gap-1.5"
                    title={`Por ${actorLabel}`}
                  >
                    <UserIcon class="h-3 w-3 opacity-70" />
                    {actorLabel}
                  </span>
                  <span
                    class="num-value text-[11px] text-[var(--color-text-faint)] text-right min-w-[60px]"
                  >
                    {relativeTime(item.createdAt)}
                  </span>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {/each}

      <Pagination
        currentPage={data.result.page}
        totalPages={data.result.pageCount}
        total={data.result.total}
        pageSize={data.result.pageSize}
      />
    {/if}
  </Panel>
</section>
