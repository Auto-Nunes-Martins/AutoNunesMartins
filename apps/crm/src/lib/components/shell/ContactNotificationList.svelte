<script lang="ts">
  import { ArrowUpRight, Check, Ellipsis, Trash2, X } from 'lucide-svelte';
  import { swipeReveal } from './swipeReveal';
  import { crmPath } from '$lib/paths';
  interface Item {
    opportunityId?: string;
    inboxThreadId?: string;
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
  }: { onSeen: (id: string, row: HTMLLIElement) => void; onNavigate?: (event: MouseEvent) => void; items: Item[]; onDelete: (id: string, row: HTMLLIElement) => void; deletingId?: string } = $props();
  let exposed = $state('');

  function reposition(_node: Element, { from, to }: { from: DOMRect; to: DOMRect }) {
    return {
      duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240,
      easing: (t: number) => 1 - (1 - t) ** 3,
      css: (_t: number, u: number) => `transform: translateY(${(from.top - to.top) * u}px)`,
    };
  }

  const month = new Intl.DateTimeFormat('pt-PT', { month: 'short' });
  const hour = new Intl.DateTimeFormat('pt-PT', { timeStyle: 'short' });
  function initials(name: string) {
    const words = name.trim().split(/\s+/);
    return [words[0]?.[0], words.length > 1 ? words.at(-1)?.[0] : ''].join('').toLocaleUpperCase('pt-PT');
  }
</script>

