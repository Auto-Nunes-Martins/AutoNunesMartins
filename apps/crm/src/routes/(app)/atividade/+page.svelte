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
    UserCog,
    UserPlus,
    Wallet,
  } from 'lucide-svelte';
  import ListHeading from '$lib/components/common/ListHeading.svelte';
  import DatePresets from '$lib/components/common/DatePresets.svelte';
  import ListFilterBar from '$lib/components/common/ListFilterBar.svelte';
  import Panel from '$lib/components/common/Panel.svelte';

  import Pagination from '$lib/components/common/Pagination.svelte';
  import EmptyState from '$lib/components/common/EmptyState.svelte';
  import { formatDate, formatDateLong } from '$lib/utils/format';
  import {
    activityStyle as styleFor,
    activityContextText,
  } from '$lib/activity/activityPresentation';
  import type { PageData } from './$types';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();

  function humanEvent(message: string) {
    const status: Record<string, string> = {
      PENDING: 'Por marcar',
      SCHEDULED: 'Agendada',
      DELIVERED: 'Entregue',
      TODO: 'A fazer',
      IN_PROGRESS: 'Em curso',
      DONE: 'Concluída',
    };
    return message
      .replace(/^Entrega actualizada/, 'Entrega atualizada')
      .replace(
        /→ (PENDING|SCHEDULED|DELIVERED|TODO|IN_PROGRESS|DONE)$/,
        (_, key) => '→ ' + status[key],
      );
  }
  const clock = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Europe/Lisbon',
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateOnly = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' });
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
    const d = dateOnly.format(new Date(iso));
    const today = dateOnly.format(new Date());
    if (d === today) return 'Hoje';
    const yesterday = new Date(today + 'T12:00:00Z');
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    if (d === dateOnly.format(yesterday)) return 'Ontem';
    return formatDateLong(new Date(d + 'T12:00:00Z'));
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

