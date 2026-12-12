<script lang="ts">
  import { Check, Mail, Trash2 } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  interface Item {
    opportunityId?: string;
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
</script>

{#snippet contact(item: Item)}
  <li>
    <div class="heading">
      <span class="mail"><Mail size={19} aria-hidden="true" /></span>
      <div class="request"><strong>{item.name}</strong><p>{item.subject}</p></div>
      <time datetime={item.createdAt}>{timestamp(item.createdAt)}</time>
    </div>
    <div class="actions">
      {#if item.opportunityId}
        <a class="create" href={crmPath('/oportunidades?id=' + encodeURIComponent(item.opportunityId))} onclick={onNavigate}>Abrir oportunidade</a>
      {:else}
        <a class="create" href={crmPath('/tarefas/nova?' + (item.draftKey ? 'contacto=' + encodeURIComponent(item.draftKey) : 'aviso=' + encodeURIComponent(item.id)))} onclick={onNavigate}>Criar tarefa</a>
      {/if}
      <button class="seen" type="button" disabled={!!deletingId} onclick={() => onSeen(item.id)} aria-label={'Marcar contacto de ' + item.name + ' como visto'} title="Marcar como visto"><Check size={15} aria-hidden="true" /> Visto</button>
      <button class="remove" type="button" disabled={!!deletingId} onclick={() => onDelete(item.id)} aria-label={'Eliminar aviso de ' + item.name + ' para toda a equipa'} title="Eliminar para todos"><Trash2 size={14} aria-hidden="true" /> Eliminar para todos</button>
    </div>
  </li>
{/snippet}

<section class="contacts" aria-label="Contactos do site">
  <h4>Contactos do site</h4>
  <ul>{#each items as item (item.id)}{@render contact(item)}{/each}</ul>
</section>

<style>
  .contacts { container-type: inline-size; padding: .85rem .9rem; border-bottom: 1px solid var(--color-border); }
  h4 { margin: 0 0 .55rem; font-size: .85rem; font-weight: 650; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { padding: .95rem .8rem .65rem; border: 1px solid var(--color-border); border-radius: .65rem; background: var(--color-bg-elevated); }
  li + li { margin-top: .45rem; }
  .heading { display: flex; min-height: 2.9rem; align-items: center; gap: .75rem; }
  .mail { display: grid; flex: none; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: .5rem; background: color-mix(in srgb, var(--color-info) 12%, transparent); color: var(--color-info); }
  .request { min-width: 0; flex: 1; overflow-wrap: anywhere; }
  strong, p { display: block; font-size: .82rem; line-height: 1.35; }
  p, time { color: var(--color-text-muted); }
  time { max-width: 5rem; text-align: end; font-size: .69rem; font-variant-numeric: tabular-nums; }
  .actions { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem; margin-top: .95rem; }
  .actions :is(a,button) { display: inline-flex; align-items: center; justify-content: center; min-height: 32px; padding: .3rem .45rem; border-radius: .4rem; font-size: .73rem; line-height: 1.3; box-shadow: none; }
  .create { margin-inline-end: auto; color: var(--color-text); background: var(--color-bg-elevated); border: 1px solid var(--color-border-strong); font-weight: 650; }
  .seen, .remove { gap: .3rem; color: var(--color-text-muted); }
  @media (hover: hover) {
    .actions .create:hover { border-color: var(--color-text-muted); }
    .seen:hover { color: var(--color-text); background: color-mix(in srgb, var(--color-text) 8%, transparent); }
    .remove:hover { color: var(--color-danger, var(--color-red)); background: color-mix(in srgb, var(--color-red) 10%, transparent); }
  }
  :is(a,button):focus-visible { outline: 2px solid var(--color-text-muted); outline-offset: 2px; }
  button:disabled { opacity: .55; }
  @container (max-width: 15rem) {
    .actions { display: grid; grid-template-columns: auto 1fr; }
    .remove { grid-column: 2; justify-self: end; }
    .seen { justify-self: end; }
  }
  @media (pointer: coarse) { .actions :is(a,button) { min-height: 44px; } }
</style>
