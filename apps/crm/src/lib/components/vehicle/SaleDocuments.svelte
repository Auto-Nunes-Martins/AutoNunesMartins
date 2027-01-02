<script lang="ts">
  import { warrantyFormUrl } from '$lib/vehicles/registrationForm';
  import { crmPath } from '$lib/paths';
  import { sessionFetch } from '$lib/auth/session';
  import { tick, untrack, type Snippet } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { slide } from 'svelte/transition';
  import Panel from '$lib/components/common/Panel.svelte';
  import { FileText, ShieldCheck, Printer, Eye, X, Paperclip, Plus, Upload, ChevronDown } from 'lucide-svelte';
  import { trackSaleDocuments } from '$lib/components/sale/saleDocumentDock';
  import SaleToolbarMenu from '$lib/components/sale/SaleToolbarMenu.svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';
  import InfoTip from '$lib/components/common/InfoTip.svelte';

  let {
    scope,
    id,
    summary,
    steps,identity,withCover=false,besideInvoice=false,
  }: { scope: 'sale' | 'vehicle' | 'draft'; id: string; summary?: HTMLElement; steps?: Snippet<[boolean]>;identity?:Snippet;withCover?:boolean;besideInvoice?:boolean } = $props();
  type Row = { id: string; name: string; warranty: boolean };
  let saved = $state<Row[]>([]);
  let pending = $state.raw<File[]>([]);
  let submitted = $state.raw<FileList>();
  let picker = $state<HTMLInputElement>(null!);
  let submission = $state<HTMLInputElement>(null!);
  const maxBytes = 8 * 1024 * 1024;
  let draftRoot = $state<HTMLElement>(null!);
  let expanded = $state<HTMLDivElement>(null!);
  let toolbar = $state<HTMLDivElement>(null!);
  let compact = $state(false);
  let menu = $state<'files' | 'print' | null>(null);
  let visibleMenu = $state<'files' | 'print' | null>(null);
  let tray = $state<HTMLDivElement>(null!);
  let filesHeight = $state(0);
  let printHeight = $state(0);
  const menuHeight = $derived(menu === 'files' ? filesHeight : menu === 'print' ? printHeight : 0);
  const menuId = $props.id();

  // Keep the content in place while the tray closes, including quick reversals.
  $effect(() => {
    if (menu || !compact) {
      visibleMenu = menu;
      return;
    }
    let cancelled = false;
    void tick().then(async () => {
      if (cancelled || !tray) return;
      await Promise.allSettled(tray.getAnimations().map(motion => motion.finished));
      if (!cancelled) {
        visibleMenu = null;
        filesHeight = printHeight = 0;
      }
    });
    return () => { cancelled = true; };
  });

  function setCompact(value: boolean) {
    if (compact === value) return;
    draftRoot.querySelector<HTMLElement>('.attachments :popover-open')?.hidePopover();
    const focused = document.activeElement;
    const transfer = focused instanceof HTMLElement && draftRoot.contains(focused);
    const print = focused?.closest('.print-options, .print-trigger');
    compact = value;
    menu = null;
    if (transfer) void tick().then(() => {
      const target = value
        ? toolbar.querySelector<HTMLElement>(print ? '.print-trigger' : '.files-trigger')
        : expanded.querySelector<HTMLElement>(print ? '.print-options a' : '.attach:enabled, .file button');
      target?.focus({ preventScroll: true });
    });
  }
  $effect(() => {
    if (draft && summary) {
      const column = summary;
      const reduced = prefersReducedMotion.current;
      return untrack(() => trackSaleDocuments(draftRoot, expanded, column, reduced, setCompact));
    }
  });
  $effect(() => {
    if (!menu) return;
    function dismiss(event: Event) {
      if (!draftRoot.contains(event.target as Node) && !dialog.open) menu = null;
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || dialog.open || !menu) return;
      if (draftRoot.querySelector('.dock-menu :popover-open')) return;
      event.preventDefault();
      toolbar.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus({ preventScroll: true });
      menu = null;
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  });

  function filesArea() {
    return draftRoot.querySelector<HTMLElement>('.dock-menu') ?? expanded;
  }
  let dialog: HTMLDialogElement;
  let loadState = $state<'loading' | 'ready' | 'error'>('loading');
  let retry = $state(0);
  let issue = $state('');
  let preview = $state<{ name: string; url: string; image: boolean } | null>(null);
  const draft = $derived(scope === 'draft');
  const count = $derived(draft ? pending.length : saved.length);
  let uploading = $state(false);
  const megabyte = 1024 * 1024;
  const pendingBytes = $derived(pending.reduce((sum, file) => sum + file.size, 0));
  const size = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 });
  function fileSize(bytes: number) {
    if (bytes < 1024) return bytes + ' B';
    return bytes >= megabyte ? size.format(bytes / megabyte) + ' MB' : size.format(bytes / 1024) + ' KB';
  }

  function validate(files: File[]) {
    if (files.length > 5) return 'Selecione até 5 ficheiros por envio.';
    for (const file of files) {
      if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return `“${file.name}” tem de ser PDF, JPG ou PNG.`;
      if (!file.size) return `“${file.name}” está vazio.`;
      if (file.size > 4 * megabyte) return `“${file.name}” ultrapassa o limite de 4 MB.`;
    }
    if (files.reduce((sum, file) => sum + file.size, 0) > maxBytes)
      return 'O conjunto de ficheiros ultrapassa 8 MB.';
    return '';
  }

  async function removeDocument(index: number) {
    issue = '';
    selectDocuments(pending.filter((_, i) => index !== i));
    await tick();
    const area = filesArea();
    const buttons = area.querySelectorAll<HTMLButtonElement>('.remove');
    (buttons[Math.min(index, buttons.length - 1)] ?? area.querySelector<HTMLButtonElement>('.attach'))?.focus();
  }

  async function pickFiles(files: File[]) {
    if (!files.length || uploading) return;
    const next = draft ? [...pending, ...files] : files;
    issue = validate(next);
    if (draft) {
      if (compact) menu = 'files';
      if (!issue) selectDocuments(next);
      if (issue) {
        await tick();
        filesArea().querySelector<HTMLElement>('[role="alert"]')?.focus({preventScroll:true});
      }
      return;
    }
    if (issue) return;
    const saleId = id;
    const body = new FormData();
    for (const file of files) body.append('documents', file);
    uploading = true;
    issue = '';
    try {
      const res = await sessionFetch(crmPath('/documentos/sale/' + encodeURIComponent(saleId)), {method: 'POST', body});
      if (!res.ok) {
        const detail = await res.json().catch(() => null);
        throw Error(detail?.error || 'Não foi possível anexar os ficheiros.');
      }
      if (id === saleId) retry++;
    } catch (error) {
      if (id === saleId) issue = error instanceof Error ? error.message : 'Não foi possível anexar os ficheiros.';
    } finally { uploading = false; }
  }

  $effect(() => {
    retry;
    if (scope === 'draft') return;
    const abort = new AbortController();
    loadState = 'loading';
    saved = [];
    sessionFetch(crmPath('/documentos/' + scope + '/' + encodeURIComponent(id)), {
      signal: abort.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const rows: Row[] = await res.json();
        if (!abort.signal.aborted) {
          saved = rows;
          loadState = 'ready';
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) loadState = 'error';
      });
    return () => abort.abort();
  });

  function selectDocuments(next: File[]) {
    const transfer = new DataTransfer();
    for (const f of next) transfer.items.add(f);
    submitted = transfer.files;
    pending = next;
    void tick().then(() => submission?.dispatchEvent(new Event('change', { bubbles: true })));
  }
  let previewRequest = 0;
  function release() {
    previewRequest++;
    if (preview?.url.startsWith('blob:')) URL.revokeObjectURL(preview.url);
    preview = null;
  }
  $effect(() => {
    id;
    return release;
  });
  async function view(f: File | Row) {
    release();
    const request = previewRequest;
    issue = '';
    try {
      let blob: Blob;
      if (f instanceof File) blob = f;
      else {
        const res = await sessionFetch(crmPath('/documentos/download/' + f.id));
        if (!res.ok) throw Error();
        blob = await res.blob();
      }
      if (!['application/pdf', 'image/jpeg', 'image/png'].includes(blob.type)) throw Error();
      if (request !== previewRequest) return;
      preview = {
        name: f.name,
        url: URL.createObjectURL(blob),
        image: blob.type.startsWith('image/'),
      };
      dialog.showModal();
    } catch {
      if (request === previewRequest) issue = 'Não foi possível abrir este documento.';
    }
  }
  function printWarranty() {
    release();
    if (warrantyFormUrl)
      preview = { name: 'Garantia do stand', url: warrantyFormUrl, image: false };
    dialog.showModal();
  }
  let frame = $state<HTMLIFrameElement>(null!);
  function printOpen() {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      if (preview) window.open(preview.url, '_blank', 'noopener');
    }
  }
