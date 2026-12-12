<script lang="ts">
  import { slide } from 'svelte/transition';
  import { disclosureMotion } from '$lib/photos/reorderMotion';
  import { ArrowLeft, ArrowUpRight, CalendarClock, Camera, Check, Images, Pencil, Plus, Trash2 } from 'lucide-svelte';
  import { facebookCaption, facebookKinds, facebookTitles, type FacebookDetails, type FacebookHistory, type FacebookKind } from '@anm/types';
  import Button from '$lib/components/common/Button.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import { facebookPostUrl, publicationState } from '$lib/vehicles/facebookStatus';
  import type { SignedVariantPhoto } from '$lib/photos/vehicleImage';
  import FacebookPostComposer from './FacebookPostComposer.svelte';

  let { history, photos, details, loading, unavailable, onback }: {
    history?: FacebookHistory | null;
    photos: SignedVariantPhoto[];
    details: FacebookDetails;
    loading: boolean;
    unavailable: boolean;
    onback: () => void;
  } = $props();

  type Post = FacebookHistory['posts'][number];
  type LocalStatus = 'published' | 'scheduled' | 'removed' | 'cancelled';
  type PostState = LocalStatus | 'empty' | 'busy' | 'attention';
  type Content = { caption: string; paths: string[] };
  type Draft = Content & { kind: FacebookKind; mode: 'new' | 'published' | 'scheduled' };

  let changes = $state<Partial<Record<FacebookKind, { state: LocalStatus; content?: Content }>>>({});
  let editor = $state<Draft | null>(null);
  let confirmation = $state<{ kind: FacebookKind; remove: boolean } | null>(null);
  let confirmOpen = $state(false);
  let feedback = $state('');
  const id = $props.id();

  function stateOf(post?: Post): PostState {
    if (!post) return 'empty';
    if (post.state === 'published' || post.state === 'cancelled') return post.state;
    if (post.state === 'failed' || post.state === 'review') return 'attention';
    if (post.state === 'waiting' || (post.state === 'queued' && post.dueAt && Date.parse(post.dueAt) > Date.now())) return 'scheduled';
    return 'busy';
  }

  const rows = $derived(facebookKinds.map((kind) => {
    const remote = history?.posts.find((post) => post.kind === kind);
    const local = changes[kind];
    const state = local?.state ?? stateOf(remote);
    const label = state === 'empty' ? 'Por publicar' : state === 'removed' ? 'Removido' :
      local?.state === 'scheduled' ? (remote && stateOf(remote) === 'scheduled' ? publicationState(remote) : 'Agendado') : local?.state === 'cancelled' ? 'Envio cancelado' :
      local?.state === 'published' ? 'Publicado' : remote ? publicationState(remote) : 'Por publicar';
    const url = state === 'published' ? facebookPostUrl(remote?.remoteId ?? null) : null;
    return { kind, state, label, url };
  }));

  function edit(kind: FacebookKind, mode: Draft['mode']) {
    const content = changes[kind]?.content;
    editor = { kind, mode, caption: content?.caption ?? facebookCaption(kind, details),
      paths: content ? [...content.paths] : photos.slice(0, kind === 'arrival' ? 1 : photos.length).map((photo) => photo.path) };
    feedback = '';
  }

  function saveDraft(draft: Draft, state: 'published' | 'scheduled') {
    changes[draft.kind] = { state, content: { caption: draft.caption.trim(), paths: [...draft.paths] } };
    feedback = draft.mode === 'new' ? 'Publicação simulada.' :
      state === 'scheduled' ? 'Alterações ao agendamento simuladas.' : 'Edição do post simulada.';
    editor = null;
  }

  function confirmChange(kind: FacebookKind, remove: boolean) {
    confirmation = { kind, remove };
    confirmOpen = true;
  }
</script>