<section class="contacts" aria-label={items.some((item) => item.inboxThreadId) ? 'Contactos do site e por email' : 'Contactos do site'}>
  <ul>
    {#each items as item (item.id)}
      {@const instant = new Date(item.createdAt)}
      {@const open = exposed === item.id}
      <li
        animate:reposition
        aria-busy={deletingId === item.id}
        class="swipe-row"
        class:open
        use:swipeReveal={{ open, disabled: !!deletingId, toggle: (show) => exposed = show ? item.id : '' }}
      >
        <div class="message swipe-front">
          <div class="heading">
            <span class="initials" aria-hidden="true">
              <span>{initials(item.name)}</span>
              <Check size={18} aria-hidden="true" />
            </span>
            <div class="request swipe-copy">
              <strong>{item.name}</strong>
              <time datetime={item.createdAt} title={instant.toLocaleString('pt-PT')}>
                {instant.getDate()} {month.format(instant).replace(/\.$/, '')} · {hour.format(instant)}
              </time>
            </div>
          </div>
          <p class="swipe-copy">{item.subject}</p>
          <div class="actions">
            <div class="primary swipe-copy">
              <a draggable="false" onclick={onNavigate}
                href={item.opportunityId
                  ? crmPath('/oportunidades?id=' + encodeURIComponent(item.opportunityId) +
                    (item.inboxThreadId ? '&conversa=' + encodeURIComponent(item.inboxThreadId) + '#history-title' : ''))
                  : item.inboxThreadId
                    ? crmPath('/oportunidades?caixa=entrada&email=' + encodeURIComponent(item.inboxThreadId))
                  : crmPath('/tarefas/nova?' + (item.draftKey ? 'contacto=' + encodeURIComponent(item.draftKey) : 'aviso=' + encodeURIComponent(item.id)))}>
                {item.opportunityId ? 'Abrir oportunidade' : item.inboxThreadId ? 'Rever email' : 'Criar tarefa'}
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
              <button type="button" class="seen swipe-fade" inert={open} disabled={!!deletingId}
                onclick={(e) => onSeen(item.id, e.currentTarget.closest('li')!)} aria-label={'Marcar contacto de ' + item.name + ' como visto'}
                title="Marcar como visto"><Check size={15} aria-hidden="true" /> Visto</button>
            </div>
          </div>
          <button type="button" class="more" data-swipe-return aria-expanded={open} aria-label={'Mais ações de ' + item.name}
            title={open ? 'Fechar ações' : 'Mais ações'} disabled={!!deletingId} onclick={() => exposed = open ? '' : item.id}>
            <Ellipsis size={18} aria-hidden="true" />
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div class="swipe-tray" inert={!open} aria-hidden={!open}>
          <button type="button" class="remove" disabled={!!deletingId}
            onclick={(e) => onDelete(item.id, e.currentTarget.closest('li')!)} aria-label={'Eliminar aviso de ' + item.name + ' para toda a equipa'}>
            <Trash2 size={17} aria-hidden="true" /> Eliminar para todos
          </button>
        </div>
      </li>
    {/each}
  </ul>
</section>

<style>
  .contacts { container-type: inline-size; }
  ul { margin: 0; padding: 10px; list-style: none; }
  li {
    --face: color-mix(in srgb, var(--color-bg-1) 54%, var(--color-bg-2));
    --tray: 92px;
    --leading: 48px;
    border-radius: 9px;
    border: 1px solid var(--panel-rule);
    background-color: var(--face);
  }
  li + li { margin-top: 9px; }
  li:focus-within, li.open { border-color: var(--color-border-strong); }
  .message { padding: 14px; background-color: inherit; }
  .heading {
    display: grid;
    grid-template-columns: var(--leading) minmax(0, 1fr);
    cursor: grab;
    align-items: center;
    line-height: 1.4;
  }
  .initials {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: linear-gradient(155deg, var(--panel-highlight), transparent), var(--color-bg-2);
    box-shadow: inset 0 0 0 1px var(--color-border);
    font: 600 13px/1 var(--font-sans);
  }
  .initials span, .initials :global(svg) { grid-area: 1 / 1; }
  .initials :global(svg) { opacity: 0; color: var(--color-success); transform: scale(.75); }
  /* Reserve the drawer's travel so the subject never rewraps under the pointer. */
  .request { margin-right: calc(var(--tray) - var(--leading) + 35px); overflow-wrap: anywhere; }
  strong { display: block; font-size: 14.5px; font-weight: 610; letter-spacing: -.015em; }
  time {
    display: block;
    margin-top: 1px;
    color: var(--color-text-muted);
    font: 460 12px/1.4 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  p {
    margin: 8px 0 0 var(--leading);
    width: calc(100% - var(--tray));
    overflow-wrap: anywhere;
    color: color-mix(in srgb, var(--color-text) 65%, var(--color-text-muted));
    font-size: 13.5px;
    font-weight: 450;
    line-height: 1.48;
  }
  .actions { margin: 12px 0 0 var(--leading); }
  .primary { display: flex; align-items: center; gap: 4px; }
  .message :is(button, a) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 32px;
    gap: 6px;
    padding: 5px 9px;
    border-radius: 6px;
    font: 550 12.5px/1.3 var(--font-sans);
    color: var(--color-text-muted);
  }
  .actions a {
    flex-shrink: 0;
    color: var(--color-text);
    margin-right: auto;
    border: 1px solid var(--color-border);
    background-color: var(--panel-highlight);
  }
  .actions a :global(svg) { color: var(--color-text-muted); flex: none; }
  .message .more { position: absolute; top: 10px; right: 9px; width: 32px; }
  .more :global(svg) { position: absolute; }
  .more[aria-expanded='false'] :global(svg:last-child),
  .more[aria-expanded='true'] :global(svg:first-child) {
    opacity: 0;
    transform: rotate(-35deg) scale(.7);
  }
  .open .more { color: var(--color-text); background: var(--panel-highlight); }
  .remove {
    padding-inline: 10px;
    background: color-mix(in srgb, var(--color-danger) 11%, var(--face));
    color: var(--color-danger);
  }
  @media (hover: hover) {
    li:hover { border-color: var(--color-border-strong); background-color: var(--color-bg-2); }
    .message button:hover { color: var(--color-text); background-color: var(--panel-highlight); }
    .actions a:hover {
      background-color: color-mix(in srgb, var(--color-text) 11%, transparent);
      border-color: var(--color-border-strong);
    }
    .actions a:hover :global(svg) { color: inherit; transform: translate(1px, -1px); }
    .actions .seen:hover { color: var(--color-success); background-color: color-mix(in srgb, currentColor 9%, transparent); }
    .remove:hover { background-color: color-mix(in srgb, var(--color-danger) 17%, var(--face)); }
  }
  li[aria-busy='true'] { cursor: progress; }
  li[aria-busy='true']:not([data-done]) .actions { opacity: .6; }
  li:global([data-done='seen']) .initials span { opacity: 0; }
  li:global([data-done='seen']) .initials :global(svg) { opacity: 1; transform: none; }
  li:global([data-done='seen']) .seen { color: var(--color-success); }
  @media (prefers-reduced-motion: no-preference) {
    li { transition: background-color 170ms ease, border-color 170ms ease; }
    .more :global(svg) { transition: opacity 140ms ease, transform 210ms var(--ease-brand); }
    .initials span, .initials :global(svg) { transition: opacity 100ms ease, transform 165ms var(--ease-brand); }
    .actions { transition: opacity 135ms ease; }
    li[aria-busy='true']:not([data-done]) .actions { transition-delay: 180ms; }
    .actions a :global(svg) { transition: color 160ms ease, transform 175ms var(--ease-brand); }
  }
  @media (pointer: coarse) {
    .message :is(a,button) { min-height: 44px; }
    .message .more { width: 44px; top: 7px; right: 5px; }
  }
  @container (max-width: 369px) {
    ul { padding: 8px; }
    li { --leading: 40px; --tray: 84px; }
    .message { padding: 12px; }
    .initials { width: 31px; height: 31px; }
    .actions { margin-top: 10px; }
    .actions :is(button, a) { font-size: 12px; padding-inline: 7px; }
  }
  @container (max-width: 332px) {
    .actions a :global(svg) { display: none; }
  }
  @container (max-width: 289px) {
    .actions { margin-left: 0; }
    .primary { --leading: 0px; }
  }
</style>
