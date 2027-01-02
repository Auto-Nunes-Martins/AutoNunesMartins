<script lang="ts">
  import FilterChoice from '$lib/components/common/FilterChoice.svelte';
  import FilterChoiceGroup from '$lib/components/common/FilterChoiceGroup.svelte';
  import DateInput from '$lib/components/common/DateInput.svelte';
  import { crmPath } from '$lib/paths';
  import { activityHref as hrefFor } from '$lib/activity/activityNavigation';
  import { untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { page, navigating } from '$app/stores';
  import {
    Activity,
    ArrowRight,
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
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import { brand } from '$lib/brand/config';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import '$lib/styles/register.css';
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

  import { humanEvent } from '$lib/activity/humanEvent';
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

  const switching = $derived(
    $navigating?.to?.url.pathname === $page.url.pathname &&
      $navigating.to.url.search !== $page.url.search,
  );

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
    { value: 'contact', label: 'Contacto' },
  ];

  const hasAnyFilter = $derived(
    Boolean(actorId || entityType || selectedTypes.size > 0 || q.trim() || from || to),
  );
</script>

<svelte:head>
  <title>Atividade · {brand.name}</title>
</svelte:head>

<section class="list-frame work-register journal">
  <header>
    <CollectionTitle title="Atividade">{data.result.total}</CollectionTitle>
  </header>
  <ListFilterBar
    compact
    label="Pesquisar atividade"
    placeholder="Pesquisar por viatura, cliente ou ação…"
    shortPlaceholder="Pesquisar"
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
  <div
    use:selectionTrack
    class="crm-filter-line streams"
    role="group"
    aria-label="Atividade por assunto"
  >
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

  <Panel results busy={switching} {switching}>
    {#snippet header()}{/snippet}
    {#if data.result.items.length === 0}
      <EmptyState
        icon={Activity}
        title={hasAnyFilter ? 'Sem correspondências' : 'Sem atividade registada'}
        description={hasAnyFilter
          ? 'Escolha outro período ou retire um dos filtros.'
          : 'As próximas alterações ficarão visíveis aqui.'}
      />
    {:else}
      {#each groups as group (group.bucket)}
        <section class="day">
          <h2>{group.bucket} <span title="Eventos nesta página">{group.rows.length}</span></h2>
          <ul>
            {#each group.rows as item (item.id)}
              {@const s = styleFor(item.type, item.semanticAction)}
              {@const Icon = s.icon}
              {@const href = hrefFor(item)}
              {@const actorLabel = item.actor?.name ?? 'Sistema'}
              {#snippet eventText()}
                <time datetime={item.createdAt}>{clock.format(new Date(item.createdAt))}</time>
                <span class="marker" aria-hidden="true"><Icon size={16} /></span>
                <div class="description">
                  <strong>{humanEvent(item.message)}</strong>
                  {#if activityContextText(item)}<p>{activityContextText(item)}</p>{/if}
                </div>
                <p class="by">{actorLabel}</p>
                {#if href}<span class="direction"><ArrowRight size={17} aria-hidden="true" /></span
                  >{/if}
              {/snippet}
              <li>
                {#if href}<a {href} class="event">{@render eventText()}</a>
                {:else}<div class="event">{@render eventText()}</div>{/if}
              </li>
            {/each}
          </ul>
        </section>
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
    justify-content: flex-start;
    gap: clamp(12px, 4vw, 36px);
    max-width: 100%;
  }
  .day {
    display: grid;
    grid-template-columns: clamp(170px, 20%, 240px) minmax(0, 1fr);
    align-items: start;
    gap: 16px;
    border-top: 1px solid var(--color-border);
    padding-block: 12px 20px;
  }
  h2 {
    display: flex;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
    font: 695 20px/1.34 var(--font-display);
    letter-spacing: -0.02em;
    padding-block-start: 14px;
  }
  h2 span {
    font: 550 14px/1.3 var(--font-numeric);
    color: var(--color-text-muted);
  }
  li + li {
    border-top: 1px solid var(--color-border);
  }
  .event {
    display: grid;
    align-items: center;
    grid-template-columns: 52px 32px minmax(0, 1fr) clamp(130px, 21%, 250px) 25px;
    gap: 12px;
    min-height: 65px;
    padding: 12px 10px;
    border-radius: 14px;
    overflow-wrap: anywhere;
  }
  .marker {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--color-bg-1);
    color: var(--color-text-muted);
  }
  time {
    font: 515 15px/1.5 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
  }
  .description {
    min-width: 0;
  }
  strong {
    display: block;
    font: 610 15px/1.45 var(--font-sans);
  }
  p {
    font: 510 13px/1.46 var(--font-sans);
    color: var(--color-text-muted);
  }
  .description p {
    margin-block-start: 4px;
  }
  .by {
    text-align: right;
  }
  .direction {
    display: grid;
    place-items: center;
    color: var(--color-text-muted);
  }
  a.event:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: -2px;
  }
  a.event:global([data-crm-press]) {
    background: var(--brand-faint);
  }
  a.event:global([data-crm-press]) .direction {
    translate: 2px 0;
    color: var(--brand-text);
  }
  @media (hover: hover) {
    a.event:hover {
      background: var(--color-interaction-hover);
    }
    a.event:hover .direction {
      translate: 3px 0;
      color: var(--color-text);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .direction,
    a.event {
      transition:
        background 0.16s,
        translate 0.18s var(--ease-brand),
        color 0.18s;
    }
  }
  @media (max-width: 960px) {
    .day {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
      padding-block: 0 12px;
    }
  }
  @media (max-width: 680px) {
    .event {
      grid-template-columns: 43px minmax(0, 1fr) 21px;
      grid-template-areas: 'time copy jump' 'type by jump';
      gap: 4px 12px;
      padding: 12px 1px;
    }
    time {
      grid-area: time;
      align-self: start;
      text-align: center;
    }
    .marker {
      grid-area: type;
      justify-self: center;
      width: 26px;
      height: 20px;
      background: none;
    }
    .description {
      grid-area: copy;
    }
    .direction {
      grid-area: jump;
    }
    .by {
      grid-area: by;
      text-align: start;
    }
    h2 {
      font-size: 18px;
    }
    .streams {
      justify-content: space-between;
    }
  }
</style>
