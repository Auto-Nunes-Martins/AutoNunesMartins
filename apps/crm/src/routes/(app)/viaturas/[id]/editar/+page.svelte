<script lang="ts">
  import { createPhotoStaging } from '$lib/photos/photoStaging';
  import { readyPhoto } from '$lib/photos/photoPreparation';
  import { PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publishedVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import { sessionFetch } from '$lib/auth/session';
  import { listNavigationCache } from '$lib/lists/navigationCache';
  import { crmPath } from '$lib/paths';
  import { onMount, onDestroy, tick, untrack } from 'svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import { invalidateAll } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import VehicleSaveProgress from '$lib/components/vehicle/VehicleSaveProgress.svelte';
  import { vehicleSavedFeedback } from '$lib/components/vehicle/vehicleSaveFeedback';
  import ItalicHero from '$lib/components/brand/ItalicHero.svelte';
  import VehiclePublicationSummary from '$lib/components/vehicle/VehiclePublicationSummary.svelte';
  import { websiteVisibility } from '$lib/vehicles/websiteVisibility';
  import VehicleForm from '$lib/components/vehicle/VehicleForm.svelte';
  import VehicleDeletePanel from '$lib/components/vehicle/VehicleDeletePanel.svelte';
  import WebPublicationPanel from '$lib/components/vehicle/WebPublicationPanel.svelte';
  import FacebookPublication from '$lib/components/vehicle/FacebookPublication.svelte';
  import { markFormSaved } from '$lib/forms/formFeedback';
  import {
    validateVehicleEdit,
    serverEditIssues,
    markEditIssues,
    focusEditIssue,
    clearEditIssueMarks,
    type EditIssue,
  } from '$lib/forms/vehicleEditErrors';
  import {
    listingDetailsFromForm,
    publicDraftFromForm,
    publicEditKey,
    resolveFacebookSelection,
    type EditPhoto,
  } from '$lib/components/vehicle/vehicleEditDraft';
  import type { VehicleDetailResponse } from '$lib/server/vehicles';
  import type { PageData } from './$types';
  import { facebookKinds, facebookTitles, type FacebookHistory, type FacebookKind, type FacebookSelection } from '@anm/types';
  import { publicationState } from '$lib/vehicles/facebookStatus';
  let { data }: { data: PageData } = $props();
  let liveHistory = $state<{id: string; value: FacebookHistory}>();
  const publicationHistory = $derived(liveHistory?.id === data.vehicle.id ? liveHistory.value : data.facebookHistory);
  let facebookEnabled = $state(false);
  let facebookSelection = $state<FacebookSelection | null>(null);
  let facebookReceipt = $state('');
  let confirmationOpen = $state(false),
    confirmationMessage = $state(''),
    confirmationLabel = $state('Confirmar');
  let resolveConfirmation: ((value: boolean) => void) | undefined;
  function confirmEdit(message: string, label: string) {
    confirmationMessage = message;
    confirmationLabel = label;
    confirmationOpen = true;
    return new Promise<boolean>((resolve) => {
      resolveConfirmation = resolve;
    });
  }
  function answerConfirmation(value: boolean) {
    const resolve = resolveConfirmation;
    resolveConfirmation = undefined;
    confirmationOpen = false;
    resolve?.(value);
  }
  onDestroy(() => answerConfirmation(false));
  let root: HTMLElement;
  let saveActions: HTMLElement;
  let saveDockAnchor: HTMLElement;
  let dockFrame = 0;
  function updateSaveBarDocking() {
    if (!saveActions || !saveDockAnchor || dockFrame) return;
    dockFrame = requestAnimationFrame(() => {
      dockFrame = 0;
      const offset = Number.parseFloat(getComputedStyle(saveActions).top) || 0;
      const distance = offset - saveDockAnchor.getBoundingClientRect().top;
      const progress = Math.max(0, Math.min(1, distance / 180));
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      saveActions.style.setProperty('--dock-progress', String(reduced ? Number(progress > 0) : progress));
    });
  }
  const publicationEditorId = $props.id();
  let savePhase = $state(0),
    preparedPhotos = $state(0),
    photoTotal = $state(0);
  let deleting = $state(false);
  const v = $derived(data.vehicle);
  let baseline = $state<VehicleDetailResponse>(
    untrack(() => JSON.parse(JSON.stringify(data.vehicle))),
  );
  const saleClosed = $derived(
    !!baseline.sale || !!baseline.soldDate || ['SOLD', 'DELIVERED'].includes(baseline.status),
  );
  let photoDraft = $state<EditPhoto[]>(initialPhotos());
  let revision = $state(0),
    saving = $state(false),
    needsReload = $state(false);
  let internalDirty = $state(false),
    publicDirty = $state(false),
    internalValid = $state(false),
    publicValid = $state(false);
  let message = $state(''),
    progress = $state('');
  let saveFailed = $state(false);
  let saveFinished = $state(false);
  let websiteOperation = $state<'publish' | 'remove' | null>(null);
  let websiteConfirmed = $state(false);
  let facebookPosts = $state<FacebookKind[]>([]);
  let facebookOutcome = $state<'accepted' | 'rejected' | 'unknown' | null>(null);
  const destinationProgress = $derived.by(() => {
    const rows: { label: string; status: string }[] = [];
    if (websiteOperation) {
      const status = !saveFinished
        ? savePhase < 3 ? 'A aguardar' : 'A confirmar'
        : !websiteConfirmed ? 'Por confirmar'
        : websiteOperation === 'remove' ? 'Retirado' : 'Publicado';
      rows.push({ label: 'Website', status });
    }
    const history = liveHistory?.id === baseline.id ? liveHistory.value : undefined;
    for (const kind of facebookPosts) {
      const post = facebookOutcome === 'accepted' ? history?.posts.find((entry) => entry.kind === kind) : undefined;
      const status = post ? publicationState(post)
        : facebookOutcome === 'accepted' ? 'Pedido aceite'
        : facebookOutcome === 'rejected' ? 'Pedido recusado'
        : facebookOutcome === 'unknown' ? 'Pedido por confirmar'
        : 'A aguardar gravação';
      rows.push({ label: 'Facebook · ' + facebookTitles[kind], status });
    }
    return rows;
  });
  let recentlySaved = $state(false);
  let successTimeout: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(successTimeout));
  let initialPublicKey = '';
  let editIssues = $state<EditIssue[]>([]);
  function editChanged(event: Event) {
    const field = event.target as HTMLInputElement;
    const internal = forms().internal;
    if (internal?.contains(field)) listingDetails = listingDetailsFromForm(new FormData(internal));
    const name = field?.name || field?.dataset?.errorField;
    if (name) {
      const hadErrors = editIssues.length > 0;
      clearEditIssueMarks(root, [name]);
      editIssues = editIssues.filter((issue) => issue.key !== name);
      if (hadErrors && !editIssues.length) {
        message = '';
        saveFailed = false;
      }
    }
  }
  const photoDirty = $derived(
    JSON.stringify(photoDraft.map((photo) => photo.path)) !== JSON.stringify(baseline.photos),
  );
  let websitePublished = $state(untrack(() => data.vehicle.webPublished));
  const dirty = $derived(internalDirty || publicDirty || photoDirty || (!saleClosed && facebookEnabled));
  const editTone = $derived(
    saving ? 'saving' : needsReload || saveFailed ? 'error' : dirty ? 'dirty' : recentlySaved ? 'success' : 'saved',
  );
  $effect(() => {
    if (dirty) {
      recentlySaved = false;
      clearTimeout(successTimeout);
    }
  });
  const removedCount = $derived(
    baseline.photos.filter((path) => !photoDraft.some((photo) => photo.path === path)).length,
  );
  function initialPhotos(): EditPhoto[] {
    return data.vehicle.photos.map((path) =>
      data.signedPhotos.find((photo) => photo.path === path) ?? {path, url:''}
    );
  }
  let listingDetails = $state<ReturnType<typeof listingDetailsFromForm>>();
  function forms() {
    const editor = root?.querySelector(`[data-edit-revision="${revision}"]`);
    return {
      internal: editor?.querySelector<HTMLFormElement>('form[data-edit-vehicle]'),
      publication: editor?.querySelector<HTMLFormElement>('form[data-edit-publication]'),
    };
  }
  function initial(vehicle: VehicleDetailResponse) {
    return {
      ...vehicle,
      salePrice: vehicle.sale?.salePrice ?? vehicle.salePrice ?? '',
      licensePlate: vehicle.licensePlate ?? '',
      acquisitionDate: vehicle.acquisitionDate.slice(0, 10),
      description: vehicle.description ?? '',
    };
  }
  function publicChanged(state: { dirty: boolean; valid: boolean }) {
    publicValid = state.valid;
    const form = forms().publication;
    if (!saving && form && initialPublicKey)
      publicDirty = publicEditKey(publicDraftFromForm(new FormData(form))) !== initialPublicKey;
  }
  async function rememberSavedForms() {
    await tick();
    await tick();
    const current = forms();
    listingDetails = current.internal ? listingDetailsFromForm(new FormData(current.internal)) : undefined;
    if (current.publication) {
      initialPublicKey = publicEditKey(publicDraftFromForm(new FormData(current.publication)));
      markFormSaved(current.publication);
    }
    if (current.internal) markFormSaved(current.internal);
    internalDirty = false;
    publicDirty = false;
  }
  const photoStaging = createPhotoStaging({
    endpoint: () => crmPath('/viaturas/' + baseline.id + '/photos/staging'),
    paths: () => photoDraft.flatMap((photo) => (photo.uploadedPath ? [photo.uploadedPath] : [])),
    missing: (paths) => {
      for (const photo of photoDraft)
        if (photo.uploadedPath && paths.includes(photo.uploadedPath))
          photo.uploadedPath = undefined;
    },
  });
  onMount(() => {
    void rememberSavedForms();
    updateSaveBarDocking();
    const stopStaging = photoStaging.start();
    return () => {
      cancelAnimationFrame(dockFrame);
      stopStaging();
    };
  });
  async function freshState() {
    const response = await sessionFetch(crmPath(`/viaturas/${baseline.id}/editar/save`), {
      cache: 'no-store',
    });
    if (!response.ok)
      throw new Error(
        'Não foi possível confirmar a versão atual da viatura. O rascunho foi mantido.',
      );
    return (await response.json()) as Pick<PageData, 'vehicle' | 'signedPhotos'>;
  }
  async function saveAll() {
    if (saving || deleting || needsReload || confirmationOpen || !dirty) return;
    const current = forms();
    if (!current.internal || !current.publication) return;
    const internal = new FormData(current.internal),
      publication = publicDraftFromForm(new FormData(current.publication));
    if (saleClosed) publication.published = false;
    const changingPublication = !saleClosed && publication.published !== baseline.webPublished;
    const wantsFacebook = !saleClosed && facebookEnabled;
    const facebook = wantsFacebook ? facebookSelection : null;
    const get = (key: string) => String(internal.get(key) ?? '');
    const details = {
      brand: get('brand'),
      model: get('model'),
      year: get('year'),
      fuel: get('fuel'),
      mileage: get('mileage'),
      vin: get('vin').toUpperCase(),
      licensePlate: get('licensePlate') || null,
      purchasePrice: get('purchasePrice'),
      salePrice: get('salePrice').trim() || null,
      status: get('status'),
      acquisitionDate: get('acquisitionDate'),
      description: get('description'),
      pendingDocFlags: Object.fromEntries(
        ['financing', 'imt', 'registration', 'docs'].map((key) => [
          key,
          internal.get('pendingDocFlags.' + key) === 'true',
        ]),
      ),
    };
    const principal = root.querySelector<HTMLElement>('.photo-card.is-cover')?.dataset.photoPath;
    const orderedPhotos = principal
      ? [principal, ...photoDraft.map((photo) => photo.path).filter((path) => path !== principal)]
      : photoDraft.map((photo) => photo.path);
    editIssues = validateVehicleEdit(
      root,
      details,
      publication,
      orderedPhotos,
      saleClosed,
    );
    if (wantsFacebook && !facebook)
      editIssues.push({ key: 'facebook', message: 'Reveja os posts do Facebook ou desative esse destino para guardar.' });
    markEditIssues(root, editIssues);
    if (editIssues.length) {
      saveFailed = true;
      message = 'Corrija os pontos indicados. O rascunho foi mantido.';
      return;
    }
    const warnings: string[] = [];
    if (publication.published && !orderedPhotos.length)
      warnings.push('Publicar sem fotografia? O site mostrará «Imagem indisponível».');
    if (removedCount)
      warnings.push(
        `Eliminar ${removedCount} fotografia(s) ao guardar? Também deixam de estar disponíveis no site.`,
      );
    if (
      warnings.length &&
      !(await confirmEdit(warnings.join(' '), 'Confirmar e guardar alterações'))
    )
      return;
    const publishing = (publicDirty || changingPublication) && publication.published;
    const removing = changingPublication && !publication.published;
    const previouslyPublished = baseline.webPublished;
    websiteOperation = removing ? 'remove' : publishing ? 'publish' : null;
    websiteConfirmed = false;
    facebookPosts = facebook ? facebookKinds.filter((kind) => facebook[kind] !== undefined) : [];
    facebookOutcome = null;
    saveFinished = false;
    saving = true;
    saveFailed = false;
    savePhase = 0;
    preparedPhotos = 0;
    photoTotal = photoDraft.filter((photo) => photo.file).length;
    await tick();
    const progressPanel = root.querySelector<HTMLElement>('[data-save-progress]');
    if (progressPanel) {
      const sticky = getComputedStyle(saveActions).position === 'sticky';
      progressPanel.style.scrollMarginTop = `${96 + (sticky ? saveActions.offsetHeight : 0)}px`;
      progressPanel.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    message = '';
    let committed = false,
      confirmed = false,
      saveRequestStarted = false,
      saveResponseReceived = false,
      uncertainResult = false;
    let savedFeedback: Parameters<typeof vehicleSavedFeedback>[0] | undefined;
    try {
      const latest = await freshState();
      if (latest.vehicle.updatedAt !== baseline.updatedAt)
        throw new Error(
          'A viatura foi alterada entretanto. O rascunho foi mantido. Atualize a ficha e reveja as alterações antes de guardar.',
        );
      await photoStaging.retain();
      const files = photoDraft.filter((photo) => photo.file);
      photoTotal = files.length;
      preparedPhotos = files.filter((photo) => photo.preparedFile || photo.uploadedPath).length;
      if (files.length) savePhase = 1;
      for (const photo of files) {
        if (photo.uploadedPath) continue;
        progress = `A preparar fotografias: ${preparedPhotos} de ${files.length}…`;
        await readyPhoto(photo);
        preparedPhotos = files.filter((item) => item.preparedFile || item.uploadedPath).length;
      }
      preparedPhotos = files.filter((photo) => photo.uploadedPath).length;
      if (files.length) savePhase = 2;
      for (const [index, photo] of files.entries()) {
        if (photo.uploadedPath) continue;
        progress = `A enviar fotografias: ${index + 1} de ${files.length}…`;
        const response = await sessionFetch(crmPath(`/viaturas/${baseline.id}/photos`), {
          method: 'POST',
          headers: {
            'content-type': photo.preparedFile!.type,
            'x-upload-id': photo.uploadId!,
            'x-edit-stage': 'true',
          },
          body: photo.preparedFile,
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.path) {
          editIssues = [
            {
              key: 'photos',
              photoPath: photo.path,
              message: `Fotografias: ${result.error ?? 'Não foi possível preparar este ficheiro.'} Remova-o ou escolha outro ficheiro e tente novamente.`,
            },
          ];
          throw new Error(editIssues[0]!.message);
        }
        photo.uploadedPath = result.path;
        preparedPhotos += 1;
      }
      const resolvePath = (path: string) =>
        photoDraft.find((photo) => photo.path === path)?.uploadedPath ?? path;
      const {
        photoPaths: _legacyPhotoPaths,
        galleryFraming,
        published: publishOnWebsite,
        ...publicDetails
      } = publication;
      savePhase = 3;
      progress = 'A guardar todas as alterações…';
      saveRequestStarted = true;
      const response = await sessionFetch(crmPath(`/viaturas/${baseline.id}/editar/save`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          expectedUpdatedAt: baseline.updatedAt,
          ...(facebook ? { facebook: resolveFacebookSelection(facebook, resolvePath) } : {}),
          data: details,
          photos: orderedPhotos.map(resolvePath),
          galleryFraming: Object.fromEntries(
            Object.entries(galleryFraming)
              .filter(([path]) => orderedPhotos.includes(path))
              .map(([path, value]) => [resolvePath(path), value]),
          ),
          uploadedPhotos: files.map((photo) => photo.uploadedPath!),
          ...(publicDirty || changingPublication
            ? {
                publication: saleClosed
                  ? publicDetails
                  : { ...publicDetails, published: publishOnWebsite },
              }
            : {}),
        }),
      });
      saveResponseReceived = true;
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        uncertainResult = Boolean(result.outcomeUnknown) || response.status >= 500;
        editIssues = serverEditIssues(result);
        throw new Error(
          editIssues[0]?.message ??
            result.error ??
            'Não foi possível guardar. O rascunho foi mantido.',
        );
      }
      committed = true;
      // The previous forms can stay connected while their publication controls transition out.
      markFormSaved(current.internal);
      markFormSaved(current.publication);
      facebookReceipt = result.facebookNotice ?? '';
      facebookOutcome = facebook
        ? result.facebookOutcome === 'accepted' || result.facebookOutcome === 'rejected'
          ? result.facebookOutcome
          : 'unknown'
        : null;
      listNavigationCache.clear();
      const saved = await freshState();
      data = { ...data, ...saved };
      baseline = JSON.parse(JSON.stringify(saved.vehicle));
      photoDraft = initialPhotos();
      websiteConfirmed = removing ? !saved.vehicle.webPublished : websiteVisibility(saved.vehicle).visible;
      if (facebook) facebookEnabled = false;
      const previousEditor = current.internal.closest<HTMLElement>('[data-edit-revision]');
      if (previousEditor) {
        previousEditor.inert = true;
        previousEditor.hidden = true;
      }
      revision += 1;
      await invalidateAll().catch(() => {});
      message = removing
        ? 'Viatura retirada do website. Alterações guardadas.'
        : publishing
          ? 'Viatura publicada no website. Alterações guardadas.'
          : 'Alterações guardadas.';
      savedFeedback = {
        title: removing
          ? 'Viatura retirada do website'
          : publishing
            ? previouslyPublished
              ? 'Publicação atualizada'
              : 'Viatura publicada'
            : 'Alterações guardadas',
        brand: saved.vehicle.brand,
        model: saved.vehicle.model,
        year: saved.vehicle.year,
        detail: removing
          ? 'A ficha deixou de estar visível no website.'
          : publishing
            ? 'O website já reflete as alterações confirmadas.'
            : 'A ficha da viatura foi atualizada no CRM.',
        photo: saved.signedPhotos.find((photo) => photo.path === saved.vehicle.photos[0]),
        onlineUrl: publishedVehicleUrl(PUBLIC_WEBSITE_URL, saved.vehicle),
      };
      confirmed = true;
    } catch (error) {
      saveFailed = !committed;
      message =
        error instanceof Error
          ? error.message
          : 'Não foi possível guardar. O rascunho foi mantido.';
      if (committed) {
        needsReload = true;
        message =
          'As alterações foram guardadas, mas não foi possível atualizar a ficha. Recarregue a página para continuar.';
      } else if (uncertainResult || (saveRequestStarted && !saveResponseReceived)) {
        needsReload = true;
        message =
          'A ligação foi interrompida durante a gravação. Não foi possível confirmar o resultado. Recarregue a ficha e confirme os dados antes de voltar a editar; o rascunho continua visível nesta página.';
      } else if (photoDraft.some((photo) => photo.uploadedPath))
        message +=
          ' Os ficheiros preparados continuam privados e serão reutilizados ao tentar novamente; não foram associados à viatura nem publicados.';
      toast.error(message);
    } finally {
      saveFinished = confirmed;
      saving = false;
      progress = '';
      await tick();
      if (editIssues.length) markEditIssues(root, editIssues);
      if (committed) await rememberSavedForms();
    }
    if (confirmed) {
      recentlySaved = true;
      clearTimeout(successTimeout);
      successTimeout = setTimeout(() => (recentlySaved = false), 1600);
      if (savedFeedback) vehicleSavedFeedback(savedFeedback);
      if (facebookReceipt) toast.message(facebookReceipt);
    }
  }
  async function discard() {
    if (confirmationOpen || saving) return;
    if (
      dirty &&
      !(await confirmEdit(
        'Descartar todas as alterações por guardar? Os dados já guardados mantêm-se.',
        'Descartar alterações',
      ))
    )
      return;
    try {
      await photoStaging.discard();
    } catch (error) {
      toast.error((error as Error).message);
      return;
    }
    const current = forms();
    if (current.internal) markFormSaved(current.internal);
    if (current.publication) markFormSaved(current.publication);
    window.location.assign(crmPath(`/viaturas/${baseline.id}`));
  }
