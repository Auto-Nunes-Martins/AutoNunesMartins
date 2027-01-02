<script lang="ts">
  import { createPhotoStaging } from '$lib/photos/photoStaging';
  import { readyPhoto } from '$lib/photos/photoPreparation';
  import { PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publishedVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import { onMount, tick, untrack, type ComponentProps } from 'svelte';
  import { goto } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import VehicleSaveProgress from './VehicleSaveProgress.svelte';
  import { vehicleSavedFeedback } from './vehicleSaveFeedback';
  import { crmPath } from '$lib/paths';
  import { sessionFetch } from '$lib/auth/session';
  import { listNavigationCache } from '$lib/lists/navigationCache';
  import { markFormSaved, validationSummaryTitle } from '$lib/forms/formFeedback';
  import { revealFeedback } from '$lib/forms/revealFeedback';
  import { operationMessage } from '$lib/forms/operationMessage';
  import { automaticDraft, draftStorage, registerDraftGuard } from '$lib/forms/automaticDraft';
  import {
    validateVehicleEdit,
    serverEditIssues,
    markEditIssues,
    editIssueSummary,
    editIssueTarget,
    focusEditIssue,
    clearEditIssueMarks,
    type EditIssue,
  } from '$lib/forms/vehicleEditErrors';
  import type { VehicleDetailResponse } from '$lib/server/vehicles';
  import type { SignedVariantPhoto } from '$lib/photos/vehicleImage';
  import {
    listingDetailsFromForm,
    publicDraftFromForm,
    resolveFacebookSelection,
    stagedPhotoFeedback,
    type EditPhoto,
  } from './vehicleEditDraft';
  import {
    creationDetailsIssues,
    creationStatus,
    internalVehicleFields,
    restoreDraftMileage,
    vehicleDetailsFromForm,
    type CreationAction,
  } from './creationFlow';
  import WebPublicationPanel from './WebPublicationPanel.svelte';
  import type { FacebookSelection } from '@anm/types';
  import VehicleForm from './VehicleForm.svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import { ArrowDown, Trash2 } from 'lucide-svelte';
  import { formatEUR } from '$lib/utils/format';
  import VehiclePlate from './VehiclePlate.svelte';
  import {
    isNewCreation,
    forgetCreation,
    discardVehicleDraft,
    draftsChanged,
  } from './creationLifecycle';

  let {
    vehicle,
    photos,
    intendedStatus = 'AVAILABLE',
    draftOwner,
  }: {
    vehicle: VehicleDetailResponse;
    photos: SignedVariantPhoto[];
    intendedStatus?: 'AVAILABLE' | 'RESERVED' | 'DOCS_PENDING';
    draftOwner: string | null;
  } = $props();
  let websitePublished = $state(untrack(() => vehicle.webPublished));
  let identityPlate = $state(untrack(() => vehicle.licensePlate ?? ''));
  const completionAction = $derived(websitePublished ? 'publish' : 'crm');
  let facebookEnabled = $state(false);
  let facebookSelection = $state<FacebookSelection | null>(null);
  const baseline = untrack(() => JSON.parse(JSON.stringify(vehicle)) as VehicleDetailResponse);
  let initial = $state<NonNullable<ComponentProps<typeof VehicleForm>['initial']>>(
    untrack(() => ({
      ...vehicle,
      status: intendedStatus,
      salePrice: vehicle.salePrice ?? '',
      licensePlate: vehicle.licensePlate ?? '',
      description: vehicle.description ?? '',
      acquisitionDate: vehicle.acquisitionDate.slice(0, 10),
    })),
  );
  let ready = $state(false);
  let newCreation = $state(false),
    cancelling = $state(false),
    confirmCancel = $state(false);
  let discarded = $state(false);
  let serverDiscarded = false;
  let saveStarting = false;
  let savePhase = $state(0),
    preparedPhotos = $state(0),
    photoTotal = $state(0);
  let draftState = $state('');
  let draftTone = $state<'saved' | 'saving' | 'error'>('saved');
  const stepHeadingId = $props.id();
  const issuesHeadingId = `${stepHeadingId}-issues`;
  let recoveredPublication = $state<ReturnType<typeof publicDraftFromForm> | undefined>();
  let autosave: ReturnType<typeof automaticDraft<Recovery>> | undefined;
  let unregister: (() => void) | undefined;
  const recoveryKey = untrack(() => `vehicle:${draftOwner}:${baseline.id}`);
  type Recovery = {
    baseUpdatedAt: string;
    details: ReturnType<typeof vehicleDetailsFromForm>;
    publication: ReturnType<typeof publicDraftFromForm>;
    step: number;
    photos: {
      path: string;
      file?: File;
      preparedFile?: File;
      uploadId?: string;
      uploadedPath?: string;
    }[];
  };
  function captureRecovery(): Recovery {
    const draft = snapshot('draft')!;
    return {
      baseUpdatedAt: baseline.updatedAt,
      details: draft.details,
      publication: draft.publication,
      step,
      photos: draft.paths.map((path) => {
        const photo = photoDraft.find((item) => item.path === path)!;
        return {
          path,
          file: photo.file,
          preparedFile: photo.preparedFile,
          uploadId: photo.uploadId,
          uploadedPath: photo.uploadedPath,
        };
      }),
    };
  }
  function protectForms() {
    for (const form of Object.values(forms()))
      if (form) markFormSaved(form, { preserveErrors: true });
  }
  let photoDraft = $state<EditPhoto[]>(
    untrack(() =>
      vehicle.photos.map((path) => {
        const photo = photos.find((candidate) => candidate.path === path);
        return { ...photo, path, url: photo?.url ?? '' };
      }),
    ),
  );
  let step = $state(2),
    saving = $state(false),
    needsReload = $state(false);
  let root: HTMLElement;
  let issues = $state<EditIssue[]>([]),
    completionIssues = $state<EditIssue[]>([]);
  let message = $state(''),
    progress = $state(''),
    confirmNoPhoto = $state(false);
  const endpoint = crmPath(`/viaturas/${baseline.id}/editar/save`);
  let listingDetails = $state<ReturnType<typeof listingDetailsFromForm>>();
  function forms() {
    return {
      internal: root?.querySelector<HTMLFormElement>('form[data-edit-vehicle]'),
      publication: root?.querySelector<HTMLFormElement>('form[data-edit-publication]'),
    };
  }
  function snapshot(action: CreationAction) {
    const current = forms();
    if (!current.internal || !current.publication) return;
    const internal = new FormData(current.internal);
    const details = vehicleDetailsFromForm(internal);
    listingDetails = listingDetailsFromForm(internal);
    identityPlate = details.licensePlate ?? '';
    const publication = publicDraftFromForm(new FormData(current.publication));
    if (action !== 'draft') publication.published = action === 'publish';
    const principal = root.querySelector<HTMLElement>('.photo-card.is-cover')?.dataset.photoPath;
    const paths = principal
      ? [principal, ...photoDraft.map((photo) => photo.path).filter((path) => path !== principal)]
      : photoDraft.map((photo) => photo.path);
    const errors = [
      ...creationDetailsIssues(details),
      ...validateVehicleEdit(
        root,
        details,
        publication,
        paths,
        !!baseline.sale || !!baseline.soldDate,
      ),
    ];
    return {
      details,
      publication,
      paths,
      errors: errors.filter(
        (issue, index) => errors.findIndex((other) => other.key === issue.key) === index,
      ),
    };
  }
  async function refresh() {
    await tick();
    if (!ready || saving || cancelling || discarded || needsReload || !root?.isConnected) return;
    completionIssues = snapshot(completionAction)?.errors ?? [];
    if (!completionIssues.some((issue) => issue.key === 'photoPrincipal')) {
      clearEditIssueMarks(root, ['photoPrincipal']);
      issues = issues.filter((issue) => issue.key !== 'photoPrincipal');
    }
    autosave?.update();
  }
  function changed(event: Event) {
    const field = event.target as HTMLInputElement;
    const key = field.name || field.dataset?.errorField;
    if (key) {
      clearEditIssueMarks(root, [key]);
      issues = issues.filter((issue) => issue.key !== key);
    }
    void refresh();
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
    const stopPhotoStaging = photoStaging.start();
    newCreation = baseline.status === 'DRAFT' && isNewCreation(draftOwner, baseline.id);
    let disposed = false;
    const urls: string[] = [];
    void (async () => {
      try {
        if (!draftOwner) throw Error('Sessão indisponível.');
        const saved = await draftStorage.read<Recovery>(recoveryKey);
        if (disposed) return;
        if (saved && saved.baseUpdatedAt === baseline.updatedAt) {
          const details = saved.details;
          initial = {
            ...initial,
            ...details,
            year: details.year ? Number(details.year) : null,
            mileage: restoreDraftMileage(details.mileage),
            fuel: details.fuel as typeof initial.fuel,
            status: details.status as typeof initial.status,
            licensePlate: details.licensePlate ?? '',
            salePrice: details.salePrice ?? '',
            pendingDocFlags: {
              financing: !!details.pendingDocFlags.financing,
              imt: !!details.pendingDocFlags.imt,
              registration: !!details.pendingDocFlags.registration,
              docs: !!details.pendingDocFlags.docs,
            },
          };
          recoveredPublication = saved.publication;
          step = window.location.hash === '#publicacao' ? 2 : saved.step;
          photoDraft = saved.photos.map((photo) => {
            const signed = photos.find((item) => item.path === photo.path);
            const localFile = photo.preparedFile ?? photo.file;
            const url = localFile ? URL.createObjectURL(localFile) : (signed?.url ?? '');
            if (localFile) urls.push(url);
            return { ...signed, ...photo, url };
          });
          draftState = newCreation
            ? 'Dados recuperados neste dispositivo'
            : 'Rascunho recuperado neste dispositivo';
        } else if (saved) {
          message =
            'A ficha foi alterada desde o rascunho anterior. Mantivemos a versão atual do CRM.';
        }
      } catch {
        draftTone = 'error';
        draftState = 'Não foi possível aceder ao rascunho automático';
      }
      if (disposed) return;
      ready = true;
      await tick();
      await refresh();
      if (disposed) return;
      autosave = automaticDraft({
        capture: captureRecovery,
        persist: (value) =>
          draftOwner
            ? draftStorage.write(recoveryKey, value)
            : Promise.reject(Error('Sessão indisponível.')),
        remove: () => draftStorage.remove(recoveryKey),
        protected: protectForms,
        state: (value) => {
          draftTone = value;
          draftState =
            value === 'saved'
              ? newCreation
                ? 'Dados guardados neste dispositivo'
                : 'Rascunho guardado neste dispositivo'
              : value === 'saving'
                ? 'A guardar neste dispositivo…'
                : 'Não foi possível guardar neste dispositivo';
        },
      });
      protectForms();
      unregister = registerDraftGuard({
        flush: autosave.flush,
        needsFlush: autosave.needsFlush,
        discard: () => discardCreation(false),
        resume: () => {
          if (!serverDiscarded) {
            discarded = false;
            autosave?.resume();
          }
        },
        busy: () => saving || saveStarting || cancelling,
        discardMessage: newCreation
          ? 'Sair sem guardar elimina esta nova criação e as suas fotografias. Pode tentar guardar o rascunho ou continuar a editar.'
          : undefined,
      });
    })();
    return () => {
      stopPhotoStaging();
      disposed = true;
      forgetCreation(draftOwner, baseline.id);
      unregister?.();
      autosave?.dispose();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  });
  // Only an explicitly confirmed new creation (or explicit delete button) deletes the server row.
  // A resumed/existing draft's "Sair sem guardar" removes this editing session's recovery only.
  async function discardCreation(explicitDelete: boolean) {
    if (saving || saveStarting)
      throw Error('Aguarde que a gravação e o envio de fotografias terminem.');
    cancelling = true;
    await autosave?.abandon();
    try {
      if (!serverDiscarded && (newCreation || explicitDelete)) {
        await discardVehicleDraft(baseline.id, baseline.updatedAt);
        serverDiscarded = true;
        discarded = true;
      }
      if (!serverDiscarded) await photoStaging.discard();
      await autosave?.discard();
      discarded = true;
      forgetCreation(draftOwner, baseline.id);
      protectForms();
    } catch (error) {
      if (!serverDiscarded) autosave?.resume();
      throw error;
    } finally {
      cancelling = false;
    }
  }
  async function cancelCreation() {
    if (saving || saveStarting || cancelling) return;
    cancelling = true;
    try {
      await discardCreation(true);
      unregister?.();
      confirmCancel = false;
      await goto(crmPath('/viaturas'), { invalidateAll: true });
    } catch (error) {
      message =
        error instanceof Error
          ? error.message
          : 'Não foi possível descartar o rascunho. Tente novamente.';
      toast.error(message);
    } finally {
      cancelling = false;
    }
  }
  function chooseChannels(event: MouseEvent) {
    const target =
      root.querySelector<HTMLElement>('#publicacao-facebook h3') ??
      root.querySelector<HTMLElement>('#web-publication-title');
    if (!target || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const destinations = target.closest('section')?.querySelector<HTMLElement>('.channels');
    void revealFeedback(target, destinations ?? target);
  }

  async function changeStep(next: number) {
    if (saving || cancelling || discarded || needsReload) return;
    if (next === step) return;
    if (next === 2) {
      const draft = snapshot('crm');
      const errors = draft?.errors.filter((issue) => internalVehicleFields.has(issue.key)) ?? [];
      if (errors.length) {
        await showIssues(errors);
        return;
      }
    }
    step = next;
    await tick();
    autosave?.update();
    const heading = document.getElementById(stepHeadingId);
    if (heading) await revealFeedback(heading);
  }
  async function showIssues(next: EditIssue[]) {
    issues = next;
    if (next.some((issue) => internalVehicleFields.has(issue.key))) step = 1;
    else step = 2;
    await tick();
    markEditIssues(root, next, false);
    if (next.length === 1 && editIssueTarget(root, next[0]!)) await focusEditIssue(root, next[0]!);
    else {
      const summary = root.querySelector<HTMLElement>('.creation-errors[tabindex]');
      if (summary) await revealFeedback(summary);
    }
  }
  async function visitIssue(issue: EditIssue) {
    step = internalVehicleFields.has(issue.key) ? 1 : 2;
    await tick();
    focusEditIssue(root, issue);
  }
  async function save(confirmed = false) {
    if (saving || saveStarting || cancelling || discarded || needsReload) return;
    await tick();
    if (saving || saveStarting || cancelling || discarded || needsReload) return;
    const action = completionAction;
    const draft = snapshot(action);
    if (facebookEnabled && !facebookSelection) return;
    const facebook = facebookEnabled ? facebookSelection : null;
    if (!draft) return;
    if (draft.errors.length) {
      await showIssues(draft.errors);
      return;
    }
    if (action === 'publish' && !draft.publication.photoPaths.length && !confirmed) {
      confirmNoPhoto = true;
      return;
    }
    confirmNoPhoto = false;
    saveStarting = true;
    // Preserve the editable state before locking controls or making network requests.
    try {
      await autosave?.flush();
    } catch {
      /* explicit final save can still succeed */
    }
    clearEditIssueMarks(root);
    issues = [];
    message = '';
    saving = true;
    saveStarting = false;
    savePhase = 0;
    preparedPhotos = 0;
    photoTotal = 0;
    await tick();
    const progressPanel = root.querySelector<HTMLElement>('[data-save-progress]');
    if (progressPanel) void revealFeedback(progressPanel, progressPanel, { focus: false });
    let sent = false,
      responded = false,
      committed = false;
    try {
      const fresh = await sessionFetch(endpoint, { cache: 'no-store' });
      if (!fresh.ok)
        throw Error('Não foi possível confirmar a ficha. As alterações continuam neste ecrã.');
      const state = await fresh.json();
      if (state.vehicle.updatedAt !== baseline.updatedAt) {
        needsReload = true;
        throw Error(
          'A ficha foi alterada entretanto. Mantivemos o rascunho neste ecrã; confirme a versão guardada antes de continuar.',
        );
      }
      const files = photoDraft.filter((photo) => photo.file);
      if (files.some((photo) => photo.uploadedPath)) progress = 'A verificar fotos enviadas…';
      await photoStaging.retain();
      progress = '';
      photoTotal = files.length;
      preparedPhotos = files.filter((photo) => photo.preparedFile || photo.uploadedPath).length;
      if (preparedPhotos < files.length) {
        savePhase = 1;
        progress = 'A preparar fotografias…';
      }
      for (const photo of files) {
        if (photo.uploadedPath || photo.preparedFile) continue;
        await readyPhoto(photo);
        preparedPhotos = files.filter((item) => item.preparedFile || item.uploadedPath).length;
      }
      preparedPhotos = files.filter((photo) => photo.uploadedPath).length;
      if (preparedPhotos < files.length) {
        savePhase = 2;
        progress = 'A enviar fotografias…';
      }
      for (const photo of files) {
        if (photo.uploadedPath) continue;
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
        if (!response.ok || !result.path)
          throw Error(
            result.error ??
              'Não foi possível enviar esta fotografia para o CRM. O rascunho foi mantido.',
          );
        photo.uploadedPath = result.path;
        await autosave?.flush();
        preparedPhotos += 1;
      }
      const resolve = (path: string) =>
        photoDraft.find((photo) => photo.path === path)?.uploadedPath ?? path;
      const {
        photoPaths: _legacyPhotoPaths,
        galleryFraming,
        ...publicationData
      } = draft.publication;
      savePhase = 3;
      progress = action === 'publish' ? 'A guardar e publicar no website…' : 'A guardar a viatura…';
      sent = true;
      const response = await sessionFetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          expectedUpdatedAt: baseline.updatedAt,
          ...(facebook ? { facebook: resolveFacebookSelection(facebook, resolve) } : {}),
          data: {
            ...draft.details,
            salePrice: draft.details.salePrice ?? null,
            status: creationStatus(action, draft.details.status),
          },
          photos: draft.paths.map(resolve),
          galleryFraming: Object.fromEntries(
            Object.entries(galleryFraming)
              .filter(([path]) => draft.paths.includes(path))
              .map(([path, value]) => [resolve(path), value]),
          ),
          uploadedPhotos: files.map((photo) => photo.uploadedPath!),
          publication: publicationData,
        }),
      });
      responded = true;
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        needsReload = !!result.outcomeUnknown || response.status >= 500;
        const feedback = serverEditIssues(result);
        // Controls are locked until finally. Orient once, after they are usable.
        if (feedback.length) issues = feedback;
        throw Error(
          feedback[0]?.message ??
            result.error ??
            'Não foi possível guardar. O rascunho foi mantido.',
        );
      }
      committed = true;
      forgetCreation(draftOwner, baseline.id);
      draftsChanged();
      let onlineUrl: string | undefined;
      if (action === 'publish') {
        savePhase = 4;
        progress = 'A confirmar a publicação no website…';
        try {
          const confirmed = await sessionFetch(endpoint, { cache: 'no-store' });
          if (confirmed.ok) {
            const state = await confirmed.json();
            onlineUrl = publishedVehicleUrl(PUBLIC_WEBSITE_URL, state.vehicle);
          }
        } catch {
          /* The save succeeded; a link is optional if confirmation is unavailable. */
        }
      }
      unregister?.();
      try {
        await autosave?.discard();
      } catch {
        /* CRM save has already succeeded */
      }
      saving = false;
      await tick();
      for (const form of Object.values(forms())) if (form) markFormSaved(form);
      listNavigationCache.clear();
      const savedFeedback = {
        vehicleId: baseline.id,
        title: onlineUrl ? 'Viatura publicada' : 'Viatura adicionada ao CRM',
        brand: draft.details.brand,
        model: draft.details.model,
        year: draft.details.year,
        detail:
          action === 'publish'
            ? onlineUrl
              ? 'O anúncio já está disponível no website.'
              : 'A publicação no website ficou por confirmar.'
            : 'Entrada confirmada. Ainda não publicada no website.',
        photo: photoDraft.find((photo) => photo.path === draft.paths[0]),
        onlineUrl,
      };
      const savedPath = `/viaturas/${baseline.id}`;
      await goto(crmPath(savedPath + (facebook ? '/editar#publicacao-facebook' : '')), {
        invalidateAll: true,
      });
      vehicleSavedFeedback(savedFeedback);
      if (result.facebookNotice) toast.message(result.facebookNotice);
    } catch (error) {
      if (committed || (sent && !responded)) needsReload = true;
      message = committed
        ? 'A gravação terminou, mas não foi possível abrir a ficha. Reabra-a para confirmar.'
        : needsReload
          ? 'Não foi possível confirmar o resultado. Não volte a gravar sem reabrir e verificar a ficha. Os dados continuam visíveis neste ecrã.'
          : operationMessage(error, 'Não foi possível guardar. O rascunho foi mantido.');
      const uploadFeedback = !needsReload && stagedPhotoFeedback(photoDraft);
      if (uploadFeedback) message += ` A galeria guardada continua igual. ${uploadFeedback}`;
    } finally {
      saving = false;
      progress = '';
      await tick();
      if (issues.length) {
        message = ''; // Field feedback owns the announcement and orientation.
        await showIssues(issues);
      } else if (message) {
        const failure = root.querySelector<HTMLElement>('[data-creation-failure]');
        if (failure) await revealFeedback(failure);
      }
    }
  }
