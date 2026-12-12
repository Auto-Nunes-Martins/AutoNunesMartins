<script lang="ts">
  import { registrationFormUrl, warrantyFormUrl } from '$lib/vehicles/registrationForm';
  import { crmPath } from '$lib/paths';
  import { sessionFetch } from '$lib/auth/session';
  import {
    FileText,
    ShieldCheck,
    FileSignature,
    Printer,
    FilePlus2,
    Eye,
    X,
    Paperclip,
  } from 'lucide-svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';

  let {
    scope,
    id,
    pinned = false,
  }: { scope: 'sale' | 'vehicle' | 'draft'; id: string; pinned?: boolean } = $props();
  type Row = { id: string; name: string; warranty: boolean };
  let saved = $state<Row[]>([]);
  let pending = $state.raw<File[]>([]);
  let submitted = $state.raw<FileList>();
  let picker: HTMLInputElement;
  let dialog: HTMLDialogElement;
  let loadState = $state<'loading' | 'ready' | 'error'>('loading');
  let retry = $state(0);
  let issue = $state('');
  let preview = $state<{ name: string; url: string; image: boolean } | null>(null);
  const draft = $derived(scope === 'draft');
  const count = $derived(draft ? pending.length : saved.length);
  let uploading = $state(false);
  async function pickFiles(files: File[]) {
    if (!files.length || uploading) return;
    if (draft) { selectDocuments([...pending, ...files]); return; }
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
  let frame: HTMLIFrameElement;
  function printOpen() {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      if (preview) window.open(preview.url, '_blank', 'noopener');
    }
  }
</script>

