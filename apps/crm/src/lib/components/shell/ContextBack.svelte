<script lang="ts">
  import { ArrowLeft } from 'lucide-svelte';
  import { crmPath } from '$lib/paths';
  import type { PageReturn } from '$lib/lists/navigationContext';

  let { parent, href = parent.href }: { parent: PageReturn; href?: string } = $props();
  const accessibleName = $derived(parent.label.startsWith('Ficha ')
    ? `Voltar à ${parent.label.toLowerCase()}`
    : `Voltar a ${parent.label}`);
</script>

<a class="context-back" href={crmPath(href)} aria-label={accessibleName} title={accessibleName}>
  <ArrowLeft size={16} aria-hidden="true" />
  <span data-location-label class:full={!!parent.compact}>{parent.label}</span>
  {#if parent.compact}<span data-location-label class="short">{parent.compact}</span>{/if}
</a>
<span class="divider" data-location-divider aria-hidden="true">›</span>
<span data-location-label aria-current="page">{parent.title}</span>

<style>
  .context-back {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    gap: 8px;
    font-weight: 500;
    color: var(--color-text-muted);
    text-decoration: none;
    border-radius: var(--radius-btn);
  }
  .context-back:is(:hover, :focus-visible) { color: var(--color-text); }
  .context-back:focus-visible { outline: 2px solid var(--color-red); outline-offset: 3px; }
  .divider { color: var(--color-text-faint); font-size: 15px; }
  [aria-current] {
    font-weight: 650;
    letter-spacing: -.01em;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .short { display: none; }
  @container (max-width: 900px) {
    .divider, [aria-current] { display: none; }
  }
  @container (max-width: 338px) {
    .full { display: none; }
    .short { display: inline; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .context-back { transition: color 170ms ease-out; }
    .context-back :global(svg) { transition: transform 190ms var(--ease-brand); }
    .context-back:is(:hover, :focus-visible) :global(svg) { transform: translateX(-3px); }
  }
</style>
