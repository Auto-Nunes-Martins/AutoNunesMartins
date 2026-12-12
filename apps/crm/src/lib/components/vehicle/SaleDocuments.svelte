<script lang="ts">
  import { warrantyFormUrl } from '$lib/vehicles/registrationForm';
  import { crmPath } from '$lib/paths';
  import { sessionFetch } from '$lib/auth/session';
  import { tick } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { slide } from 'svelte/transition';
  import Panel from '$lib/components/common/Panel.svelte';
  import { FileText, ShieldCheck, Printer, Eye, X, Paperclip, Plus } from 'lucide-svelte';
  import SaleToolbarMenu from '$lib/components/sale/SaleToolbarMenu.svelte';
  import DialogDismiss from '$lib/components/common/DialogDismiss.svelte';

  let {
    scope,
    id,
  }: { scope: 'sale' | 'vehicle' | 'draft'; id: string } = $props();
  type Row = { id: string; name: string; warranty: boolean };
  let saved = $state<Row[]>([]);
  let pending = $state.raw<File[]>([]);
  let submitted = $state.raw<FileList>();
  let picker = $state<HTMLInputElement>(null!);
  let submission = $state<HTMLInputElement>(null!);
  const maxBytes = 8 * 1024 * 1024;
  let attachButton = $state<HTMLButtonElement>(null!);
  let archive: HTMLDivElement;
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
    const buttons = archive.querySelectorAll<HTMLButtonElement>('.remove');
    (buttons[Math.min(index, buttons.length - 1)] ?? attachButton)?.focus();
  }

  async function pickFiles(files: File[]) {
    if (!files.length || uploading) return;
    const next = draft ? [...pending, ...files] : files;
    issue = validate(next);
    if (draft) {
      if (!issue) selectDocuments(next);
      if (issue) {
        await tick();
        archive.querySelector<HTMLElement>('[role="alert"]')?.focus({preventScroll:true});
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
  <button class="attach" type="button" bind:this={attachButton} disabled={uploading || (draft && count === 5)} onclick={() => picker.click()}>
    <Plus size={16} aria-hidden="true" />{uploading ? 'A anexar…' : draft && count === 5 ? 'Limite de 5 ficheiros' : 'Anexar ficheiros'}
  </button>
{/snippet}

{#snippet list()}
  <div class="archive" bind:this={archive}>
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
        {#if !draft}<p>Sem documentos anexados.</p>{/if}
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
{#if draft}
  <section class="documents draft" aria-label="Documentos da venda">
    <Panel>
      <div class="document-body">
        <div class="attachments">
          <div class="attachments-head">
            <h2><Paperclip size={15} aria-hidden="true" />Documentos da venda</h2>
            <div class="capacity" role="status" aria-atomic="true">
              {#if count}
                <span class="count">{count} {count === 1 ? 'anexo' : 'anexos'}</span>
                <span>{fileSize(pendingBytes)} de 8 MB</span>
              {/if}
            </div>
          </div>
          <div class="attachment-tools">
            {@render attach()}
            <p class="limits">
              <span>PDF, JPG ou PNG · Até 5 ficheiros</span>
              <span>4 MB por ficheiro · 8 MB no total</span>
            </p>
          </div>
          {@render list()}
          {#if count}
            <div class="usage" aria-hidden="true">
              <span style:--usage={pendingBytes / maxBytes}></span>
            </div>
            <p class="save-hint">Os anexos ficam guardados ao registar a venda.</p>
          {/if}
        </div>
        <SaleToolbarMenu {printWarranty} />
      </div>
    </Panel>
  </section>
{:else}
  <section class="documents saved" aria-label="Documentos">
    <header class="archive-head">
      <div class="archive-intro">
        <h2>Documentos</h2>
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
  .archive-head, .archive-intro, .file, dialog header, button, .capacity {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .document-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(300px, 46%);
    gap: 20px;
    align-items: start;
    padding: 16px 20px;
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
  .attachment-tools { margin-top: 8px; min-height: 55px; gap: 16px; }
  .limits { color: var(--color-text-muted); font: 400 12px/1.55 var(--font-sans); }
  .limits span { display: block; }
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
  .archive p[role="alert"] { color: var(--color-red); }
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
    min-height: 44px;
    padding-inline: 16px;
    justify-content: center;
    background: color-mix(in srgb, var(--color-text) 6%, transparent);
    border-color: color-mix(in srgb, var(--color-text) 22%, transparent);
    font-weight: 550;
  }
  button:hover { background: color-mix(in srgb, var(--color-text) 6%, transparent); }
  .draft .attach:enabled:is(:hover, :focus-visible) {
    background: color-mix(in srgb, var(--color-text) 10%, transparent);
    border-color: var(--color-text-muted);
  }
  .draft .attach:focus-visible { outline: 2px solid var(--color-text); outline-offset: 2px; }
  .attach:disabled { opacity: .6; cursor: default; }
  .draft .archive:not(:empty) { margin-top: 6px; }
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
  @container (max-width: 380px) {
    .attachment-tools { display: grid; gap: 8px; }
    .limits { text-align: center; }
  }
  @media (prefers-reduced-motion: no-preference) {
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
