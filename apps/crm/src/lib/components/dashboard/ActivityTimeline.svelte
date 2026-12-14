<script lang="ts">
  import { Activity, ArrowUpRight, ChevronDown } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import { activityHref } from '$lib/activity/activityNavigation';
  import { activityStyle, activityContextText } from '$lib/activity/activityPresentation';
  import type { RecentActivityRow } from '$lib/server/dashboard';
  import { formatDate, formatLisbonDateTime } from '$lib/utils/format';
  let { items }: { items: RecentActivityRow[] } = $props();
  let expanded = $state(false);
  let now = $state(Date.now());
  const id = $props.id();
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 30000);
    return () => clearInterval(timer);
  });
  function relative(date: string, now: number) {
    const minutes = Math.floor((now - Date.parse(date)) / 60000);
    if (minutes < 1) return 'Agora';
    if (minutes < 60) return minutes + ' min';
    if (minutes < 1440) return Math.floor(minutes / 60) + ' h';
    return formatDate(date);
  }
</script>

{#snippet entry(item: RecentActivityRow)}
  {@const style = activityStyle(item.type, item.semanticAction)}
  {@const Icon = style.icon}
  {@const href = activityHref(item)}
  {@const context = activityContextText(item)}
  <li>
    {#snippet body()}
      <span class="mark" style:--tone={style.color}><Icon size={16} aria-hidden="true" /></span>
      <div class="detail">
        <strong>{item.message}</strong>
        {#if context}<p>{context}</p>{/if}
        <small
          >{item.actor?.name ?? 'Sistema'} <span>·</span>
          <time datetime={item.createdAt} title={formatLisbonDateTime(item.createdAt) ?? undefined}
            >{relative(item.createdAt, now)}</time
          ></small
        >
      </div>
    {/snippet}
    {#if href}<a class="entry" {href}
        >{@render body()}<ArrowUpRight size={16} aria-hidden="true" /></a
      >
    {:else}<div class="entry">{@render body()}</div>{/if}
  </li>
{/snippet}
<section aria-label="Atividade recente">
  <header>
    <h3>Atividade recente</h3>
    <a href={crmPath('/atividade')}>Histórico <ArrowUpRight size={15} /></a>
  </header>
  {#if items.length}
    <ol>
      {#each items.slice(0, 4) as item (item.id)}{@render entry(item)}{/each}
    </ol>
    {#if items.length > 4}
      <div class="more" {id} class:expanded inert={!expanded}>
        <ol>
          {#each items.slice(4) as item (item.id)}{@render entry(item)}{/each}
        </ol>
      </div>
      <button aria-controls={id} aria-expanded={expanded} onclick={() => (expanded = !expanded)}
        >{expanded ? 'Mostrar menos' : 'Ver mais ' + (items.length - 4)}
        <ChevronDown size={16} /></button
      >
    {/if}
  {:else}
    <div class="empty"><Activity size={24} />Sem atividade recente</div>
  {/if}
</section>

<style>
  section {
    min-width: 0;
    background: var(--color-bg-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    overflow: clip;
    display: flex;
    flex-direction: column;
  }
  header,
  header a,
  button,
  small,
  .entry,
  .empty {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  header {
    justify-content: space-between;
    padding: 18px 20px;
    min-height: 79px;
    border-bottom: 1px solid var(--color-border);
    background: linear-gradient(115deg, var(--color-bg-2), transparent);
  }
  h3 {
    font: 670 17px/1.35 var(--font-sans);
    letter-spacing: -0.03em;
  }
  header a,
  button {
    font: 550 13px/1.5 var(--font-sans);
    color: var(--color-text-muted);
    padding: 8px;
    border-radius: 6px;
    box-shadow: none;
  }
  button {
    width: 100%;
    justify-content: center;
    min-height: 56px;
    border-radius: 0;
    border-top: 1px solid var(--color-border);
    margin-top: auto;
  }
  a:hover,
  button:hover {
    background-color: var(--color-interaction-hover);
    color: var(--color-text);
  }
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
    background: var(--color-control, var(--color-bg-0));
  }
  li {
    position: relative;
  }
  li:not(:last-child)::before {
    position: absolute;
    content: '';
    width: 1px;
    background: var(--color-border);
    left: 35px;
    top: 51px;
    height: calc(100% - 40px);
    pointer-events: none;
  }
  .entry {
    padding: 15px 20px;
    gap: 14px;
    min-height: 76px;
  }
  .mark {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    align-self: start;
    border-radius: 8px;
    flex-shrink: 0;
    background: var(--color-bg-2);
    color: color-mix(in srgb, var(--tone) 65%, var(--color-text));
  }
  .detail {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  strong {
    display: block;
    font: 560 14px/1.45 var(--font-sans);
    letter-spacing: -0.01em;
  }
  small,
  p {
    margin: 4px 0 0;
    font: 500 12px/1.45 var(--font-sans);
    color: var(--color-text-muted);
  }
  small {
    flex-wrap: wrap;
    gap: 3px 7px;
  }
  .entry > :global(svg) {
    color: var(--color-text-muted);
    flex-shrink: 0;
  }
  .entry:hover > :global(svg) {
    color: var(--color-text);
  }
  .empty {
    color: var(--color-text-muted);
    font-size: 14px;
    min-height: 150px;
    flex: 1;
    justify-content: center;
    flex-direction: column;
    background: var(--color-control, var(--color-bg-0));
  }
  .more {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .more ol {
    min-height: 0;
    overflow: clip;
  }
  .expanded {
    grid-template-rows: 1fr;
    opacity: 1;
  }
  button[aria-expanded='true'] :global(svg) {
    rotate: 180deg;
  }
  @media (max-width: 480px) {
    header,
    .entry {
      padding-inline: 14px;
    }
    .entry {
      gap: 10px;
    }
    li:not(:last-child)::before {
      left: 29px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .more {
      transition:
        grid-template-rows 360ms var(--ease-brand),
        opacity 220ms;
    }
    a,
    button,
    .entry > :global(svg),
    button :global(svg) {
      transition:
        background-color 170ms,
        color 170ms,
        translate 180ms var(--ease-brand),
        rotate 260ms var(--ease-brand);
    }
    .entry:hover > :global(svg) {
      translate: 2px -2px;
    }
  }
</style>
