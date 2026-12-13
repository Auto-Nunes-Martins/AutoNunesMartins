<script lang="ts">
  import '$lib/styles/vehicleStateTags.css';
  import { onMount, tick, untrack, type Snippet } from 'svelte';
  import { scale, slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { disclosureMotion } from '$lib/photos/reorderMotion';
  import { reusablePhoto } from '$lib/photos/reusablePhoto';
  import { revealPublication } from './revealPublication';
  import { publicationFormats, type PublicationFormat } from './publicationFormats';
  import FacebookPostComposer from './FacebookPostComposer.svelte';
  import FacebookPostManagementPreview from './FacebookPostManagementPreview.svelte';
  import {
    Check,
    ChevronDown,
    Plus,
    Minus,
    Clock3,
    ExternalLink,
    Facebook,
    Globe,
    Globe2,
    History,
    Image as PhotoIcon,
    Images,
    Instagram,
    CarFront,
    Store,
    Pencil,
    Tag,
    RefreshCw,
    SlidersHorizontal,
    Send,
    CircleAlert,
    X,
  } from 'lucide-svelte';
  import {
    facebookCaption,
    facebookKinds,
    facebookTitles,
    type FacebookDetails,
    type FacebookHistory,
    type FacebookKind,
    type FacebookSelection,
  } from '@anm/types';
  import { facebookDestinationStatus, facebookPostUrl, publicationState, publicationDate } from '$lib/vehicles/facebookStatus';
  import { crmPath } from '$lib/paths';
  import { sessionFetch } from '$lib/auth/session';
  import type { SignedVariantPhoto } from '$lib/photos/vehicleImage';

  let {
    id,
    details,
    photos,
    previewPhotos,
    online,
    website,
    allowSocial = true,
    socialOnly = false,
    websiteToggle = false,
    websiteSaved = false,
    channelSummaries = false,
    websiteUpdate = '',
    websiteUnconfirmed = false,
    websitePublished = $bindable(false),
    formatPreview,
    publicationHistory,
    onhistory,
    publicPhotoOverflow = false,
    historyOnly = false,
    editorRevision = 0,
    receipt = '',
    disabled = false,
    enabled = $bindable(false),
    selection = $bindable<FacebookSelection | null>(null),
  }: {
    id: string;
    details: FacebookDetails;
    photos: SignedVariantPhoto[];
    previewPhotos?: SignedVariantPhoto[];
    online: boolean;
    website?: Snippet;
    allowSocial?: boolean;
    socialOnly?: boolean;
    websiteToggle?: boolean;
    websiteSaved?: boolean;
    channelSummaries?: boolean;
    websiteUpdate?: string;
    websiteUnconfirmed?: boolean;
    websitePublished?: boolean;
    publicationHistory?: FacebookHistory | Promise<FacebookHistory | null>;
    onhistory?: (value: FacebookHistory) => void;
    formatPreview?: Snippet<[PublicationFormat]>;
    publicPhotoOverflow?: boolean;
    historyOnly?: boolean;
    editorRevision?: number;
    receipt?: string;
    disabled?: boolean;
    enabled?: boolean;
    selection?: FacebookSelection | null;
  } = $props();
  const titles = { ...facebookTitles, link: 'Ligação «Ver todas as fotos»' };
  let history = $state<FacebookHistory>();
  let opened = $state(false),
    working = $state(false),
    loading = $state(false),
    lookupFailed = $state(false),
    commandError = $state('');
  let requestId = $state('');
  let cardsPreview = $state(false);
  let retryingKind = $state<FacebookHistory['posts'][number]['kind'] | null>(null);
  const historyReady = $derived(Boolean(history || lookupFailed || commandError));
  const websiteLive = $derived(online && !websiteUnconfirmed);
  const websitePending = $derived(
    !websiteUnconfirmed && (websiteToggle ? websitePublished && !websiteSaved : !online),
  );
  const websiteRemoving = $derived(
    !websiteUnconfirmed && websiteToggle && websiteSaved && !websitePublished,
  );
  const websiteChanged = $derived(websiteToggle && websitePublished !== websiteSaved);
  const websiteAction = $derived.by(() => {
    if (websiteUnconfirmed) return 'Alteração por confirmar';
    if (websiteChanged) return websitePublished ? 'Publicar ao guardar' : 'Retirar ao guardar';
    return websitePublished ? websiteUpdate : '';
  });
  let checked = $state({ arrival: true, gallery: true });
  let custom = $state<Partial<Record<FacebookKind, string>>>({});
  let reviewing = $state<FacebookKind | null>(null);
  type Destination = 'website' | 'facebook' | PublicationFormat;
  let viewedSamples = $state<Partial<Record<PublicationFormat, boolean>>>({});
  let destination = $state<Destination | null>(null);
  const icons = { instagram: Instagram, olx: Tag, standvirtual: Store, piscapisca: CarFront };
  const previews = (Object.keys(publicationFormats) as PublicationFormat[]).map(key => ({
    key, label: publicationFormats[key], icon: icons[key],
  }));
  let viewedFacebook = $state(false);
  let galleryOverride = $state<string[] | null>(null);
  const galleryPaths = $derived(
    galleryOverride ?? photos.map((photo) => photo.path),
  );
  function showDestination(value: Destination, button: HTMLButtonElement) {
    const next = destination === value ? null : value;
    if (next && next !== 'website' && next !== 'facebook') viewedSamples[next] = true;
    if (next === 'facebook') {
      viewedFacebook = true;
      reviewing = null;
      opened = false;
    }
    if (next === 'website') {
      const preview = document
        .getElementById(controlsId + '-website')
        ?.querySelector<HTMLDetailsElement>('.publication-preview');
      if (preview) preview.open = false;
    }
    destination = next;
    void frameDisclosure(button);
  }

  function frameDisclosure(button: HTMLButtonElement) {
    if (button.hasAttribute('data-feedback-expansion')) return;
    const panel = document.getElementById(button.getAttribute('aria-controls') ?? '');
    if (panel) revealPublication(button, panel);
  }
  const controlsId = $props.id();
  let generation = 0;
  const endpoint = $derived(crmPath('/viaturas/' + id + '/facebook'));
  const knownHistory = $derived(history ?? (publicationHistory && 'posts' in publicationHistory ? publicationHistory : null));
  const available = (kind: FacebookKind) => !knownHistory?.posts.some((post) => post.kind === kind);
  const selected = (kind: FacebookKind) => checked[kind] && available(kind);
  const invalidGallery = $derived(
    selected('gallery') &&
      (!galleryPaths.length ||
        galleryPaths.some((path) => !photos.some((photo) => photo.path === path))),
  );
  const suggestions = $derived.by(() =>
    enabled
      ? {
          arrival: facebookCaption('arrival', details),
          gallery: facebookCaption('gallery', details),
        }
      : { arrival: '', gallery: '' },
  );
  const chosen = $derived(facebookKinds.filter(selected));
  const problem = $derived(
    !history
      ? 'A confirmar a Página de destino.'
      : !history.page
        ? 'Ainda não há uma Página do Facebook ligada ao CRM.'
        : !facebookKinds.some(available)
          ? 'Os dois posts já têm um pedido. Consulte «Posts e agendamentos».'
          : !chosen.length
            ? 'Escolha um post ou desmarque Facebook.'
            : !photos.length
              ? 'Adicione pelo menos uma fotografia à ficha.'
              : invalidGallery
                ? 'Reveja a seleção da galeria e escolha fotografias disponíveis na ficha.'
                : chosen.some((kind) => !(custom[kind] ?? suggestions[kind]).trim())
                  ? 'Preencha a descrição de cada post selecionado.'
                  : '',
  );
  const facebookAction = $derived.by(() => {
    if (retryingKind) return 'A reenviar…';
    if (!enabled) return '';
    if (loading) return 'A confirmar a Página…';
    if (lookupFailed) return 'Ligação por confirmar';
    if (!history) return 'A confirmar a Página…';
    if (problem) return 'Rever o pedido';
    if (chosen.length > 1) return 'Publicar ao guardar';
    return chosen[0] === 'gallery' ? 'Publicar galeria ao guardar' : 'Publicar anúncio ao guardar';
  });
  $effect(() => {
    selection =
      enabled && !problem && !loading && !lookupFailed && !working && history?.page && requestId
        ? {
            requestId,
            pageId: history.page.id,
            ...(selected('gallery') ? { galleryPaths: [...galleryPaths] } : {}),
            ...Object.fromEntries(chosen.map((kind) => [kind, custom[kind]?.trim() ?? null])),
          }
        : null;
  });
  async function load() {
    if (!allowSocial) return;
    const current = ++generation;
    loading = true;
    try {
      const response = await sessionFetch(endpoint, { cache: 'no-store' });
      if (!response.ok) throw Error();
      const data = (await response.json()) as FacebookHistory;
      if (current === generation) {
        history = data;
        onhistory?.(data);
        lookupFailed = false;
      }
    } catch {
      if (current === generation) lookupFailed = true;
    } finally {
      if (current === generation) loading = false;
    }
  }
  async function retryLookup(button: HTMLButtonElement) {
    const fallback = controlsId + (opened ? '-history-toggle' : '-facebook-opt-in');
    await load();
    await tick();
    if (document.activeElement === document.body)
      (button.isConnected ? button : document.getElementById(fallback))?.focus({ preventScroll: true });
  }

  function toggle(value: boolean) {
    enabled = value;
    reviewing = null;
    if (value) {
      checked = { arrival: true, gallery: true };
      requestId = crypto.randomUUID();
      void load();
    }
  }
  function selectPost(kind: FacebookKind, value: boolean) {
    // The channel switch opts into both formats. Selecting a format directly
    // opts into that format alone, even on the first click.
    if (!enabled && value) {
      toggle(true);
      checked = { arrival: kind === 'arrival', gallery: kind === 'gallery' };
      return;
    }
    checked[kind] = value;
    if (!value && !facebookKinds.some(selected)) toggle(false);
    if (!value && reviewing === kind) reviewing = null;
  }
  function showHistory() {
    opened = !opened;
    if (opened) void load();
  }
  onMount(() => {
    if (previewPhotos && !enabled && new URLSearchParams(window.location.search).get('facebook') === 'cards') {
      cardsPreview = true;
      destination = 'facebook';
      void load();
    } else if (window.location.hash === '#publicacao-facebook') {
      opened = true;
      destination = 'facebook';
      void load();
    }
    return () => {
      generation++;
    };
  });
  $effect(() => {
    editorRevision;
    custom = {};
    galleryOverride = null;
    reviewing = null;
  });
  $effect(() => {
    if (receipt) void untrack(load);
  });
  $effect(() => {
    if (
      (!receipt && (!opened || (!historyOnly && destination !== 'facebook'))) ||
      working ||
      lookupFailed ||
      !history?.posts?.some((post) => ['preparing', 'queued', 'sending'].includes(post.state))
    )
      return;
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 5000);
    return () => clearInterval(timer);
  });
  async function command(body: object) {
    if (working || disabled) return;
    generation++;
    working = true;
    loading = false;
    commandError = '';
    try {
      const response = await sessionFetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Não foi possível confirmar o pedido.');
      history = data;
      onhistory?.(data);
      opened = true;
      lookupFailed = false;
    } catch (e) {
      commandError = e instanceof Error ? e.message : 'Não foi possível concluir a ação. Consulte as publicações antes de repetir o pedido.';
    } finally {
      working = false;
    }
  }
  async function retryPost(kind: FacebookHistory['posts'][number]['kind']) {
    if (working || disabled) return;
    retryingKind = kind;
    try {
      await command({ action: 'retry', kind, pageId: history?.page?.id });
    } finally {
      retryingKind = null;
    }
  }
  async function closeCardsPreview() {
    cardsPreview = false;
    await tick();
    document.getElementById(controlsId + '-facebook-opener')?.focus({ preventScroll: true });
  }
  function revealDestinationGroup(node: HTMLElement) {
    const summary = node.parentElement;
    const stacked = summary && getComputedStyle(summary).display === 'grid';
    return slide(node, { ...disclosureMotion(300), axis: stacked ? 'y' : 'x' });
  }
