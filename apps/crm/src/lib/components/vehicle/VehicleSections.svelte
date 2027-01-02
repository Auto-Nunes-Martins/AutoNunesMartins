<script lang="ts">
  import { onMount } from 'svelte';
  import {
    Camera,
    ClipboardList,
    CreditCard,
    CarFront,
    Globe,
    ListTree,
    ArrowRight,
  } from 'lucide-svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';

  let {
    compact = false,
    publication,
    car,
  }: { compact?: boolean; publication: boolean; car: string } = $props();
  const links = $derived([
    { id: 'preco', label: 'Preço', detail: 'Valores e aquisição', icon: CreditCard },
    { id: 'identificacao', label: 'Dados', detail: 'Identificação da viatura', icon: CarFront },
    { id: 'fotografias', label: 'Fotos', detail: 'Fotografias e capa', icon: Camera },
    { id: 'notas', label: 'Notas', detail: 'Documentação e notas', icon: ClipboardList },
    ...(publication
      ? [{ id: 'publicacao', label: 'Site', detail: 'Publicação no site', icon: Globe }]
      : []),
  ]);
  let choice = $state('preco');
  const current = $derived(
    Math.max(
      0,
      links.findIndex((row) => row.id === choice),
    ),
  );
  let modal: HTMLDialogElement;
  let section: HTMLElement;

  // Several sections may start on the same line on a wide desk.
  // Prefer the active field or the chosen anchor for that line.
  onMount(() => {
    let frame = 0;
    const dock = section.closest<HTMLElement>('.edit-save-top');
    const page = section.closest<HTMLElement>('.vehicle-edit-page');
    function read() {
      frame = 0;
      const limit = Math.max((dock?.getBoundingClientRect().bottom ?? 0) + 50, innerHeight * 0.32);
      const positions = links.map(({ id }) => ({
        id,
        top: document.getElementById(id)?.getBoundingClientRect().top ?? Infinity,
      }));
      const near = positions.filter((p) => p.top <= limit);
      const checkpoint = near.at(-1)?.top;
      if (checkpoint === undefined) choice = links[0]?.id ?? 'preco';
      else if (!near.some((p) => p.id === choice && Math.abs(p.top - checkpoint) < 1)) {
        choice = near.find((p) => Math.abs(p.top - checkpoint) < 1)?.id ?? near[0]!.id;
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(read);
    }
    function onFocus(e: FocusEvent) {
      if (!(e.target instanceof Element)) return;
      const group = e.target.closest<HTMLElement>(
        '#preco,#identificacao,#fotografias,#notas,.publication-editor',
      );
      if (group) choice = group.classList.contains('publication-editor') ? 'publicacao' : group.id;
    }
    const observer = new ResizeObserver(schedule);
    if (page) observer.observe(page);
    window.addEventListener('scroll', schedule, { passive: true });
    document.addEventListener('focusin', onFocus);
    schedule();
    return () => {
      window.removeEventListener('scroll', schedule);
      document.removeEventListener('focusin', onFocus);
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });
  function select(e: MouseEvent, id: string) {
    if (e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || e.button !== 0) return;
    choice = id;
    if (modal.open) modal.close();
    const dest = document.getElementById(id);
    dest?.focus({ preventScroll: true });
  }
</script>

<div class="vehicle-stops" class:compact bind:this={section}>
  {#if compact}
    <button
      class="jump"
      type="button"
      aria-label="Secções da viatura"
      aria-haspopup="dialog"
      title="Ir para uma secção"
      onclick={() => modal.showModal()}><ListTree size={19} /></button
    >
  {:else}
    <nav
      class="sections"
      aria-label="Ir para a secção da viatura"
      style:--n={links.length}
      style:--index={current}
    >
      <span class="bar" aria-hidden="true"></span>
      {#each links as stop (stop.id)}
        <a
          href={'#' + stop.id}
          aria-current={choice === stop.id ? 'location' : undefined}
          title={stop.detail}
          onclick={(e) => select(e, stop.id)}
        >
          <stop.icon size={16} /><span>{stop.label}</span>
        </a>
      {/each}
    </nav>
  {/if}
  <dialog class="crm-dialog-motion" aria-labelledby="editor-sections" bind:this={modal}>
    <header>
      <div>
        <h2 id="editor-sections">Editar viatura</h2>
        <p>{car}</p>
      </div>
      <DialogDismiss ondismiss={() => modal.close()} />
    </header>
    {#each links as stop (stop.id)}
      <a
        href={'#' + stop.id}
        aria-current={choice === stop.id ? 'location' : undefined}
        onclick={(e) => select(e, stop.id)}
      >
        <stop.icon size={19} />{stop.detail}<ArrowRight size={16} />
      </a>
    {/each}
  </dialog>
</div>

<style>
  .vehicle-stops {
    min-width: 0;
    width: min(100%, 660px);
  }
  .compact {
    width: 44px;
  }
  .jump {
    display: grid;
    place-items: center;
    min-height: 44px;
    width: 44px;
    color: var(--color-text);
    border-radius: 50%;
    background: var(--color-bg-2);
  }
  nav {
    isolation: isolate;
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    position: relative;
  }
  .bar {
    position: absolute;
    inset: 1px auto 1px 0;
    width: calc(100% / var(--n));
    border-radius: 24px;
    translate: calc(var(--index) * 100%) 0;
    z-index: -1;
    background: var(--brand-faint);
  }
  a {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    padding: 0 6px;
    gap: 7px;
    text-decoration: none;
    color: var(--color-text-muted);
    font: 665 14px/1.3 var(--font-sans);
    border-radius: 24px;
  }
  a[aria-current] {
    color: var(--brand-text);
  }
  @media (hover: hover) and (pointer: fine) {
    a:not([aria-current]):hover,
    .jump:hover {
      background: var(--color-interaction-hover);
      color: var(--color-text);
    }
  }
  a:focus-visible,
  .jump:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: -2px;
  }
  a:global([data-crm-press]) span,
  .jump:global([data-crm-press]) :global(svg) {
    scale: 0.89;
  }
  dialog {
    background: var(--color-bg-1);
    color: var(--color-text);
    max-width: 100%;
    margin: auto;
    width: min(440px, 100%);
    max-height: 90dvh;
    border: 0;
    border-radius: 24px;
    padding: 16px 12px max(16px, env(safe-area-inset-bottom));
  }
  dialog::backdrop {
    background: rgb(8 10 14/0.45);
  }
  :global(html:has(#vehicle-edit-actions dialog:modal)) {
    overflow: hidden;
  }
  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    padding: 6px 0 16px 12px;
  }
  h2 {
    font: 740 21px/1.25 var(--font-display);
  }
  p {
    font: 530 14px/1.42 var(--font-sans);
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
    margin-top: 4px;
  }
  dialog a {
    justify-content: flex-start;
    gap: 12px;
    padding: 0 12px;
    min-height: 54px;
    color: var(--color-text);
  }
  dialog a[aria-current] {
    background: var(--brand-faint);
  }
  dialog a :global(svg:last-child) {
    margin-left: auto;
  }
  @container vehicle-save-layout (max-width: 760px) {
    nav :global(svg) {
      display: none;
    }
    nav a {
      font-size: clamp(12.5px, 3.55cqi, 14px);
      padding: 0 2px;
    }
  }
  @media (max-width: 600px) {
    dialog {
      margin: auto 0 0;
      border-radius: 24px 24px 0 0;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .bar {
      transition: translate 0.28s var(--ease-brand);
    }
    a,
    .jump {
      transition:
        color 0.18s ease,
        background-color 0.18s ease;
    }
    a span,
    .jump :global(svg) {
      transition: scale 0.18s var(--ease-brand);
    }
    .jump,
    nav {
      animation: appear 0.24s var(--ease-brand);
    }
    @keyframes appear {
      from {
        opacity: 0.55;
        translate: 0 3px;
      }
    }
  }
</style>
