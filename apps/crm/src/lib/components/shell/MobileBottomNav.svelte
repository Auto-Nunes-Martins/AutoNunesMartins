<script lang="ts">
  import { page } from '$app/state';
  import { crmPath } from '$lib/paths';
  import ModuleIcon from './ModuleIcon.svelte';
  import CreateMenu from './CreateMenu.svelte';
  let { desktop = false }: { desktop?: boolean } = $props();
  import { operation } from './destinations';

  const items = $derived(
    operation.filter(({ key }) =>
      key === 'dashboard'
        ? page.data.access?.dashboard !== 'off'
        : key !== 'clientes' || desktop || page.data.access?.dashboard === 'off',
    ),
  );
  const active = $derived(
    items.findIndex(
      ({ key }) =>
        page.url.pathname === crmPath('/' + key) ||
        page.url.pathname.startsWith(crmPath('/' + key + '/')),
    ),
  );
</script>

<div class="travel" class:desktop class:mobile={!desktop}>
  <nav
    class:bottom-nav={!desktop}
    aria-label="Navegação principal"
    style:--n={items.length}
    style:--crm-destination={Math.max(0, active)}
    class:away={active === -1}
  >
    {#each items as { key, label }, i (key)}
      <a
        class="bn-item"
        style:--slot={i}
        class:bn-item-active={i === active}
        aria-current={i === active ? 'page' : undefined}
        href={crmPath('/' + key)}
        aria-label={label}
        title={label}
      >
        <span class="drawing"><ModuleIcon type={key} /><span class="bn-label">{label}</span></span>
        <!-- Only the intersection with the travelling selection receives the opposite ink. -->
        <span class="plate" aria-hidden="true">
          <span class="drawing"
            ><ModuleIcon type={key} /><span class="bn-label" data-label={label}></span></span
          >
        </span>
      </a>
    {/each}
  </nav>
  {#if !desktop}<CreateMenu mobile />{/if}
</div>

<style>
  .travel {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
  }
  .mobile {
    --fab: clamp(50px, 14.7vw, 58px);
    --space: clamp(8px, 2.65vw, 14px);
    position: fixed;
    inset: auto var(--space) calc(env(safe-area-inset-bottom, 0px) + 10px);
    z-index: 23;
    gap: 8px;
    max-width: 510px;
    margin-inline: auto;
    pointer-events: none;
  }
  .mobile::before {
    content: '';
    position: absolute;
    inset: -22px calc(-1 * var(--space)) calc(-12px - env(safe-area-inset-bottom, 0px));
    background: linear-gradient(180deg, transparent 0%, var(--color-bg-0) 30%);
    pointer-events: none;
  }
  @media (min-width: 539px) and (max-width: 767px) {
    .mobile::before {
      --fade: min(64px, 50vw - 255px);
      inset-inline: calc(-1 * var(--fade));
      mask-image: linear-gradient(
        90deg,
        transparent,
        black var(--fade),
        black calc(100% - var(--fade)),
        transparent
      );
    }
  }
  .mobile :global(.create-menu),
  .mobile nav {
    pointer-events: auto;
  }
  nav {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    position: relative;
    isolation: isolate;
    width: 100%;
    border-radius: 100px;
  }
  .bottom-nav {
    --slot-radius: clamp(15px, calc(10vw - 17px), 25px);
    border-radius: calc(var(--slot-radius) + 5px);
    background: var(--island);
    color: var(--island-ink);
    padding: 5px;
    box-shadow:
      0 12px 30px -10px #0a0a1040,
      0 1px 5px #10101614,
      inset 0 1px #ffffff18;
  }
  .plate {
    pointer-events: none;
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    --distance: calc((var(--crm-destination) - var(--slot)) * 100%);
    clip-path: inset(
      0 calc(-1 * var(--distance)) 0 var(--distance) round var(--slot-radius, 100px)
    );
    background: var(--island-ink);
    color: var(--island);
    --nav-pin: var(--brand-on-paper);
  }
  .plate .bn-label::before {
    content: attr(data-label);
  }
  .away .plate {
    visibility: hidden;
  }
  .bn-item {
    min-width: 0;
    min-height: 50px;
    display: grid;
    place-items: center;
    position: relative;
    isolation: isolate;
    text-decoration: none;
    border-radius: var(--slot-radius, 99px);
    color: inherit;
  }
  .drawing {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
  }
  .bn-label {
    font: 675 clamp(10.5px, 2.87vw, 12px)/13px var(--font-sans);
    letter-spacing: 0;
  }
  .bn-item:not(.bn-item-active) .plate {
    --nav-pin: currentColor;
  }
  .desktop {
    flex: 1;
    max-width: 720px;
  }
  .desktop nav {
    padding: 3px;
    --nav-icon-size: 22px;
  }
  .desktop .bn-item {
    min-height: 44px;
  }
  .desktop .drawing {
    flex-direction: row;
    gap: 7px;
  }
  .desktop .bn-label {
    font-size: clamp(12px, 0.97vw, 14px);
    line-height: 18px;
  }
  .desktop .plate {
    background: var(--color-text);
    color: var(--color-bg-0);
    --nav-pin: var(--brand-on-text);
  }
  .bn-item:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -3px;
  }
  .bn-item:focus-visible .plate {
    outline: 2px solid currentColor;
    outline-offset: -3px;
  }
  @media (hover: hover) and (pointer: fine) {
    .bn-item:not(.bn-item-active):hover {
      background: color-mix(in srgb, var(--island-ink) 10%, transparent);
    }
    .desktop .bn-item:not(.bn-item-active):hover {
      background: var(--color-interaction-hover);
    }
  }
  .bn-item:global([data-crm-press]) {
    opacity: 1;
    background: color-mix(in srgb, currentColor 15%, transparent);
  }
  .bn-item:global([data-crm-press]) .plate {
    box-shadow: inset 0 0 0 60px var(--color-interaction-active);
  }
  @media (prefers-reduced-motion: no-preference) {
    nav {
      transition: --crm-destination 335ms cubic-bezier(0.27, 0.86, 0.27, 1);
    }
    .bn-item {
      transition: background-color 0.2s ease;
    }
    .bn-item:global([data-crm-press]) {
      transition-duration: 55ms;
    }
  }
  @media (max-width: 359px) {
    .bottom-nav {
      padding: 4px;
      --nav-icon-size: 22px;
    }
    .mobile {
      gap: 6px;
      --space: 6px;
      --fab: 48px;
    }
    .bn-item {
      min-height: 48px;
    }
    .bn-label {
      font-size: 10.4px;
      font-weight: 650;
    }
  }
  @media (forced-colors: active) {
    .plate {
      display: none;
    }
    .bn-item-active .drawing {
      outline: 2px solid Highlight;
      outline-offset: 3px;
      border-radius: 4px;
    }
  }
  @media (min-width: 768px) {
    .mobile {
      display: none;
    }
  }
  @media (max-width: 767px) {
    .desktop {
      display: none;
    }
  }
  @media (min-width: 768px) and (max-width: 1239px) {
    .desktop nav {
      --nav-icon-size: 22px;
    }
    .desktop .bn-item {
      min-height: 54px;
    }
    .desktop .drawing {
      flex-direction: column;
      gap: 4px;
    }
    .desktop .bn-label {
      font-size: 11.5px;
      line-height: 14px;
    }
  }
  @media (min-width: 900px) and (max-width: 1239px) and (max-height: 750px) {
    .desktop .bn-item {
      min-height: 48px;
    }
    .desktop .drawing {
      gap: 2px;
    }
  }
  @media (min-width: 768px) and (max-width: 899px) {
    .desktop .bn-label {
      display: none;
    }
    .desktop .bn-item {
      min-height: 44px;
    }
  }
  .desktop .bn-item::after {
    position: absolute;
    top: calc(100% + 6px);
    left: 50%;
    translate: -50% -4px;
    white-space: nowrap;
    z-index: 2;
    padding: 7px 12px;
    border-radius: 12px;
    background: var(--color-text);
    color: var(--color-bg-0);
    font: 635 13px/1.35 var(--font-sans);
    pointer-events: none;
    opacity: 0;
  }
  @media (min-width: 768px) and (max-width: 899px) {
    .desktop .bn-item:is(:hover, :focus-visible)::after {
      content: attr(aria-label);
      opacity: 1;
      translate: -50% 0;
    }
  }
  :global(html[data-sidebar='collapsed']) .desktop .bn-item:is(:hover, :focus-visible)::after {
    content: attr(aria-label);
    opacity: 1;
    translate: -50% 0;
  }
  @media (min-width: 1240px) and (max-width: 1359px) {
    .desktop .drawing {
      gap: 5px;
    }
  }
  :global(html[data-sidebar='collapsed']) .desktop .bn-label {
    display: none;
  }
  :global(html[data-sidebar='collapsed']) .desktop {
    max-width: 360px;
    --nav-icon-size: 22px;
  }
  :global(html[data-keyboard]) .mobile {
    display: none;
  }
</style>