</script>

{#snippet attach()}
  <button class="attach" type="button" aria-label={besideInvoice && !uploading ? 'Anexar ficheiros' : undefined} disabled={uploading || (draft && count === 5)} onclick={() => picker.click()}>
    {#if draft}<Upload size={16} aria-hidden="true" />{:else}<Plus size={16} aria-hidden="true" />{/if}
    {uploading ? 'A anexar…' : draft && count === 5 ? 'Limite de 5 ficheiros' : besideInvoice ? 'Anexar' : 'Anexar ficheiros'}
  </button>
{/snippet}

{#snippet list()}
  <div class="archive">
    {#if issue}<p role="alert" tabindex="-1">{issue}</p>{/if}
    {#if draft || loadState === 'ready'}
      {#each draft ? pending : saved as f, i (f)}
        <div class="file" in:slide={{ duration: draft && !prefersReducedMotion.current ? 240 : 0 }}>
          <button type="button" aria-label={f.name} onclick={() => view(f)}>
            <FileText size={16} aria-hidden="true" />
            <span>{f.name}</span>
            {#if f instanceof File}<small>{fileSize(f.size)}</small>{/if}
            <Eye size={16} aria-hidden="true" />
          </button>
          {#if draft}
            <button class="remove" type="button" aria-label={'Remover ' + f.name}
              onclick={() => removeDocument(i)}><X size={16} /></button>
          {/if}
        </div>
      {:else}
        {#if !draft}<p>{besideInvoice ? 'Sem outros anexos.' : 'Sem documentos anexados.'}</p>{/if}
      {/each}
    {:else if loadState === 'error'}
      <p>Não foi possível carregar os documentos. <button type="button" onclick={() => retry++}>Tentar novamente</button></p>
    {:else}<p>A carregar documentos…</p>{/if}
  </div>
{/snippet}

{#if draft || scope === 'sale'}
  <input hidden type="file" multiple aria-label="Anexar documentos da venda"
    accept=".pdf,.jpg,.jpeg,.png" bind:this={picker}
    onchange={() => {
      void pickFiles(Array.from(picker.files ?? []));
      picker.value = '';
    }}
  />
  {#if draft}<input hidden type="file" multiple name="documents" bind:this={submission} bind:files={submitted} />{/if}
{/if}
{#snippet attachments(inTray = false)}
        <div class="attachments">
          <div class="attachments-head">
            <h2>{#if !inTray}<Paperclip size={15} aria-hidden="true" />{/if}Documentos da venda</h2>
            <div class="capacity" role="status" aria-atomic="true">
              {#if inTray}
                <span>{count} de 5 ficheiros</span>
              {:else if count}
                <span class="count">{count} {count === 1 ? 'anexo' : 'anexos'}</span>
                <span>{fileSize(pendingBytes)} de 8 MB</span>
              {/if}
            </div>
          </div>
          <div class="attachment-tools">
            {@render attach()}
            <InfoTip label="Formatos e limites dos anexos"
              text="Pode anexar até 5 ficheiros em PDF, JPG ou PNG. O limite é de 4 MB por ficheiro e 8 MB no total." />
          </div>
          {@render list()}
          {#if count}
            <div class:tray-usage={inTray}>
              <div class="usage" aria-hidden="true">
                <span style:--usage={pendingBytes / maxBytes}></span>
              </div>
              {#if inTray}<small>{fileSize(pendingBytes)} de 8 MB</small>{/if}
            </div>
          {/if}
          {#if count || inTray}
            <p class="save-hint">Os anexos ficam guardados ao registar a venda.</p>
          {/if}
        </div>
{/snippet}

{#if draft}
  <section class="documents draft" class:indexed={!!steps} class:with-identity={!!identity} class:withCover aria-label="Documentos da venda" bind:this={draftRoot}>
    {@render identity?.()}
    {@render steps?.(compact)}
    <Panel class="document-surface">
      <div class="expanded" bind:this={expanded} inert={compact} aria-hidden={compact}>
        <div class="document-body">
          {@render attachments()}
          <SaleToolbarMenu {printWarranty} />
        </div>
      </div>
      <div class="toolbar" bind:this={toolbar} inert={!compact} aria-hidden={!compact}>
        {#if visibleMenu}
          <span class="tool-selection" class:printing={visibleMenu === 'print'} class:open={!!menu} aria-hidden="true"></span>
        {/if}
        <button type="button" class="files-trigger" aria-expanded={menu === 'files'} aria-controls={menu === 'files' ? menuId : undefined}
          onclick={() => menu = menu === 'files' ? null : 'files'}>
          <span class="tool-icon"><Paperclip size={15} aria-hidden="true" /></span>
          <span class="tool-text">
            <span class="former-title" aria-hidden="true">Documentos da venda</span>
            <span class="tool-title">Anexos</span>
          </span>
          {#if issue}
            <span class="tool-count issue" aria-label="Rever ficheiro" role="img">!</span>
          {:else if count}
            <span class="tool-count">{count}</span>
          {/if}
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        <button type="button" class="print-trigger" aria-expanded={menu === 'print'} aria-controls={menu === 'print' ? menuId : undefined}
          onclick={() => menu = menu === 'print' ? null : 'print'}>
          <span class="tool-icon"><Printer size={15} aria-hidden="true" /></span>
          <span class="tool-text">
            <span class="former-title" aria-hidden="true">Modelos para impressão</span>
            <span class="tool-title">Imprimir</span>
          </span>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </div>
    </Panel>
    <div class="dock-reveal" bind:this={tray} inert={!menu} style:height={menuHeight ? `calc(${menuHeight}px + var(--tray-gap) + 2px)` : '0px'}>
      {#if visibleMenu}
        <div class="dock-menu" id={menuId}>
          <!-- Keep both views mounted during a switch so the outgoing view can
               slide away and each view retains its own scroll position. -->
          <div class="dock-page files-page" inert={visibleMenu !== 'files'} bind:offsetHeight={filesHeight}>
            {@render attachments(true)}
          </div>
          <div class="dock-page print-page" inert={visibleMenu !== 'print'} bind:offsetHeight={printHeight}>
            <SaleToolbarMenu {printWarranty} compact />
          </div>
        </div>
      {/if}
    </div>
  </section>
{:else}
  <section class="documents saved" class:paired={besideInvoice} aria-label={besideInvoice ? 'Outros documentos' : 'Documentos'}>
    <header class="archive-head">
      <div class="archive-intro">
        <h2>{besideInvoice ? 'Outros documentos' : 'Documentos'}</h2>
        {#if count}<span class="count">{count} {count === 1 ? 'anexo' : 'anexos'}</span>{/if}
      </div>
      {#if scope === 'sale'}{@render attach()}{/if}
    </header>
    {@render list()}
  </section>
{/if}
<dialog bind:this={dialog} onclose={release} aria-label="Pré-visualização do documento">
  {#if preview}<header>
      <FileText size={19} /><strong>{preview.name}</strong><DialogDismiss
        ondismiss={() => dialog.close()}
      />
    </header>
    <iframe bind:this={frame} title={preview.name} src={preview.url}></iframe>
    <footer>
      <button type="button" class="action" onclick={printOpen}><Printer size={16} />Imprimir</button
      >
    </footer>{:else}<header>
      <ShieldCheck size={19} /><strong>Garantia do stand</strong><DialogDismiss
        ondismiss={() => dialog.close()}
      />
    </header>
    <p class="missing-template">O modelo de garantia do stand aguarda o PDF para impressão.</p>{/if}
</dialog>

<style>
  .saved, dialog {
    background: var(--color-bg-elevated);
    color: var(--color-text);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
  }
  .documents { container-type: inline-size; min-width: 0; }
  .draft :global(.document-surface) { pointer-events: auto; }
  @media screen {
    .draft {
      position: relative;
      --fold: 0;
      --heading-handoff: clamp(0, var(--fold) * 32, 1);
      --compact-label: clamp(0, (var(--fold) - .44) * 4.3, 1);
      --compact-detail: clamp(0, (var(--fold) - .62) * 2.8, 1);
    }
    @media(min-width:1024px){
      .draft.with-identity{--vehicle-lead:clamp(365px,39cqw,555px)}
      .draft.with-identity.withCover{--thumb-width:58px}
      .draft.with-identity .document-body{grid-template-columns: minmax(0, .7fr) minmax(0,1.3fr); gap:14px;padding-inline:16px}
      .draft.with-identity .expanded :global(.print-options){padding-inline-start:13px;gap:6px}
      .draft.with-identity .attachments-head h2{flex-wrap:wrap}
    }
    .draft :global(.document-surface) {
      position: relative;
      margin-left: calc(var(--vehicle-lead,0px) + (100% - var(--column-width,100%) - var(--vehicle-lead,0px)) * var(--fold,0));
      height: var(--surface-height, auto);
      overflow: clip;
    }
    /* Reveal the same Panel surface as the summary accounts as the toolbar docks. */
    .draft :global(.document-surface)::before {
      content: '';
      position: absolute;
      inset: 0;
      background: color-mix(in srgb, var(--color-bg-0) 58%, var(--color-bg-1));
      opacity: calc(1 - var(--fold));
      pointer-events: none;
    }
    .expanded {
      position: relative;
      width: calc(100cqw - var(--vehicle-lead,0px) - 2px);
      max-height: calc(45dvh - 2px);
      overflow: auto;
      scrollbar-width: thin;
      opacity: clamp(0, 1.06 - var(--fold) * 2.45, 1);
      transform-origin: left top;
      transform: scale(calc(1 - var(--fold, 0) * var(--shrink, 0)));
    }
    .expanded .attachments-head h2, .expanded :global(.print-options h3) {
      opacity: calc(1 - var(--heading-handoff));
    }
    .toolbar {
      position: absolute;
      right: 0;
      top: 0;
      width: calc(var(--column-width, 100%) - var(--thumb-width,0px) - 2px);
      height: 58px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr);
      align-items: center;
      padding: 7px;
      container-type: inline-size;
      opacity: var(--heading-handoff);
    }
    .toolbar::before {
      content: '';
      grid-area: 1 / 2;
      background: var(--color-border);
      height: 24px;
      opacity: var(--compact-detail);
    }
    .toolbar button {
      position: relative;
      min-width: 0;
      height: 100%;
      justify-content: center;
      gap: 8px;
      padding-inline: 8px;
      font: 550 13px/1.5 var(--font-sans);
      translate: calc(var(--from-x, 0px) * (1 - var(--fold))) calc(var(--from-y, 0px) * (1 - var(--fold)));
    }
    .toolbar[inert] button { background: none; }
    .tool-icon { display: grid; flex: none; color: var(--color-text-muted); }
    .tool-text { display: grid; position: relative; }
    .former-title {
      position: absolute;
      inset: 0 auto auto -2px;
      white-space: nowrap;
      color: var(--color-text-muted);
      opacity: clamp(0, 1 - (var(--fold) - .21) * 4.65, 1);
      translate: 0 calc(-6px * var(--compact-label));
      pointer-events: none;
    }
    .tool-title {
      opacity: var(--compact-label);
      translate: 0 calc(7px * (1 - var(--compact-label)));
    }
    .tool-count {
      min-width: 18px;
      text-align: center;
      font: 550 12px/18px var(--font-sans);
      font-variant-numeric: tabular-nums;
      border-radius: 50%;
      background: color-mix(in srgb, currentColor 9%, transparent);
      color: var(--color-text-muted);
      opacity: var(--compact-detail);
    }
    .tool-selection {
      position: absolute;
      inset: 7px auto 7px 7px;
      width: calc((100% - 15px) / 2);
      border-radius: var(--radius-btn);
      background: var(--color-bg-3);
      box-shadow: inset 0 0 0 1px var(--color-border);
      pointer-events: none;
      opacity: 0;
    }
    .tool-selection.open { opacity: 1; }
    .tool-selection.printing { translate: calc(100% + 1px) 0; }
    .toolbar button { box-shadow: none; }
    .toolbar button[aria-expanded='true'] { background: transparent; }
    .toolbar button[aria-expanded='true'] .tool-icon { color: inherit; }
    .toolbar button > :global(svg) { opacity: var(--compact-detail); color: var(--color-text-muted); }
    .toolbar button[aria-expanded='true'] > :global(svg) { rotate: 180deg; }
    .toolbar .issue { color: var(--color-red); }
    @container (max-width: 302px) {
      .toolbar button { gap: 6px; padding-inline: 6px; }
    }
    @container (max-width: 260px) {
      .toolbar button > :global(svg) { display: none; }
      .toolbar button { padding-inline: 3px; }
    }
    .dock-reveal {
      --tray-gap: 8px;
      position: absolute;
      inset: 100% 0 auto auto;
      width: var(--column-width);
      overflow: clip;
    }
    .dock-menu {
      position: absolute;
      inset: var(--tray-gap) 0 0;
      pointer-events: auto;
      container-type: inline-size;
      background: color-mix(in srgb, var(--color-bg-0) 48%, var(--color-bg-1));
      border: 1px solid var(--color-border);
      border-radius: var(--radius-card);
      overflow: clip;
    }
    .dock-page {
      position: absolute;
      inset: 0 0 auto;
      padding: 18px clamp(14px, 5cqw, 20px);
      max-height: min(45dvh, calc(100dvh - var(--crm-sticky-offset, 12px) - 116px));
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
    }
    .dock-page[inert] { opacity: 0; visibility: hidden; pointer-events: none; }
    .dock-reveal[inert] .dock-menu { opacity: 0; }
    @media (max-width: 1023px) {
      .dock-menu { border-color: var(--color-border-strong); }
    }
    @media (max-width: 1023px) {
      .draft{--fold:1}
      .draft.indexed{--index-size:32%}
      .draft.indexed :global(.document-surface){margin-left:var(--index-size);border-radius:0 var(--radius-card) var(--radius-card) 0!important}
      .draft.indexed .toolbar{width:100%}
      .draft.indexed .toolbar::after{content:'';position:absolute;inset:calc(50% - 12px) auto auto 0;height:24px;width:1px;background:var(--color-border)}
      @media(min-width:415px){.draft.indexed{--index-size:30%}}
      .draft.indexed .toolbar button{font-weight:625}
      .draft :global(.document-surface){height:56px}
      .toolbar{height:54px;padding:4px}
      .toolbar button{min-height:44px}
    }
    .print-page { padding-bottom: 10px; }
    .dock-page .attachments-head { gap: 4px 10px; }
    .dock-page .attachments-head h2 {
      color: var(--color-text);
      font: 600 14px/20px var(--font-sans);
    }
    .dock-page .attachment-tools { margin-top: 16px; min-height: 0; }
    .dock-page .attachment-tools .attach { flex: 1; min-height: 46px; }
    .dock-page .archive:has(> *) { margin-top: 12px; }
    .dock-page .file button { font-size: 13px; }
    .tray-usage { display: flex; align-items: center; gap: 14px; margin-top: 12px; }
    .tray-usage .usage { flex: 1; margin: 0; }
    .tray-usage small { font-size: 12px; font-variant-numeric: tabular-nums; }
    .dock-page .save-hint { margin-top: 14px; font: 400 12px/1.5 var(--font-sans); text-wrap: pretty; }
    @media (prefers-reduced-motion: reduce) {
      /* Even the global 0.01ms transition can defer a resize by a frame. */
      .dock-reveal, .dock-menu, .dock-page, .tool-selection { transition-property: none; }
    }
    @media (prefers-reduced-motion: no-preference) {
      .tool-selection { transition: translate 300ms var(--ease-brand), opacity 180ms ease; }
      @starting-style { .tool-selection.open { opacity: 0; } }
      .tool-icon { transition: color 200ms ease; }
      .toolbar button > :global(svg) { transition: rotate 240ms var(--ease-brand); }
      .dock-reveal { transition: height 320ms cubic-bezier(.24,.74,.24,1); }
      .dock-reveal[inert] { transition: height 245ms cubic-bezier(.4,0,.25,1); }
      .dock-menu { transition: opacity 180ms ease; }
      .dock-page {
        transition: translate 265ms var(--ease-brand) 30ms, opacity 190ms ease-out 48ms, visibility 0s;
      }
      .dock-page[inert] {
        translate: -14px 0;
        transition: translate 165ms ease-in, opacity 150ms linear, visibility 0s 165ms;
      }
      .print-page[inert] { translate: 14px 0; }
      .dock-page > :is(.attachments, :global(.print-options)) {
        transition: opacity 190ms ease 45ms, translate 280ms var(--ease-brand) 30ms;
      }
      .dock-reveal[inert] .dock-page > :is(.attachments, :global(.print-options)) {
        opacity: 0; translate: 0 -6px; transition: opacity 135ms ease, translate 210ms ease;
      }
      @starting-style {
        .dock-menu { opacity: 0; }
        .dock-page > :is(.attachments, :global(.print-options)) { opacity: 0; translate: 0 -6px; }
      }
    }
  }
  @media print { .toolbar, .dock-reveal { display: none; } }
  .archive-head, .archive-intro, .file, dialog header, button, .capacity {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .document-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(300px, 48%);
    gap: 20px;
    align-items: start;
    padding: 14px 20px;
  }
  .attachments { min-width: 0; container-type: inline-size; }
  .attachments-head, .attachments-head h2, .attachment-tools {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .attachments-head { justify-content: space-between; flex-wrap: wrap; }
  .attachments-head h2 {
    color: var(--color-text-muted);
    font: 550 13px/1.5 var(--font-sans);
  }
  .capacity {
    font: 400 12px/1.45 var(--font-sans);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
  }
  .attachment-tools { margin-top: 6px; min-height: 52px; gap: 8px; }
  .save-hint { font-size: 13px; color: var(--color-text-muted); margin-top: 8px; }
  .usage {
    height: 3px;
    margin-top: 8px;
    border-radius: 2px;
    overflow: hidden;
    background: var(--color-border);
  }
  .usage span {
    display: block;
    height: 100%;
    transform-origin: left center;
    transform: scaleX(var(--usage));
    background: var(--color-text-muted);
  }
  .archive-head { padding: 12px 18px; justify-content: space-between; flex-wrap: wrap; }
  .archive-intro { flex-wrap: wrap; }
  .saved .archive { border-top: 1px solid var(--color-border); padding: 6px 12px; }
  h2 { margin: 0; font: 600 16px/1.35 var(--font-sans); }
  .archive-intro span, small, .archive p {
    color: var(--color-text-muted);
    font-size: 13px;
    line-height: 1.5;
  }
  .archive p { padding: 8px 6px; overflow-wrap: anywhere; }
  .archive p[role="alert"] { color: var(--color-danger); }
  .saved.paired { border: 0; background: transparent; }
  .paired .archive-head { padding: 0 0 8px; min-height: 52px; }
  .paired .archive-intro { flex: 1 1 0; min-width: 0; }
  .paired .archive { padding: 6px 0; }
  .paired .archive p { padding-inline: 0; }
  .paired .attach { min-height: 44px; border-radius: var(--crm-field-radius); }
  @container (max-width: 340px) {
    .paired .archive-head .attach { gap: 4px; padding-inline: 9px; font-size: 13px; }
    .paired .archive-intro h2 { font-size: 18px; }
  }
  .count {
    font: 500 12px/1.5 var(--font-sans);
    padding: 1px 6px;
    border-radius: var(--radius-btn);
    background: color-mix(in srgb, var(--color-text) 9%, transparent);
  }
  button, .action {
    cursor: pointer;
    color: inherit;
    min-height: 42px;
    padding: 6px 11px;
    border-radius: var(--radius-btn);
    font: 500 14px/1.4 var(--font-sans);
    text-align: left;
    text-decoration: none;
  }
  .attach {
    border: 1px solid var(--color-border);
    background: var(--color-bg-2);
    white-space: nowrap;
  }
  .draft .attach {
    min-height: 42px;
    padding-inline: 16px;
    gap: 10px;
    justify-content: center;
    background: var(--color-bg-3);
    border-color: var(--color-border);
    border-radius: var(--crm-field-radius);
    box-shadow: inset 0 1px 0 #ffffff08, 0 1px 2px #0001;
    font: 550 13px/1.45 var(--font-sans);
  }
  button:hover { background: color-mix(in srgb, var(--color-text) 6%, transparent); }
  .draft .attach:enabled:is(:hover, :focus-visible) {
    background: color-mix(in srgb, var(--color-text) 6%, var(--color-bg-3));
    border-color: var(--color-border-strong);
  }
  .draft .attach:enabled:active { background: var(--color-interaction-active); }
  .draft .attach:focus-visible { outline: 2px solid var(--color-text); outline-offset: 2px; }
  .attach:disabled { opacity: .6; cursor: default; }
  .draft .archive:has(> *) { margin-top: 6px; }
  .draft .file button:first-child { padding-inline-start: 0; }
  .action { width: auto; gap: 12px; min-height: 46px; }
  .missing-template { padding: 0 18px 20px; }
  .file + .file { border-top: 1px solid var(--color-border); }
  .file { padding-block: 2px; }
  .file button:first-child { flex: 1; min-width: 0; }
  .file span, strong { overflow-wrap: anywhere; }
  .file span { flex: 1; }
  .file small, .documents :global(svg) { flex-shrink: 0; }
  .file :global(svg) { color: var(--color-text-muted); }
  .remove:hover :global(svg) { color: var(--color-red); }
  @container (max-width: 680px) {
    .document-body { grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 16px; }
  }
  @container (max-width: 392px) {
    .attachment-tools .attach { flex: 1; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .draft .attach :global(svg) { transition: translate 180ms var(--ease-brand); }
    .draft .attach:enabled:hover :global(svg) { translate: 0 -2px; }
    .draft .attach:enabled:active :global(svg) { translate: 0 0; }
    button, .action { transition: background-color 200ms ease, border-color 200ms ease, opacity 200ms ease; }
    .usage span { transition: transform 430ms var(--ease-brand); }
    @starting-style { .usage span { transform: scaleX(0); } }
  }
  dialog {
    position: fixed;
    inset: 0;
    margin: auto;
    padding: 0;
    width: min(880px, 94vw);
    max-height: 92dvh;
  }
  dialog::backdrop {
    background: #000a;
  }
  dialog header,
  footer {
    padding: 14px 18px;
  }
  dialog header {
    padding-right: 52px;
  }
  dialog iframe {
    display: block;
    width: 100%;
    height: 65dvh;
    border: 0;
    background: white;
  }
  footer {
    display: flex;
    justify-content: flex-end;
  }
  .documents button:focus-visible,
  dialog button:focus-visible {
    outline: 2px solid var(--color-text);
    outline-offset: -2px;
  }
</style>