</script>

<svelte:window onscroll={updateSaveBarDocking} onresize={updateSaveBarDocking} />

<svelte:head
  ><title>Editar {data.vehicle.brand} {data.vehicle.model} · Auto Nunes Martins</title></svelte:head
>
<section class="vehicle-edit-page pt-8 pb-12 space-y-6" data-edit-tone={editTone} bind:this={root} oninput={editChanged}>
  <header>
    <a class="edit-back" href={crmPath(`/viaturas/${data.vehicle.id}`)}>← Voltar à ficha da viatura</a>
    <div class="edit-heading">
      <ItalicHero text="Editar" accent=" {data.vehicle.brand} {data.vehicle.model}" size="lg" />
      {#if !needsReload}<VehiclePublicationSummary vehicle={baseline} history={publicationHistory} />{/if}
    </div>
    <p class="edit-note">
      Edite a ficha e as fotografias. As escolhas de publicação no website também são aplicadas ao guardar.
    </p>
  </header>
  {#if !saleClosed && websiteVisibility(baseline).state === 'blocked' && baseline.webPublished}
    <p class="edit-message">{websiteVisibility(baseline).detail}</p>
  {/if}
  <div class="save-dock-anchor" aria-hidden="true" bind:this={saveDockAnchor}></div>
  <div id="vehicle-edit-actions" class="edit-save edit-save-top" data-tone={editTone} bind:this={saveActions}>
    <div class="edit-state">
      <p role="status">
        {saving
          ? progress || 'A guardar…'
          : needsReload
            ? 'Recarregue a ficha para continuar.'
            : saveFailed
              ? 'Rever alterações'
              : dirty
                ? `Alterações por guardar${removedCount ? ` · ${removedCount} fotografia(s) por eliminar` : ''}`
                : editTone === 'success' ? 'Alterações guardadas' : 'Sem alterações por guardar'}
      </p>
    </div>
    <div class="edit-actions">
      <button type="button" disabled={saving || deleting} onclick={discard}
        >Cancelar e voltar</button
      >
      <button
        type="button"
        class="primary"
        disabled={saving || deleting || needsReload || !dirty}
        onclick={() => void saveAll()}>{saving ? 'A guardar…' : 'Guardar alterações'}</button
      >
    </div>
  </div>
  {#if saving || saveFinished}<VehicleSaveProgress
      phase={savePhase}
      completed={preparedPhotos}
      total={photoTotal}
      finished={saveFinished}
      showPhotoSteps={photoTotal > 0}
      destinations={destinationProgress}
      label={saveFinished ? 'Gravação concluída' : progress || 'A guardar as alterações…'}
    />{/if}
  {#if editIssues.length}<div class="edit-errors" role="alert">
      <strong>Não foi possível guardar. Corrija os seguintes pontos:</strong>
      <ul>
        {#each editIssues as issue}<li>
            <button type="button" onclick={() => focusEditIssue(root, issue)}
              >{issue.message}</button
            >
          </li>{/each}
      </ul>
      <p>Os dados e as fotografias continuam no rascunho.</p>
    </div>{/if}
  {#key revision}
    {@const values = initial(data.vehicle)}
    <div class="grid min-w-0 gap-6" data-edit-revision={revision}>
      <WebPublicationPanel
        bind:draftPublished={websitePublished}
        {listingDetails}
        bind:facebookEnabled
        bind:facebookSelection
        {facebookReceipt}
        {publicationHistory}
        onhistory={(value) => liveHistory = {id: baseline.id, value}}
        editorId={publicationEditorId}
        hidePublication={saleClosed}
        unified
        managePhotos
        vehicle={data.vehicle}
        photos={data.signedPhotos}
        onDiscardPrepared={(paths) => photoStaging.discard(paths)}
        bind:photoDraft
        disabled={saving || deleting || needsReload}
        onsaveall={() => void saveAll()}
        onstatechange={publicChanged}
      >
        {#snippet vehicleDetails(characteristics)}
          <VehicleForm
            initial={values}
            {characteristics}
            saleRecorded={!!data.vehicle.sale}
            unified
            disabled={saving || deleting || needsReload}
            onsaveall={() => void saveAll()}
            onstatechange={(state) => {
              internalDirty = state.dirty;
              internalValid = state.valid;
            }}
          ></VehicleForm>
          {#if data.vehicle.sale}<p class="edit-note">
              A informação da viatura continua editável após a venda. Para alterar a entrega ou
              devolver a viatura ao stock, <a
                class="underline"
                href={crmPath(`/vendas/${data.vehicle.sale.id}`)}>abra a venda registada</a
              >.
            </p>{/if}
        {/snippet}
      </WebPublicationPanel>
    </div>
  {/key}
  {#if saleClosed}<FacebookPublication id={baseline.id} details={baseline} photos={[]} online={false} onhistory={(value) => liveHistory = {id: baseline.id, value}} historyOnly />{/if}
  {#if message}<p class="edit-message" role={needsReload || dirty ? 'alert' : 'status'}>
      {message}
    </p>{/if}
  <VehicleDeletePanel
    id={v.id}
    brand={v.brand}
    model={v.model}
    blocked={!!v.sale}
    draftOnly={v.status === 'DRAFT'}
    disabled={saving || needsReload}
    bind:busy={deleting}
    onredirect={() => {
      const current = forms();
      if (current.internal) markFormSaved(current.internal);
      if (current.publication) markFormSaved(current.publication);
    }}
  />
</section>

<ConfirmDialog
  bind:open={confirmationOpen}
  title="Confirmar alteração"
  message={confirmationMessage}
  confirmLabel={confirmationLabel}
  cancelLabel="Continuar a editar"
  onconfirm={() => answerConfirmation(true)}
  oncancel={() => answerConfirmation(false)}
/>

<style>
  .vehicle-edit-page > :global(.vehicle-deletion) {
    margin-block-start: 24px;
  }
  .vehicle-edit-page {
    width: 100%;
    max-width: 1480px;
    margin-inline: auto;
    min-width: 0;
  }
  .edit-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 24px;
    justify-content: space-between;
  }
  .save-dock-anchor {
    display: flow-root;
    margin-block: clamp(26px, 4vw, 44px) 0;
  }
  .edit-save.edit-save-top {
    position: sticky;
    margin-block-start: 0;
    top: var(--crm-sticky-offset, 76px);
    z-index: 15;
    width: 100%;
    --dock-width: min(calc(100% - 36px), 1160px);
    max-width: calc(100% - (100% - var(--dock-width)) * var(--dock-progress, 0));
    margin-inline: auto;
  }
  @media (max-width: 767px) {
    .vehicle-edit-page { padding-bottom: calc(3rem + 28px); }
    :global(html:has(.vehicle-edit-page)) { scroll-padding-bottom: calc(90px + env(safe-area-inset-bottom, 0px)); }
  }
  .edit-errors {
    padding: 16px;
    border: 1px solid var(--color-warning);
    border-radius: 6px;
    font-size: 13px;
    line-height: 1.6;
  }
  .edit-errors ul {
    list-style: disc;
    padding-left: 20px;
    margin-block: 8px;
  }
  .edit-errors button {
    text-align: left;
    border: 0;
    min-height: 44px;
    padding: 6px 8px;
    border-radius: var(--radius-btn);
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .edit-errors button:is(:hover, :focus-visible) {
    background: color-mix(in oklab, var(--color-warning) 9%, transparent);
  }
  @media (prefers-reduced-motion: no-preference) {
    .edit-errors { animation: edit-alert-in 240ms ease-out; }
    .edit-errors button { transition: background-color 230ms ease; }
  }
  @keyframes edit-alert-in {
    from { opacity: 0; transform: translateY(-4px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .edit-errors p {
    color: var(--color-text-muted);
  }
  .edit-back {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--color-text-muted);
    font-size: 13px;
    text-decoration: none;
    margin-bottom: 12px;
  }
  .edit-back:hover {
    color: var(--color-text);
  }
  .edit-note,
  .edit-message,
  .edit-save p {
    font-size: 13px;
    line-height: 1.6;
    color: var(--color-text-muted);
  }
  .edit-message {
    border: 1px solid var(--color-border);
    border-radius: 6px;
    padding: 14px;
  }
  .edit-save {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px 24px;
    padding: clamp(16px, 2.2vw, 25px);
    margin-block: clamp(26px, 4vw, 44px);
    --save-surface: color-mix(in srgb, var(--edit-accent, var(--color-text-faint)) 8%, var(--color-bg-elevated));
    background: var(--save-surface);
    border: 1px solid var(--color-border-strong);
    border-inline-start: 3px solid var(--color-text-muted);
    border-radius: var(--radius-card);
    box-shadow: 0 7px 24px #0002, 0 2px 6px #0001;
  }
  @supports (backdrop-filter: blur(12px)) {
    .edit-save {
      background: color-mix(in srgb, var(--save-surface) 90%, transparent);
      backdrop-filter: blur(12px);
    }
  }
  .edit-save .edit-state { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .edit-save .edit-state p { color: var(--color-text); font-weight: 600; }
  .edit-actions button { font-weight: 600; }
  .edit-actions button.primary:enabled {
    background: color-mix(in srgb, var(--color-red) 20%, transparent);
    border-color: color-mix(in srgb, var(--color-red) 70%, var(--color-border));
    color: var(--color-text);
  }
  .edit-actions button.primary:disabled {
    opacity: 1;
    background: var(--color-bg-2);
    border-color: var(--color-border);
    color: var(--color-text-muted);
  }
  .edit-actions button:not(.primary) {
    background: var(--color-bg-2);
    border-color: var(--color-border-strong);
    color: var(--color-text);
  }
  @media (hover: hover) {
    .edit-actions button.primary:enabled:hover {
      background: color-mix(in srgb, var(--color-red) 29%, transparent);
    }
    .edit-actions button:not(.primary):enabled:hover {
      background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg-2));
    }
  }
  .edit-save .edit-state::before { content: ''; flex: 0 0 8px; height: 8px; border-radius: 50%; background: var(--edit-accent, var(--color-text-muted)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--edit-accent, var(--color-text-muted)) 20%, transparent); }
  .edit-save:has(button.primary:enabled) { border-inline-start-color: var(--color-warning); }
  .edit-save[data-tone='success'] { border-inline-start-color: var(--edit-accent); }
  @media (prefers-reduced-motion: no-preference) {
    .edit-save { transition: max-width 520ms cubic-bezier(.22, .7, .2, 1), background-color 180ms ease, border-color 180ms ease; }
    .edit-save .edit-state::before { transition: background-color 180ms ease, box-shadow 180ms ease; }
  }
  .edit-actions { display: flex; gap: 8px; justify-content: flex-end; }
  button {
    min-height: 44px;
    padding: 10px 18px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    font-size: 13px;
    cursor: pointer;
  }
  button.primary {
    background: var(--color-red);
    color: white;
    border-color: var(--color-red);
  }
  button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  a:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  @media (max-width: 600px) {
    .edit-save.edit-save-top { --dock-width: calc(100% - 8px); }
    .edit-save { grid-template-columns: minmax(0, 1fr); }
    .edit-actions { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); }
    .edit-actions button { padding-inline: 6px; }
  }
</style>