<section class="list-frame registry journal pb-12">
  <ListHeading
    title="Atividade"
    detail={data.result.total + (data.result.total === 1 ? ' evento' : ' eventos')}
  />

  <ListFilterBar
    compact
    label="Pesquisar atividade"
    placeholder="Pesquisar por viatura, cliente ou ação…"
    searchId="actv-q"
    value={q}
    onSearch={(value) => (q = value)}
    onCommit={applyFilters}
    onBlur={applyFilters}
    onClear={hasAnyFilter ? clearFilters : undefined}
    active={[
      [
        data.users.find((user) => user.id === actorId)?.name,
        () => {
          actorId = '';
          applyFilters();
        },
      ],
      [
        entities.find((entity) => entity.value === entityType)?.label,
        () => {
          entityType = '';
          applyFilters();
        },
      ],
      [
        from && 'Desde ' + formatDate(from),
        () => {
          from = '';
          applyFilters();
        },
      ],
      [
        to && 'Até ' + formatDate(to),
        () => {
          to = '';
          applyFilters();
        },
      ],
      ...Array.from(selectedTypes, (type): [string, () => void] => [
        styleFor(type).label,
        () => {
          toggleType(type);
          applyFilters();
        },
      ]),
    ]}
  >
    <DatePresets
      {from}
      {to}
      onChange={(start, end) => {
        from = start;
        to = end;
        applyFilters();
      }}
    />
    <div class="list-filter-fields">
      <label class:applied={!!actorId}>
        <span class="crm-field-caption">Utilizador</span>
        <select
          id="actv-actor"
          bind:value={actorId}
          onchange={applyFilters}
          class="crm-filter-select list-filter-control"
        >
          <option value="">Todos</option>
          {#each data.users as u (u.id)}
            <option value={u.id}>{u.name}</option>
          {/each}
        </select>
      </label>
      <label class:applied={!!entityType}>
        <span class="crm-field-caption">Entidade</span>
        <select
          id="actv-entity"
          bind:value={entityType}
          onchange={applyFilters}
          class="crm-filter-select list-filter-control"
        >
          <option value="">Todas</option>
          {#each entities as entity (entity.value)}
            <option value={entity.value}>{entity.label}</option>
          {/each}
        </select>
      </label>
      <label class:applied={!!from}>
        <span class="crm-field-caption">Desde</span>
        <DateInput
          id="actv-from"
          value={from}
          oncommit={(date) => {
            from = date;
            applyFilters();
          }}
          class="list-filter-control"
        />
      </label>
      <label class:applied={!!to}>
        <span class="crm-field-caption">Até</span>
        <DateInput
          id="actv-to"
          value={to}
          oncommit={(date) => {
            to = date;
            applyFilters();
          }}
          class="list-filter-control"
        />
      </label>
    </div>
    <!-- Activity-type chips (grouped per entity) -->
    <details open={selectedTypes.size > 0}>
      <summary class="crm-text-disclosure">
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
    <div class="streams" role="group" aria-label="Atividade por assunto">
      {#each [{ value: '', label: 'Tudo' }, ...entities.filter( (e) => ['vehicle', 'sale', 'task'].includes(e.value), )] as choice}
        <button
          type="button"
          aria-pressed={choice.value === entityType}
          onclick={() => {
            entityType = choice.value;
            applyFilters();
          }}>{choice.label}</button
        >
      {/each}
    </div>

    {#if data.result.items.length === 0}
      <EmptyState
        icon={Activity}
        title="Sem eventos"
        description={hasAnyFilter
          ? 'Nenhum evento corresponde aos filtros ativos.'
          : 'O registo de atividade está vazio.'}
      />
    {:else}
      {#each groups as group (group.bucket)}
        <h2>{group.bucket} <span>{group.rows.length}</span></h2>
        <ul class="crm-list-stack">
          {#each group.rows as item (item.id)}
            {@const s = styleFor(item.type, item.semanticAction)}
            {@const Icon = s.icon}
            {@const href = hrefFor(item)}
            {@const actorLabel = item.actor?.name ?? 'Sistema'}
            {#snippet eventText()}
              <time datetime={item.createdAt}>{clock.format(new Date(item.createdAt))}</time>
              <div>
                <strong>{humanEvent(item.message)}</strong>
                {#if activityContextText(item)}<p>{activityContextText(item)}</p>{/if}
                <p class="by">
                  <Icon size={14} aria-hidden="true" />{actorLabel}<span class="sr-only">
                    · {s.label}</span
                  >
                </p>
              </div>
            {/snippet}
            <li>
              {#if href}<a {href} class="event row-link">{@render eventText()}</a>
              {:else}<div class="event">{@render eventText()}</div>{/if}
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

<style>
  .streams {
    display: flex;
    align-items: center;
    gap: clamp(14px, 4vw, 32px);
    border-bottom: 1px solid var(--color-border);
  }
  .streams button {
    min-height: 44px;
    font: 600 14px var(--font-sans);
    color: var(--color-text-muted);
  }
  .streams button[aria-pressed='true'] {
    color: var(--color-text);
    box-shadow: inset 0 -2px var(--color-red);
  }
  .streams button:hover {
    color: var(--color-text);
  }
  h2 {
    display: flex;
    gap: 12px;
    align-items: baseline;
    font: 640 21px/1.3 var(--font-sans);
    letter-spacing: -0.025em;
    margin-top: 22px;
  }
  .event {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr);
    gap: 10px;
    padding: 14px 0;
    border-bottom: 1px solid var(--color-border);
    overflow-wrap: anywhere;
  }
  a.event:is(:focus-visible, :hover, :global([data-crm-press])) {
    background: var(--color-interaction-hover);
    outline-offset: -2px;
  }
  .event time {
    font: 550 14px/1.55 var(--font-sans);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  strong {
    font: 570 15px/1.4 var(--font-sans);
  }
  p,
  h2 span {
    font: 470 13px/1.45 var(--font-sans);
    color: var(--color-text-muted);
    margin-top: 4px;
  }
  .by {
    display: flex;
    gap: 7px;
    align-items: center;
  }
  @media (min-width: 1120px) {
    .event > div {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 320px);
      gap: 0 20px;
    }
    .event p {
      grid-column: 1;
    }
    .event .by {
      grid-area: 1/2;
      margin: 0;
    }
  }
</style>