</script>

<section
  bind:this={root}
  class="creation-wizard"
  aria-busy={!ready}
  inert={!ready}
  oninput={changed}
  onchange={changed}
>
  {#key ready}
    <header class="draft-identification">
      <div>
        <p><span>Rascunho</span><span>Passo {step} de 2</span></p>
        <h1>{listingDetails?.brand || baseline.brand} {listingDetails?.model || baseline.model}</h1>
      </div>
      <div class="ready-facts">
        {#if identityPlate}<VehiclePlate plate={identityPlate} />{/if}
        {#if listingDetails?.year}<span>{listingDetails.year}</span>{/if}
        {#if listingDetails?.salePrice && Number(listingDetails.salePrice) > 0}
          <strong>{formatEUR(listingDetails.salePrice)}</strong>
        {:else}
          <span>Preço por definir</span>
        {/if}
      </div>
    </header>
    <div class="preparation-bar">
      <nav class="wizard-steps" aria-label="Etapas da criação de viatura" style:--stage={step - 1}>
        <button
          type="button"
          aria-current={step === 1 ? 'step' : undefined}
          title="Dados da viatura"
          disabled={saving || cancelling || discarded || needsReload}
          onclick={() => void changeStep(1)}
        >
          <span>1</span>Dados
        </button>
        <button
          type="button"
          aria-current={step === 2 ? 'step' : undefined}
          title="Preparar a ficha"
          disabled={saving || cancelling || discarded || needsReload}
          onclick={() => void changeStep(2)}
        >
          <span>2</span>Preparar
        </button>
      </nav>
      {#if step === 1}
        <Button
          disabled={saving || cancelling || discarded || needsReload}
          onclick={() => void changeStep(2)}>Continuar</Button
        >
      {:else}
        <Button
          disabled={saving ||
            cancelling ||
            discarded ||
            needsReload ||
            completionIssues.length > 0 ||
            (facebookEnabled && !facebookSelection)}
          onclick={() => void save()}
          >{websitePublished || facebookEnabled ? 'Concluir e publicar' : 'Concluir'}</Button
        >
      {/if}
    </div>
    {#if saving}<VehicleSaveProgress
        phase={savePhase}
        completed={preparedPhotos}
        total={photoTotal}
        showPhotoSteps={photoTotal > 0}
        verifyAfterSave={completionAction === 'publish'}
        label={progress || 'A verificar o rascunho…'}
      />{/if}
    {#if issues.length}<div
        class="creation-errors crm-form-error-summary crm-validation-summary status-surface"
        data-tone="danger"
        role="region"
        aria-labelledby={issuesHeadingId}
        aria-describedby={`${issuesHeadingId}-hint`}
        tabindex="-1"
      >
        <strong id={issuesHeadingId}>{validationSummaryTitle(issues.length)}</strong>
        <p id={`${issuesHeadingId}-hint`}>Os dados e as fotografias foram mantidos.</p>
        <ul class="crm-validation-items">
          {#each issues as issue}
            {@const summary = editIssueSummary(issue)}
            <li>
              <button type="button" onclick={() => void visitIssue(issue)}>
                <span
                  >{summary.label}<span class="crm-validation-detail">{summary.detail}</span></span
                >
              </button>
            </li>
          {/each}
        </ul>
      </div>{/if}
    <header class="creation-step-header">
      <div>
        <h2 id={stepHeadingId} tabindex="-1">{step === 1 ? 'Dados da viatura' : 'Ao concluir'}</h2>
        {#if step === 2}
          <p class="channels" aria-live="polite">
            <strong
              >{websitePublished || facebookEnabled
                ? 'Stock do stand'
                : 'Só no stock do stand'}</strong
            >
            {#if websitePublished}<span>Site</span>{/if}
            {#if facebookEnabled}<span>Facebook</span>{/if}
          </p>
        {/if}
      </div>
      {#if step === 2}
        <a class="to-channels" href="#publicacao" onclick={chooseChannels}
          >Escolher canais <ArrowDown size={16} /></a
        >
      {/if}
    </header>
    {#if step === 2 && completionIssues.length}
      <div class="creation-requirements" aria-live="polite">
        <strong>Antes de concluir</strong>
        <ul>
          {#each completionIssues as issue}
            <li>
              <button type="button" onclick={() => void visitIssue(issue)}>{issue.message}</button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    <!-- Keep both panels mounted: File/blob references, selection and editor history survive back/next. -->
    <div class:step-one={step === 1} class:step-two={step === 2}>
      <WebPublicationPanel
        {listingDetails}
        bind:facebookEnabled
        bind:facebookSelection
        bind:draftPublished={websitePublished}
        creation
        recoveredDraft={recoveredPublication}
        unified
        managePhotos
        {vehicle}
        {photos}
        onDiscardPrepared={(paths) => photoStaging.discard(paths)}
        bind:photoDraft
        disabled={saving || cancelling || discarded || needsReload}
        onsaveall={() => {
          if (step === 2) void save();
        }}
        onstatechange={() => void refresh()}
      >
        {#snippet vehicleDetails(characteristics)}
          <div class="creation-internal" hidden={step !== 1} inert={step !== 1}>
            <VehicleForm
              singlePanel
              {initial}
              {characteristics}
              unified
              disabled={saving || cancelling || discarded || needsReload}
              onsaveall={() => void changeStep(2)}
              onstatechange={() => void refresh()}
            />
          </div>
        {/snippet}
      </WebPublicationPanel>
    </div>
    {#if message}<div
        class="creation-errors crm-validation-summary status-surface"
        data-tone="danger"
        data-creation-failure
        role="region"
        tabindex="-1"
        aria-labelledby={`${issuesHeadingId}-message`}
      >
        <p id={`${issuesHeadingId}-message`}>{message}</p>
      </div>{/if}
    {#if needsReload}<a href={crmPath(`/viaturas/${baseline.id}`)}
        >Abrir ficha guardada para confirmar →</a
      >{/if}
    <footer
      class="creation-footer editor-action-strip"
      data-state={saving || cancelling ? 'saving' : message || needsReload ? 'error' : draftTone}
    >
      <p class="editor-action-status" role="status">
        {!ready
          ? 'A recuperar rascunho…'
          : saving
            ? progress || 'A guardar…'
            : cancelling
              ? 'A cancelar…'
              : message || needsReload
                ? 'Rever alterações'
                : draftState ||
                  (newCreation
                    ? 'Criação em curso'
                    : baseline.status === 'DRAFT'
                      ? 'Rascunho'
                      : 'Alterações na viatura')}
      </p>
      <div class="creation-actions editor-action-buttons">
        {#if baseline.status === 'DRAFT'}
          {#if newCreation}<Button
              variant="outline"
              size="lg"
              disabled={saving || cancelling || discarded || needsReload}
              onclick={() => (confirmCancel = true)}>Cancelar criação</Button
            >
          {:else}<Button
              variant="danger"
              size="lg"
              disabled={saving || cancelling || discarded || needsReload}
              onclick={() => (confirmCancel = true)}
            >
              <Trash2 size={15} aria-hidden="true" />Eliminar rascunho
            </Button>{/if}
        {/if}
      </div>
    </footer>
  {/key}
</section>
<ConfirmDialog
  protectEdits={newCreation}
  bind:open={confirmCancel}
  title={newCreation ? 'Cancelar criação?' : 'Eliminar rascunho?'}
  message="Os dados e as fotografias deste rascunho serão descartados. Esta ação não pode ser desfeita."
  confirmLabel={newCreation ? 'Descartar criação' : 'Eliminar rascunho'}
  cancelLabel="Continuar a editar"
  tone="danger"
  busy={cancelling}
  onconfirm={() => void cancelCreation()}
/>
<ConfirmDialog
  bind:open={confirmNoPhoto}
  title="Publicar sem fotografia?"
  message="A viatura ainda não tem fotografias. Será apresentada «Imagem indisponível». Pode voltar e adicionar fotografias ou confirmar a publicação sem imagem."
  confirmLabel="Publicar sem fotografia"
  cancelLabel="Voltar à seleção"
  onconfirm={() => void save(true)}
/>

<style>
  .creation-wizard {
    display: grid;
    gap: 16px;
    min-width: 0;
    --stage-offset: calc(var(--crm-sticky-offset, 10px) + 82px);
  }
  .draft-identification {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 14px;
  }
  .draft-identification p,
  .ready-facts,
  .channels {
    display: flex;
    align-items: center;
    gap: 6px 12px;
    flex-wrap: wrap;
    font: 585 14px/1.35 var(--font-sans);
    color: var(--color-text-muted);
  }
  .draft-identification p {
    font-size: 13px;
    font-weight: 625;
  }
  .draft-identification p span:first-child {
    color: var(--brand-text);
  }
  h1 {
    font: 740 clamp(24px, 3vw, 34px)/1.18 var(--font-display);
    letter-spacing: -0.02em;
    margin-top: 3px;
    overflow-wrap: anywhere;
  }
  .ready-facts strong {
    font: 625 20px/1.2 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
  }
  .preparation-bar {
    position: sticky;
    top: var(--crm-sticky-offset, 10px);
    z-index: 12;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-radius: 36px;
    background: var(--night);
    gap: 10px;
    padding: 7px;
  }
  .preparation-bar :global(.crm-action) {
    min-height: 44px;
    height: auto;
    padding-block: 8px;
    line-height: 1.26;
    font-size: 14px;
    font-weight: 645;
    min-width: 126px;
  }
  .wizard-steps {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    position: relative;
    isolation: isolate;
    width: min(350px, 60%);
  }
  .wizard-steps::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 50%;
    z-index: -1;
    background: var(--night-plate);
    border-radius: 28px;
    translate: calc(var(--stage) * 100%) 0;
  }
  .wizard-steps button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: var(--night-muted);
    font: 610 14px/1.35 var(--font-sans);
    border-radius: 28px;
    min-height: 44px;
  }
  .wizard-steps span {
    color: var(--night-muted);
    font: 665 13px/1 var(--font-numeric);
  }
  .wizard-steps [aria-current] {
    color: var(--night-text);
  }
  .wizard-steps [aria-current] span {
    color: var(--brand-bright);
  }
  .wizard-steps button:global([data-crm-press]) {
    background: rgb(255 255 255/0.14);
  }
  .preparation-bar :global(button:focus-visible) {
    outline: 2px solid white;
    outline-offset: -2px;
  }
  .creation-step-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
    padding-inline: 4px;
  }
  .creation-step-header h2 {
    color: var(--color-text-muted);
    font: 575 13px/1.45 var(--font-sans);
    scroll-margin-block-start: var(--stage-offset);
  }
  .channels {
    color: var(--color-text);
    gap: 4px 7px;
  }
  .channels strong {
    font: 715 clamp(15px, 3vw, 19px)/1.36 var(--font-display);
    letter-spacing: -0.01em;
  }
  .channels span {
    font-size: 13px;
    font-weight: 645;
    color: var(--brand-text);
  }
  .channels span::before {
    content: '+';
    padding-inline-end: 6px;
  }
  .to-channels {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border-radius: 22px;
    min-height: 44px;
    color: var(--brand-text);
    font: 650 14px/1.3 var(--font-sans);
  }
  .creation-wizard :global(:is(input, textarea, select, .publication-anchor, .photo-draft)) {
    scroll-margin-block-start: var(--stage-offset);
  }
  .creation-requirements {
    font-size: 14px;
    line-height: 1.42;
    color: var(--color-text);
  }
  .creation-requirements li button {
    min-height: 44px;
  }
  .step-two :global(.photo-draft),
  .step-two :global(#publicacao-facebook) {
    background: var(--color-bg-1);
    border: 0;
  }
  .creation-wizard .creation-footer {
    padding: 8px 0;
    border: 0;
    background: transparent;
  }
  .creation-wizard .creation-actions :global(.crm-action) {
    min-height: 44px;
  }
  .creation-wizard .creation-footer .editor-action-status {
    font-size: 13px;
  }
  @media (max-width: 767px) and (prefers-reduced-motion: no-preference) {
    .preparation-bar {
      transition: top 0.2s ease;
    }
  }
  @media (max-width: 600px) {
    .draft-identification {
      gap: 9px;
    }
    .ready-facts {
      gap: 5px 10px;
    }
    .ready-facts strong {
      font-size: 18px;
    }
    .wizard-steps button {
      font-size: 13px;
      gap: 5px;
    }
    .preparation-bar :global(.crm-action) {
      padding: 8px 13px;
      min-width: 100px;
      max-width: 38%;
      font-size: 13px;
    }
    .preparation-bar {
      gap: 5px;
      padding: 6px;
    }
    .creation-wizard {
      gap: 12px;
    }
    .to-channels {
      font-size: 13px;
      gap: 2px;
    }
    .channels strong {
      font-size: 15px;
    }
  }
  @media (max-width: 365px) {
    .wizard-steps span {
      display: none;
    }
    .wizard-steps button {
      font-size: 12.75px;
    }
    .to-channels {
      font-size: 12.5px;
    }
    .creation-step-header {
      gap: 3px;
      padding: 0;
    }
    .channels strong {
      font-size: 14px;
    }
  }
  @media (hover: hover) and (pointer: fine) {
    .wizard-steps button:not([aria-current]):hover {
      color: var(--night-text);
      background: rgb(255 255 255/0.08);
    }
    .to-channels:hover :global(svg) {
      translate: 0 3px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .wizard-steps::before {
      transition: translate 0.26s var(--ease-brand);
    }
    .wizard-steps button,
    .to-channels :global(svg) {
      transition:
        background 0.19s,
        color 0.19s,
        translate 0.22s var(--ease-brand);
    }
    .step-one,
    .step-two {
      animation: panes 0.24s var(--ease-brand);
    }
    @keyframes panes {
      from {
        opacity: 0.71;
        transform: translateY(5px);
      }
    }
  }
  .step-one :global(.photo-draft),
  .step-one :global(.publication-editor) {
    display: none;
  }
  .step-one :global(.photo-save-note) {
    display: none;
  }
  .step-two {
    display: grid;
    gap: 24px;
  }
  button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  button:focus-visible {
    outline: 2px solid var(--color-red);
    outline-offset: 3px;
  }
  .creation-errors {
    padding: 12px 14px;
    border-radius: var(--radius-btn);
    font-size: 13px;
    line-height: 1.6;
  }
  .creation-requirements ul {
    padding-left: 20px;
    list-style: disc;
  }
  .creation-requirements li button {
    text-decoration: underline;
    text-align: left;
  }
  .creation-requirements {
    padding: 16px;
    background: var(--color-bg-2);
    border-radius: var(--radius-btn);
  }
  @media (max-width: 700px) {
    .creation-actions {
      width: 100%;
      justify-content: flex-end;
    }
  }
</style>
