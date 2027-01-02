<script lang="ts">
  import { scrollCues } from '$lib/interactions/scrollCues';
  import CollectionTitle from '$lib/components/common/CollectionTitle.svelte';
  import {
    Archive,
    ArrowLeft,
    ArrowRight,
    Check,
    ChevronLeft,
    ChevronRight,
    CircleAlert,
    Plus,
    RefreshCw,
    Search,
    Settings,
    SlidersHorizontal,
    X,
  } from 'lucide-svelte';
  import { brand } from '$lib/brand/config';
  import { selectionTrack } from '$lib/interactions/selectionTrack';
  import { tick } from 'svelte';
  import { navigating, page as currentPage } from '$app/state';
  import { afterNavigate, goto, onNavigate } from '$app/navigation';
  import type { SubmitFunction } from '@sveltejs/kit';
  import { enhance } from '$lib/auth/enhance';
  import { crmPath } from '$lib/paths';
  import { installPressFeedback } from '$lib/interactions/pressFeedback';
  import ListTitle from '$lib/components/common/ListTitle.svelte';
  import OpportunityConversation from './OpportunityConversation.svelte';
  import InboxReview from './InboxReview.svelte';
  import QueueEmpty from './QueueEmpty.svelte';
  import RequestPreview from './RequestPreview.svelte';
  import QueueRows from './QueueRows.svelte';
  import { full, linkFor, priorities, tabs, teamWorkload } from './queue';
  import type { OpportunityFilter } from '@anm/types';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const root = crmPath('/oportunidades');
  const box = $derived(data.inbox);
  const mailbox = $derived(box?.mailbox ?? data.list.mailbox);
  const active = $derived(box?.selected?.id ?? data.selected?.id);
  const reading = $derived(!!active);
  const first = $derived(!reading && !box ? data.list.items[0] : undefined);
  const spread = $derived(!box && (reading || !!first));
  const twoPanes = () => !!queueScroll?.offsetWidth && !!reader?.offsetWidth && spread;
  const folder = $derived(data.archived ? 'arquivo' : 'entrada');
  const view = $derived(box ?? data.list);
  const q = $derived(data.q ?? '');
  const hasMailbox = $derived(!!data.options.email.inbox);
  const admin = $derived(data.currentUser?.role === 'ADMIN');
  const pages = $derived(Math.min(5000, Math.ceil(view.total / view.pageSize)));
  let refining = $state(false);
  let refineButton = $state<HTMLButtonElement>();
  const picked = $derived(
    data.owner ? data.options.users.find((user) => user.id === data.owner)?.name : undefined,
  );
  const extras = (owner?: string, order?: string) =>
    (owner ? '&responsavel=' + encodeURIComponent(owner) : '') +
    (order === 'recent' ? '&ordem=recentes' : '');
  const allFilters = [
    ...tabs,
    ...priorities,
    { value: 'hoje', label: 'Para hoje' },
    { value: 'todas', label: 'Todas' },
  ] as const;
  function navigate(filter: OpportunityFilter, owner?: string, order = data.order) {
    return linkFor(root, filter, 1, q) + extras(owner, order);
  }
  function toggleFilters() {
    refining = !refining;
    if (refining)
      void tick().then(() =>
        document
          .querySelector<HTMLInputElement>('.queue-query input[type=search]')
          ?.focus({ preventScroll: true }),
      );
    else refineButton?.focus({ preventScroll: true });
  }
  let successor = $state<{ id: string; url: string; name: string }>();
  function rememberNext() {
    successor =
      after && active && 'buyerName' in after
        ? { id: active, url: select(after.id), name: after.buyerName }
        : undefined;
  }
  const continueTo = $derived(active && successor?.id === active ? successor : undefined);
  const href = (filter: OpportunityFilter, page = 1, id?: string, search = q) =>
    linkFor(root, filter, page, search, box ? folder : undefined, id) +
    (box ? '' : extras(filter === 'minhas' ? undefined : data.owner, data.order));
  const back = $derived(href(data.filter, view.page));
  const select = (id: string) => href(data.filter, view.page, id);
  // A direct link from a contact notice has no queue parameters. Remember
  // the previous search while following the linked thread or its history.
  const direct = $derived(
    !box && !!active && !q && view.page === 1 && !currentPage.url.searchParams.has('filtro'),
  );
  const detail = $derived(
    active ? (direct ? root + '?id=' + encodeURIComponent(active) : select(active)) : back,
  );
  const workload = $derived(teamWorkload(data.list, data.filter, q));
  const priority = $derived(priorities.find((p) => p.value === data.filter));
  const count = $derived(
    view.total +
      ' ' +
      (box
        ? view.total === 1
          ? 'conversa'
          : 'conversas'
        : view.total === 1
          ? 'pedido'
          : 'pedidos'),
  );
  const position = $derived(view.items.findIndex((r) => r.id === active));
  // After a reply or claim the current record can leave its filter. Retain
  // its spot so Next still leads to the following record on this same page.
  let previousSpot = $state<{ key: string; index: number }>();
  let lastRequests = $state(root);
  $effect(() => {
    if (!box && !direct) lastRequests = back;
    if (position >= 0) previousSpot = { key: detail, index: position };
  });
  const slot = $derived(
    position >= 0
      ? position
      : previousSpot?.key === detail
        ? Math.min(previousSpot.index, view.items.length)
        : 0,
  );
  const before = $derived(view.items[slot - 1]);
  const after = $derived(view.items[slot + (position >= 0 ? 1 : 0)]);
  const pending = $derived(navigating.to?.url.pathname === root && navigating.to?.url.search);
  let queueScroll = $state<HTMLDivElement>();
  let currentTransition: ViewTransition | undefined;
  let queueAnchor: { list: string; id: string; top: number; pageY: number } | undefined;
  const rowFor = (id: string) =>
    Array.from(document.querySelectorAll<HTMLElement>('.workspace [data-record]')).find(
      (el) => el.dataset.record === id,
    );

  // SvelteKit resets scroll after rendering the destination. Restore the row
  // at this point, before taking the incoming view-transition snapshot.
  afterNavigate(({ from, to }) => {
    if (from?.url.pathname !== root || to?.url.pathname !== root || to.url.searchParams.has('id'))
      return;
    const previous = from.url.searchParams.get('id');
    if (!previous) return;
    if (twoPanes()) {
      // The list remains mounted. Restore focus only when closing the same
      // request, leaving a deliberate search/filter change in its own control.
      const current = new URLSearchParams(from.url.search);
      for (const field of [
        'id',
        'mensagem',
        'antes',
        'conversa',
        'registos',
        'feito',
        'responder',
        'viatura',
      ])
        current.delete(field);
      const sameQueue = ['q', 'ordem', 'responsavel', 'pagina', 'filtro'].every((key) => {
        const fallback = key === 'filtro' ? 'abertas' : '';
        return (current.get(key) || fallback) === (to.url.searchParams.get(key) || fallback);
      });
      if (sameQueue) rowFor(previous)?.focus({ preventScroll: true });
      return;
    }
    const anchor = queueAnchor?.list === back ? queueAnchor : undefined;
    queueAnchor = undefined;
    const row = rowFor(previous);
    if (!row) {
      if (anchor) window.scrollTo({ top: anchor.pageY, behavior: 'instant' });
      return;
    }
    // The fallback slide-in must not shift the stored viewport coordinate.
    for (const animation of row.closest('.queue-scroll')?.getAnimations() ?? []) {
      if ('animationName' in animation && String(animation.animationName).includes('arrive'))
        animation.finish();
    }
    const bounds = row.getBoundingClientRect();
    const top =
      anchor?.id === previous ? anchor.top : Math.max(80, (innerHeight - bounds.height) / 2);
    row.focus({ preventScroll: true });
    if (anchor?.id === previous || bounds.top < 68 || bounds.bottom > innerHeight - 80)
      window.scrollBy({ top: bounds.top - top, behavior: 'instant' });
  });
  // Match only the current buyer and car, keeping the fixed shell in place.
  onNavigate((nav) => {
    if (twoPanes()) return;
    const from = nav.from?.url,
      to = nav.to?.url;
    if (from?.pathname === root && to?.pathname === root && !from.searchParams.has('id')) {
      const id = to.searchParams.get('id');
      const row = id ? rowFor(id) : undefined;
      if (id && row)
        queueAnchor = {
          list: back,
          id,
          top: row.getBoundingClientRect().top,
          pageY: window.scrollY,
        };
    }
    if (
      !from ||
      !to ||
      from.pathname !== root ||
      to.pathname !== root ||
      !document.startViewTransition ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const leaving = from.searchParams.get('id');
    const id = leaving ?? to.searchParams.get('id');
    if (!id || (leaving && to.searchParams.has('id'))) return;
    const mark = () => {
      const block = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.workspace [data-record],.workspace [data-request]',
        ),
      ).find(
        (el) =>
          el.dataset.request === id ||
          (!document.querySelector('[data-request]') && el.dataset.record === id),
      );
      if (!block) return [];
      const elements = Array.from(
        block.querySelectorAll<HTMLElement>(
          '.picture:has(img),.person strong,.buyer h2,.stock-check img,.face .portrait,.portrait-place .portrait',
        ),
      );
      for (const el of elements) {
        el.style.viewTransitionName = el.matches('.portrait')
          ? 'request-face'
          : el.matches('img,.picture')
            ? 'request-car'
            : 'request-buyer';
      }
      if (!elements.length) return [];
      // Only remove nearby text in the path of the photograph or buyer.
      // These small snapshots stay independent of the two page masks.
      const copy = block.querySelectorAll<HTMLElement>(
        '.step,.person>span,.excerpt,.who,.priority-label,.direction,.activity,.shortcut,.picture:not(:has(img)),.buyer-address,.jump,.quote,.stock-check>span,.buyer>.field-label,.glance,.won',
      );
      for (const [i, el] of Array.from(copy).entries()) {
        el.style.viewTransitionName = (block.dataset.request ? 'detail-copy-' : 'row-copy-') + i;
        el.style.setProperty('view-transition-class', 'request-copy');
        elements.push(el);
      }
      // A scrolled row can travel across other records. Limit the delay
      // to rows on that path, leaving the rest of the queue visible.
      if (block.dataset.record) {
        const { top } = block.getBoundingClientRect();
        const header = innerWidth >= 1100 ? 205 : 144;
        const upper = Math.min(header, top);
        const lower = Math.max(header + 85, top);
        for (const [i, adjacent] of Array.from(
          document.querySelectorAll<HTMLElement>(
            '.workspace .work .queue-item,.workspace .work .group',
          ),
        ).entries()) {
          if (adjacent === block) continue;
          const box = adjacent.getBoundingClientRect();
          if (box.top >= lower || box.bottom <= upper) continue;
          adjacent.style.viewTransitionName = 'nearby-row-' + i;
          adjacent.style.setProperty('view-transition-class', 'request-copy');
          elements.push(adjacent);
        }
      }
      const rail =
        block.dataset.request && document.querySelector<HTMLElement>('.workspace.reading .queue');
      if (rail && rail.offsetWidth) {
        rail.style.viewTransitionName = 'request-rail';
        rail.style.setProperty('view-transition-class', 'request-copy');
        elements.push(rail);
      }
      return elements;
    };
    currentTransition?.skipTransition();
    const cleanup = (elements: HTMLElement[]) => {
      for (const el of elements) {
        el.style.removeProperty('view-transition-name');
        el.style.removeProperty('view-transition-class');
      }
    };
    const before = mark();
    if (!before.length) return;
    // Retain the outgoing scroll extent while SvelteKit restores the target
    // position. WebKit can lose the page if a long queue collapses during
    // that layout pass. Release it once the snapshots have been taken.
    const surface = before[0].closest<HTMLElement>('.workspace');
    if (surface) surface.style.minHeight = Math.ceil(surface.getBoundingClientRect().height) + 'px';
    return new Promise<void>((resolve) => {
      let elements = before;
      document.documentElement.dataset.requestTransition = '';
      const animation = document.startViewTransition(async () => {
        resolve();
        await nav.complete;
        await tick();
        // Finish the fallback before taking the snapshot. Disabling it in CSS
        // during the transition would restart it when the marker is removed.
        for (const node of document.querySelectorAll(
          '.workspace .reader, .workspace .queue-scroll',
        )) {
          for (const running of node.getAnimations()) {
            if ('animationName' in running && String(running.animationName).includes('arrive'))
              running.finish();
          }
        }
        cleanup(before);
        elements = mark();
      });
      currentTransition = animation;
      const releaseHeight = () => {
        if (currentTransition === animation) surface?.style.removeProperty('min-height');
      };
      void animation.ready.then(releaseHeight, releaseHeight);
      void animation.finished
        .finally(() => {
          resolve();
          if (currentTransition !== animation) return;
          cleanup(elements);
          currentTransition = undefined;
          delete document.documentElement.dataset.requestTransition;
        })
        .catch(() => {});
    });
  });
  let lastList = '';
  let lastRead: string | undefined;
  let reader = $state<HTMLDivElement>();
  let syncing = $state(false);
  let synced = $state(false);
  const refresh: SubmitFunction = ({ cancel }) => {
    if (syncing) {
      cancel();
      return;
    }
    synced = false;
    syncing = true;
    return async ({ result, update }) => {
      try {
        await update({ reset: false, invalidateAll: result.type === 'success' });
        synced = result.type === 'success';
      } finally {
        syncing = false;
      }
    };
  };

  function press(node: HTMLElement) {
    // Give the layout a chance to install a global listener first.
    let dispose: (() => void) | undefined;
    let mounted = true;
    void tick().then(() => {
      if (mounted && !document.documentElement.hasAttribute('data-crm-feedback')) {
        dispose = installPressFeedback(node);
      }
    });
    return {
      destroy() {
        mounted = false;
        dispose?.();
      },
    };
  }

  $effect(() => {
    const current = active;
    const target = back;
    const pane = queueScroll;
    const body = reader;
    const previous = lastRead;
    const sameList = lastList === target;
    lastList = target;
    lastRead = current;
    let valid = true;
    void tick().then(() => {
      if (!valid) return;
      if (pane && !sameList) pane.scrollTop = 0;
      if (body && previous !== current && !location.hash) body.scrollTop = 0;
      const row = pane?.querySelector<HTMLElement>('[aria-current="page"]');
      if (row && pane?.clientHeight) {
        const bounds = pane.getBoundingClientRect();
        const rect = row.getBoundingClientRect();
        const edge = Math.max(0, Math.min(20, (bounds.height - rect.height) / 2));
        if (rect.top < bounds.top + edge) pane.scrollTop += rect.top - bounds.top - edge;
        else if (rect.bottom > bounds.bottom - edge)
          pane.scrollTop += rect.bottom - bounds.bottom + edge;
      }
      if (
        current &&
        previous !== current &&
        body &&
        !location.hash &&
        (document.activeElement === document.body || pane?.contains(document.activeElement))
      ) {
        body.focus({ preventScroll: true });
      }
    });
    return () => {
      valid = false;
    };
  });