<section class="management" aria-label="Pré-visualização da gestão de posts">
  <header class="management-header">
    <div>
      <h4>Publicações da Página</h4>
      <p>{history?.page?.name ? history.page.name + ' · ' : ''}Pré-visualização interativa. As alterações são simuladas.</p>
    </div>
    <button class="version" type="button" onclick={onback}><ArrowLeft size={15} aria-hidden="true" />Versão atual</button>
  </header>

  {#if loading && !history}
    <p class="load-note" role="status">A carregar publicações…</p>
  {:else}
  {#if unavailable && !history}<p class="load-note" role="status">Histórico indisponível. Podes experimentar com um exemplo.</p>{/if}
  <div class="post-list">
    {#each rows as { kind, state, label, url } (kind)}
      {@const Icon = kind === 'arrival' ? Camera : Images}
      {@const draft = editor?.kind === kind ? editor : null}
      <section class="post-card" data-state={state} aria-labelledby={id + '-' + kind}>
        <div class="post-header">
          <span class="post-icon"><Icon size={18} aria-hidden="true" /></span>
          <div class="post-title">
            <h5 id={id + '-' + kind}>{facebookTitles[kind]}</h5>
            <span class="state-pill">
              {#if state === 'published'}<Check size={13} aria-hidden="true" />
              {:else if state === 'scheduled'}<CalendarClock size={13} aria-hidden="true" />{/if}
              {label}
            </span>
          </div>
          {#if state === 'published' || state === 'scheduled' || ['empty', 'removed', 'cancelled'].includes(state)}
            <div class="post-controls">
              {#if state === 'published' || state === 'scheduled'}
                {#if !draft}
                  <div class="post-actions">
                    {#if url}<a href={url} rel="noopener noreferrer" target="_blank">Abrir post <ArrowUpRight size={14} aria-hidden="true" /></a>{/if}
                    <button class="remove-action" type="button" onclick={() => confirmChange(kind, state === 'published')}>
                      {#if state === 'published'}<Trash2 size={14} aria-hidden="true" />Remover do Facebook{:else}Cancelar envio{/if}
                    </button>
                  </div>
                {/if}
                <Button variant="outline" size="sm" onclick={() => edit(kind, state)}>
                  <Pencil size={14} aria-hidden="true" />{state === 'published' ? 'Editar publicação' : 'Editar agendamento'}
                </Button>
              {:else}
                <Button variant="outline" size="sm" onclick={() => edit(kind, 'new')}>
                  <Plus size={14} aria-hidden="true" />{state === 'empty' ? 'Preparar publicação' : 'Criar novo post'}
                </Button>
              {/if}
            </div>
          {/if}
        </div>
        {#if draft}
          <div transition:slide={disclosureMotion(260)}>
          <div class="draft-note">
            {draft.mode === 'published'
              ? 'Texto de exemplo. A substituição de fotografias publicadas ainda precisa de validação.'
              : 'Pré-visualização com as fotografias atuais da ficha.'}
          </div>
          <FacebookPostComposer
            {kind} {photos} paths={draft.paths} caption={draft.caption} pageName={history?.page?.name}
            photosEditable={draft.mode !== 'published'} manual={draft.caption !== facebookCaption(kind, details)} disabled={false}
            oncaption={(value) => (draft.caption = value)} onpaths={(paths) => (draft.paths = paths)}
            onreset={() => (draft.caption = facebookCaption(kind, details))}
          />
          <div class="composer-actions">
            <Button variant="ghost" size="sm" onclick={() => (editor = null)}>Cancelar edição</Button>
            {#if kind === 'gallery' && draft.mode === 'new'}
              <Button variant="outline" size="sm" disabled={!draft.caption.trim() || !draft.paths.length} onclick={() => saveDraft(draft, 'scheduled')}>Simular agendamento</Button>
            {/if}
            <Button size="sm" disabled={!draft.caption.trim() || (draft.mode !== 'published' && !draft.paths.length)} onclick={() => saveDraft(draft, draft.mode === 'scheduled' ? 'scheduled' : 'published')}>
              {draft.mode === 'new' ? 'Simular publicação' : 'Guardar simulação'}
            </Button>
          </div>
          </div>
        {/if}
      </section>
    {/each}
  </div>
  {/if}
  {#if feedback}<p class="feedback" role="status"><Check size={15} aria-hidden="true" />{feedback}</p>{/if}
</section>

<ConfirmDialog
  bind:open={confirmOpen}
  title={confirmation?.remove ? 'Simular remoção do post?' : 'Simular cancelamento do envio?'}
  message={confirmation?.remove ? 'Numa remoção real, o post e as interações seriam eliminados do Facebook.' : 'Num cancelamento real, este post deixaria de estar agendado.'}
  confirmLabel={confirmation?.remove ? 'Simular remoção' : 'Simular cancelamento'}
  tone="danger"
  oncancel={() => (confirmation = null)}
  onconfirm={() => {
    if (!confirmation) return;
    changes[confirmation.kind] = { state: confirmation.remove ? 'removed' : 'cancelled' };
    feedback = confirmation.remove ? 'Remoção simulada.' : 'Cancelamento simulado.';
    editor = null;
    confirmOpen = false;
    confirmation = null;
  }}
/>

<style>
  .management { display: grid; gap: 14px; min-width: 0; }
  .management-header, .post-controls, .post-actions, .composer-actions { display: flex; align-items: center; gap: 10px; }
  .management-header { justify-content: space-between; flex-wrap: wrap; }
  h4, h5, p { margin: 0; }
  h4 { font: 650 18px/1.25 var(--font-display); }
  h5 { font-size: 14px; font-weight: 650; }
  .management-header p, .draft-note, .load-note { color: var(--color-text-muted); font-size: 12px; line-height: 1.5; }
  .management-header p { margin-top: 4px; }
  .version, .post-actions :is(a, button) {
    display: inline-flex; align-items: center; gap: 6px; min-height: 40px;
    padding: 4px 8px; border-radius: var(--radius-btn); font-size: 12px;
    color: var(--color-text-muted); transition: background-color 140ms ease, color 140ms ease;
  }
  .version:hover, .post-actions :is(a, button):hover { background: var(--color-bg-2); color: var(--color-text); }
  :is(.version, .post-actions a, .post-actions button):focus-visible { outline: 2px solid var(--color-text-muted); outline-offset: 2px; }
  .post-list { display: grid; gap: 12px; }
  .post-card { min-width: 0; background: var(--color-bg-0); border: 1px solid var(--color-border); border-radius: var(--radius-card); }
  .post-header { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px 12px; padding: 12px 14px; }
  .post-icon { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border-radius: 9px; color: var(--color-info); background: color-mix(in srgb, var(--color-info) 12%, transparent); }
  .post-title { min-width: 0; }
  .state-pill {
    --state-color: var(--color-text-muted);
    display: inline-flex; align-items: center; gap: 4px; margin-top: 3px; padding: 2px 7px;
    border-radius: 5px; font-size: 11px; font-weight: 600; line-height: 1.4;
    color: var(--state-color); background: color-mix(in srgb, var(--state-color) 10%, transparent);
  }
  [data-state='published'] .state-pill { --state-color: var(--color-success); }
  [data-state='scheduled'] .state-pill, [data-state='busy'] .state-pill { --state-color: var(--color-info); }
  [data-state='attention'] .state-pill { --state-color: var(--color-warning); }
  .post-controls { justify-content: flex-end; flex-wrap: wrap; gap: 4px 10px; }
  .post-controls :global(button) { font-family: var(--font-sans); font-size: 12px; letter-spacing: normal; text-transform: none; }
  .post-actions { flex-wrap: wrap; justify-content: flex-end; gap: 0 3px; }
  .composer-actions { justify-content: flex-end; flex-wrap: wrap; border-top: 1px solid var(--color-border); }
  .post-actions .remove-action { color: var(--color-danger); }
  .composer-actions { padding: 10px 14px; }
  .draft-note { padding: 0 14px 12px; }
  .feedback { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--color-success); }
  @container publication (max-width: 650px) {
    .post-header { grid-template-columns: auto minmax(0, 1fr); }
    .post-controls { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
    .post-controls > :global(button) { grid-row: 1; justify-self: end; }
    .post-actions { grid-row: 2; }
  }
  @media (prefers-reduced-motion: reduce) { .version, .post-actions :is(a, button) { transition: none; } }
</style>
