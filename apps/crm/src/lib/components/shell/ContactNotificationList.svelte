<script lang="ts">
  import { tick } from 'svelte';
  import { Mail, Plus, Check, Trash2 } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  interface Item {
    draftKey?: string | null;
    id: string;
    name: string;
    subject: string;
    createdAt: string;
  }
  let {
    items,
    onDelete,
    onSeen,
    onNavigate,
    deletingId = '',
  }: { onSeen: (id: string) => void; onNavigate?: (event: MouseEvent) => void; items: Item[]; onDelete: (id: string) => void; deletingId?: string } = $props();
  const timestamp = (value: string) =>
    new Date(value).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' });
  let expanded = $state(false);
  let extra = $state<HTMLUListElement>();
  const moreId = $props.id();
  async function toggleMore() {
    expanded = !expanded;
    if (expanded) {
      await tick();
      extra?.firstElementChild?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }
</script>

{#snippet contact(item: Item)}
  <li>
    <div class="heading">
      <span class="mail"><Mail size={18} aria-hidden="true" /></span>
      <div class="request"><strong>{item.subject}</strong><p>{item.name}</p></div>
      <time datetime={item.createdAt}>{timestamp(item.createdAt)}</time>
    </div>
    <div class="actions">
      <a class="create" href={crmPath('/tarefas/nova?' + (item.draftKey ? 'contacto=' + encodeURIComponent(item.draftKey) : 'aviso=' + encodeURIComponent(item.id)))} onclick={onNavigate}><Plus size={16} aria-hidden="true" />Criar tarefa</a>
      <button class="seen icon-action" data-tip="Marcar como visto" type="button" disabled={!!deletingId} onclick={() => onSeen(item.id)} aria-label={'Marcar contacto de ' + item.name + ' como visto'}><Check size={18} aria-hidden="true" /></button>
      <button class="remove icon-action" data-tip="Eliminar para todos" type="button" disabled={!!deletingId} onclick={() => onDelete(item.id)} aria-label={'Eliminar aviso de ' + item.name + ' para toda a equipa'}><Trash2 size={16} aria-hidden="true" /></button>
    </div>
  </li>
{/snippet}

<section class="contacts" aria-label="Contactos do site">
  <h4>Contactos do site</h4>
  <ul>{#each items.slice(0, 3) as item (item.id)}{@render contact(item)}{/each}</ul>
  {#if items.length > 3}
    <button class="more" type="button" aria-expanded={expanded} aria-controls={moreId} onclick={toggleMore}>
      {expanded ? 'Mostrar menos' : 'Mostrar mais ' + (items.length - 3)}
    </button>
    <ul hidden={!expanded} id={moreId} bind:this={extra}>
      {#if expanded}{#each items.slice(3) as item (item.id)}{@render contact(item)}{/each}{/if}
    </ul>
  {/if}
</section>

<style>
  .contacts { padding: .85rem .9rem; border-bottom: 1px solid var(--color-border); }
  h4 { margin: 0 0 .55rem; font-size: .85rem; font-weight: 650; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { padding: .95rem; border: 1px solid var(--color-border-strong); border-radius: .75rem; background: color-mix(in srgb, var(--color-text) 2%, transparent); }
  li + li { margin-top: .65rem; }
  .heading { display: flex; align-items: center; gap: .65rem; }
  .mail { display: grid; place-items: center; flex: none; width: 2.35rem; height: 2.35rem; border-radius: .65rem; color: var(--color-info); background: color-mix(in srgb, var(--color-info) 12%, transparent); }
  .request { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  strong { display: block; font-size: .95rem; font-weight: 650; line-height: 1.3; }
  p { margin-top: .12rem; color: var(--color-text-muted); font-size: .83rem; }
  time { max-width: 5rem; text-align: end; color: var(--color-text-muted); font-size: .72rem; font-variant-numeric: tabular-nums; }
  .actions { display: flex; align-items: center; gap: .15rem; margin-top: .65rem; padding-top: .35rem; border-top: 1px solid var(--color-border); }
  .create, .icon-action, .more { display: inline-flex; align-items: center; justify-content: center; border: 0; background: transparent; box-shadow: none; }
  .create { gap: .35rem; margin-inline-end: auto; min-height: 38px; padding-inline: .2rem .55rem; color: var(--color-text); font-size: .83rem; font-weight: 600; border-radius: .35rem; }
  .icon-action { position: relative; width: 38px; height: 38px; color: var(--color-text-muted); border-radius: 50%; transition: background-color .16s, color .16s; }
  .icon-action::after { content: attr(data-tip); pointer-events: none; position: absolute; z-index: 1; bottom: calc(100% + .1rem); right: 0; padding: .35rem .55rem; border-radius: .4rem; background: var(--color-text); color: var(--color-bg-0); font-size: .73rem; font-weight: 500; white-space: nowrap; visibility: hidden; }
  .icon-action:focus-visible::after { visibility: visible; }
  .more { margin: .3rem 0; min-height: 36px; padding: .3rem .5rem; border-radius: .4rem; font-size: .8rem; color: var(--color-text-muted); }
  @media (hover: hover) {
    .create:hover { text-decoration: underline; text-underline-offset: .2em; }
    .seen:hover, .more:hover { color: var(--color-text); background: color-mix(in srgb, var(--color-text) 7%, transparent); }
    .remove:hover { color: var(--color-danger); background: color-mix(in srgb, var(--color-danger) 8%, transparent); }
    .icon-action:hover::after { visibility: visible; }
  }
  @media (pointer: coarse) { .icon-action { width: 44px; height: 44px; } .create { min-height: 44px; } }
  :is(a,button):focus-visible { outline: 2px solid var(--color-info); outline-offset: 2px; }
  button:disabled { opacity: .55; }
  @media (pointer: coarse) { .more { min-height: 44px; } }
</style>