</script>

<section id="publicacao-facebook" class="destinations" aria-labelledby={controlsId + '-title'}>
  <header class="heading" class:has-summary={!historyOnly} class:compact-summary={channelSummaries}>
    <h3 id={controlsId + '-title'}><Send size={18} aria-hidden="true" /><span class="heading-divider" aria-hidden="true"></span>
      {historyOnly || socialOnly ? 'Facebook' : 'Destinos de publicação'}
    </h3>
    {#if !historyOnly && allowSocial && !socialOnly}
      <div class="destination-summary-slot">
        {#await history ?? publicationHistory}
          {@render destinationSummary(false)}
        {:then saved}
          {@render destinationSummary(!!saved?.posts?.some((post) => post.kind !== 'link' && post.state === 'published'))}
        {:catch}
          {@render destinationSummary(false)}
        {/await}
      </div>
    {/if}
  </header>
  {#if !historyOnly}
    <div class="channels">
      {#if !socialOnly}<div class="website-channel" class:has-toggle={websiteToggle}>
        <button
          type="button"
          class="channel channel-opener"
          id={controlsId + '-web-toggle'}
          aria-label="Website · detalhes de publicação"
          aria-describedby={controlsId + '-site-state'}
          aria-controls={controlsId + '-website'}
          aria-expanded={destination === 'website'}
          onclick={(e) => showDestination('website', e.currentTarget)}
        >
          <span class="channel-icon website-icon"><Globe2 size={19} aria-hidden="true" /></span>
          <span class="channel-info"><strong>Website</strong>
            <span class="channel-status" class:pending-status={channelSummaries && !!websiteAction}
              class:sr-only={!channelSummaries || !websiteAction} id={controlsId + '-site-state'}>
              {websiteAction || (online ? 'Publicado' : 'Por publicar')}
            </span>
          </span>
          <ChevronDown class="chevron" size={16} aria-hidden="true" />
        </button>
        {#if websiteToggle}
          <label class="opt-in">
            <span>Publicar</span><span class="switch">
              <input
                type="checkbox"
                aria-label="Publicar no Website"
                data-error-field="published"
                data-inline-error="off"
                checked={websitePublished}
                {disabled}
                onchange={(event) => (websitePublished = event.currentTarget.checked)}
              />
              <span class="track" aria-hidden="true"></span>
            </span>
          </label>
        {/if}
      </div>
      <div
        class="fold"
        data-website-panel
        class:expanded={destination === 'website'}
        id={controlsId + '-website'}
        aria-labelledby={controlsId + '-web-toggle'}
        inert={destination !== 'website'}
      >
        <div>
          <div class="website-body">
            {@render website?.()}
          </div>
        </div>
      </div>
      {/if}
      {#if allowSocial}<div class="facebook-channel" class:cards-preview={cardsPreview}>
        <button
          type="button"
          id={controlsId + '-facebook-opener'}
          class="channel channel-opener"
          aria-label={cardsPreview ? 'Facebook · gerir posts' : 'Facebook · detalhes de publicação'}
          aria-describedby={channelSummaries ? controlsId + '-facebook-state' : undefined}
          aria-controls={controlsId + '-facebook'}
          aria-expanded={destination === 'facebook'}
          onclick={(e) => showDestination('facebook', e.currentTarget)}
        >
          <span class="channel-icon facebook-icon"><Facebook size={19} aria-hidden="true" /></span>
          <span class="channel-info"><strong>Facebook</strong>
            {#if channelSummaries}
              <span class="channel-status" class:pending-status={!!facebookAction} id={controlsId + '-facebook-state'}>
                {#if facebookAction}{facebookAction}
                {:else}{#await history ?? publicationHistory then saved}{facebookDestinationStatus(saved)}{/await}{/if}
              </span>
            {/if}
          </span>
          {#if cardsPreview}
            <span class="manage-label"><SlidersHorizontal size={15} aria-hidden="true" />Gerir posts <ChevronDown class="chevron" size={16} aria-hidden="true" /></span>
          {:else}<ChevronDown class="chevron" size={16} aria-hidden="true" />{/if}
        </button>
        {#if !cardsPreview}<label class="opt-in"
          ><span>Publicar</span><span class="switch">
            <input
              type="checkbox"
              id={controlsId + '-facebook-opt-in'}
              aria-label="Facebook"
              data-error-field="facebook"
              data-inline-error="off"
              checked={enabled}
              disabled={disabled || working}
              onchange={(e) => toggle(e.currentTarget.checked)}
            />
            <span class="track" aria-hidden="true"></span>
          </span></label
        >{/if}
      </div>
      <div
        class="fold"
        id={controlsId + '-facebook'}
        class:expanded={destination === 'facebook'}
        inert={destination !== 'facebook'}
      >
        <div>
          <div class="facebook-body">
            {#if cardsPreview && previewPhotos}
              <FacebookPostManagementPreview
                history={history ?? (publicationHistory && 'posts' in publicationHistory ? publicationHistory : null)}
                photos={previewPhotos} {details} {loading} unavailable={lookupFailed} onback={() => void closeCardsPreview()}
              />
            {:else}
            <div class="plan-heading">
              <h4>{!facebookKinds.some(available) ? 'Publicações da viatura' : enabled ? (socialOnly ? 'Para enviar' : 'Ao guardar a viatura') : 'O que quer publicar?'}</h4>
              {#if enabled && history?.page && !lookupFailed}
                <span class="page-name">Página · {history.page.name}</span>
              {/if}
            </div>
            {#if enabled && lookupFailed && !opened}
              {@render lookupNotice(false)}
            {/if}
            <div class="composer">
              {#each facebookKinds as kind}
                {@const on = enabled && selected(kind)}
                {@const expanded = on && reviewing === kind}
                {@const reviewId = controlsId + '-review-' + kind}
                {@const detailId = controlsId + '-detail-' + kind}
                {@const timeId = controlsId + '-timing-' + kind}
                {@const thumbs = !viewedFacebook && destination !== 'facebook' ? [] : kind === 'arrival' ? photos.slice(0, 1)
                  : galleryPaths.slice(0, 3).flatMap((path) => photos.find((photo) => photo.path === path) ?? [])}
                <div class="post" class:included={on} class:current={expanded}>
                  <label class="post-choice">
                    <span class="post-image" class:strip={thumbs.length > 1} class:trio={thumbs.length === 3}>
                      {#each thumbs as photo (photo.path)}
                        {#if photo.url}<img use:reusablePhoto={{ photo }} alt="" />
                        {:else}<PhotoIcon size={16} aria-hidden="true" />{/if}
                      {:else}<Images size={22} aria-hidden="true" />{/each}
                    </span>
                    <span class="post-info">
                      <strong>{facebookTitles[kind]}</strong>
                      <span class="detail" id={detailId}>
                        {#if !available(kind)}Pedido no histórico
                        {:else if !photos.length}Sem fotografias
                        {:else if kind === 'arrival'}Fotografia principal
                        {:else if galleryOverride === null}Todas as fotografias ({photos.length})
                        {:else}{galleryPaths.length} de {photos.length} fotografias{/if}
                      </span>
                    </span>
                    <input type="checkbox" checked={on}
                      disabled={disabled || working || !available(kind)}
                      aria-label={facebookTitles[kind]}
                      aria-describedby={on ? detailId + ' ' + timeId : detailId}
                      onchange={(e) => selectPost(kind, e.currentTarget.checked)}
                    />
                  </label>
                  {#if on}
                    <div class="post-options" transition:slide={disclosureMotion(240)}>
                      <span class="timing" id={timeId} aria-live={kind === 'gallery' ? 'polite' : undefined}>
                        <Clock3 size={14} aria-hidden="true" />
                        {kind === 'gallery' && selected('arrival') ? '24 horas após a confirmação do anúncio' : 'Agora, ao confirmar'}
                      </span>
                      <button type="button" class="post-opener" id={reviewId + '-opener'}
                        aria-expanded={expanded} aria-controls={reviewId}
                        aria-label={'Rever texto e fotografias · ' + facebookTitles[kind]}
                        onclick={(event) => {
                          reviewing = expanded ? null : kind;
                          void frameDisclosure(event.currentTarget);
                        }}
                      >
                        {#if expanded}<ChevronDown size={15} aria-hidden="true" />Fechar
                        {:else}<Pencil size={14} aria-hidden="true" />Editar{/if}
                      </button>
                    </div>
                  {/if}
                </div>
                <div class="review-slot" id={reviewId} inert={!expanded}>
                  {#if expanded}<div class="review-body" transition:slide={disclosureMotion(320)}>
                    <FacebookPostComposer
                      {kind}
                      pageName={history?.page?.name}
                      {photos}
                      paths={galleryPaths}
                      caption={custom[kind] ?? suggestions[kind]}
                      manual={custom[kind] !== undefined}
                      disabled={disabled || working}
                      oncaption={(text) => (custom[kind] = text)}
                      onreset={() => { delete custom[kind]; }}
                      onpaths={(paths) => (galleryOverride = paths)}
                    />
                    {#if publicPhotoOverflow && kind === 'gallery'}<p class="help">
                      Para o Facebook, estão disponíveis as primeiras 20 fotografias elegíveis da ficha.
                    </p>{/if}
                  </div>{/if}
                </div>
              {/each}
            </div>
            {#if enabled && problem && !lookupFailed}
              <div class="confirm"><p class="help" role="status">{problem}</p></div>
            {/if}
            {#if socialOnly && enabled}<button class="retry-lookup" type="button" disabled={!selection || working} onclick={() => selection && command({ action: 'enqueue', selection })}>{working ? 'A enviar…' : 'Enviar para o Facebook'}</button>{/if}
            {@render publicationHistoryPanel()}

            {/if}
          </div>
        </div>
      </div>
      {/if}
      {#if formatPreview && allowSocial}
        {#each previews as channel}
          <div class="sample-row">
            <button
              type="button"
              class="channel channel-opener sample-channel"
              aria-label={channel.label + ' · pré-visualização'}
              aria-expanded={destination === channel.key}
              aria-controls={controlsId + '-' + channel.key}
              onclick={(e) => showDestination(channel.key, e.currentTarget)}
            >
              <span
                class="channel-icon"
                class:instagram={channel.key === 'instagram'}
                class:classified={channel.key !== 'instagram'} data-format={channel.key}><channel.icon size={19} /></span
              >
              <span class="channel-info">
                <strong>{channel.label}</strong>
                <span id={controlsId + '-' + channel.key + '-state'}>Só pré-visualização</span>
              </span>
              <ChevronDown class="chevron" size={16} aria-hidden="true" />
            </button>
            <label class="opt-in">
              <span class="switch">
                <input
                  type="checkbox"
                  aria-label={'Publicar no ' + channel.label}
                  aria-describedby={controlsId + '-' + channel.key + '-state'}
                  disabled
                />
                <span class="track" aria-hidden="true"></span>
              </span>
            </label>
          </div>
          <div
            id={controlsId + '-' + channel.key}
            class="fold"
            class:expanded={destination === channel.key}
            inert={destination !== channel.key}
          >
            <div>
              <div
                class="sample-body"
                class:instagram={channel.key === 'instagram'}
                class:classified={channel.key !== 'instagram'} data-format={channel.key}
              >
                {#if viewedSamples[channel.key]}<div>
                    {@render formatPreview(channel.key)}
                  </div>{/if}
              </div>
            </div>
          </div>
        {/each}
      {/if}
    </div>
  {:else}{@render publicationHistoryPanel()}
  {/if}
</section>

{#snippet destinationSummary(facebookLive: boolean)}
    <div class="destination-summary vehicle-publication-frame" role="group" aria-label="Resumo dos destinos" aria-live="polite">
      {#if websiteLive || facebookLive}
        <div class="destination-group">
          <span class="destination-label">Publicado em</span>
          <div class="destination-list">
            {#if websiteLive}{@render destinationBadge('Website', 'published')}{/if}
            {#if facebookLive}{@render destinationBadge('Facebook', 'published')}{/if}
          </div>
        </div>
      {/if}
      {#if websitePending || enabled}
        <div class="destination-group" transition:revealDestinationGroup>
          <span class="destination-label">A publicar</span>
          <div class="destination-list">
            {#if websitePending}{@render destinationBadge('Website', 'planned')}{/if}
            {#if enabled}{@render destinationBadge('Facebook', 'planned')}{/if}
          </div>
        </div>
      {/if}
      {#if websiteRemoving}
        <div class="destination-group" transition:revealDestinationGroup>
          <span class="destination-label">A retirar</span>
          <div class="destination-list">
            {@render destinationBadge('Website', 'removing')}
          </div>
        </div>
      {/if}
    </div>
{/snippet}

{#snippet destinationBadge(channel: 'Website' | 'Facebook', state: 'published' | 'planned' | 'removing')}
  {@const label = state === 'planned'
    ? channel + ' selecionado para publicação'
    : state === 'removing' ? channel + ' a retirar ao guardar' : channel + ' publicado'}
  <span
    class="summary-icon vehicle-publication-glyph"
    class:web={channel === 'Website'}
    class:fb={channel === 'Facebook'}
    class:planned={state === 'planned'}
    class:removing={state === 'removing'}
    role="img"
    aria-label={label}
    title={label}
    transition:scale={{
      start: 0.72,
      duration: disclosureMotion().duration ? 260 : 0,
      easing: cubicOut,
    }}
  >
    {#if channel === 'Website'}<Globe size={23} aria-hidden="true" />{:else}<Facebook
        size={23}
        aria-hidden="true"
      />{/if}
    {#if state === 'planned'}
      <span class="addition-mark" aria-hidden="true"><Plus size={8} strokeWidth={2.5} /></span>
    {:else if state === 'removing'}
      <span class="removal-mark" aria-hidden="true"><Minus size={10} strokeWidth={2.5} /></span>
    {/if}
  </span>
{/snippet}

{#snippet lookupNotice(forHistory: boolean)}
  <div class="lookup-notice">
    <p role="status">
      {loading
        ? 'A tentar novamente…'
        : forHistory
          ? 'Não foi possível carregar os posts.'
          : 'Não foi possível confirmar a Página.'}
    </p>
    <button type="button" class="retry-lookup" disabled={loading || working} onclick={(event) => void retryLookup(event.currentTarget)}>
      <RefreshCw size={13} aria-hidden="true" /> Tentar novamente
    </button>
  </div>
{/snippet}

{#snippet publicationHistoryPanel()}
  {#if receipt}<p class="help" role="status">{receipt}</p>{/if}
  <div class="history-section">
    <button
      type="button"
      class="history-toggle"
      id={controlsId + '-history-toggle'}
      aria-expanded={opened}
      aria-busy={opened && !historyReady}
      aria-controls={opened && historyReady ? controlsId + '-history' : undefined}
      onclick={showHistory}
    >
      <span class="history-icon"><History size={16} aria-hidden="true" /></span>
      <strong>Posts e agendamentos</strong>
      {#if opened && !historyReady}
        <span class="history-loading"><RefreshCw size={15} aria-hidden="true" /></span>
      {:else}
        <ChevronDown size={15} aria-hidden="true" />
      {/if}
    </button>
    {#if opened && !historyReady}
      <span class="sr-only" role="status">A carregar posts…</span>
    {/if}
    {#if opened && historyReady}
      <div id={controlsId + '-history'} class="history-panel" transition:slide={disclosureMotion(320)}>
        {#if lookupFailed}{@render lookupNotice(true)}{/if}
        {#if commandError}<p class="feedback" role="alert">{commandError}</p>{/if}
        {#if history && (!lookupFailed || history.posts.length)}
          <div class="history" aria-live="polite">
            {#each history.posts.filter((post) => post.kind !== 'link' || !['waiting', 'cancelled'].includes(post.state)) as post (post.kind)}
              {@const url = facebookPostUrl(post.remoteId)}
              {@const retrying = retryingKind === post.kind}
              {@const due = !post.dueAt || Date.parse(post.dueAt) <= Date.now()}
              {@const inProgress = post.state === 'preparing' || post.state === 'sending' || (post.state === 'queued' && due)}
              {@const busy = retrying || (!lookupFailed && inProgress)}
              <div class="record" data-state={retrying ? 'queued' : post.state} data-progress={busy ? 'active' : undefined}>
                <span class="record-icon" aria-hidden="true">
                  {#if busy}<RefreshCw size={15} class="record-spinner" />
                  {:else if post.state === 'failed' || post.state === 'review'}<CircleAlert
                      size={15}
                    />{:else if post.state === 'cancelled'}<X
                      size={15}
                    />{:else if post.state === 'published'}<Check size={15} />{:else}<Clock3
                      size={15}
                    />{/if}
                </span>
                <div class="record-info">
                  <strong>{titles[post.kind]}</strong>
                  <span>{retrying ? 'A pedir novo envio…' : publicationState(post)}</span>
                  {#if post.publishedAt}<small>{publicationDate.format(new Date(post.publishedAt))}</small
                    >{/if}
                  {#if post.detail && !retrying}
                    <p class:publication-note={post.state === 'published'}>{post.detail}</p>
                  {/if}
                </div>
                <div class="record-actions">
                  {#if url && post.kind !== 'link'}<a href={url} target="_blank" rel="noreferrer"
                      >Abrir post <ExternalLink size={12} /></a
                    >{/if}
                  {#if post.kind === 'gallery' && ['waiting', 'queued', 'preparing', 'failed'].includes(post.state)}
                    <button
                      class="text-button record-cancel"
                      type="button"
                      disabled={working || disabled}
                      onclick={() => void command({ action: 'cancel', pageId: history?.page?.id })}
                      >Cancelar galeria</button
                    >
                  {/if}
                  {#if post.state === 'failed'}<button
                      class="text-button record-retry"
                      type="button"
                      disabled={working || disabled}
                      onclick={() => void retryPost(post.kind)}
                      >{retrying ? 'A reenviar…' : post.kind === 'link'
                        ? 'Tentar atualizar ligação'
                        : 'Tentar enviar novamente'}</button
                    >{/if}
                  {#if post.state === 'review'}<button
                      class="text-button"
                      type="button"
                      disabled={working || disabled}
                      onclick={() =>
                        void command({ action: 'reconcile', kind: post.kind, pageId: history?.page?.id })}
                      >Verificar publicação na Página</button
                    >{/if}
                </div>
              </div>
            {:else}<p class="help">
                {history.page
                  ? 'Ainda não há posts publicados nem agendados para esta viatura.'
                  : 'A Página do Facebook ainda não está configurada.'}
              </p>{/each}
          </div>
        {/if}
      </div>
    {/if}
  </div>
{/snippet}

<style>
  .destinations {
    --ease: cubic-bezier(0.22, 0.68, 0.12, 1);
    scroll-margin-top: calc(var(--crm-sticky-offset, 76px) + 130px);
    min-width: 0;
    padding: clamp(12px, 2.4cqi, 28px);
    display: grid;
    gap: 14px;
    color: var(--color-text);
    background: var(--color-bg-1);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-card);
  }
  .destination-summary {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    --summary-group-spacing: 19px;
    max-width: 100%;
    padding: var(--summary-block-padding) 13px;
  }
  .destination-summary:not(:has(> .destination-group)) { display: none; }
  .destination-group {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .destination-group + .destination-group {
    margin-inline-start: var(--summary-group-spacing);
  }
  .destination-label {
    color: var(--color-text);
    font: 650 13px/1.3 var(--font-sans);
    white-space: nowrap;
  }
  .destination-list {
    display: flex;
    align-items: center;
    border-inline-start: 1px solid var(--color-border-strong);
    padding-inline-start: 12px;
  }
  .destination-list > * + * {
    margin-inline-start: 8px;
  }
  .summary-icon {
    flex: none;
  }
  .summary-icon {
    width: 44px;
    height: var(--summary-icon-height);
    box-shadow: 0 0 15px color-mix(in srgb, currentColor 21%, transparent);
  }
  .summary-icon.web {
    color: var(--color-website);
  }
  .summary-icon.fb {
    color: var(--color-info);
  }
  .summary-icon.planned {
    border-style: dashed;
    background: var(--color-bg-0);
    box-shadow: 0 0 14px color-mix(in srgb, currentColor 16%, transparent);
  }
  .summary-icon.removing {
    position: relative;
    border: 1px dashed color-mix(in srgb, var(--color-warning) 68%, var(--color-border));
    background: var(--color-bg-0);
    box-shadow: none;
  }
  .removal-mark {
    position: absolute;
    inset-block-end: 3px;
    inset-inline-end: 3px;
    display: grid;
    place-items: center;
    width: 13px;
    height: 13px;
    border: 1px solid currentColor;
    border-radius: 50%;
    background: var(--color-bg-0);
    color: var(--color-warning);
  }
  .addition-mark {
    display: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .summary-icon.planned :global(svg) {
      animation: destination-glow 360ms ease-out;
    }
    @keyframes destination-glow {
      40% {
        filter: drop-shadow(0 0 7px currentColor);
      }
    }
  }
  @container publication (max-width: 540px) {
    .destination-summary { --summary-group-spacing: 13px; padding-inline: 10px; }
    .destination-group { gap: 8px; }
    .destination-list { padding-inline-start: 8px; }
  }
  @container publication (max-width: 450px) {
    .destination-summary { display: grid; min-width: min(100%, 185px); }
    .destination-group { display: grid; grid-template-columns: 86px minmax(0, 1fr); }
    .destination-group + .destination-group { margin-inline-start: 0; margin-block-start: 8px; }
  }
  .heading,
  .confirm,
  .record-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .heading {
    --destination-title-size: clamp(19px, 2.3cqi, 25px);
    justify-content: space-between;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--color-border);
  }
  .heading.has-summary {
    --summary-icon-height: 43px;
    --summary-block-padding: 9px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .destination-summary-slot {
    display: grid;
    align-items: center;
    justify-items: end;
    min-width: 0;
    min-height: calc(var(--summary-icon-height) + 2 * var(--summary-block-padding) + 2px);
  }
  @container publication (max-width: 620px) {
    .heading.has-summary { grid-template-columns: minmax(0, 1fr); }
  }
  .heading.compact-summary {
    --summary-icon-height: 34px;
    --summary-block-padding: 5px;
    grid-template-columns: minmax(0, 1fr) auto;
    padding-bottom: 8px;
  }
  .compact-summary .destination-summary {
    display: flex;
    flex-wrap: nowrap;
    min-width: 0;
    align-items: center;
    padding-inline: 10px;
    --summary-group-spacing: 13px;
  }
  .compact-summary .destination-group {
    display: flex;
    gap: 9px;
    margin-block-start: 0;
  }
  .compact-summary .destination-label {
    font: 600 12px/1.4 var(--font-sans);
  }
  .compact-summary .destination-list {
    padding-inline-start: 9px;
  }
  .compact-summary .destination-list > * + * {
    margin-inline-start: 6px;
  }
  .compact-summary .summary-icon {
    position: relative;
    width: calc(var(--summary-icon-height) + 2px);
    border-radius: 6px;
    box-shadow: none;
  }
  .compact-summary .summary-icon > :global(svg) {
    width: 20px;
    height: 20px;
  }
  .compact-summary .removal-mark {
    width: 11px;
    height: 11px;
    inset-block-end: 1px;
    inset-inline-end: 1px;
  }
  .compact-summary .removal-mark :global(svg) {
    width: 8px;
    height: 8px;
  }
  @container publication (max-width: 730px) {
    .heading.compact-summary {
      --summary-icon-height: 28px;
      --summary-block-padding: 3px;
    }
    .compact-summary .destination-summary {
      padding-inline: 6px;
    }
    .compact-summary .summary-icon > :global(svg) {
      width: 18px;
      height: 18px;
    }
    .compact-summary .destination-label {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .compact-summary .destination-list {
      padding-inline-start: 0;
      border-inline-start: 0;
    }
    .compact-summary .destination-group + .destination-group {
      margin-inline-start: 4px;
      padding-inline-start: 4px;
      border-inline-start: 1px solid var(--color-border);
    }
    .compact-summary .addition-mark {
      position: absolute;
      inset-block-end: 1px;
      inset-inline-end: 1px;
      display: grid;
      place-items: center;
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: var(--color-bg-0);
    }
  }
  @container publication (max-width: 360px) {
    .heading.compact-summary { gap: 5px; }
    .compact-summary h3 { gap: 5px; }
    .compact-summary .heading-divider { display: none; }
    .compact-summary .summary-icon { width: 26px; }
    .compact-summary .destination-summary:has(.destination-group:nth-child(3)) .summary-icon {
      width: 21px;
    }
  }
  .heading-divider { width: 1.5px; height: 18px; background: var(--color-red); flex: none; }
  h3 {
    display: flex;
    align-items: center;
    gap: 9px;
    font: 650 var(--destination-title-size)/1.2 var(--font-display);
    margin: 0;
  }
  .channels {
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-0);
  }
  .channel {
    --accent: var(--color-website);
    width: 100%;
    min-width: 0;
    min-height: 64px;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    text-align: left;
    padding: 11px clamp(10px, 1.6cqi, 20px);
    border-radius: inherit;
    cursor: pointer;
  }
  .channel-info,
  .post-info {
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .facebook-channel.cards-preview { padding-right: 0; }
  .manage-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding-inline-start: 12px;
    border-inline-start: 1px solid var(--color-border);
    color: var(--color-text-muted);
    font-size: 12px;
    white-space: nowrap;
  }
  .channel-info strong {
    font: 650 17px/1.25 var(--font-display);
  }
  .channel-info > span,
  .detail,
  .help,
  .record-info > :not(strong),
  .page-name {
    color: var(--color-text-muted);
    font-size: 12px;
    line-height: 1.45;
  }
  .channel-status:empty { display: none; }
  .channel-info > .pending-status { color: var(--color-warning); }
  .help,
  .page-name,
  .feedback {
    margin: 0;
  }
  .channel-icon {
    display: grid;
    place-items: center;
    color: var(--accent);
    background: color-mix(in srgb, currentColor 11%, transparent);
    width: 37px;
    height: 37px;
    border-radius: 10px;
  }
  .website-channel.has-toggle,
  .sample-row,
  .facebook-channel {
    display: flex;
    align-items: center;
    padding-right: 12px;
  }
  .website-channel.has-toggle,
  .sample-row,
  .facebook-channel {
    gap: 10px;
    border-radius: var(--radius-card);
  }
  .website-channel.has-toggle .opt-in,
  .sample-row .opt-in,
  .facebook-channel .opt-in {
    padding-inline: 10px 0;
    border-left: 1px solid var(--color-border);
  }
  .facebook-channel,
  .sample-row {
    border-top: 1px solid var(--color-border);
  }
  .website-channel.has-toggle .channel,
  .sample-row .channel {
    flex: 1;
  }
  .facebook-channel .channel {
    --accent: var(--color-info);
    flex: 1;
    grid-template-columns: auto minmax(0, 1fr) auto;
    position: relative;
  }
  .channel-info strong {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .channel :global(.chevron) {
    color: var(--color-text-muted);
  }
  .channel[aria-expanded='true'] :global(.chevron) {
    transform: rotate(180deg);
  }
  .channel:is(:hover, :focus-visible),
  .channel[aria-expanded='true'] {
    background: color-mix(in srgb, var(--accent) 6%, transparent);
  }
  .sample-channel:has(.instagram),
  .sample-body.instagram {
    --accent: light-dark(#af285e, #ff86ab);
  }
  .sample-channel:has(.classified),
  .sample-body.classified {
    --accent: var(--color-success);
  }
  .timing,
  .text-button,
  .record a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .opt-in {
    display: flex;
    flex: 0 0 103px;
    justify-content: flex-end;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    font: 600 12px var(--font-sans);
    cursor: pointer;
  }
  .switch {
    display: grid;
    align-items: center;
    width: 38px;
    height: 44px;
    position: relative;
  }
  .switch input:disabled {
    cursor: not-allowed;
  }
  .opt-in:has(input:disabled) {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .switch input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }
  .track {
    display: flex;
    align-items: center;
    padding: 2px;
    width: 38px;
    height: 21px;
    pointer-events: none;
    border: 1px solid var(--color-text-muted);
    border-radius: 30px;
    background: var(--color-bg-2);
  }
  .track::before {
    content: '';
    width: 15px;
    height: 15px;
    border-radius: 50%;
    background: var(--color-text-muted);
  }
  .switch input:checked + .track {
    background: var(--color-info);
    border-color: var(--color-info);
  }
  .website-channel .switch input:checked + .track {
    background: var(--color-website);
    border-color: var(--color-website);
  }
  .switch input:checked + .track::before {
    transform: translateX(17px);
    background: var(--color-bg-0);
  }
  .fold {
    display: grid;
    grid-template-rows: 0fr;
    visibility: hidden;
  }
  .fold.expanded {
    grid-template-rows: 1fr;
    visibility: visible;
  }
  .fold.expanded:global([data-feedback-open]) {
    transition: none;
  }
  .fold > div {
    min-height: 0;
    overflow: clip;
  }
  .website-body,
  .facebook-body,
  .sample-body {
    --accent: var(--color-info);
    margin: 0 10px 14px clamp(28px, 3.2cqi, 39px);
    padding: 8px clamp(8px, 1.4cqi, 18px) 8px;
    border-left: 2px solid color-mix(in srgb, var(--accent) 55%, var(--color-border));
  }
  .website-body {
    --accent: var(--color-website);
  }
  .facebook-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  .plan-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .plan-heading h4 { font: 650 15px/1.35 var(--font-sans); letter-spacing: -.015em; }
  .page-name { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sample-channel:has([data-format="standvirtual"]), .sample-body[data-format="standvirtual"] { --accent: var(--color-warning); }
  .sample-channel:has([data-format="piscapisca"]), .sample-body[data-format="piscapisca"] { --accent: var(--color-info); }
  .facebook-body .history-toggle { width: 100%; padding-inline: 0 12px; }
  .facebook-body .history-toggle strong { font-size: 14px; }
  .facebook-body .history-section { padding-top: 12px; }
  .facebook-body .history-panel { padding-top: 12px; }
  .facebook-body .record {
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-bg-1);
    padding: 14px;
  }
  .facebook-body .record + .record { margin-top: 8px; }
  .facebook-body .record::before { display: none; }
  .facebook-body .record-info strong { font-family: var(--font-sans); font-size: 14px; }
  .facebook-body .record-actions :is(a, button) { padding: 6px 10px; min-height: 36px; border-radius: var(--radius-btn); background: var(--color-bg-2); }
  .composer {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    align-items: start;
  }
  .post {
    grid-row: 1;
    min-width: 0;
    background: var(--color-bg-1);
    border-radius: var(--radius-card);
    border: 1px solid var(--color-border);
  }
  .post:has(.post-choice:hover):not(:has(input:disabled)) { background: var(--color-bg-2); border-color: var(--color-border-strong); }
  .post.included { border-color: color-mix(in srgb, var(--color-info) 34%, var(--color-border)); }
  .post.current { border-color: color-mix(in srgb, var(--color-info) 68%, var(--color-border)); }
  .post-choice {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) 18px;
    align-items: center;
    cursor: pointer;
    padding: 14px;
    gap: 14px;
  }
  .post-choice input {
    width: 18px;
    height: 18px;
    padding: 0;
    margin: 0;
    cursor: inherit;
    accent-color: var(--color-info);
  }
  @media (forced-colors: none) {
    .post-choice input {
      appearance: none;
      display: grid;
      place-items: center;
      border-radius: 4px;
      border: 1px solid var(--color-text-muted);
      background: var(--color-bg-0);
    }
    .post-choice input:checked { background: var(--color-text); border-color: var(--color-text); }
    .post-choice input::before {
      content: '';
      width: 9px;
      height: 5px;
      border: solid var(--color-bg-0);
      border-width: 0 0 2px 2px;
      transform: translateY(-1px) rotate(-45deg) scale(.5);
      opacity: 0;
    }
    .post-choice input:checked::before { opacity: 1; transform: translateY(-1px) rotate(-45deg); }
    .post-choice input:focus-visible { outline: 2px solid var(--color-info); outline-offset: 3px; }
  }
  .post-info { gap: 4px; }
  .post-info strong { font: 650 15px/1.35 var(--font-sans); letter-spacing: -.015em; }
  .post-image {
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    place-items: center;
    overflow: hidden;
    width: clamp(80px, 10cqi, 126px);
    aspect-ratio: 1.55;
    border-radius: 5px;
    color: var(--color-text-muted);
    background: var(--color-bg-0);
  }
  .post-image img { width: 100%; height: 100%; object-fit: cover; }
  .post-image.strip { grid-template-columns: 1fr 1fr; gap: 2px; }
  .post-image.trio { grid-template: repeat(2, minmax(0, 1fr)) / minmax(0, 1.8fr) minmax(0, 1fr); }
  .post-image.trio :first-child { grid-row: span 2; }
  .post-options {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 7px 10px 7px 14px;
    border-top: 1px solid var(--color-border);
  }
  .timing { color: var(--color-text-muted); font: 500 12px/1.4 var(--font-sans); }
  .timing :global(svg) { flex: none; }
  .post-opener {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-width: 84px;
    min-height: 36px;
    padding-inline: 9px;
    border-radius: var(--radius-btn);
    background: var(--color-bg-2);
    color: var(--color-text);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
  .post-opener:is(:hover, :focus-visible, [aria-expanded='true']) { background: var(--color-bg-3); }
  .post-opener[aria-expanded='true'] :global(svg) { transform: rotate(180deg); }
  .review-slot { grid-column: 1 / -1; grid-row: 2; min-width: 0; }
  .review-slot:empty { display: none; }
  .review-body { min-width: 0; }
  @media (prefers-reduced-motion: no-preference) {
    .post-choice input, .post { transition: background-color 180ms ease, border-color 180ms ease; }
    .post-choice input::before { transition: opacity 140ms ease, transform 180ms var(--ease-brand); }
    .post-opener { transition: background-color 180ms ease; }
    .post-image { transition: filter 240ms ease; }
    .post:not(.included):not(:hover) .post-image { filter: saturate(.72); }
  }
  @container publication (max-width: 775px) {
    .composer { grid-template-columns: minmax(0, 1fr); gap: 8px; }
    .post, .review-slot { grid-row: auto; }
    .post-choice { gap: 10px; padding: 10px; }
    .post-opener { min-height: 40px; }
    .post-options { padding: 6px 8px 6px 10px; }
    .plan-heading { flex-wrap: wrap; gap: 4px; }
  }
  @container publication (max-width: 420px) {
    .post-image { width: 60px; aspect-ratio: 1.2; }
    .post-info strong { font-size: 14px; }
    .timing :global(svg) { display: none; }
    .post-opener { min-width: 72px; padding: 6px; }
  }
  .confirm {
    justify-content: flex-end;
  }
  .confirm .help {
    flex: 1 1 210px;
  }
  .history-section {
    padding-block-start: 8px;
    border-top: 1px solid var(--color-border);
  }
  .history-toggle {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 9px;
    max-width: 100%;
    min-height: 44px;
    padding: 6px 9px;
    border-radius: var(--radius-btn);
    text-align: left;
    color: var(--color-text);
    cursor: pointer;
  }
  .history-icon {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    color: var(--color-info);
    background: color-mix(in srgb, var(--color-info) 9%, transparent);
    border-radius: var(--radius-btn);
  }
  .history-toggle strong { font-size: 13px; font-weight: 600; }
  .history-toggle > :global(svg), .history-loading { color: var(--color-text-muted); }
  .history-loading { width: 15px; height: 15px; }
  @keyframes history-loading { to { transform: rotate(360deg); } }
  .history-toggle[aria-expanded='true'] > :global(svg) { transform: rotate(180deg); }
  .history-toggle:is(:hover, :focus-visible, [aria-expanded='true']) {
    background: var(--color-bg-2);
  }
  .history-panel { min-width: 0; padding-block-start: 8px; }
  .history-panel > :is(.feedback, .help) { padding: 4px 9px; }
  .lookup-notice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 14px;
    padding: 7px 10px;
    border: 1px solid color-mix(in srgb, var(--color-info) 19%, var(--color-border));
    border-radius: var(--radius-btn);
    background: color-mix(in srgb, var(--color-info) 5%, var(--color-bg-0));
  }
  .lookup-notice p {
    flex: 1 1 160px;
    color: var(--color-text-muted);
    font-size: 12px;
    line-height: 1.45;
  }
  .retry-lookup {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
    color: var(--color-info);
    font-size: 12px;
    font-weight: 600;
  }
  .retry-lookup:hover:not(:disabled) { text-decoration: underline; }
  .text-button:hover,
  .record a:hover {
    color: var(--color-info);
  }
  .history {
    display: grid;
  }
  .record {
    display: grid;
    position: relative;
    grid-template-columns: 26px minmax(0, 1fr) auto;
    align-items: start;
    gap: 8px 12px;
    padding: 9px 0;
  }
  .record:not(:last-child)::before {
    content: '';
    position: absolute;
    top: 32px;
    bottom: -12px;
    left: 12px;
    width: 1px;
    background: var(--color-border-strong);
  }
  .record-icon {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--color-bg-2);
    color: var(--color-text-muted);
  }
  .record[data-state='published'] .record-icon {
    color: var(--color-success);
  }
  .record:is([data-state='failed'], [data-state='review']) .record-icon {
    color: var(--color-warning);
  }
  .record[data-state='queued'] .record-icon {
    color: var(--color-info);
  }
  .record-info {
    display: grid;
    gap: 2px;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  .publication-note {
    color: var(--color-text-muted);
    font-size: 12px;
  }
  .record-actions {
    gap: 8px;
  }
  .text-button,
  .record a {
    width: fit-content;
    color: var(--color-text-muted);
    font-weight: 600;
    font-size: 12px;
    min-height: 32px;
    cursor: pointer;
  }
  .text-button:is(.record-cancel, .record-retry) {
    box-shadow: none;
  }
  .text-button:is(.record-cancel, .record-retry):not(:disabled):is(:hover, :focus-visible) {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .text-button.record-cancel:not(:disabled):is(:hover, :focus-visible) {
    color: var(--color-danger);
  }
  .text-button.record-retry:not(:disabled):is(:hover, :focus-visible) {
    color: var(--color-info);
  }
  .feedback {
    color: var(--color-danger);
    font-size: 13px;
  }
  button:disabled,
  .post-choice:has(input:disabled) {
    opacity: 0.6;
    cursor: not-allowed;
  }
  :is(button, input, a):focus-visible,
  .switch input:focus-visible + .track {
    outline: 2px solid var(--color-text-muted);
    outline-offset: 2px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .fold {
      transition:
        grid-template-rows 320ms cubic-bezier(0.45, 0, 0.55, 1),
        visibility 0s 320ms;
    }
    .fold.expanded {
      transition-delay: 0s;
    }
    .post,
    .channel,
    .facebook-channel,
    .history-toggle,
    .track {
      transition:
        background-color 240ms,
        border-color 240ms,
        color 240ms;
    }
    .history-loading, .record-icon :global(.record-spinner) { animation: history-loading 900ms linear infinite; }
    .track::before,
    .history-toggle > :global(svg) {
      transition: transform 240ms var(--ease);
    }
  }
  @container publication (max-width:480px) {
    .channel {
      gap: 8px;
      min-height: 60px;
      padding: 9px 8px;
    }
    .channel-icon {
      width: 30px;
      height: 32px;
    }
    .channel-info strong {
      font-size: 16px;
    }
    .channel-info > span { font-size: 11px; }
    .website-channel.has-toggle,
    .sample-row,
    .facebook-channel {
      padding-right: 7px;
    }
    .opt-in {
      flex: 0 0 52px;
      flex-direction: column-reverse;
      justify-content: center;
      gap: 1px;
      font-size: 11px;
    }
    .switch {
      height: 23px;
    }
    .website-body,
    .facebook-body,
    .sample-body {
      margin: 0 4px 10px 9px;
      padding-inline: 7px 2px;
    }
    .record {
      grid-template-columns: 26px minmax(0, 1fr);
    }
    .record-actions {
      grid-column: 2;
    }
  }
</style>
