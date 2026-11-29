<script lang="ts">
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
</script>

<section class="contacts" aria-label="Contactos do site">
  <h4>Contactos do site</h4>
  <ul>
    {#each items as item (item.id)}
      <li>
        <span class="mail"><Mail size={16} aria-hidden="true" /></span>
        <div class="request">
          <strong>{item.name}</strong>
          <p>{item.subject}</p>
          <time datetime={item.createdAt}>{timestamp(item.createdAt)}</time>
          <div class="actions">
            {#if item.draftKey}
              <a href={crmPath('/tarefas/nova?contacto=' + encodeURIComponent(item.draftKey))} onclick={onNavigate}>Criar tarefa</a>
            {/if}
            <button type="button" disabled={!!deletingId} onclick={() => onSeen(item.id)} aria-label={'Marcar contacto de ' + item.name + ' como visto'}>Marcar como visto</button>
            <button type="button" disabled={!!deletingId} onclick={() => onDelete(item.id)} aria-label={'Eliminar aviso de ' + item.name + ' para toda a equipa'}>
              Eliminar para todos
            </button>
          </div>
        </div>
      </li>
    {/each}
  </ul>
</section>

<style>
  .contacts { padding: .85rem 1rem .7rem; border-bottom: 1px solid var(--color-border); }
  h4 { font-size: .85rem; font-weight: 650; margin: 0 0 .4rem; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; gap: .65rem; padding: .55rem 0; }
  li + li { border-top: 1px solid var(--color-border); }
  .mail { display: grid; flex: none; place-items: center; width: 2rem; height: 2rem; border-radius: .5rem; background: color-mix(in srgb, var(--color-info) 12%, transparent); color: var(--color-info); }
  .request { min-width: 0; flex: 1; overflow-wrap: anywhere; }
  strong, p { font-size: .83rem; }
  p, time, button { color: var(--color-text-muted); }
  time { display: block; font-size: .7rem; margin-top: .2rem; }
  .actions { display: flex; align-items: center; gap: .8rem; margin-top: .25rem; flex-wrap: wrap; }
  .actions :is(a, button) { display: inline-flex; align-items: center; min-height: 32px; font-size: .75rem; }
  a { font-weight: 650; text-decoration: underline; text-underline-offset: 3px; }
  button:hover { color: var(--color-text); text-decoration: underline; }
  button:disabled { opacity: .65; }
</style>