<section class:pinned class="documents" aria-label="Documentos">
  <header class="archive-head">
    <div class="archive-intro">
      <div class="doc-heading">
        <FileText size={18} aria-hidden="true" />
        <h2>Documentos</h2>
        {#if count > 0 && (draft || loadState === 'ready')}
          <span class="count">{count} {count === 1 ? 'anexo' : 'anexos'}</span>
        {/if}
      </div>
      {#if (draft || scope === 'sale') && !count}
        <p>Documentos do carro ou declaração assinada.</p>
      {/if}
    </div>
    {#if draft || scope === 'sale'}
      <button class="attach" type="button" disabled={uploading} onclick={() => picker.click()}>
        <FilePlus2 size={16} aria-hidden="true" />{uploading ? 'A anexar…' : 'Anexar ficheiros'}
      </button>
          <input
            hidden
            type="file"
            multiple
            aria-label="Anexar documentos da venda"
            accept=".pdf,.jpg,.jpeg,.png"
            bind:this={picker}
            onchange={() => {
              void pickFiles(Array.from(picker.files ?? []));
              picker.value = '';
            }}
          />
          {#if draft}<input hidden type="file" multiple name="documents" bind:files={submitted} />{/if}
    {/if}
  </header>
  {#if count || issue || (!draft && loadState !== 'ready')}
    <div class="archive">
      {#if draft || loadState === 'ready'}
        {#each draft ? pending : saved as f, i}
          <div class="file">
            <button type="button" onclick={() => view(f)}
              ><Paperclip size={15} /><span>{f.name}</span><Eye size={16} /></button
            >
            {#if draft}<button
                type="button"
                aria-label={'Remover ' + f.name}
                onclick={() => selectDocuments(pending.filter((_, index) => index !== i))}
                ><X size={15} /></button
              >{/if}
          </div>
        {/each}
      {:else if loadState === 'error'}<p>
          Não foi possível carregar os documentos. <button type="button" onclick={() => retry++}
            >Tentar novamente</button
          >
        </p>
      {:else}<p>A carregar documentos…</p>{/if}
      {#if issue}<p role="alert">{issue}</p>{/if}
    </div>
  {/if}
  {#if draft}<div class="actions" role="group" aria-label="Imprimir documentos">
    <span class="print-label" aria-hidden="true"><Printer size={15} />Imprimir</span>
    <div class="print-choices">
    <a
      class="action"
      href={registrationFormUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Imprimir requerimento de registo automóvel"
    >
      <span class="print-symbol registration-symbol"><FileSignature size={16} /></span><span>Registo automóvel</span>
    </a>
    <button
      class="action"
      type="button"
      aria-label="Imprimir garantia do stand"
      onclick={printWarranty}
    >
      <span class="print-symbol warranty-symbol"><ShieldCheck size={16} /></span><span>Garantia do stand</span>
    </button>
    </div>
  </div>{/if}
</section>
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
  .documents,
  dialog {
    background: #171719;
    color: #f7f6f5;
    border: 1px solid #39393d;
    border-radius: var(--radius-card);
  }
  .documents.pinned {
    max-height: 62dvh;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .documents {
    container-type: inline-size;
    --inset: clamp(14px, 2vw, 20px);
    --row-pad: calc(15px - 6px * var(--sale-doc-dock, 0));
    --documents-surface: linear-gradient(115deg, #222326, #141416 70%);
    background: var(--documents-surface);
    box-shadow: 0 6px 18px #0001;
  }
  .archive-head {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    padding: var(--row-pad) var(--inset);
  }
  .doc-heading, .file, dialog header, button, a.action, .print-label {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .doc-heading { flex-wrap: wrap; }
  h2 { margin: 0; font-size: 17px; font-weight: 700; }
  .archive-intro p, .archive p {
    margin: 4px 0 0;
    color: #bfbfc2;
    font-size: 13px;
    line-height: 1.45;
  }
  .count {
    font-size: 12px;
    padding: 2px 7px;
    border-radius: 20px;
    background: #ffffff10;
    color: #d4d3d5;
  }
  .attach, .action {
    border-radius: var(--radius-btn);
    min-height: 44px;
    padding: 6px 13px;
    font: 550 14px/1.3 var(--font-sans);
    text-align: left;
    transition: background-color 180ms ease, color 180ms ease;
  }
  .attach { color: #252527; background: #d7d6d3; white-space: nowrap; }
  .attach:hover { background: #e5e4e1; }
  .attach:disabled { opacity: .65; }
  .archive { padding: 0 var(--inset) var(--row-pad); }
  .actions {
    display: flex;
    align-items: center;
    gap: 18px;
    padding: calc(var(--row-pad) - 3px) var(--inset);
    border-block-start: 1px solid #ffffff17;
    background: #0002;
    border-radius: 0 0 var(--radius-card) var(--radius-card);
  }
  @supports (backdrop-filter: blur(12px)) {
    :global(.documents-dock) .documents.pinned {
      background: transparent;
    }
    :global(.documents-dock) .pinned .archive-head {
      --fill: calc(100% - (100% - var(--crm-dock-fill)) * var(--sale-doc-dock, 0));
      background: linear-gradient(115deg, color-mix(in srgb, #222326 var(--fill), transparent),
        color-mix(in srgb, #141416 var(--fill), transparent) 70%);
      backdrop-filter: blur(var(--crm-dock-blur));
    }
    :global(.documents-dock) .pinned .archive {
      display: flow-root;
      background: var(--documents-surface);
    }
    :global(.documents-dock) .pinned .actions {
      border-radius: 0;
      background: linear-gradient(#0002, #0002), var(--documents-surface);
    }
  }
  .print-label {
    flex-shrink: 0;
    color: #c5c4c7;
    font: 500 13px/1.4 var(--font-sans);
  }
  .print-choices {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .action { background: #2b2c2f; color: #f7f6f5; text-decoration: none; }
  .action:hover, .file button:hover { background: #38393c; }
  .action:active { background: #232326; }
  .print-symbol { flex: none; display: inline-flex; }
  .registration-symbol { color: #92beef; }
  .warranty-symbol { color: #87cda8; }
  .missing-template { padding: 0 18px 20px; }

  .file {
    border-bottom: 1px solid #38383c;
    justify-content: space-between;
    margin-top: 6px;
  }
  .file button {
    min-height: 40px;
    border-radius: 5px;
    padding: 4px 8px;
    color: inherit;
  }
  .file button:first-child {
    flex: 1;
    min-width: 0;
    text-align: left;
  }
  .file span,
  strong {
    overflow-wrap: anywhere;
  }
  .file span {
    flex: 1;
  }
  .file :global(svg) {
    flex: none;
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
  .documents :is(a, button):focus-visible,
  dialog button:focus-visible {
    outline: 2px solid white;
    outline-offset: 3px;
  }
  @container (max-width: 540px) {
    .archive-head { gap: 8px; }
    .attach { padding-inline: 9px; font-size: 13px; }
    .actions { display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; }
    .action { padding-inline: 10px; }
  }
  @container (min-width: 301px) and (max-width: 540px) {
    .archive-intro { display: contents; }
    .doc-heading { grid-area: 1 / 1; }
    .archive-head .attach { grid-area: 1 / 2; }
    .archive-intro p { grid-column: 1 / -1; margin: 0; }
  }
  @container (max-width: 300px) {
    .archive-head { grid-template-columns: 1fr; }
    .attach { justify-self: start; }
  }
  @media (prefers-reduced-motion: reduce) {
    .action, .attach { transition: none; }
  }
</style>