</script>

<svelte:head><title>Pedidos · {brand.name}</title></svelte:head>

{#snippet search()}
  <form role="search" method="GET" action={root} class="search crm-lookup">
    {#if !box && data.owner}<input type="hidden" name="responsavel" value={data.owner} />{/if}
    {#if !box && data.order === 'recent'}<input type="hidden" name="ordem" value="recentes" />{/if}
    <input type="hidden" name={box ? 'caixa' : 'filtro'} value={box ? folder : data.filter} />
    <button type="submit" aria-label="Pesquisar pedidos" title="Pesquisar só nos pedidos"
      ><Search size={18} aria-hidden="true" /></button
    >
    {#key q + folder + !!box}
      <input
        type="search"
        name="q"
        value={q}
        maxlength="100"
        aria-label={box ? 'Pesquisar emails' : 'Pesquisar pedidos'}
        title={box
          ? 'Pesquisar por nome, email ou assunto'
          : 'Pesquisar por nome, email, assunto, viatura ou matrícula'}
        placeholder={box ? 'Nome, email ou assunto' : 'Nome, email ou viatura'}
        enterkeyhint="search"
        onkeydown={(e) => {
          if (e.key === 'Escape' && q) {
            e.preventDefault();
            void goto(href(data.filter, 1, undefined, ''), { keepFocus: true });
          }
        }}
      />
    {/key}
    {#if q}<a
        href={href(data.filter, 1, undefined, '')}
        aria-label="Limpar pesquisa"
        data-sveltekit-keepfocus><X size={15} /></a
      >{/if}
  </form>
{/snippet}

{#snippet tools()}
  {#if hasMailbox}
    <form method="POST" use:enhance={refresh} class="refresh">
      <input type="hidden" name="action" value="refresh" />
      <button
        type="submit"
        class="icon"
        aria-busy={syncing}
        disabled={syncing}
        title={mailbox?.checkedAt
          ? 'Última verificação · ' + full.format(new Date(mailbox.checkedAt))
          : 'Atualizar email'}
        aria-label="Atualizar email"
      >
        {#if synced && form?.action === 'refresh' && !mailbox?.unavailable}
          <Check size={18} aria-hidden="true" />
        {:else}
          <RefreshCw size={17} class={syncing ? 'spinning' : ''} aria-hidden="true" />
        {/if}
      </button>
    </form>
  {/if}
  {#if admin}
    <a
      class="icon settings"
      aria-label="Definições"
      title="Definições de distribuição dos pedidos"
      href={crmPath('/definicoes/oportunidades')}
    >
      <Settings size={17} aria-hidden="true" /><span>Definições</span>
    </a>
  {/if}
{/snippet}

<section
  class="list-frame workspace"
  class:reading
  class:spread
  use:press
  data-sveltekit-preload-data="off"
>
  <div class="workspace-layout">
    {#if reading}<h1 class="sr-only detail-title">
        {box ? 'Emails por associar' : 'Pedidos'}
      </h1>{/if}
    <section class="queue" aria-label="Caixa de pedidos" aria-busy={!!pending}>
      {#if box && !reading}
        <a class="home" href={lastRequests}
          ><ArrowLeft size={17} aria-hidden="true" /> Voltar aos pedidos</a
        >
      {/if}
      {#if !box}
        <header class="work-head">
          <CollectionTitle title="Pedidos" compact={spread}>{view.total}</CollectionTitle>
          {#if data.options.intake}
            <a
              class="intake-new"
              href={root + '/novo'}
              aria-label="Novo pedido"
              title="Registar chamada ou visita"><Plus size={18} aria-hidden="true" />Novo</a
            >
          {/if}
          <div class="work-tools">
            {#if hasMailbox}<a
                href={root + '?caixa=entrada'}
                aria-label={mailbox?.waiting ? 'Emails por associar ' + mailbox.waiting : undefined}
                >Emails por associar{#if mailbox?.waiting}
                  · {mailbox.waiting}{/if}</a
              >{/if}
            {@render tools()}
          </div>
          <button
            class="refine-toggle"
            class:engaged={refining || !!q || !!picked}
            bind:this={refineButton}
            onclick={toggleFilters}
            aria-expanded={refining}
            aria-controls="refinements"
            aria-label="Pesquisar e filtrar pedidos"
            title="Pesquisar e filtrar pedidos"
          >
            <SlidersHorizontal size={17} /><span>Procurar e filtrar</span>
          </button>
        </header>
        <div class="queue-query" class:revealed={refining}>
          <div>{@render search()}</div>
        </div>
        <div class="work-strip">
          <nav class="crm-filter-line slices" use:selectionTrack aria-label="Filtrar pedidos">
            <a
              href={navigate('abertas', data.owner, 'priority')}
              aria-current={data.filter === 'abertas' && data.order !== 'recent'
                ? 'page'
                : undefined}>Prioridade</a
            >
            <a
              href={navigate('abertas', data.owner, 'recent')}
              aria-current={data.filter === 'abertas' && data.order === 'recent'
                ? 'page'
                : undefined}>Recentes</a
            >
            <a
              href={navigate('minhas')}
              aria-current={data.filter === 'minhas' ? 'page' : undefined}
              ><span class="mobile-label">Meus</span><span class="wide-label">A meu cargo</span></a
            >
            <a
              href={navigate('todas', data.owner, 'recent')}
              aria-current={data.filter === 'todas' ? 'page' : undefined}
              ><span class="mobile-label">Todos</span><span class="wide-label">Todos</span></a
            >
          </nav>
          <span class="sr-only" aria-live="polite">{count}</span>
        </div>
        <div class="refinements" id="refinements" inert={!refining} class:opened={refining}>
          <div>
            <div class="filter-line">
              <select
                aria-label="Responsável"
                value={data.owner || ''}
                onchange={(e) => {
                  const value = e.currentTarget.value;
                  e.currentTarget.value = data.owner || '';
                  void goto(navigate(data.filter === 'minhas' ? 'abertas' : data.filter, value));
                }}
              >
                <option value="">Toda a equipa</option>
                {#each data.options.users as user}<option value={user.id}>{user.name}</option
                  >{/each}
              </select>
              <select
                aria-label="Ver fila"
                value={data.filter}
                onchange={(e) => {
                  const value = e.currentTarget.value as OpportunityFilter;
                  e.currentTarget.value = data.filter;
                  void goto(navigate(value, value === 'minhas' ? undefined : data.owner));
                }}
              >
                {#each allFilters as opt}
                  <option value={opt.value}
                    >{opt.label}{#if 'key' in opt && workload}
                      ({workload[opt.key]}){/if}</option
                  >
                {/each}
              </select>
              {#if !hasMailbox}<a href={root + '?caixa=entrada'}>Emails por associar</a>{/if}
              {#if admin}<a class="config-link" href={crmPath('/definicoes/oportunidades')}
                  >Definições</a
                >{/if}
            </div>
          </div>
        </div>
        {#if q || picked || !['abertas', 'todas', 'minhas'].includes(data.filter)}
          <div class="applied">
            <span
              >{[
                picked,
                priority?.label ||
                  ({ hoje: 'Hoje', encerradas: 'Encerrados' } as Record<string, string>)[
                    data.filter
                  ],
                q ? '“' + q + '”' : '',
              ]
                .filter(Boolean)
                .join(' · ')} · {count}</span
            >
            <a href={root} aria-label="Limpar filtros">Limpar <X size={15} /></a>
          </div>
        {/if}
      {:else}
        <header class="page-heading" class:requests={!box}>
          {#if reading}
            <span class="rail-title">{box ? 'Emails' : 'Pedidos'}</span>
          {:else}
            <ListTitle title={box ? 'Emails por associar' : 'Pedidos'} />
          {/if}
          {#if !box || hasMailbox}{@render search()}{/if}
          <div class="tools">{@render tools()}</div>
        </header>
      {/if}
      {#if !reading && box && hasMailbox}
        <p class="intro">
          {data.archived
            ? 'Conversas retiradas da entrada. Podes repô-las para voltar a tratá-las.'
            : 'Associa a conversa a um pedido, cria um novo ou arquiva o que não for comercial.'}
        </p>
      {/if}

      {#if hasMailbox && (mailbox?.unavailable || (form?.action === 'refresh' && 'error' in form))}
        <p class="notice issue" role="alert">
          <CircleAlert size={16} /> Alguns emails podem estar em falta. Volta a atualizar para os receber.
        </p>
      {:else if mailbox?.partial}
        <p class="notice" role="status">
          Há mais conversas a carregar. Atualiza o email para continuar.
        </p>
      {:else if syncing || (synced && form?.action === 'refresh')}
        <span class="sr-only" role="status"
          >{syncing ? 'A atualizar o email' : 'Email atualizado.'}</span
        >
      {/if}
      {#if data.outcome === 'archive' && box && !data.archived}
        <div class="notice" role="status">
          <Check size={16} /> Conversa arquivada. <a href={root + '?caixa=arquivo'}>Ver arquivo</a>
        </div>
      {/if}

      {#if box}
        <div class="refine" class:filtered={!!priority}>
          {#if reading}
            <select
              aria-label="Ver fila"
              class="compact-filters"
              value={box ? folder : data.filter}
              onchange={(e) => {
                const value = e.currentTarget.value;
                // A draft guard can cancel this navigation. Keep the actual filter visible.
                e.currentTarget.value = box ? folder : data.filter;
                void goto(
                  value === 'arquivo' || value === 'entrada'
                    ? linkFor(root, data.filter, 1, box ? q : '', value)
                    : box
                      ? linkFor(root, value as OpportunityFilter, 1, '')
                      : navigate(
                          value as OpportunityFilter,
                          value === 'minhas' ? undefined : data.owner,
                        ),
                );
              }}
            >
              {#each allFilters as option}
                <option value={option.value}>{option.label}</option>
              {/each}
              <option value="entrada">{box ? 'Entrada' : 'Emails por associar'}</option>
              {#if hasMailbox}<option value="arquivo">Arquivo</option>{/if}
            </select>
          {:else if box && hasMailbox}
            <nav class="tabs" aria-label="Filtrar emails">
              <a
                href={linkFor(root, data.filter, 1, q, 'entrada')}
                aria-current={!data.archived ? 'page' : undefined}>Entrada</a
              >
              <a
                href={linkFor(root, data.filter, 1, q, 'arquivo')}
                aria-current={data.archived ? 'page' : undefined}
              >
                <Archive size={15} aria-hidden="true" /> Arquivo
              </a>
            </nav>
          {:else if !box}
            <nav class="tabs" aria-label="Filtrar pedidos">
              {#each tabs as tab}
                <a
                  href={href(tab.value)}
                  aria-current={data.filter === tab.value ? 'page' : undefined}
                  data-sveltekit-keepfocus>{tab.label}</a
                >
              {/each}
            </nav>
          {/if}
          {#if !box || hasMailbox}
            <p class="count" aria-live="polite" aria-atomic="true">
              {#if priority && !reading && !box}
                <a href={href('abertas')} aria-label="Retirar filtro"
                  >{priority.label}<X size={14} /></a
                >
              {/if}
              <span>{count}</span>
            </p>
          {/if}
        </div>
      {/if}
      {#if pending}<span class="sr-only" role="status">A abrir…</span>{/if}
      <div class="queue-scroll crm-scroll-cues" use:scrollCues bind:this={queueScroll}>
        {#if view.items.length}
          <QueueRows
            list={data.list}
            prioritised={data.order !== 'recent' && data.filter !== 'encerradas'}
            inbox={box}
            {active}
            href={select}
            outgoing={data.options.email.outgoing}
          />
        {:else}
          <QueueEmpty
            filter={data.filter}
            search={q}
            reset={href(data.filter, 1, undefined, view.page > 1 ? q : '')}
            inbox={!!box}
            configured={hasMailbox}
            unavailable={!!mailbox?.unavailable}
            waiting={mailbox?.waiting}
            {admin}
            archived={!!data.archived}
            outsidePage={view.page > 1}
          />
        {/if}
      </div>
      {#if view.page > 1 || view.page < pages}
        <nav class="pagination" aria-label="Páginas de pedidos">
          {#if view.page > 1}<a href={href(data.filter, view.page - 1)} aria-label="Página anterior"
              ><ChevronLeft size={17} /><span>Página anterior</span></a
            >{/if}
          <span class="page-indicator">
            <span class="range"
              >{#if view.total > 0 && view.items.length}{(view.page - 1) * view.pageSize +
                  1}–{Math.min(view.page * view.pageSize, view.total)} de {view.total}{/if}</span
            >
            <span class="pages">Página {view.page} de {Math.max(1, pages)}</span>
          </span>
          {#if view.page < pages}<a
              href={href(data.filter, view.page + 1)}
              aria-label="Página seguinte"><span>Página seguinte</span><ChevronRight size={17} /></a
            >{/if}
        </nav>
      {/if}
    </section>

    {#if first}
      <div class="reader preview" bind:this={reader} tabindex="-1">
        {#key first.id}
          <RequestPreview
            item={first}
            preview={data.list.preview}
            href={select(first.id)}
            following={data.list.items[1] ? select(data.list.items[1].id) : undefined}
            outgoing={data.options.email.outgoing}
          />
        {/key}
      </div>
    {:else if reading}
      <div class="reader" bind:this={reader} tabindex="-1">
        <nav class="stepper" aria-label={box ? 'Percorrer emails' : 'Percorrer pedidos'}>
          <a
            class="back"
            href={direct && lastRequests !== root ? lastRequests : back}
            aria-label={box ? 'Voltar à lista de emails' : 'Lista de pedidos'}
          >
            <ArrowLeft size={17} aria-hidden="true" />
            {#if box}{data.archived ? 'Arquivo' : 'Lista de emails'}{:else}<span
                class="return-narrow">Pedidos</span
              ><span class="return-wide">Fechar ficha</span>{/if}
          </a>
          {#if view.total > 0}
            <div class="directions">
              <span class="step-count" title={count}
                >{position >= 0
                  ? (view.page - 1) * view.pageSize + position + 1 + ' de ' + view.total
                  : data.selected?.state === 'WON'
                    ? 'Encerrado'
                    : 'Fora da fila'}</span
              >
              {#if before}
                <a
                  class="icon"
                  aria-label={box ? 'Email anterior' : 'Pedido anterior'}
                  href={select(before.id)}><ChevronLeft size={18} /></a
                >
              {:else if view.page > 1}
                <a class="icon" aria-label="Página anterior" href={href(data.filter, view.page - 1)}
                  ><ChevronLeft size={18} /></a
                >
              {/if}
              {#if after}
                <a
                  class="next"
                  aria-label={box ? 'Email seguinte' : 'Pedido seguinte'}
                  href={select(after.id)}
                  ><span
                    ><span class="entity-label">{box ? 'Email' : 'Pedido'}&nbsp;</span
                    >seguinte</span
                  ><ChevronRight size={17} /></a
                >
              {:else if view.page < pages}
                <a class="next" aria-label="Página seguinte" href={href(data.filter, view.page + 1)}
                  ><span>Página seguinte</span><ChevronRight size={17} /></a
                >
              {/if}
            </div>
          {/if}
        </nav>
        {#if box?.selected}
          {#key box.selected.id}
            <InboxReview item={box.selected} {detail} {form} />
          {/key}
        {:else if data.selected}
          {#key data.selected.id}
            <OpportunityConversation
              item={data.selected}
              {rememberNext}
              {continueTo}
              options={data.options}
              {detail}
              {form}
              draftId={data.draftId}
              vehicles={data.vehicles}
              vehicleQuery={data.vehicleQuery}
              history={data.history}
              startReply={data.startReply}
              activity={data.activity}
              outcome={data.outcome}
              inboxWaiting={mailbox?.waiting}
            />
          {/key}
        {/if}
      </div>
    {/if}
  </div>
</section>

<style>
  .workspace {
    color: var(--color-text);
    min-width: 0;
    container: opportunities / inline-size;
    padding-block: 28px 56px;
  }
  .workspace.reading {
    padding-block-start: 18px;
  }
  .workspace-layout,
  .queue,
  .reader,
  .queue-scroll {
    min-width: 0;
  }
  .reading .workspace-layout {
    display: grid;
    grid-template-columns: clamp(258px, 25.5%, 350px) minmax(0, 1fr);
    gap: clamp(22px, 2.1vw, 38px);
    align-items: start;
  }
  .queue {
    container: queue / inline-size;
  }
  .reader {
    outline: none;
    container: reader / inline-size;
  }
  .page-heading,
  .search,
  .tools,
  .tabs,
  .tabs a,
  .home,
  .icon,
  .stepper,
  .stepper a,
  .notice,
  .count,
  .count a,
  .pagination,
  .pagination a,
  .refine,
  .search a,
  .search button {
    display: flex;
    align-items: center;
  }
  .page-heading {
    gap: 12px;
    margin-bottom: 26px;
    flex-wrap: wrap;
  }
  .page-heading :global(h1) {
    margin-inline-end: auto;
  }
  .tools {
    gap: 5px;
    color: var(--color-text-muted);
  }
  .icon,
  .stepper a,
  .home,
  .pagination a,
  .count a {
    flex: none;
    justify-content: center;
    min-height: 44px;
    min-width: 44px;
    color: var(--color-text-muted);
    font-size: 14px;
    font-weight: 550;
    gap: 8px;
    border-radius: var(--radius-btn);
  }
  .icon {
    padding-inline: 10px;
  }
  .settings {
    padding-inline: 12px;
  }
  .home {
    padding-inline: 6px 10px;
    width: fit-content;
    margin: -8px 0 6px -6px;
  }
  .page-heading .icon:hover,
  .stepper a:hover,
  .pagination a:hover,
  .count a:hover,
  .home:hover {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  .search {
    width: clamp(240px, 31cqi, 370px);
    position: relative;
    background: var(--color-bg-1);
    color: var(--color-text-muted);
    border-radius: var(--crm-field-radius);
    border: 1px solid var(--color-border-strong);
  }
  .search:focus-within {
    box-shadow: var(--crm-field-ring);
    border-color: var(--color-text-muted);
  }
  .search button,
  .search a {
    justify-content: center;
    min-width: 44px;
    min-height: 42px;
    border-radius: var(--radius-btn);
  }
  .search button:hover,
  .search a:hover {
    color: var(--color-text);
  }
  .search input {
    display: block;
    min-width: 0;
    flex: 1;
    padding-right: 10px;
    font-size: var(--crm-field-text-size);
    color: var(--color-text);
    background: none;
    border: none;
    box-shadow: none;
    outline: none;
    height: 42px;
  }
  .search input::placeholder {
    color: var(--color-text-faint);
    opacity: 1;
  }
  .search:has(a) input::-webkit-search-cancel-button {
    display: none;
  }
  .refine {
    justify-content: space-between;
    gap: 4px 12px;
    flex-wrap: wrap;
    margin: 23px 0 15px;
  }
  .refine:empty {
    display: none;
  }
  .tabs {
    gap: clamp(18px, 2.4cqi, 40px);
    max-width: 100%;
  }
  .tabs a {
    position: relative;
    gap: 6px;
    min-height: 44px;
    color: var(--color-text-muted);
    font: 650 17px/1.2 var(--font-display);
  }
  .tabs a[aria-current],
  .tabs a:hover {
    color: var(--color-text);
  }
  .tabs a::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    height: 2px;
    background-color: var(--color-red);
    scale: 0 1;
    transform-origin: left;
  }
  .tabs a[aria-current]::after {
    scale: 1;
  }
  .count,
  .pagination,
  .stepper {
    font-size: 13px;
    font-weight: 500;
    line-height: 1.35;
    color: var(--color-text-muted);
  }
  .count {
    gap: 12px;
    flex-wrap: wrap;
  }
  .count a {
    padding-inline: 12px;
    background: var(--color-bg-2);
    color: var(--color-text);
  }
  .pagination .range,
  .entity-label {
    display: none;
  }
  .stepper .next > span::first-letter {
    text-transform: uppercase;
  }
  .stepper .next > span {
    display: block;
  }
  .pagination {
    justify-content: center;
    gap: 10px;
    margin-top: 18px;
    flex-wrap: wrap;
  }
  .pagination a {
    padding-inline: 12px;
    color: var(--color-text);
  }
  .stepper {
    min-height: 44px;
    gap: 4px;
    margin-bottom: 14px;
    flex-wrap: wrap;
    font-variant-numeric: tabular-nums;
  }
  .stepper a {
    padding-inline: 10px;
  }
  .stepper .back {
    margin-inline: -10px auto;
    color: var(--color-text);
  }
  .stepper .next {
    margin-inline-end: -7px;
    color: var(--color-text);
    gap: 4px;
  }
  .directions {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-inline-start: auto;
  }
  @media (max-width: 430px) {
    .pagination a span {
      display: none;
    }
    .directions {
      gap: 0;
    }
    .stepper .next[aria-label='Página seguinte'] span {
      display: none;
    }
  }
  @media (max-width: 389px) {
    .stepper .next span {
      display: none;
    }
    .stepper .next {
      min-width: 44px;
      justify-content: center;
    }
    .stepper {
      gap: 0;
    }
  }
  .step-count {
    margin-inline-end: 6px;
  }
  .queue-scroll {
    overflow-anchor: none;
    padding: 4px;
    margin: -4px;
  }
  .compact-filters {
    min-width: 0;
    max-width: 100%;
    min-height: 44px;
    padding-left: 9px;
    font-size: 14px;
    font-weight: 600;
    color: var(--color-text);
    background-color: transparent;
    border-radius: var(--radius-btn);
    border: 1px solid var(--color-border);
  }
  .intro,
  .notice {
    color: var(--color-text-muted);
    font-size: 14px;
    line-height: 1.55;
  }
  .intro {
    margin: -8px 0 16px;
    max-width: 66ch;
  }
  .notice {
    margin: 12px 0;
    gap: 8px;
    flex-wrap: wrap;
  }
  .notice.issue {
    color: var(--color-warning);
  }
  .notice a {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 3px;
    min-height: 36px;
    display: inline-flex;
    align-items: center;
  }
  .reading .page-heading {
    margin-bottom: 10px;
    gap: 6px;
  }
  .rail-title {
    margin-inline-end: auto;
    font: 800 24px/1.12 var(--font-display);
    letter-spacing: -0.02em;
    color: var(--color-text);
  }
  .reading .settings span {
    display: none;
  }
  .reading .page-heading .search {
    order: 4;
    width: 100%;
  }
  .reading .tools {
    gap: 0;
  }
  .reading .refine {
    margin: 10px 0 12px;
  }
  .reading .count {
    font-size: 12px;
  }
  .reading .queue-scroll {
    max-height: max(210px, calc(100dvh - 327px));
    overflow: auto;
    overscroll-behavior: contain;
  }
  .reading .queue[aria-busy='true'] .queue-scroll {
    cursor: progress;
  }
  .queue[aria-busy='true'] .refine {
    position: relative;
  }
  .queue[aria-busy='true'] .refine::after {
    content: '';
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    height: 2px;
    background-color: var(--color-red);
  }
  :global(.main-area:has(.workspace .reader)),
  :global(body:has(.workspace .reader)) {
    overflow-x: clip;
  }
  @media (min-width: 768px) and (pointer: fine) {
    .queue-scroll {
      max-height: max(215px, calc(100dvh - 322px));
      overflow: auto;
      overscroll-behavior-y: contain;
    }
  }
  @media (min-width: 768px) {
    :global(body:has(.qt-bubble)) .workspace {
      padding-inline-end: clamp(0px, 810px - 50%, 68px);
    }
    .reading .queue {
      position: sticky;
      top: 16px;
    }
  }
  @container opportunities (max-width:799px) {
    .reading .workspace-layout {
      display: block;
    }
    .reading .queue {
      display: none;
    }
    .stepper {
      margin-bottom: 6px;
    }
  }
  @container queue (max-width:769px) {
    .settings span {
      display: none;
    }
    .tools {
      gap: 0;
    }
    .page-heading {
      gap: 6px;
      margin-bottom: 18px;
    }
  }
  @container queue (max-width:630px) {
    .page-heading {
      margin-bottom: 15px;
    }
    .search {
      width: 100%;
      order: 4;
    }
    .refine {
      margin: 14px 0;
      gap: 6px 12px;
    }
    .tabs a {
      font-size: 16px;
    }
    .count {
      font-size: 12px;
      gap: 8px;
    }
    .refine.filtered .count {
      width: 100%;
      justify-content: space-between;
    }
    .home {
      padding-right: 2px;
      font-size: 13px;
    }
  }
  @container queue (max-width:430px) {
    .tabs {
      gap: 16px;
    }
    .count {
      justify-content: space-between;
    }
    .count a {
      font-size: 13px;
    }
    .refine:not(.filtered):has(.tabs) .count {
      position: absolute;
      clip-path: inset(50%);
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
  }
  @container queue (max-width:345px) {
    .page-heading :global(h1),
    .rail-title {
      font-size: 22px;
    }

    .reading .count {
      font-size: 11px;
    }
    .compact-filters {
      font-size: 13px;
      flex: 1;
    }
  }
  @media (max-width: 767px) {
    .workspace {
      padding-block: 14px 24px;
    }
    .workspace.reading {
      padding-block-start: 5px;
    }
    .workspace :global(:is(button, a, input, select, textarea):focus) {
      scroll-margin-block: 74px 84px;
    }
  }
  @container opportunities (max-width:760px) {
    /* The compact shell already shows the route title. Keep its only h1 in
       the accessibility tree and use the first row for the local search. */
    :global(.main-area:has(.tb-page-title)) .requests :global(h1) {
      position: absolute;
      overflow: hidden;
      width: 1px;
      height: 1px;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    :global(.main-area:has(.tb-page-title)) .requests .search {
      order: 0;
      flex: 1;
      min-width: 0;
    }
    :global(.main-area:has(.tb-page-title)) .requests .search input::placeholder {
      font-size: 14px;
    }
  }
  @container queue (max-width:330px) {
    .search input:placeholder-shown {
      padding-right: 2px;
    }
    .search input:placeholder-shown::-webkit-search-cancel-button {
      display: none;
    }
    :global(.main-area:has(.tb-page-title)) .requests .search input::placeholder {
      font-size: 13px;
    }
  }
  .workspace
    :global(:is(button, a, input[type='submit'], select, [role='button'], summary):focus-visible) {
    outline: 2px solid var(--color-text);
    outline-offset: 2px;
  }
  .workspace :global([data-crm-press]:not(:disabled, [aria-disabled='true'], [aria-busy='true'])) {
    box-shadow: inset 0 0 0 100vmax var(--color-interaction-active);
    transition-duration: 45ms;
  }
  .workspace :global(.crm-action[data-crm-press]:not(:disabled, [aria-busy='true'])) {
    box-shadow: inset 0 0 0 100vmax var(--press-tint, var(--color-interaction-active));
  }
  @media (prefers-reduced-motion: no-preference) {
    .workspace :global(:is(a, button) > svg) {
      transition: scale 180ms var(--ease-brand);
    }
    .workspace :global([data-crm-press] > svg) {
      scale: 0.88;
      transition-duration: 60ms;
    }
    .queue[aria-busy='true'] .refine::after {
      transform-origin: left;
      animation: loading 1.5s var(--ease-brand) both;
    }
    .tabs a::after {
      transition: scale 0.22s var(--ease-brand);
    }
    .refresh :global(.spinning) {
      animation: spin 850ms linear infinite;
    }
    .reader,
    .queue-scroll {
      animation: arrive 250ms var(--ease-brand);
    }
    @keyframes loading {
      from {
        scale: 0 1;
      }
      to {
        scale: 0.93 1;
      }
    }
    @keyframes spin {
      to {
        rotate: 1turn;
      }
    }
    @keyframes arrive {
      from {
        opacity: 0;
        translate: 0 6px;
      }
    }
  }

  .work-head,
  .work-tools,
  .work-strip,
  .refine-toggle,
  .applied,
  .applied a,
  .filter-line {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .work-head,
  .applied {
    justify-content: space-between;
  }
  .work-tools,
  .applied,
  .filter-line a,
  .refine-toggle {
    font-size: 13px;
    font-weight: 550;
    color: var(--color-text-muted);
  }
  .work-tools a,
  .filter-line a,
  .refine-toggle,
  .applied a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
  .work-head {
    margin-bottom: 20px;
  }
  .wide-label {
    display: none;
  }
  @media (min-width: 768px) {
    .mobile-label {
      display: none;
    }
    .wide-label {
      display: inline;
    }
  }
  .work-head .work-tools {
    margin-left: auto;
  }
  .work-head .intake-new {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding-inline: 12px;
    border-radius: 32px;
    min-height: 44px;
    background: var(--color-text);
    color: var(--color-bg-1);
    font: 680 13px/1.2 var(--font-sans);
    margin-left: auto;
  }
  .intake-new + .work-tools {
    margin-left: 0;
  }
  .intake-new:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  .work-head .intake-new:global([data-crm-press]) {
    color: var(--action-ink);
    background: var(--action-pressed);
  }
  @media (hover: hover) and (pointer: fine) {
    .work-head .intake-new:hover {
      color: var(--action-ink);
      background: var(--action-hover);
    }
  }
  @media (max-width: 355px) {
    .work-head .intake-new {
      padding-inline: 9px;
      gap: 2px;
    }
    .work-head a.intake-new ~ .refine-toggle {
      margin-left: 0;
    }
  }
  .work-strip {
    display: flex;
    align-items: center;
    margin-bottom: 16px;
    justify-content: flex-start;
  }
  .slices {
    max-width: 100%;
  }
  .refine-toggle {
    margin-left: 0;
    border-radius: 99px;
    background: var(--color-bg-1);
    padding: 0 16px;
    cursor: pointer;
    box-shadow: 0 1px 5px #0f101607;
  }
  .refine-toggle:hover {
    background: var(--color-bg-3);
  }
  .refine-toggle.engaged {
    background: var(--brand-faint);
    color: var(--brand-text);
  }
  .refine-toggle {
    gap: 9px;
    justify-content: center;
    min-width: 44px;
  }
  .refine-toggle.engaged,
  .refine-toggle:hover,
  .filter-line a:hover,
  .applied a:hover {
    color: var(--color-text);
  }
  .refinements {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .refinements.opened {
    grid-template-rows: 1fr;
    opacity: 1;
  }
  .refinements > div {
    overflow: clip;
    min-height: 0;
  }
  .filter-line {
    padding: 5px 2px 16px;
    flex-wrap: wrap;
    gap: 10px;
  }
  .filter-line select {
    background: var(--color-bg-1);
    border: 1px solid var(--color-border);
    min-height: 44px;
    padding: 0 12px;
    border-radius: var(--radius-btn);
    max-width: 100%;
    font-size: 14px;
  }

  .config-link {
    display: none !important;
  }
  .applied {
    overflow-wrap: anywhere;
  }
  .work-strip :is(a, button):focus-visible,
  .refinements :is(a, select):focus-visible {
    outline: 2px solid var(--color-info);
    outline-offset: -2px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .refinements {
      transition:
        grid-template-rows 0.3s var(--ease-brand),
        opacity 0.2s;
    }
  }
  @media (min-width: 768px) {
    .workspace:not(.reading) .queue-scroll {
      max-height: none;
      overflow: visible;
    }
    .workspace:not(.reading) {
      max-width: 1330px;
      margin: auto;
    }
  }
  @container queue (max-width:740px) {
    .refine-toggle span {
      display: none;
    }
    .work-strip {
      margin-bottom: 12px;
    }
    .slices {
      display: flex;
      justify-content: space-between;
      align-items: center;
      width: 100%;
      gap: 0;
      max-width: 435px;
    }
    .slices a {
      font-size: clamp(12.5px, 3.62cqi, 14px);
      padding-inline: 0;
      min-height: 44px;
    }
    .refine-toggle {
      padding: 0;
    }
    .refine-toggle :global(svg) {
      width: 20px;
      height: 20px;
    }
    .filter-line select {
      width: calc(50% - 5px);
    }
  }
  @container queue (min-width:634px) {
    .work-tools .settings span,
    .refine-toggle span {
      display: inline;
    }
    .filter-line select {
      flex: 1 1 154px;
      min-width: 144px;
      width: auto;
      max-width: 24%;
      padding-inline-end: 31px;
    }
  }
  @container queue (min-width:634px) and (max-width:870px) {
    .work-head {
      margin-bottom: 6px;
    }
  }
  @media (max-width: 767px) {
    .workspace:not(.reading) {
      padding-top: 2px;
    }
    .work-head {
      margin-bottom: 0;
    }
    .work-head {
      justify-content: flex-start;
      gap: 8px;
      flex-wrap: wrap;
      margin: 9px 0 11px;
    }
    .work-head:not(:has(.intake-new)) .refine-toggle {
      margin-left: auto;
    }
    .work-head .work-tools {
      order: 2;
      width: 100%;
    }
    .work-head .work-tools .refresh {
      margin-left: auto;
    }
    .work-tools:not(:has(> a:not(.settings))) {
      display: none;
    }
    .work-tools :global(.settings) {
      display: none;
    }
    .config-link {
      display: flex !important;
    }
    .work-tools {
      margin-left: auto;
    }
  }
  @container queue (width < 325px) {
    .slices a {
      padding-inline: 0;
      font-size: 12.5px;
    }
  }
  /* Keep the shell still. Let the outgoing text leave before revealing
     the next controls so labels cannot read as a single overprinted row. */
  :global(html[data-request-transition] .topbar) {
    view-transition-name: request-top;
  }
  :global(html[data-request-transition] .travel.mobile) {
    view-transition-name: request-nav;
  }
  :global(html[data-request-transition] .sidebar) {
    view-transition-name: request-side;
  }
  /* Two disjoint, feathered masks advance together. Unlike a cross-fade,
     no position can show two layers of text, even during the first frames. */
  :global(html[data-request-transition]::view-transition-old(root)),
  :global(html[data-request-transition]::view-transition-new(root)) {
    animation: move-mask 0.29s cubic-bezier(0.27, 0.2, 0.26, 1) both;
    mask-size: 100% 300%;
    mask-repeat: no-repeat;
    mix-blend-mode: normal;
  }
  :global(html[data-request-transition]::view-transition-old(root)) {
    mask-image: linear-gradient(transparent 51%, black 58%);
  }
  :global(html[data-request-transition]::view-transition-new(root)) {
    mask-image: linear-gradient(black 42%, transparent 49%);
  }
  @keyframes move-mask {
    from {
      mask-position: 0 100%;
    }
    to {
      mask-position: 0 0;
    }
  }
  :global(html[data-request-transition]::view-transition-old(.request-copy)) {
    animation: clear-path 0.29s linear both;
  }
  :global(html[data-request-transition]::view-transition-new(.request-copy)) {
    animation: settle-label 0.29s ease-out both;
  }
  @keyframes clear-path {
    from {
      opacity: 1;
    }
    14%,
    100% {
      opacity: 0;
    }
  }
  @keyframes settle-label {
    0%,
    60% {
      opacity: 0;
      translate: 0 3px;
    }
    100% {
      opacity: 1;
      translate: 0 0;
    }
  }
  :global(::view-transition-group(request-car)),
  :global(::view-transition-group(request-buyer)) {
    background: var(--color-bg-0);
    border-radius: 6px;
    box-shadow: 0 0 0 4px var(--color-bg-0);
  }
  :global(::view-transition-old(request-face)),
  :global(::view-transition-old(request-buyer)),
  :global(::view-transition-old(request-car)) {
    animation: none;
    opacity: 0;
  }
  :global(::view-transition-new(request-face)),
  :global(::view-transition-new(request-buyer)),
  :global(::view-transition-new(request-car)) {
    animation: none;
    mix-blend-mode: normal;
    height: 100%;
    object-position: left center;
    object-fit: contain;
  }
  :global(::view-transition-new(request-car)) {
    object-fit: cover;
    border-radius: 6px;
  }
  :global(::view-transition-group(request-car)),
  :global(::view-transition-group(request-face)),
  :global(::view-transition-group(request-buyer)) {
    animation-duration: 0.29s;
    animation-timing-function: cubic-bezier(0.36, 0.1, 0.18, 1);
  }
  .stepper {
    font-weight: 620;
    margin-bottom: 12px;
  }
  .stepper .back {
    font-size: 14px;
    gap: 8px;
    color: var(--color-text);
    font-weight: 680;
  }
  .directions {
    gap: 4px;
  }
  .step-count {
    padding-inline: 6px;
    white-space: nowrap;
    letter-spacing: 0;
  }
  .directions :is(.next, .icon) {
    border-radius: 24px;
    min-width: 44px;
    min-height: 44px;
    justify-content: center;
    position: relative;
    isolation: isolate;
    margin: 0;
  }
  .directions :is(.next, .icon)::after {
    position: absolute;
    content: '';
    inset: 3px 0;
    background: var(--color-bg-1);
    z-index: -1;
    border-radius: 22px;
  }
  .directions :is(.next, .icon):hover::after {
    background: var(--color-bg-3);
  }
  @media (max-width: 767px) {
    .workspace.reading {
      padding-top: 0;
    }
    .stepper {
      margin-bottom: 8px;
    }
    .stepper .back {
      padding-right: 4px;
    }
  }

  .workspace.spread {
    max-width: 1580px;
    margin: auto;
  }
  .workspace.spread:not(.reading) {
    padding-top: 18px;
  }
  .reader.preview,
  .return-wide {
    display: none;
  }
  .queue-query {
    display: grid;
    grid-template-rows: 0fr;
    visibility: hidden;
    opacity: 0;
  }
  .queue-query > div {
    overflow: clip;
    min-height: 0;
  }
  .queue-query .search {
    width: calc(100% - 4px);
    margin: 4px 2px 8px;
    border-radius: 22px;
    border: 0;
    min-height: 44px;
  }
  .queue-query .search input {
    padding-right: 7px;
  }
  .queue-query .search button {
    min-height: 44px;
  }
  .queue-query .search:focus-within {
    box-shadow: none;
    outline-offset: -2px;
  }
  .queue-query.revealed {
    grid-template-rows: 1fr;
    visibility: visible;
    opacity: 1;
  }
  .work-strip {
    position: relative;
  }
  .queue[aria-busy='true'] .work-strip::after {
    content: '';
    position: absolute;
    inset: auto 0 -7px;
    height: 2px;
    background: var(--brand-text);
  }
  .queue[aria-busy='true'] .queue-scroll {
    cursor: progress;
  }
  @media (prefers-reduced-motion: no-preference) {
    .queue-query {
      transition:
        grid-template-rows 260ms var(--ease-brand),
        opacity 0.16s,
        visibility 260ms;
    }
    .queue[aria-busy='true'] .work-strip::after {
      animation: move-line 1.15s ease infinite;
      transform-origin: left center;
    }
    @keyframes move-line {
      0% {
        scale: 0 1;
      }
      80%,
      100% {
        scale: 1 1;
      }
    }
  }
  @container opportunities (min-width:800px) {
    .spread .workspace-layout {
      display: grid;
      grid-template-columns: clamp(335px, 31%, 439px) minmax(0, 1fr);
      gap: clamp(19px, 2.4cqi, 42px);
      align-items: start;
    }
    .spread .queue {
      --space: calc(var(--crm-desktop-header-height, 76px) + 35px);
      display: flex;
      flex-direction: column;
      position: sticky;
      top: 15px;
      min-width: 0;
      height: calc(100dvh - var(--space));
      min-height: 445px;
    }
    .spread .queue > * {
      flex: none;
    }
    .spread .queue .queue-scroll {
      margin-inline: 0;
    }
    .workspace.spread .queue .queue-scroll {
      flex: 1 1 auto;
      min-height: 150px;
      overflow: auto;
      max-height: none;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      padding: 3px 6px 5px 0;
      scroll-padding-block: 16px;
      scrollbar-color: var(--color-text-faint) transparent;
    }
    .spread .queue .pagination {
      margin-top: 5px;
      flex-shrink: 0;
      min-height: 44px;
      font-size: 13px;
      gap: 5px;
      justify-content: flex-end;
      align-items: center;
      flex-wrap: nowrap;
    }
    .spread .queue .pagination .page-indicator {
      margin-right: auto;
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      font-variant-numeric: tabular-nums;
    }
    .spread .queue .pagination .range:not(:empty) {
      display: inline;
      color: var(--color-text);
      font-weight: 620;
    }
    .spread .queue .pagination .pages {
      color: var(--color-text-muted);
      font-size: 12px;
    }
    .spread .queue .pagination a {
      height: 44px;
      width: 44px;
      background: var(--color-bg-1);
      border-radius: 24px;
    }
    .spread .queue .pagination a span {
      display: none;
    }
    .spread .stepper .next .entity-label {
      display: inline;
    }
    .spread .queue .pagination a:hover {
      background: var(--color-bg-3);
    }
    .spread .queue .pagination a:global([data-crm-press]) {
      color: var(--brand-text);
    }
    .spread .queue .pagination a:focus-visible {
      outline: 2px solid var(--brand-focus);
      outline-offset: -2px;
    }
    .spread .queue .pagination a {
      border-radius: 24px;
      padding-inline: 8px;
      font-size: 13px;
    }
    .spread .queue .work-head {
      margin-bottom: 5px;
      gap: 5px;
      flex-wrap: wrap;
    }
    .spread .queue .work-tools {
      gap: 4px;
      flex-wrap: wrap;
    }
    .spread .work-tools .settings span,
    .spread .detail-title,
    .spread .return-narrow {
      display: none;
    }
    .spread .return-wide,
    .spread .reader.preview {
      display: block;
    }
    .spread .work-strip {
      margin-bottom: 12px;
    }
    .spread .queue-query {
      grid-template-rows: 1fr;
      visibility: visible;
      opacity: 1;
    }
    .spread .queue .work-head .refine-toggle {
      background: var(--color-bg-1);
      border-radius: 50%;
      min-width: 44px;
      padding: 0;
    }
    .spread .queue .work-head .refine-toggle:hover {
      background: var(--color-bg-3);
    }
    .spread .queue .work-head .refine-toggle.engaged {
      color: var(--brand-text);
      background: var(--brand-faint);
    }
    .spread .reader {
      animation: none;
      border-left: 1px solid var(--color-border);
      padding-inline-start: clamp(21px, 2.6cqi, 44px);
      min-height: calc(100dvh - var(--crm-desktop-header-height) - 40px);
    }
    .spread .stepper {
      margin-bottom: 16px;
    }
    .spread .stepper a {
      min-height: 44px;
      margin-block: 0;
    }
    .spread .stepper .next {
      margin-right: 0;
    }
    .spread .applied {
      margin-bottom: 8px;
      font-size: 13px;
    }
    .spread .queue .filter-line select {
      min-width: 0;
    }
  }
  @media (max-width: 767px) {
    .workspace.spread:not(.reading) {
      padding-top: 1px;
    }
  }
  @media (max-height: 700px) {
    .workspace.spread,
    .workspace.spread:not(.reading) {
      padding-top: 6px;
    }
    @media (max-width: 767px) {
      .workspace.spread:not(.reading) {
        padding-top: 1px;
      }
    }
    @container opportunities (min-width:800px) {
      .spread .stepper {
        margin-bottom: 9px;
      }
      .spread .queue {
        --space: calc(var(--crm-desktop-header-height, 76px) + 18px);
      }
      .spread .work-strip {
        margin-bottom: 7px;
      }
      .spread .pagination {
        margin: 0;
      }
    }
  }
  @media (max-height: 515px) {
    .workspace.spread .queue {
      position: static;
      height: auto;
    }
    .workspace.spread .queue .queue-scroll {
      max-height: 80dvh;
    }
  }
  @container queue (max-width:405px) {
    .spread .mobile-label {
      display: inline;
    }
    .spread .wide-label {
      display: none;
    }
    .spread .work-tools:has(.refresh) {
      order: 3;
      flex: 1 0 100%;
      justify-content: space-between;
    }
    .spread .work-head:has(.refresh):not(:has(.intake-new)) .refine-toggle {
      margin-left: auto;
    }
    .spread .work-tools .refresh {
      margin-left: auto;
    }
    .spread .pagination a span {
      display: none;
    }
  }
  @container opportunities (min-width:800px) {
    .spread .reader:focus-visible {
      outline: none;
    }
    .spread .reader:focus-visible :global(.summary .buyer h2) {
      text-decoration: underline;
      text-decoration-color: var(--brand-focus);
      text-underline-offset: 0.18em;
      text-decoration-thickness: 2px;
    }
  }
  :global(::view-transition-group(request-face)) {
    border-radius: 50%;
    overflow: hidden;
  }
  @media (min-width: 850px) and (min-height: 516px) {
    :global(.main-content:has(.workspace.spread)) {
      padding-bottom: 0;
    }
    .workspace.spread {
      padding-bottom: 0;
    }
    @container opportunities (min-width:800px) {
      .spread .workspace-layout {
        --pane-height: calc(100dvh - var(--crm-desktop-header-height, 76px) - 25px);
        height: var(--pane-height);
      }
      .workspace.spread .workspace-layout .queue,
      .workspace.spread .workspace-layout .reader {
        position: relative;
        top: auto;
        height: 100%;
        min-height: 0;
        overflow-x: clip;
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
        scrollbar-color: var(--color-border-strong) transparent;
      }
      .workspace.spread .workspace-layout .reader {
        scroll-padding-block: 16px;
        scrollbar-gutter: stable;
        padding-inline-end: 10px;
        padding-bottom: 24px;
      }
      .workspace.spread .workspace-layout .queue {
        scrollbar-gutter: auto;
      }
      .workspace.spread .workspace-layout .reader:focus {
        outline: none;
      }
      .workspace.spread .workspace-layout .queue .queue-scroll {
        min-height: 112px;
      }
    }
    @media (max-height: 700px) {
      @container opportunities (min-width:800px) {
        .spread .workspace-layout {
          --pane-height: calc(100dvh - var(--crm-desktop-header-height, 76px) - 7px);
        }
      }
    }
  }
</style>
