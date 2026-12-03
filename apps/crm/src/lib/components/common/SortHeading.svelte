<script lang="ts">
  import { ArrowDown, ArrowUp } from 'lucide-svelte';

  let { label, accessibleLabel, direction, onclick }: {
    label: string;
    accessibleLabel: string;
    direction?: 'asc' | 'desc';
    onclick: () => void;
  } = $props();
</script>

<th scope="col" class="sortable-heading" aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : undefined}>
  <button type="button" class="sort-button" aria-label={accessibleLabel} {onclick}>
    <span class="sort-content">
      <span>{label}</span>
      <span class="sort-arrow" aria-hidden="true">
        {#if direction === 'asc'}<ArrowUp size={13} />{:else if direction === 'desc'}<ArrowDown size={13} />{/if}
      </span>
    </span>
  </button>
</th>

<style>
  th.sortable-heading[scope='col'] {
    padding: 4px 8px;
    text-align: right;
  }
  .sort-button {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    width: 100%;
    min-height: 36px;
    border-radius: var(--radius-btn);
    cursor: pointer;
    white-space: nowrap;
    box-shadow: none;
  }
  .sort-content {
    position: relative;
    isolation: isolate;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 9px 13px;
  }
  .sort-content::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: var(--radius-btn);
  }
  .sortable-heading:not([aria-sort]) .sort-content::before {
    /* Keep room for the arrow without tinting its empty slot. */
    inset-inline-end: 18px;
  }
  .sort-arrow {
    display: grid;
    place-items: center;
    flex: 0 0 13px;
    height: 13px;
  }
  .sort-button:is(:hover, :focus-visible) .sort-content::before {
    background: var(--color-bg-2);
  }
  .sortable-heading[aria-sort] .sort-button {
    color: var(--color-red);
  }
  @media (pointer: coarse) {
    .sort-button { min-height: 44px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .sort-button {
      transition: color 140ms ease;
    }
    .sort-content::before { transition: background-color 140ms ease; }
  }
</style>
