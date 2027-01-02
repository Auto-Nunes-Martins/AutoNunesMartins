<script lang="ts">
  import { page } from '$app/state';
  import { afterNavigate } from '$app/navigation';
  import { Plus, ChevronRight } from 'lucide-svelte';
  import ModuleIcon from './ModuleIcon.svelte';
  import { crmPath } from '$lib/paths';
  import { quickTask } from '$lib/stores/quickTask';
  import { mobileDrawer } from '$lib/stores/sidebar';
  let { showAddVehicle = true, mobile = false }: { showAddVehicle?: boolean; mobile?: boolean } =
    $props();
  let adding = $state(false);
  let addButton: HTMLButtonElement;
  let menu: HTMLDivElement;
  const id = $derived(mobile ? 'mobile-create' : 'desktop-create');
  const related = $derived.by(() => {
    if (!page.params.id) return '';
    if (page.route.id === '/(app)/clientes/[id]')
      return '?cliente=' + encodeURIComponent(page.params.id);
    if (page.route.id === '/(app)/viaturas/[id]') {
      const car = page.data.vehicle;
      if (
        car &&
        !car.sale &&
        !car.soldDate &&
        ['AVAILABLE', 'RESERVED', 'DOCS_PENDING'].includes(car.status)
      )
        return '?viatura=' + encodeURIComponent(page.params.id);
    }
    return '';
  });
  function close() {
    adding = false;
    addButton.focus({ preventScroll: true });
  }
  function toggle() {
    if (!adding) {
      quickTask.close();
      mobileDrawer.close();
    }
    adding = !adding;
  }
  afterNavigate(() => (adding = false));
  $effect(() => {
    if (!adding) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !menu.contains(event.target)) adding = false;
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    }
    const mq = matchMedia('(max-width:767px)');
    const hide = () => (adding = false);
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    mq.addEventListener('change', hide);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      mq.removeEventListener('change', hide);
    };
  });
</script>

<div class="create-menu" class:mobile bind:this={menu}>
  <button
    type="button"
    class="create-trigger"
    title="Criar"
    aria-label="Criar"
    aria-controls={id}
    aria-expanded={adding}
    bind:this={addButton}
    onclick={toggle}
  >
    <span class="paint"
      ><Plus size={mobile ? 27 : 19} strokeWidth={2.35} aria-hidden="true" />{#if !mobile}<span
          >Criar</span
        >{/if}</span
    >
  </button>
  <div class="create-options" class:visible={adding} {id} inert={!adding}>
    {#if page.url.pathname !== crmPath('/oportunidades/novo')}
      <a href={crmPath('/oportunidades/novo' + related)}
        ><ModuleIcon type="oportunidades" size={21} />Novo pedido<ChevronRight
          size={17}
          aria-hidden="true"
        /></a
      >
    {/if}
    {#if showAddVehicle && page.url.pathname !== crmPath('/viaturas/nova') && page.data.access?.createVehicle}
      <a href={crmPath('/viaturas/nova')}
        ><ModuleIcon type="viaturas" size={21} />Adicionar viatura<ChevronRight
          size={17}
          aria-hidden="true"
        /></a
      >
    {/if}
    <button
      type="button"
      data-quick-task
      aria-haspopup="dialog"
      onclick={() => {
        close();
        quickTask.open();
      }}
    >
      <ModuleIcon type="tarefas" size={21} />Nova tarefa rápida<ChevronRight
        size={17}
        aria-hidden="true"
      />
    </button>
    {#if page.url.pathname !== crmPath('/clientes/novo')}
      <a href={crmPath('/clientes/novo')}
        ><ModuleIcon type="clientes" size={21} />Novo cliente<ChevronRight
          size={17}
          aria-hidden="true"
        /></a
      >
    {/if}
  </div>
</div>

<style>
  .create-menu {
    position: relative;
    display: grid;
    place-items: center;
    flex: none;
  }
  .create-trigger {
    display: grid;
    align-items: center;
    place-items: center;
    min-height: 44px;
    min-width: 44px;
    border-radius: 99px;
    cursor: pointer;
  }
  .paint {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 41px;
    padding: 0 18px;
    font: 700 14px/1 var(--font-sans);
    background: var(--action);
    color: var(--action-ink);
    border-radius: 99px;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--action-edge) 48%, transparent);
  }
  .mobile .paint {
    width: var(--fab, 55px);
    height: var(--fab, 55px);
    padding: 0;
    box-shadow:
      inset 0 1px #fff3,
      0 6px 16px -6px color-mix(in srgb, var(--action) 55%, #1113);
  }
  .create-options {
    background: var(--color-bg-elevated);
    color: var(--color-text);
    min-width: min(263px, 90vw);
    border-radius: 22px;
    position: absolute;
    top: calc(100% + 10px);
    right: 0;
    z-index: 42;
    box-shadow:
      var(--shadow-floating),
      0 0 0 1px var(--color-border);
    padding: 6px;
    visibility: hidden;
    transform-origin: 90% top;
    scale: 0.89;
    opacity: 0;
    pointer-events: none;
  }
  .mobile .create-options {
    top: auto;
    bottom: calc(100% + 14px);
    transform-origin: 90% bottom;
    box-shadow:
      0 10px 60px #08080b38,
      0 0 0 1px var(--color-border);
  }
  .create-options.visible {
    visibility: visible;
    opacity: 1;
    pointer-events: auto;
    scale: 1;
  }
  .create-options :is(button, a) {
    display: grid;
    align-items: center;
    width: 100%;
    text-align: left;
    grid-template-columns: 24px auto 16px;
    gap: 11px;
    min-height: 52px;
    padding-inline: 14px;
    border-radius: 17px;
    font-size: 14px;
    font-weight: 650;
    cursor: pointer;
  }
  .create-options :is(button, a) :global(svg:last-child) {
    opacity: 0.58;
  }
  .create-options :is(button, a):focus-visible {
    background: var(--color-bg-2);
  }
  @media (hover: hover) and (pointer: fine) {
    .create-options :is(button, a):hover {
      background: var(--color-bg-2);
    }
    .create-trigger:hover .paint {
      background: var(--action-hover);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .create-trigger[aria-expanded='true'] .paint :global(svg) {
      rotate: 45deg;
    }
  }
  .create-trigger[aria-expanded='true'] .paint {
    background: var(--color-text);
    color: var(--color-bg-1);
  }
  .create-menu .create-trigger:global([data-crm-press]) .paint {
    background: var(--action-pressed);
    color: var(--action-ink);
  }
  .create-options :global([data-crm-press]) {
    background: var(--color-interaction-active);
  }
  @media (prefers-reduced-motion: no-preference) {
    .create-options {
      transition:
        scale 0.22s var(--ease-brand),
        opacity 0.16s ease,
        visibility 0.2s;
    }
    .create-trigger .paint,
    .paint :global(svg) {
      transition:
        background 0.16s ease,
        scale 0.25s var(--ease-brand),
        rotate 0.25s var(--ease-brand);
    }
    .create-trigger:global([data-crm-press]) .paint {
      scale: 0.88;
      transition-duration: 70ms;
    }
  }
</style>
