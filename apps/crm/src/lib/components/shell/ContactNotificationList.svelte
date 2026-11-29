<script lang="ts">
  import { tick } from 'svelte';
  import { Mail } from 'lucide-svelte';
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
      <span class="mail"><Mail size={15} aria-hidden="true" /></span>
      <div class="request"><strong>{item.name}</strong><p>{item.subject}</p></div>
      <time datetime={item.createdAt}>{timestamp(item.createdAt)}</time>
    </div>
    <div class="actions">
      <a class="create" href={crmPath('/tarefas/nova?' + (item.draftKey ? 'contacto=' + encodeURIComponent(item.draftKey) : 'aviso=' + encodeURIComponent(item.id)))} onclick={onNavigate}>Criar tarefa</a>
      <button class="seen" type="button" disabled={!!deletingId} onclick={() => onSeen(item.id)} aria-label={'Marcar contacto de ' + item.name + ' como visto'}>Marcar como visto</button>
      <button class="remove" type="button" disabled={!!deletingId} onclick={() => onDelete(item.id)} aria-label={'Eliminar aviso de ' + item.name + ' para toda a equipa'}>Eliminar para todos</button>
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
  li { padding: .65rem; border: 1px solid var(--color-border); border-radius: .65rem; }
  li + li { margin-top: .45rem; }
  .heading { display: flex; align-items: center; gap: .5rem; }
  .mail { display: grid; flex: none; place-items: center; width: 1.9rem; height: 1.9rem; border-radius: .5rem; background: color-mix(in srgb, var(--color-info) 12%, transparent); color: var(--color-info); }
  .request { min-width: 0; flex: 1; overflow-wrap: anywhere; }
  strong, p { display: block; font-size: .82rem; line-height: 1.35; }
  p, time { color: var(--color-text-muted); }
  time { max-width: 5rem; text-align: end; font-size: .69rem; font-variant-numeric: tabular-nums; }
  .actions { display: flex; flex-wrap: wrap; align-items: center; gap: .2rem; margin-top: .45rem; }
  .actions :is(a,button), .more { display: inline-flex; align-items: center; justify-content: center; min-height: 32px; padding: .3rem .45rem; border-radius: .4rem; font-size: .73rem; line-height: 1.3; box-shadow: none; }
  .create { color: var(--color-text); background: var(--color-bg-elevated); border: 1px solid var(--color-border-strong); font-weight: 650; }
  .seen, .remove, .more { color: var(--color-text-muted); }
  .more { margin: .3rem 0; font-weight: 600; }
  @media (hover: hover) {
    .actions .create:hover { border-color: var(--color-text-muted); }
    .seen:hover, .more:hover { color: var(--color-text); background: color-mix(in srgb, var(--color-text) 8%, transparent); }
    .remove:hover { color: var(--color-danger, var(--color-red)); background: color-mix(in srgb, var(--color-red) 10%, transparent); }
  }
  :is(a,button):focus-visible { outline: 2px solid var(--color-info); outline-offset: 2px; }
  button:disabled { opacity: .55; }
  @media (pointer: coarse) { .actions :is(a,button), .more { min-height: 44px; } }
</style>
