<script lang="ts">
  import { brand as dealership } from '$lib/brand/config';
  import { fly } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import { cubicOut } from 'svelte/easing';
  import { createPhotoStaging } from '$lib/photos/photoStaging';
  import { readyPhoto } from '$lib/photos/photoPreparation';
  import { PUBLIC_WEBSITE_URL } from '$env/static/public';
  import { publishedVehicleUrl } from '$lib/utils/publicVehicleUrl';
  import PublicVehicleLink from '$lib/components/vehicle/PublicVehicleLink.svelte';
  import { sessionFetch } from '$lib/auth/session';
  import { listNavigationCache } from '$lib/lists/navigationCache';
  import { crmPath } from '$lib/paths';
  import { onMount, onDestroy, tick, untrack } from 'svelte';
  import {
    ArrowDownToLine,
    Camera,
    Check,
    ChevronDown,
    FileCheck2,
    FilePenLine,
    LoaderCircle,
    RotateCcw,
    Save,
    TriangleAlert,
  } from 'lucide-svelte';
  import ConfirmDialog from '$lib/components/common/ConfirmDialog.svelte';
  import { invalidateAll, afterNavigate } from '$app/navigation';
  import { toast } from 'svelte-sonner';
  import VehicleSaveProgress from '$lib/components/vehicle/VehicleSaveProgress.svelte';
  import { vehicleSavedFeedback } from '$lib/components/vehicle/vehicleSaveFeedback';
  import '$lib/styles/vehicleEditor.css';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import VehicleSections from '$lib/components/vehicle/VehicleSections.svelte';
  import { vehiclePrincipalPath } from '$lib/vehicles/vehiclePrincipal';
  import VehiclePublicationSummary from '$lib/components/vehicle/VehiclePublicationSummary.svelte';
  import { websiteVisibility } from '$lib/vehicles/websiteVisibility';
  import VehicleForm from '$lib/components/vehicle/VehicleForm.svelte';
  import VehicleDeletePanel from '$lib/components/vehicle/VehicleDeletePanel.svelte';
  import WebPublicationPanel from '$lib/components/vehicle/WebPublicationPanel.svelte';
  import FacebookPublication from '$lib/components/vehicle/FacebookPublication.svelte';
  import {
    markFormSaved,
    refreshFormFeedback,
    validationSummaryTitle,
  } from '$lib/forms/formFeedback';
  import { operationMessage } from '$lib/forms/operationMessage';
  import {
    validateVehicleEdit,
    serverEditIssues,
    markEditIssues,
    focusEditIssue,
    clearEditIssueMarks,
    editIssueSection,
    editIssueSummary,
    editIssueTarget,
    editFieldLabel,
    type EditIssue,
  } from '$lib/forms/vehicleEditErrors';
  import {
    listingDetailsFromForm,
    stagedPhotoFeedback,
    publicDraftFromForm,
    publicEditKey,
    resolveFacebookSelection,
    internalDraftFromForm,
    changedVehicleAreas,
    reviewVehicleEdit,
    type EditPhoto,
    type VehicleEditAttempt,
  } from '$lib/components/vehicle/vehicleEditDraft';
  import type { VehicleDetailResponse } from '$lib/server/vehicles';
  import type { PageData } from './$types';
  import type { FacebookHistory, FacebookSelection } from '@anm/types';
  let { data }: { data: PageData } = $props();
  let liveHistory = $state<{ id: string; value: FacebookHistory }>();
  const publicationHistory = $derived(
    liveHistory?.id === data.vehicle.id ? liveHistory.value : data.facebookHistory,
  );
  let facebookEnabled = $state(false);
  let facebookSelection = $state<FacebookSelection | null>(null);
  let facebookReceipt = $state('');
  let confirmationOpen = $state(false),
    confirmationMessage = $state(''),
    confirmationLabel = $state('Confirmar'),
    confirmationTitle = $state('Guardar alterações?'),
    confirmationCancelLabel = $state('Continuar a editar'),
    confirmationTone = $state<'default' | 'danger'>('default');
  let resolveConfirmation: ((value: boolean) => void) | undefined;
  function confirmEdit(
    message: string,
    label: string,
    tone: 'default' | 'danger' = 'default',
    copy?: { title: string; cancelLabel: string },
  ) {
    confirmationMessage = message;
    confirmationLabel = label;
    confirmationTone = tone;
    confirmationTitle =
      copy?.title ?? (tone === 'danger' ? 'Descartar alterações?' : 'Guardar alterações?');
    confirmationCancelLabel = copy?.cancelLabel ?? 'Continuar a editar';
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
  let root = $state<HTMLElement>();
  let editorHeading: HTMLElement;
  let saveActions: HTMLElement;
  let saveDockAnchor: HTMLElement;
  let dockFrame = 0;
  let dockReadyFrame = 0;
  let issueVisit = 0;
  let followingIssue = $state(false);
  const publicationEditorId = $props.id();
  const progressId = publicationEditorId + '-save-progress';
  const progressStatusId = progressId + '-status';
  let progressExpanded = $state(false);
  let overlayProgress = $state(false);
  let automaticCollapse = $state(false);
  function saveDockDistance() {
    if (!saveActions || !saveDockAnchor) return 0;
    const offset = Number.parseFloat(getComputedStyle(saveActions).top) || 0;
    return offset - saveDockAnchor.getBoundingClientRect().top;
  }
  function toggleProgress() {
    if (!progressExpanded) overlayProgress = saveDockDistance() > 0;
    automaticCollapse = false;
    progressExpanded = !progressExpanded;
  }
  function updateSaveBarDocking() {
    if (!saveActions || !saveDockAnchor || dockFrame) return;
    dockFrame = requestAnimationFrame(() => {
      dockFrame = 0;
      applySaveBarDocking();
    });
  }
  function applySaveBarDocking() {
    if (!saveActions || !saveDockAnchor) return;
    const distance = saveDockDistance();
    if (distance <= 0) {
      overlayProgress = false;
      editorHeading?.style.removeProperty('block-size');
    }
    const progress = Math.max(0, Math.min(1, distance / 180));
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dock = String(reduced ? Number(progress > 0) : progress);
    if (saveActions.style.getPropertyValue('--vehicle-edit-dock') !== dock)
      saveActions.style.setProperty('--vehicle-edit-dock', dock);
    const inset =
      (Number.parseFloat(getComputedStyle(saveActions).top) || 0) +
      saveActions.getBoundingClientRect().height +
      16;
    if (root && root.style.getPropertyValue('--vehicle-editor-scroll-inset') !== `${inset}px`)
      root.style.setProperty('--vehicle-editor-scroll-inset', `${inset}px`);
  }
  afterNavigate((navigation) => {
    if (!saveActions) return;
    saveActions.classList.add('dock-restoring');
    applySaveBarDocking();
    // The router has restored the hash/history now. Resolve the dock before paint,
    // rather than animating its dimensions while the browser anchors the section.
    const hash = navigation.to?.url.hash;
    if (hash && navigation.type !== 'popstate') {
      let id = hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        /* An incomplete fragment is not a field. */
      }
      const target = document.getElementById(id);
      if (target && root?.contains(target))
        target.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    cancelAnimationFrame(dockReadyFrame);
    dockReadyFrame = requestAnimationFrame(() => {
      dockReadyFrame = requestAnimationFrame(() => saveActions?.classList.remove('dock-restoring'));
    });
  });
  function resizeSaveBar() {
    editorHeading?.style.removeProperty('block-size');
    updateSaveBarDocking();
  }
  let savePhase = $state(0),
    preparedPhotos = $state(0),
    photoTotal = $state(0);
  let deleting = $state(false);
  let baseline = $state<VehicleDetailResponse>(
    untrack(() => JSON.parse(JSON.stringify(data.vehicle))),
  );
  let signedPhotos = $state.raw(untrack(() => data.signedPhotos));
  let now = $state(Date.now());
  const offer = $derived(
    baseline.offer && Date.parse(baseline.offer.validUntil) > now ? baseline.offer : null,
  );
  $effect(() => {
    const deadline = offer?.validUntil;
    if (!deadline) return;
    const update = () => {
      now = Date.now();
    };
    const timeout = setTimeout(
      update,
      Math.min(Math.max(0, Date.parse(deadline) - Date.now() + 40), 2147483647),
    );
    window.addEventListener('pageshow', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('pageshow', update);
      document.removeEventListener('visibilitychange', update);
    };
  });
  const saleClosed = $derived(
    !!baseline.sale || !!baseline.soldDate || ['SOLD', 'DELIVERED'].includes(baseline.status),
  );
  let photoDraft = $state<EditPhoto[]>(initialPhotos());
  const editorPhoto = $derived.by(() => {
    const primary = vehiclePrincipalPath(baseline);
    return photoDraft.find((p) => p.path === primary)?.url || photoDraft.find((p) => p.url)?.url;
  });
  let failedPhoto = $state('');
  let revision = $state(0),
    saving = $state(false),
    reconcilingSave = $state(false),
    discarding = $state(false),
    checkingSave = $state(false),
    needsReload = $state(false);
  let alterationsDiscarded = $state(false);
  let versionConflict = $state(false);
  type SavedState = Pick<PageData, 'vehicle' | 'signedPhotos'>;
  let verifiedState = $state.raw<SavedState>();
  let attemptedEdit: VehicleEditAttempt | undefined;
  let restoredInternal = $state<VehicleEditAttempt['internal']>();
  let restoredPublication = $state<VehicleEditAttempt['publication']>();
  let retainedPhotos = $state.raw<EditPhoto[]>([]);
  let recoveryNotice = $state('');
  const verifiedWebsite = $derived(verifiedState && websiteVisibility(verifiedState.vehicle));
  const verifiedWebsiteUrl = $derived(
    verifiedState && publishedVehicleUrl(PUBLIC_WEBSITE_URL, verifiedState.vehicle),
  );
  const saveInProgress = $derived(saving || reconcilingSave);
  let cancellableSave = $state.raw<AbortController>();
  let saveCancelled = $state(false);
  let cancelTimeout: ReturnType<typeof setTimeout>;
  onDestroy(() => {
    clearTimeout(cancelTimeout);
    cancellableSave?.abort();
  });

  // Thumbnail preparation and renewal also serve the draft. Stop waiting for
  // those jobs without cancelling the gallery's independent preview workers.
  function waitForDraft(work: Promise<unknown>, signal: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
      const abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      work.then(() => resolve(), reject).finally(() => signal.removeEventListener('abort', abort));
      if (signal.aborted) abort();
    });
  }

  function cancelSave() {
    cancellableSave?.abort();
  }
  let internalDirty = $state(false),
    publicDirty = $state(false),
    internalValid = $state(false),
    publicValid = $state(false);
  let message = $state(''),
    progress = $state('');
  let savedToast: ReturnType<typeof vehicleSavedFeedback> | undefined;
  let saveActivity = $state('');
  let saveFailed = $state(false);
  let saveFinished = $state(false);
  let saveProblem = $state('');
  let galleryChanged = $state(false);
  let removedPhotos = $state(0);
  let attemptedGallery: string[] | null = null;
  let galleryResult = $state('');
  const websiteActions = {
    publish: ['Publicar no Website', 'A publicar no Website', 'Publicado no Website'],
    update: ['Atualizar o Website', 'A atualizar o Website', 'Website atualizado'],
    remove: ['Retirar do Website', 'A retirar do Website', 'Retirado do Website'],
  } as const;
  let websiteOperation = $state<keyof typeof websiteActions | null>(null);
  let websiteConfirmed = $state(false);
  let facebookRequested = $state(false);
  let facebookOutcome = $state<'accepted' | 'rejected' | 'unknown' | null>(null);
  const destinationProgress = $derived.by(() => {
    const actions: { channel: string; label: string; note?: string; tone?: 'done' | 'warning' }[] =
      [];
    if (websiteOperation) {
      const [planned, active, complete] = websiteActions[websiteOperation];
      if (verifiedWebsite)
        actions.push({
          channel: 'Website',
          label: verifiedWebsite.label,
          note: 'Versão guardada',
          tone: verifiedWebsite.visible ? 'done' : undefined,
        });
      else if (websiteConfirmed)
        actions.push({ channel: 'Website', label: complete, tone: 'done' });
      else if (saveProblem || saveFinished)
        actions.push({
          channel: 'Website',
          label: planned,
          note: !versionConflict && (needsReload || saveFinished) ? 'Por confirmar' : 'Por aplicar',
          tone: 'warning',
        });
      else actions.push({ channel: 'Website', label: savePhase < 3 ? planned : active });
    }
    if (facebookRequested) {
      const label = 'Publicar no Facebook';
      if (facebookOutcome === 'accepted')
        actions.push({ channel: 'Facebook', label, note: 'Pedido registado', tone: 'done' });
      else if (facebookOutcome || saveProblem) {
        const note =
          facebookOutcome === 'rejected'
            ? 'Pedido recusado'
            : facebookOutcome === 'unknown' || (needsReload && !versionConflict)
              ? 'Pedido por confirmar'
              : 'Por enviar';
        actions.push({ channel: 'Facebook', label, note, tone: 'warning' });
      } else
        actions.push({
          channel: 'Facebook',
          label: savePhase < 3 ? label : 'A pedir publicação no Facebook',
        });
    }
    return actions;
  });
  let recentlySaved = $state(false);
  let successTimeout: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(successTimeout));
  let initialPublicKey = '';
  let editIssues = $state<EditIssue[]>([]);
  const hasDetails = $derived(
    saveInProgress || saveFinished || !!saveProblem || editIssues.length > 0,
  );
  $effect(() => {
    if (!saveFinished) return;
    const collapseTimeout = setTimeout(() => {
      if (!progressExpanded) return;
      automaticCollapse = true;
      progressExpanded = false;
    }, 10_000);
    return () => clearTimeout(collapseTimeout);
  });
  const showCompactIndicator = $derived(
    !progressExpanded && (saveInProgress || (saveFinished && recentlySaved)),
  );
  const compactProgress = $derived.by(() => {
    if (saveFinished) return 1;
    if (!photoTotal) return (savePhase === 4 ? 2 : savePhase === 3 ? 1 : 0) / 3;
    const photoProgress = savePhase === 1 || savePhase === 2 ? preparedPhotos / photoTotal : 0;
    return (savePhase + photoProgress) / 5;
  });
  const progressLabel = $derived(
    saveProblem
      ? needsReload
        ? versionConflict
          ? 'A ficha mudou entretanto'
          : saveFailed
            ? 'Gravação por confirmar'
            : 'Alterações guardadas'
        : 'Gravação interrompida'
      : saveFinished
        ? 'Gravação concluída'
        : progress || 'A verificar a ficha…',
  );
  async function visitEditIssue(issue: EditIssue) {
    const visit = ++issueVisit;
    followingIssue = true;
    progressExpanded = false;
    try {
      await tick();
      if (root && visit === issueVisit) await focusEditIssue(root, issue);
    } finally {
      if (visit === issueVisit) followingIssue = false;
    }
  }
  function visitFirstEditIssue() {
    const editor = root;
    const issue = editor && editIssues.find((entry) => editIssueTarget(editor, entry));
    if (issue) void visitEditIssue(issue);
  }
  function showSavedConfirmation() {
    saveFinished = true;
    recentlySaved = true;
    clearTimeout(successTimeout);
    successTimeout = setTimeout(() => (recentlySaved = false), 1600);
  }
  let editedFields = $state<string[]>([]);
  function inspectInternal(internal: HTMLFormElement) {
    const fields = new FormData(internal);
    listingDetails = listingDetailsFromForm(fields);
    editedFields = changedVehicleAreas(baseline, internalDraftFromForm(fields));
  }
  function editChanged(event: Event) {
    if (!root) return;
    saveCancelled = false;
    const field = event.target as HTMLInputElement;
    const internal = forms().internal;
    if (internal?.contains(field)) inspectInternal(internal);
    const name = field?.name || field?.dataset?.errorField;
    if (name) {
      const hadErrors = editIssues.length > 0;
      clearEditIssueMarks(root, [name]);
      editIssues = editIssues.filter((issue) => issue.key !== name);
      if (hadErrors && !editIssues.length) {
        message = '';
        saveFailed = false;
        if (!needsReload) saveProblem = '';
      }
    }
  }
  const photoDirty = $derived(
    JSON.stringify(photoDraft.map((photo) => photo.path)) !== JSON.stringify(baseline.photos),
  );
  let websitePublished = $state(untrack(() => data.vehicle.webPublished));
  const dirty = $derived(
    internalDirty || publicDirty || photoDirty || (!saleClosed && facebookEnabled),
  );
  const showingReport = $derived(saveInProgress || (saveFinished && !dirty));
  const editTone = $derived(
    saveInProgress
      ? 'saving'
      : needsReload || saveFailed
        ? 'error'
        : dirty
          ? 'dirty'
          : recentlySaved
            ? 'success'
            : 'saved',
  );
  $effect(() => {
    if (dirty) {
      recentlySaved = false;
      if (!saveInProgress && savedToast !== undefined) {
        toast.dismiss(savedToast);
        savedToast = undefined;
        if (!saveFailed && !needsReload) message = '';
      }
      if (!saveInProgress) saveFinished = false;
      alterationsDiscarded = false;
      clearTimeout(successTimeout);
    }
  });
  const changedAreas = $derived(
    [
      ...(internalDirty ? (editedFields.length ? editedFields : ['Dados da viatura']) : []),
      photoDirty && 'Fotografias',
      publicDirty && 'Dados de publicação',
      !saleClosed && facebookEnabled && 'Facebook',
    ]
      .filter(Boolean)
      .join(' · '),
  );
  const removedCount = $derived(
    baseline.photos.filter((path) => !photoDraft.some((photo) => photo.path === path)).length,
  );
  const saveStatus = $derived.by(() => {
    if (discarding) return 'A repor a ficha guardada…';
    if (saveInProgress) return progressLabel;
    if (needsReload) {
      if (versionConflict) return 'A ficha mudou entretanto';
      return saveFailed ? 'Gravação por confirmar' : 'Ficha por atualizar';
    }
    if (saveFailed) return 'Rever alterações';
    if (dirty) {
      if (saveCancelled) return 'Gravação cancelada';
      if (!removedCount) return 'Alterações por guardar';
      const count = removedCount === 1 ? '1 fotografia' : `${removedCount} fotografias`;
      return `Alterações por guardar · ${count} por eliminar`;
    }
    if (alterationsDiscarded) return 'Alterações descartadas';
    return recentlySaved ? 'Alterações guardadas' : 'Sem alterações';
  });
  const statusDetail = $derived.by(() => {
    if (saveInProgress && photoTotal && (savePhase === 1 || savePhase === 2))
      return `${preparedPhotos} de ${photoTotal} ${photoTotal === 1 ? 'fotografia' : 'fotografias'}`;
    if (discarding || saveInProgress || saveFailed || needsReload || saveFinished)
      return `${baseline.brand} ${baseline.model}`;
    if (dirty) return saveCancelled ? 'As alterações continuam no rascunho.' : changedAreas;
    return 'A ficha, as fotografias e as opções de publicação são guardadas em conjunto.';
  });
  const enterStatus = $derived({
    y: 5,
    duration: prefersReducedMotion.current ? 0 : 240,
    easing: cubicOut,
  });
  const leaveStatus = $derived({ y: -4, duration: prefersReducedMotion.current ? 0 : 105 });

  function initialPhotos(): EditPhoto[] {
    return baseline.photos.map(
      (path) => signedPhotos.find((photo) => photo.path === path) ?? { path, url: '' },
    );
  }
  let listingDetails = $state<ReturnType<typeof listingDetailsFromForm>>();
  function hasListingChanges(details: NonNullable<typeof listingDetails>) {
    return (
      details.brand.trim() !== baseline.brand ||
      details.model !== baseline.model ||
      Number(details.year) !== baseline.year ||
      (details.mileage.trim() ? Number(details.mileage) : null) !== baseline.mileage ||
      details.fuel !== baseline.fuel ||
      details.status !== baseline.status ||
      Number(details.salePrice) !== Number(baseline.salePrice)
    );
  }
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
    if (!saving && !discarding && form && initialPublicKey)
      publicDirty = publicEditKey(publicDraftFromForm(new FormData(form))) !== initialPublicKey;
  }
  function restoreEditor(saved: SavedState) {
    // Keep an off-screen title rewrap from moving the dock and the form below it.
    if (editorHeading && saveDockDistance() > 0)
      editorHeading.style.blockSize = `${editorHeading.getBoundingClientRect().height}px`;
    restoredInternal = undefined;
    restoredPublication = undefined;
    baseline = JSON.parse(JSON.stringify(saved.vehicle));
    signedPhotos = saved.signedPhotos;
    editedFields = [];
    photoDraft = initialPhotos();
    websitePublished = baseline.webPublished;
    internalDirty = false;
    publicDirty = false;
    revision += 1;
  }
  async function rememberSavedForms() {
    await tick();
    await tick();
    const current = forms();
    listingDetails = current.internal
      ? listingDetailsFromForm(new FormData(current.internal))
      : undefined;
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
    applySaveBarDocking();
    const stopStaging = photoStaging.start();
    return () => {
      cancelAnimationFrame(dockFrame);
      cancelAnimationFrame(dockReadyFrame);
      stopStaging();
    };
  });
  async function freshState(signal?: AbortSignal) {
    const response = await sessionFetch(crmPath(`/viaturas/${baseline.id}/editar/save`), {
      cache: 'no-store',
      signal,
    });
    if (!response.ok)
      throw new Error(
        saveAccessMessage(response.status) ?? 'Não foi possível consultar a versão atual da ficha.',
      );
    return (await response.json()) as Pick<PageData, 'vehicle' | 'signedPhotos'>;
  }
  function saveAccessMessage(status: number) {
    if (status === 401) return 'A sessão terminou. Entre novamente para continuar.';
    if (status === 403) return 'A sua conta não tem acesso a esta ficha.';
    if (status === 404) return 'A ficha desta viatura já não está disponível.';
    return undefined;
  }
  function sameGallery(left: string[], right: string[]) {
    return left.length === right.length && left.every((path, index) => path === right[index]);
  }
  function confirmedGalleryResult(photos: string[]) {
    if (!attemptedGallery) return '';
    if (!sameGallery(photos, attemptedGallery))
      return 'Foi guardada uma versão diferente da galeria. Reveja as fotografias da ficha.';
    const changes = [
      photoTotal
        ? `${photoTotal} ${photoTotal === 1 ? 'fotografia adicionada' : 'fotografias adicionadas'} à galeria.`
        : '',
      removedPhotos
        ? `${removedPhotos} ${removedPhotos === 1 ? 'fotografia removida' : 'fotografias removidas'} da galeria.`
        : '',
    ].filter(Boolean);
    return changes.join(' ') || 'Ordem das fotografias guardada.';
  }
  async function checkSavedState() {
    if (checkingSave || discarding || !needsReload) return;
    checkingSave = true;
    try {
      const saved = await freshState();
      if (saveFailed) {
        verifiedState = saved;
        const sameVersion = saved.vehicle.updatedAt === baseline.updatedAt;
        const confirmed = attemptedGallery && sameGallery(saved.vehicle.photos, attemptedGallery);
        const state = confirmed
          ? 'A galeria guardada coincide com esta edição.'
          : sameVersion
            ? 'A versão guardada continua igual.'
            : 'Confirmei uma versão guardada mais recente.';
        saveProblem = `${state} Pode rever as alterações antes de voltar a guardar.`;
        return;
      }
      galleryResult = confirmedGalleryResult(saved.vehicle.photos);
      restoreEditor(saved);
      if (websiteOperation)
        websiteConfirmed =
          websiteOperation === 'remove'
            ? !saved.vehicle.webPublished
            : websiteVisibility(saved.vehicle).visible;
      facebookEnabled = false;
      facebookSelection = null;
      needsReload = false;
      saveProblem = '';
      message = '';
      await rememberSavedForms();
      showSavedConfirmation();
    } catch (error) {
      const prefix = saveFailed
        ? 'O rascunho continua nesta página.'
        : 'As alterações ficaram guardadas.';
      const detail =
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : 'Verifique a ligação antes de tentar consultar a ficha.';
      saveProblem = `${prefix} ${detail}`;
    } finally {
      checkingSave = false;
    }
  }
  async function reviewPendingChanges() {
    if (!verifiedState || !attemptedEdit || checkingSave || confirmationOpen) return;
    const saved = verifiedState;
    const review = reviewVehicleEdit(
      baseline,
      attemptedEdit,
      saved.vehicle,
      photoDraft,
      saved.signedPhotos,
    );
    const conflicts = review.conflicts.map(editFieldLabel).join(', ');
    const warnings = [
      conflicts
        ? `Também mudaram na versão guardada: ${conflicts}. Pode rever a sua proposta antes de voltar a guardar.`
        : '',
      review.unavailable
        ? 'Há fotografias entretanto retiradas que já não podem voltar à galeria.'
        : '',
      review.lockedChanges
        ? 'O estado da viatura mudou e a alteração de disponibilidade ou de publicação já não pode ser reaplicada.'
        : '',
    ].filter(Boolean);
    if (
      warnings.length &&
      !(await confirmEdit(warnings.join(' '), 'Rever edição', 'default', {
        title: 'Rever alterações?',
        cancelLabel: 'Voltar',
      }))
    )
      return;
    checkingSave = true;
    const checkFacebook = facebookRequested;
    retainedPhotos = review.photos.filter((photo) => photo.file);
    try {
      needsReload = false;
      versionConflict = false;
      saveFailed = false;
      saveProblem = '';
      editIssues = [];
      message = '';
      verifiedState = undefined;
      attemptedEdit = undefined;
      attemptedGallery = null;
      galleryResult = '';
      websiteOperation = null;
      websiteConfirmed = false;
      facebookRequested = false;
      facebookOutcome = null;
      facebookEnabled = false;
      facebookSelection = null;
      restoreEditor(saved);
      await rememberSavedForms();
      if (review.pending.length) {
        restoredInternal = review.internal;
        restoredPublication = review.publication;
        photoDraft = review.photos;
        revision += 1;
        await tick();
        const current = forms();
        if (current.internal) {
          inspectInternal(current.internal);
          refreshFormFeedback(current.internal);
        }
        if (current.publication) refreshFormFeedback(current.publication);
      }
      recoveryNotice = [
        review.pending.length
          ? `Versão guardada atualizada. Por guardar: ${review.pending.map(editFieldLabel).join(', ')}.`
          : warnings.length
            ? 'Não há outras alterações aplicáveis nesta ficha.'
            : 'A versão guardada já contém os valores desta edição.',
        ...warnings,
        checkFacebook ? 'Consulte o histórico antes de voltar a pedir publicação no Facebook.' : '',
      ]
        .filter(Boolean)
        .join(' ');
    } finally {
      retainedPhotos = [];
      checkingSave = false;
    }
  }
  async function saveAll() {
    if (
      !root ||
      saveInProgress ||
      discarding ||
      deleting ||
      checkingSave ||
      needsReload ||
      confirmationOpen ||
      !dirty
    )
      return;
    const current = forms();
    if (!current.internal || !current.publication) return;
    saveCancelled = false;
    clearTimeout(cancelTimeout);
    const internal = new FormData(current.internal),
      publication = publicDraftFromForm(new FormData(current.publication));
    if (saleClosed) publication.published = false;
    const changingPublication = !saleClosed && publication.published !== baseline.webPublished;
    const wantsFacebook = !saleClosed && facebookEnabled;
    const facebook = wantsFacebook ? facebookSelection : null;
    const details = internalDraftFromForm(internal);
    const principal = root.querySelector<HTMLElement>('.photo-card.is-cover')?.dataset.photoPath;
    const orderedPhotos = principal
      ? [principal, ...photoDraft.map((photo) => photo.path).filter((path) => path !== principal)]
      : photoDraft.map((photo) => photo.path);
    editIssues = validateVehicleEdit(root, details, publication, orderedPhotos, saleClosed);
    if (
      offer &&
      Date.now() < Date.parse(offer.validUntil) &&
      (!details.salePrice || Number(details.salePrice) <= Number(offer.price)) &&
      !editIssues.some((issue) => issue.key === 'salePrice')
    ) {
      editIssues.push({
        key: 'salePrice',
        message:
          'Indique um preço base superior ao preço em campanha ou reveja primeiro a campanha.',
      });
    }
    if (wantsFacebook && !facebook)
      editIssues.push({
        key: 'facebook',
        message: 'Reveja os posts do Facebook ou desative esse destino para guardar.',
      });
    markEditIssues(root, editIssues, false);
    if (editIssues.length) {
      saveFinished = false;
      saveProblem = '';
      overlayProgress = saveDockDistance() > 0;
      progressExpanded = true;
      automaticCollapse = false;
      saveFailed = true;
      message = '';
      visitFirstEditIssue();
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
    const publishing =
      !saleClosed &&
      publication.published &&
      (changingPublication ||
        publicDirty ||
        photoDirty ||
        hasListingChanges({ ...details, salePrice: details.salePrice ?? '' }));
    const removing = changingPublication && !publication.published;
    const previouslyPublished = baseline.webPublished;
    websiteOperation = removing
      ? 'remove'
      : publishing
        ? previouslyPublished
          ? 'update'
          : 'publish'
        : null;
    websiteConfirmed = false;
    facebookRequested = !!facebook;
    facebookOutcome = null;
    saveFinished = false;
    saveProblem = '';
    overlayProgress = saveDockDistance() > 0;
    progressExpanded = false;
    automaticCollapse = false;
    galleryChanged = photoDirty;
    removedPhotos = removedCount;
    attemptedGallery = null;
    galleryResult = '';
    const saveHadFocus = saveActions?.querySelector('.edit-actions .primary:focus-visible');
    saving = true;
    if (saveHadFocus)
      void tick().then(() =>
        saveActions
          ?.querySelector<HTMLButtonElement>('.edit-progress-toggle')
          ?.focus({ preventScroll: true }),
      );
    attemptedEdit = { internal: details, publication, photoPaths: orderedPhotos };
    verifiedState = undefined;
    recoveryNotice = '';
    saveFailed = false;
    savePhase = 0;
    saveActivity = '';
    preparedPhotos = 0;
    photoTotal = photoDraft.filter((photo) => photo.file).length;
    const controller = new AbortController();
    const { signal } = controller;
    if (photoTotal) cancellableSave = controller;
    message = '';
    let committed = false,
      confirmed = false,
      saveRequestStarted = false,
      saveResponseReceived = false,
      uncertainResult = false;
    let savedFeedback: Parameters<typeof vehicleSavedFeedback>[0] | undefined;
    let activePhoto: EditPhoto | undefined;
    try {
      const latest = await freshState(signal);
      signal.throwIfAborted();
      if (latest.vehicle.updatedAt !== baseline.updatedAt) {
        needsReload = true;
        versionConflict = true;
        verifiedState = latest;
        throw new Error(
          'A versão guardada mudou antes do envio. As suas alterações continuam no rascunho.',
        );
      }
      const files = photoDraft.filter((photo) => photo.file);
      if (files.some((photo) => photo.uploadedPath)) {
        progress = 'A verificar fotos enviadas…';
        saveActivity = 'A verificar as fotografias já enviadas.';
      }
      await waitForDraft(photoStaging.retain(), signal);
      signal.throwIfAborted();
      progress = '';
      saveActivity = '';
      photoTotal = files.length;
      preparedPhotos = files.filter((photo) => photo.preparedFile || photo.uploadedPath).length;
      if (preparedPhotos < files.length) {
        savePhase = 1;
        progress = 'A preparar fotografias…';
      }
      for (const photo of files) {
        if (photo.uploadedPath || photo.preparedFile) continue;
        activePhoto = photo;
        await waitForDraft(readyPhoto(photo), signal);
        signal.throwIfAborted();
        preparedPhotos = files.filter((item) => item.preparedFile || item.uploadedPath).length;
      }
      preparedPhotos = files.filter((photo) => photo.uploadedPath).length;
      if (preparedPhotos < files.length) {
        savePhase = 2;
        progress = 'A enviar fotografias…';
      }
      for (const photo of files) {
        if (photo.uploadedPath) continue;
        activePhoto = photo;
        const response = await sessionFetch(crmPath(`/viaturas/${baseline.id}/photos`), {
          method: 'POST',
          headers: {
            'content-type': photo.preparedFile!.type,
            'x-upload-id': photo.uploadId!,
            'x-edit-stage': 'true',
          },
          signal,
          body: photo.preparedFile,
        });
        const result = await response.json().catch(() => ({}));
        signal.throwIfAborted();
        if (!response.ok || !result.path)
          throw new Error(
            saveAccessMessage(response.status) ??
              result.error ??
              'Não foi possível enviar esta fotografia.',
          );
        photo.uploadedPath = result.path;
        preparedPhotos += 1;
      }
      activePhoto = undefined;
      const resolvePath = (path: string) =>
        photoDraft.find((photo) => photo.path === path)?.uploadedPath ?? path;
      const {
        photoPaths: _legacyPhotoPaths,
        galleryFraming,
        published: publishOnWebsite,
        ...publicDetails
      } = publication;
      const savedPaths = orderedPhotos.map(resolvePath);
      attemptedGallery = galleryChanged ? savedPaths : null;
      // After dispatch a cancelled response cannot guarantee a cancelled write.
      signal.throwIfAborted();
      if (saveActions?.querySelector('.cancel-save:focus'))
        saveActions
          .querySelector<HTMLButtonElement>('.edit-progress-toggle')
          ?.focus({ preventScroll: true });
      cancellableSave = undefined;
      savePhase = 3;
      if (!removedPhotos) saveActivity = changedAreas;
      progress = galleryChanged ? 'A atualizar a galeria…' : 'A guardar as alterações…';
      saveRequestStarted = true;
      const response = await sessionFetch(crmPath(`/viaturas/${baseline.id}/editar/save`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          expectedUpdatedAt: baseline.updatedAt,
          ...(facebook ? { facebook: resolveFacebookSelection(facebook, resolvePath) } : {}),
          data: details,
          photos: savedPaths,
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
        versionConflict =
          response.status === 409 &&
          serverEditIssues(result).some((issue) => issue.key === 'expectedUpdatedAt');
        if (versionConflict) needsReload = true;
        else editIssues = serverEditIssues(result);
        throw new Error(
          editIssues[0]?.message ??
            saveAccessMessage(response.status) ??
            result.error ??
            'Não foi possível guardar. O rascunho foi mantido.',
        );
      }
      committed = true;
      savePhase = 4;
      saveActivity = '';
      progress = 'A confirmar a gravação…';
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
      const statusChanged = saved.vehicle.status !== baseline.status;
      galleryResult = confirmedGalleryResult(saved.vehicle.photos);
      restoreEditor(saved);
      websiteConfirmed = removing
        ? !saved.vehicle.webPublished
        : websiteVisibility(saved.vehicle).visible;
      if (facebook) facebookEnabled = false;
      saveActivity = destinationProgress.length
        ? 'A confirmar as alterações e os pedidos de publicação.'
        : 'A atualizar os dados apresentados na ficha.';
      if (statusChanged) void invalidateAll().catch(() => {});
      savedFeedback = {
        vehicleId: saved.vehicle.id,
        title:
          removing && websiteConfirmed
            ? 'Viatura retirada do website'
            : publishing && websiteConfirmed
              ? previouslyPublished
                ? 'Publicação atualizada'
                : 'Viatura publicada'
              : 'Alterações guardadas',
        brand: saved.vehicle.brand,
        model: saved.vehicle.model,
        year: saved.vehicle.year,
        detail: websiteOperation
          ? !websiteConfirmed
            ? 'O resultado no website ficou por confirmar.'
            : removing
              ? 'A ficha deixou de estar visível no website.'
              : 'O website já reflete as alterações confirmadas.'
          : 'A ficha da viatura foi atualizada no CRM.',
        photo: saved.signedPhotos.find((photo) => photo.path === saved.vehicle.photos[0]),
        onlineUrl: publishedVehicleUrl(PUBLIC_WEBSITE_URL, saved.vehicle),
      };
      confirmed = true;
    } catch (error) {
      if (signal.aborted && !saveRequestStarted) {
        progressExpanded = false;
        attemptedEdit = undefined;
        attemptedGallery = null;
        websiteOperation = null;
        facebookRequested = false;
        saveCancelled = true;
        cancelTimeout = setTimeout(() => (saveCancelled = false), 3000);
        return;
      }
      saveFailed = !committed;
      message = operationMessage(error, 'Não foi possível guardar. O rascunho foi mantido.');
      if (activePhoto) {
        const detail = activePhoto.preparationError || message;
        const filename = activePhoto.file?.name;
        message = filename && !detail.startsWith(filename) ? `${filename}: ${detail}` : detail;
        editIssues = [
          {
            key: 'photos',
            photoPath: activePhoto.path,
            message,
          },
        ];
      }
      if (committed) {
        needsReload = true;
        message = 'As alterações foram guardadas, mas não foi possível voltar a carregar a ficha.';
      } else if (uncertainResult || (saveRequestStarted && !saveResponseReceived)) {
        needsReload = true;
        message = attemptedGallery
          ? 'Não foi possível confirmar a gravação. Use «Verificar versão guardada» para confirmar como ficou a galeria.'
          : 'A ligação foi interrompida durante a gravação. Não foi possível confirmar o resultado. Consulte a versão guardada; o rascunho continua nesta página.';
      }
      saveProblem =
        editIssues.length && !needsReload
          ? 'O rascunho foi mantido. Reveja os campos indicados.'
          : message;
      if (galleryChanged && !needsReload) {
        saveProblem += ' A galeria guardada continua igual.';
        const uploadFeedback = stagedPhotoFeedback(photoDraft);
        if (uploadFeedback) saveProblem += ` ${uploadFeedback}`;
      }
      if (!progressExpanded) overlayProgress = saveDockDistance() > 0;
      progressExpanded = true;
      toast.error(message);
    } finally {
      const restoreFocus =
        signal.aborted && saveActions?.querySelector('.cancel-save:focus-visible');
      cancellableSave = undefined;
      reconcilingSave = confirmed;
      saving = false;
      await tick();
      if (restoreFocus)
        saveActions
          ?.querySelector<HTMLButtonElement>('.edit-actions .primary')
          ?.focus({ preventScroll: true });
      if (root && editIssues.length) markEditIssues(root, editIssues, false);
      if (committed) await rememberSavedForms();
      if (confirmed) showSavedConfirmation();
      reconcilingSave = false;
      progress = '';
      if (!committed && !needsReload && editIssues.length) visitFirstEditIssue();
    }
    if (confirmed) {
      if (savedFeedback) savedToast = vehicleSavedFeedback(savedFeedback);
      if (facebookReceipt) toast.message(facebookReceipt);
    }
  }
  async function discard() {
    if (confirmationOpen || saveInProgress || discarding || deleting || checkingSave || !dirty)
      return;
    if (
      !(await confirmEdit(
        'Serão descartadas as alterações que ainda estão por guardar. A versão guardada mantém-se.',
        'Descartar alterações',
        'danger',
      ))
    )
      return;
    saveCancelled = false;
    discarding = true;
    try {
      const saved = needsReload ? await freshState() : { vehicle: baseline, signedPhotos };
      const stagedPaths = photoDraft.flatMap(({ uploadedPath }) =>
        uploadedPath && !saved.vehicle.photos.includes(uploadedPath) ? [uploadedPath] : [],
      );
      await photoStaging.discard(stagedPaths);

      const current = forms();
      if (current.internal) markFormSaved(current.internal);
      if (current.publication) markFormSaved(current.publication);
      if (root) clearEditIssueMarks(root);
      editIssues = [];
      message = '';
      needsReload = false;
      versionConflict = false;
      verifiedState = undefined;
      attemptedEdit = undefined;
      recoveryNotice = '';
      saveFailed = false;
      saveProblem = '';
      saveFinished = false;
      attemptedGallery = null;
      galleryResult = '';
      websiteOperation = null;
      facebookRequested = false;
      facebookEnabled = false;
      facebookSelection = null;
      facebookReceipt = '';
      restoreEditor(saved);
    } catch (error) {
      toast.error((error as Error).message);
      return;
    } finally {
      discarding = false;
    }
    await rememberSavedForms();
    alterationsDiscarded = true;
  }
</script>

<svelte:window onscroll={updateSaveBarDocking} onresize={resizeSaveBar} />

<svelte:head
  ><title>Editar {baseline.brand} {baseline.model} · {dealership.name}</title></svelte:head
>
<section
  class="vehicle-edit-page crm-entry pt-8 pb-12 space-y-6"
  data-edit-tone={editTone}
  bind:this={root}
  oninput={editChanged}
>
  <header bind:this={editorHeading}>
    <div class="edit-heading">
      <a
        class="edit-photo"
        href="#fotografias"
        aria-label="Gerir fotografias da viatura"
        title="Gerir fotografias"
      >
        {#if editorPhoto && failedPhoto !== editorPhoto}
          <img
            alt=""
            src={editorPhoto}
            onerror={(event) => (failedPhoto = event.currentTarget.getAttribute('src') ?? '')}
          />
        {/if}
        <span class:caption={editorPhoto && failedPhoto !== editorPhoto}>
          <Camera size={16} aria-hidden="true" />{photoDraft.length}
        </span>
      </a>
      <div class="edit-identity">
        <h1>Editar viatura <span class="vehicle-name">{baseline.brand} {baseline.model}</span></h1>
        {#if baseline.licensePlate || baseline.year}
          <p>
            {#if baseline.licensePlate}<VehiclePlate plate={baseline.licensePlate} />{/if}
            {#if baseline.year}<span>{baseline.year}</span>{/if}
          </p>
        {/if}
      </div>
      {#if !needsReload}
        <VehiclePublicationSummary
          vehicle={baseline}
          history={publicationHistory}
          publicHref={publishedVehicleUrl(PUBLIC_WEBSITE_URL, baseline)}
        />
      {/if}
    </div>
  </header>
  {#if !saleClosed && websiteVisibility(baseline).state === 'blocked' && baseline.webPublished}
    <p class="edit-message">{websiteVisibility(baseline).detail}</p>
  {/if}
  <div class="save-dock-anchor" aria-hidden="true" bind:this={saveDockAnchor}></div>
  <div
    id="vehicle-edit-actions"
    class="edit-save-top dock-restoring"
    class:following-issue={followingIssue}
    data-tone={editTone}
    bind:this={saveActions}
  >
    <div class="edit-save" data-tone={editTone} class:report={showingReport}>
      {#if !showingReport && (editTone === 'saved' || editTone === 'dirty')}
        <VehicleSections
          compact={dirty}
          publication={!saleClosed}
          car={baseline.brand + ' ' + baseline.model}
        />
      {/if}
      <div class="edit-state" class:with-photos={showingReport && photoTotal > 0}>
        <div class="state-icon" aria-hidden="true">
          {#key editTone}
            <span in:fly={enterStatus} out:fly={leaveStatus}>
              {#if editTone === 'saving'}<LoaderCircle size={19} />
              {:else if editTone === 'error'}<TriangleAlert size={18} />
              {:else if editTone === 'dirty'}<FilePenLine size={18} />
              {:else if editTone === 'success'}<Check size={19} />
              {:else}<FileCheck2 size={18} />{/if}
            </span>
          {/key}
        </div>
        <div class="state-copy">
          <p role="status" aria-atomic="true">
            {#key saveStatus}<span in:fly={enterStatus} out:fly={leaveStatus}>{saveStatus}</span
              >{/key}
          </p>
          <small>
            {#key saveStatus}<span in:fly={enterStatus} out:fly={leaveStatus}>{statusDetail}</span
              >{/key}
          </small>
        </div>
        {#if cancellableSave}
          <button
            class="cancel-save"
            type="button"
            onclick={cancelSave}
            aria-label="Cancelar gravação"
            title="Parar o envio e manter as alterações no rascunho"
          >
            Cancelar
          </button>
        {/if}
        {#if hasDetails}
          <button
            type="button"
            class="edit-progress-toggle"
            aria-expanded={progressExpanded}
            aria-controls={progressId}
            aria-describedby={!progressExpanded && saveFinished ? progressStatusId : undefined}
            onclick={toggleProgress}
          >
            {#if progressExpanded}Minimizar{:else if !editIssues.length}Detalhes{/if}
            {#if editIssues.length}
              <span class:sr-only={progressExpanded}
                >{editIssues.length === 1
                  ? '1 ponto a rever'
                  : `${editIssues.length} pontos a rever`}</span
              >
            {/if}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          {#if saveFinished}<span id={progressStatusId} hidden>{progressLabel}</span>{/if}
        {/if}
      </div>
      <div class="edit-actions" hidden={showingReport}>
        <button
          type="button"
          disabled={saveInProgress || discarding || deleting || checkingSave || !dirty}
          onclick={() => void discard()}
          aria-label="Descartar alterações"
          title="Descartar alterações"
        >
          <RotateCcw size={15} aria-hidden="true" /> <span class="discard-label">Descartar</span>
        </button>
        <button
          type="button"
          class="primary"
          disabled={saveInProgress ||
            discarding ||
            deleting ||
            checkingSave ||
            needsReload ||
            !dirty}
          onclick={() => void saveAll()}
        >
          <Save size={16} aria-hidden="true" /> Guardar alterações
        </button>
      </div>
      {#if showCompactIndicator}
        <div class="edit-progress-edge" aria-hidden="true">
          <div class="edit-progress-line" class:finished={saveFinished}>
            <span style:--progress-width={`${compactProgress * 100}%`}></span>
          </div>
        </div>
      {/if}
    </div>
    <div
      id={progressId}
      class="edit-progress-disclosure"
      class:expanded={hasDetails && progressExpanded}
      class:automatic={automaticCollapse}
      class:overlay={overlayProgress}
      inert={!hasDetails || !progressExpanded}
    >
      <div
        class="edit-progress-clip"
        data-frame-tone={saveFinished
          ? 'success'
          : saveProblem || editIssues.length
            ? 'warning'
            : 'active'}
      >
        <div class="edit-progress-content">
          {#if saveInProgress || saveFinished || saveProblem}
            <VehicleSaveProgress
              phase={savePhase}
              completed={preparedPhotos}
              total={photoTotal}
              finished={saveFinished}
              showPhotoSteps={photoTotal > 0}
              destinations={destinationProgress}
              label={progressLabel}
              {galleryChanged}
              {removedPhotos}
              verifyAfterSave
              activity={saveActivity}
              problem={saveProblem}
              {galleryResult}
              live={false}
              framed={false}
            />
          {/if}
          {#if needsReload}
            <div class="edit-recovery">
              {#if verifiedWebsite}
                <p>
                  Estado guardado · {verifiedWebsite.visible
                    ? 'Publicado no Website'
                    : verifiedWebsite.label}
                </p>
                {#if verifiedWebsiteUrl}<PublicVehicleLink href={verifiedWebsiteUrl} />{/if}
                <button
                  type="button"
                  disabled={checkingSave}
                  onclick={() => void reviewPendingChanges()}>Rever alterações</button
                >
              {:else}
                <button
                  type="button"
                  disabled={checkingSave}
                  onclick={() => void checkSavedState()}
                >
                  {checkingSave
                    ? 'A consultar…'
                    : saveFailed
                      ? 'Verificar versão guardada'
                      : 'Atualizar ficha'}
                </button>
              {/if}
            </div>
          {/if}
          {#if editIssues.length}
            <div class="edit-errors crm-validation-summary status-fade" role="alert">
              <div class="edit-errors-heading">
                <TriangleAlert size={18} aria-hidden="true" />
                <div>
                  <strong>{validationSummaryTitle(editIssues.length)}</strong>
                  {#if !saveProblem}<p>O rascunho continua nesta página.</p>{/if}
                </div>
              </div>
              <ul class="crm-validation-items">
                {#each editIssues as issue}
                  {@const summary = editIssueSummary(issue)}
                  <li>
                    {#snippet issueText()}
                      <span
                        ><small class="crm-validation-detail">{editIssueSection(issue.key)}</small
                        >{summary.label}<span class="crm-validation-detail">{summary.detail}</span
                        ></span
                      >
                    {/snippet}
                    {#if root && editIssueTarget(root, issue)}
                      <button type="button" onclick={() => void visitEditIssue(issue)}>
                        {@render issueText()}<ArrowDownToLine size={15} aria-hidden="true" />
                      </button>
                    {:else}
                      <div class="edit-issue-text">{@render issueText()}</div>
                    {/if}
                  </li>
                {/each}
              </ul>
            </div>
          {/if}
        </div>
      </div>
    </div>
  </div>
  {#if recoveryNotice}<p class="edit-message" role="status">{recoveryNotice}</p>{/if}
  <div class="edit-content grid min-w-0 gap-6" data-edit-revision={revision}>
    <WebPublicationPanel
      bind:draftPublished={websitePublished}
      {listingDetails}
      {offer}
      websiteContentChanged={publicDirty ||
        photoDirty ||
        (!!listingDetails && hasListingChanges(listingDetails))}
      websiteUnconfirmed={!!websiteOperation && needsReload && !versionConflict}
      bind:facebookEnabled
      bind:facebookSelection
      {facebookReceipt}
      publicationHistory={publicationHistory ?? undefined}
      restoredEditDraft={restoredPublication}
      {retainedPhotos}
      onhistory={(value) => (liveHistory = { id: baseline.id, value })}
      editorId={publicationEditorId}
      hidePublication={saleClosed}
      unified
      managePhotos
      vehicle={baseline}
      photos={signedPhotos}
      editorRevision={revision}
      onDiscardPrepared={(paths) => photoStaging.discard(paths)}
      bind:photoDraft
      disabled={saving || discarding || deleting || needsReload}
      onsaveall={() => void saveAll()}
      onstatechange={publicChanged}
    >
      {#snippet vehicleDetails(characteristics, photosBeforeValues)}
        <VehicleForm
          editing
          initial={restoredInternal
            ? { ...restoredInternal, salePrice: restoredInternal.salePrice ?? '' }
            : initial(baseline)}
          {characteristics}
          {photosBeforeValues}
          saleRecorded={!!baseline.sale}
          savedPrice={baseline.sale?.salePrice ?? baseline.salePrice ?? null}
          {offer}
          published={websitePublished}
          canEditCampaigns={data.access?.editCatalog}
          basePriceOnly={baseline.basePriceOnly}
          unified
          disabled={saving || discarding || deleting || needsReload}
          onsaveall={() => void saveAll()}
          onstatechange={(state) => {
            internalDirty = state.dirty;
            internalValid = state.valid;
          }}
        ></VehicleForm>
        {#if baseline.sale}<p class="edit-note">
            A informação da viatura continua editável após a venda. Para alterar a entrega ou
            devolver a viatura ao stock, <a
              class="underline"
              href={crmPath(`/vendas/${baseline.sale.id}`)}>abra a venda registada</a
            >.
          </p>{/if}
      {/snippet}
    </WebPublicationPanel>
  </div>
  {#if saleClosed && data.access?.socialPublishing}<FacebookPublication
      id={baseline.id}
      details={baseline}
      photos={[]}
      online={false}
      onhistory={(value) => (liveHistory = { id: baseline.id, value })}
      historyOnly
    />{/if}
  {#if message && !saveProblem}<p class="edit-message" role="status">
      {message}
    </p>{/if}
  <VehicleDeletePanel
    id={baseline.id}
    brand={baseline.brand}
    model={baseline.model}
    blocked={!!baseline.sale}
    draftOnly={baseline.status === 'DRAFT'}
    disabled={saveInProgress || discarding || needsReload || checkingSave}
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
  protectEdits={confirmationTone === 'danger'}
  title={confirmationTitle}
  message={confirmationMessage}
  confirmLabel={confirmationLabel}
  cancelLabel={confirmationCancelLabel}
  tone={confirmationTone}
  onconfirm={() => answerConfirmation(true)}
  oncancel={() => answerConfirmation(false)}
/>

<style>
  @property --vehicle-edit-dock {
    syntax: '<number>';
    inherits: true;
    initial-value: 0;
  }
  .vehicle-edit-page > :global(.vehicle-deletion) {
    margin-block-start: 24px;
  }
  .vehicle-edit-page:has(.edit-content :global(#publicacao-facebook)) > :global(.vehicle-deletion) {
    margin-block-start: 48px;
  }
  .vehicle-edit-page > .edit-content {
    margin-block-start: 14px;
  }
  .vehicle-edit-page {
    container: vehicle-save-layout / inline-size;
    width: 100%;
    max-width: 1480px;
    margin-inline: auto;
    min-width: 0;
  }
  .edit-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px clamp(14px, 2.2cqi, 26px);
  }
  .edit-photo {
    width: clamp(94px, 18cqi, 168px);
    aspect-ratio: 1.55;
    position: relative;
    display: grid;
    place-items: center;
    border-radius: 17px;
    background: var(--color-bg-2);
    overflow: clip;
    color: var(--color-text-muted);
  }
  .edit-photo img {
    width: 100%;
    height: 100%;
    position: absolute;
    inset: 0;
    object-fit: cover;
  }
  .edit-photo span {
    display: flex;
    align-items: center;
    gap: 5px;
    font: 640 13px/1.26 var(--font-sans);
    font-variant-numeric: tabular-nums;
  }
  .edit-photo .caption {
    position: absolute;
    inset: auto 0 0;
    padding: 17px 10px 8px;
    background: linear-gradient(transparent, rgb(5 8 12/0.87));
    color: white;
  }
  .edit-photo:global([data-crm-press]) img {
    scale: 1.12;
  }
  @media (hover: hover) and (pointer: fine) {
    .edit-photo:hover img {
      scale: 1.065;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .edit-photo img {
      transition: scale 0.3s var(--ease-brand);
    }
  }
  .edit-identity {
    flex: 1 1 36%;
    min-width: 0;
  }
  .edit-heading h1 {
    overflow-wrap: anywhere;
    font: 640 13px/1.32 var(--font-sans);
    color: var(--brand-text);
  }
  .vehicle-name {
    display: block;
    margin-block: 3px 7px;
    font: 745 clamp(19px, 2.45cqi, 32px)/1.18 var(--font-display);
    color: var(--color-text);
    letter-spacing: -0.022em;
    text-wrap: balance;
  }
  .edit-identity p {
    display: flex;
    align-items: center;
    gap: 12px;
    font: 560 14px/1.3 var(--font-numeric);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .edit-identity p {
    flex-wrap: wrap;
    row-gap: 5px;
  }
  @container vehicle-save-layout (max-width:620px) {
    .edit-photo {
      aspect-ratio: 1.14;
      border-radius: 15px;
    }
    .edit-heading :global(.published-channels) {
      margin-inline-start: auto;
    }
    .edit-heading:has(:global(.published-channels)) .edit-identity {
      flex-basis: calc(100% - 112px);
    }
  }
  .save-dock-anchor {
    display: flow-root;
    margin-block: 16px 0;
  }
  .edit-save-top {
    position: sticky;
    margin-block-start: 0;
    top: var(--crm-sticky-offset, 76px);
    z-index: 15;
    width: 100%;
    --dock-width: min(calc(100% - 36px), 1160px);
    max-width: calc(100% - (100% - var(--dock-width)) * var(--vehicle-edit-dock, 0));
    margin-inline: auto;
    --save-progress-accent: var(--brand-text);
    --edit-issue-accent: var(--color-danger);
  }
  .edit-progress-disclosure {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
    pointer-events: none;
  }
  .edit-progress-disclosure.overlay {
    position: absolute;
    inset-inline: 0;
    inset-block-start: 100%;
  }
  .edit-progress-disclosure.expanded {
    grid-template-rows: 1fr;
    opacity: 1;
    pointer-events: auto;
  }
  .edit-progress-disclosure.overlay.expanded .edit-progress-clip {
    box-shadow: 0 12px 32px #0004;
  }
  .edit-progress-clip {
    --frame-accent: var(--color-border-strong);
    position: relative;
    min-height: 0;
    overflow: hidden;
    border-radius: 0 0 var(--radius-card) var(--radius-card);
  }
  .edit-save:has(+ .expanded) {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }
  .edit-progress-clip[data-frame-tone='warning'] {
    --frame-accent: var(--color-warning);
  }
  .edit-progress-clip::after {
    content: '';
    position: absolute;
    inset: 0;
    border: 1px solid var(--frame-accent);
    border-top: 0;
    border-radius: inherit;
    pointer-events: none;
  }
  .edit-progress-content {
    display: grid;
    gap: 8px;
    background: var(--color-bg-0);
    max-height: 42dvh;
    overflow-y: auto;
  }
  @media (max-width: 767px) {
    .vehicle-edit-page {
      padding-bottom: calc(3rem + 28px);
    }
    :global(html:has(.vehicle-edit-page)) {
      scroll-padding-bottom: calc(90px + env(safe-area-inset-bottom, 0px));
    }
  }
  .edit-errors {
    --status-fade-accent: var(--color-warning);
    --status-fade-strength: 5%;
    padding: 12px 14px;
    font-size: 13px;
    line-height: 1.6;
  }
  .edit-errors-heading {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  .edit-errors-heading :global(svg) {
    margin-top: 2px;
  }
  .edit-errors-heading p {
    color: var(--color-text-muted);
    margin: 0;
  }
  .edit-errors button,
  .edit-issue-text {
    text-align: left;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    border: 0;
    min-height: 40px;
    padding: 4px 6px;
    border-radius: var(--radius-btn);
    color: var(--color-text);
    text-decoration: none;
  }
  .edit-errors small {
    display: block;
    color: var(--edit-issue-accent);
    font-size: 11px;
  }
  .edit-errors :global(svg) {
    flex-shrink: 0;
    color: var(--color-warning);
  }
  .edit-errors button :global(svg) {
    color: var(--edit-issue-accent);
  }
  .edit-errors button:is(:hover, :focus-visible) {
    background: color-mix(in oklab, var(--color-warning) 9%, transparent);
  }
  .vehicle-edit-page :global(.description-editor:has([data-edit-error]) .editor-host) {
    border-color: var(--color-danger);
  }
  .vehicle-edit-page :global(.photo-card[data-edit-error]) {
    outline: 1px solid var(--color-danger);
    outline-offset: -1px;
  }
  .edit-recovery {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 12px;
    justify-content: flex-end;
    margin-top: -6px;
    padding: 6px 12px;
    background: var(--color-bg-elevated);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
  }
  .edit-recovery p {
    margin-inline-end: auto;
  }
  @media (prefers-reduced-motion: no-preference) {
    .edit-progress-disclosure {
      transition:
        grid-template-rows 460ms cubic-bezier(0.22, 0.7, 0.2, 1),
        margin-block-start 460ms cubic-bezier(0.22, 0.7, 0.2, 1),
        opacity 340ms ease;
    }
    .edit-progress-disclosure.expanded {
      transition-duration: 300ms, 300ms, 220ms;
    }
    .edit-progress-disclosure.automatic {
      transition-duration: 740ms, 740ms, 540ms;
    }
    .edit-progress-clip::after {
      transition: border-color var(--edit-color-transition);
    }
    .edit-errors button {
      transition: background-color 230ms ease;
    }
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
    --save-border-width: 1px;
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: calc(14px - 4px * var(--vehicle-edit-dock, 0)) 24px;
    min-block-size: 56px;
    padding: 5px 10px;
    --save-surface: var(--color-bg-elevated);
    background: var(--save-surface);
    border: var(--save-border-width) solid var(--color-border-strong);
    border-radius: var(--radius-card);
    box-shadow: none;
  }
  @supports (backdrop-filter: blur(12px)) {
    .edit-save {
      background: color-mix(in srgb, var(--save-surface) var(--crm-dock-fill), transparent);
      backdrop-filter: blur(var(--crm-dock-blur));
    }
  }
  .edit-save .edit-state {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }
  .edit-save.report .edit-state {
    grid-column: 1 / -1;
    min-height: 44px;
  }
  .edit-save::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
    background: var(--state-light, transparent);
    mask-image: radial-gradient(ellipse 360px 140% at 0% 50%, #000, transparent);
    opacity: 0.09;
  }
  .edit-save[data-tone='dirty'] {
    --state-light: var(--color-warning);
  }
  .edit-save[data-tone='saving'] {
    --state-light: var(--save-progress-accent);
  }
  .edit-save[data-tone='success'] {
    --state-light: var(--color-success);
  }
  .edit-save .state-icon {
    display: grid;
    color: var(--state-light, var(--color-text-muted));
  }
  .edit-save .state-icon span {
    grid-area: 1 / 1;
  }
  .edit-save .state-copy span {
    grid-area: 1 / 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .edit-save .cancel-save {
    padding: 6px 14px;
    color: var(--color-text);
    border-color: var(--color-border-strong);
    background-color: var(--color-bg-2);
    font-weight: 600;
    min-height: 44px;
  }
  .edit-save .cancel-save:is(:hover, :focus-visible) {
    background-color: var(--color-interaction-hover);
    border-color: var(--color-text-muted);
  }
  .state-copy {
    min-width: 0;
    flex: 1;
  }
  .state-copy small {
    display: grid;
    margin-top: 3px;
    font-size: 13px;
    color: var(--color-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .edit-save .edit-state p {
    display: grid;
    font: 650 16px/1.35 var(--font-sans);
    letter-spacing: -0.02em;
    color: var(--color-text);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .edit-progress-edge {
    --inner-radius: max(0px, calc(var(--radius-card) - var(--save-border-width)));
    --inner-start-radius: max(0px, calc(var(--radius-card) - var(--save-border-width)));
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: var(--inner-radius);
    border-start-start-radius: var(--inner-start-radius) var(--inner-radius);
    border-end-start-radius: var(--inner-start-radius) var(--inner-radius);
    pointer-events: none;
  }
  .edit-progress-line {
    position: absolute;
    inset-inline: 0;
    inset-block-end: 0;
    height: 2px;
    background: var(--color-bg-3);
  }
  .edit-progress-line span {
    display: block;
    width: var(--progress-width);
    min-width: 2px;
    height: 100%;
    border-start-end-radius: 1px;
    border-end-end-radius: 1px;
    background: var(--save-progress-accent);
  }
  .edit-progress-line.finished {
    opacity: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .edit-progress-line {
      transition: opacity 400ms 340ms ease;
    }
    .edit-progress-line span {
      transition:
        width 300ms cubic-bezier(0.22, 0.7, 0.2, 1),
        background-color var(--edit-color-transition);
    }
  }
  .edit-save .edit-progress-toggle {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: 6px;
    padding: 4px 11px;
    min-height: 44px;
    border-color: var(--color-border);
    border-radius: var(--radius-btn);
    justify-content: center;
    min-inline-size: 112px;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    color: var(--color-text-muted);
  }
  .edit-progress-toggle:is(:hover, :focus-visible, [aria-expanded='true']) {
    color: var(--color-text);
    background: var(--color-interaction-hover);
  }
  .edit-progress-toggle[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .edit-actions button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-weight: 600;
    white-space: nowrap;
  }
  .edit-actions .primary {
    min-inline-size: 180px;
  }
  .edit-actions button.primary:disabled {
    opacity: 1;
    background: var(--color-bg-2);
    border-color: var(--color-border);
    color: var(--color-text-muted);
  }
  .edit-actions button:not(.primary) {
    background: transparent;
    border-color: transparent;
    color: var(--color-text-muted);
  }
  @media (hover: hover) {
    .edit-actions button.primary:enabled:hover {
      background: var(--action-hover);
    }
    .edit-actions button:not(.primary):enabled:hover {
      color: var(--color-text);
      background: var(--color-interaction-hover);
    }
  }
  .state-icon {
    flex: none;
    background-color: color-mix(in srgb, currentColor 9%, transparent);
    border-radius: 7px;
  }
  .state-icon span {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
  }
  .edit-save[data-tone='error'] .state-icon {
    color: var(--edit-issue-accent);
  }
  .edit-save[data-tone='error'] {
    border-inline-start-color: var(--edit-issue-accent);
  }
  .edit-save[data-tone='dirty'] {
    border-inline-start-color: var(--color-warning);
  }
  /* The router restores the document position while the dock takes its final size. */
  :global(html:has(.edit-save-top:is(.dock-restoring, .following-issue))) {
    overflow-anchor: none;
  }
  .edit-save-top.dock-restoring,
  .dock-restoring .edit-save {
    transition: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .edit-save-top {
      transition:
        --vehicle-edit-dock 360ms cubic-bezier(0.22, 0.7, 0.2, 1),
        top 0.2s ease;
    }
    .edit-save-top.following-issue {
      transition: none;
    }
    .edit-save {
      transition:
        background-color var(--edit-color-transition),
        border-color var(--edit-color-transition);
    }
    .edit-progress-toggle,
    .edit-actions button {
      transition:
        background-color var(--edit-color-transition),
        border-color var(--edit-color-transition),
        color var(--edit-color-transition);
    }
    .state-icon {
      transition:
        background-color var(--edit-color-transition),
        color var(--edit-color-transition);
    }
    .edit-save::before {
      transition: background-color 420ms ease;
    }
    .edit-save[data-tone='saving']::before {
      animation: save-light 1.8s ease-in-out infinite alternate;
    }
    @keyframes save-light {
      from {
        opacity: 0.09;
      }
      to {
        opacity: 0.16;
      }
    }
    .edit-save .cancel-save {
      transition:
        background-color 180ms ease,
        border-color 180ms ease;
    }
    .edit-actions,
    .edit-progress-toggle,
    .cancel-save {
      animation: state-in 200ms var(--ease-brand);
    }
    .edit-save.report .state-icon :global(.lucide-check) {
      animation: confirm-save 340ms var(--ease-brand);
    }
    @keyframes confirm-save {
      from {
        stroke-dasharray: 24;
        stroke-dashoffset: 24;
      }
      to {
        stroke-dasharray: 24;
        stroke-dashoffset: 0;
      }
    }
    .edit-save .edit-progress-toggle :global(svg) {
      transition: transform 230ms var(--ease-brand);
    }
    .state-icon :global(.lucide-loader-circle) {
      animation: saving 900ms linear infinite;
    }
  }
  @keyframes state-in {
    from {
      opacity: 0;
      transform: translateY(3px);
    }
  }
  @keyframes saving {
    to {
      transform: rotate(1turn);
    }
  }
  .edit-actions[hidden] {
    display: none;
  }
  .edit-actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }
  button {
    min-height: 44px;
    padding: 10px 18px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
    font-size: 13px;
    cursor: pointer;
  }
  button.primary {
    background: var(--action);
    color: var(--action-ink);
    border-color: transparent;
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
  @container vehicle-save-layout (max-width: 920px) {
    .state-copy small,
    .edit-actions :global(svg) {
      display: none;
    }
    .edit-actions button {
      padding-inline: 12px;
    }
    .edit-actions .primary {
      min-inline-size: 150px;
    }
    .edit-save {
      gap: 8px;
      padding-inline: 12px;
    }
  }
  @container vehicle-save-layout (max-width: 680px) {
    .edit-heading {
      row-gap: 6px;
    }
    .edit-save-top {
      --dock-width: calc(100% - 8px);
    }
    .edit-save {
      --bar-inset: calc(16px - 2px * var(--vehicle-edit-dock, 0));
      grid-template-columns: minmax(0, 1fr);
      padding: var(--bar-inset) 12px;
      /* Keep the two action rows reserved as the controls switch to the save report. */
      min-block-size: calc(36px + 8px + 44px + 2 * (var(--bar-inset) + var(--save-border-width)));
    }
    .edit-save .edit-state {
      gap: 6px;
    }
    .edit-save .edit-state p {
      font-size: 13px;
      white-space: normal;
      line-height: 1.3;
    }
    .edit-save .edit-progress-toggle {
      min-inline-size: 94px;
      font-size: 12px;
      padding-inline: 6px;
    }
    .edit-save.report .edit-state {
      gap: 10px;
    }
    .edit-save.report .state-copy small {
      display: grid;
      font-size: 12px;
      line-height: 15px;
    }
    .edit-save.report .with-photos {
      display: grid;
      grid-template-columns: 30px 1fr 1fr;
      grid-template-rows: 36px 44px;
      gap: 8px;
    }
    .with-photos .state-copy {
      grid-column: 2 / -1;
    }
    .with-photos .cancel-save {
      grid-column: 1 / 3;
    }
    .edit-save .with-photos .edit-progress-toggle {
      grid-area: 2 / 3;
      min-height: 44px;
    }
    .edit-save .with-photos .cancel-save {
      min-height: 44px;
    }
    .state-icon span {
      width: 30px;
      height: 30px;
    }
    .edit-save .edit-state {
      min-block-size: 36px;
    }
    .edit-actions {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .edit-actions .primary {
      min-inline-size: 0;
    }
    .edit-actions button {
      padding-inline: 3px;
      font-size: 12px;
    }
  }
  .edit-save-top .edit-save:not(.report):is([data-tone='dirty'], [data-tone='saved']) {
    min-block-size: 56px;
    padding: 5px 10px;
    border-radius: 26px;
    gap: 8px;
    border-color: transparent;
    --save-surface: var(--color-bg-1);
    box-shadow: 0 6px 20px rgb(6 7 11 / calc(0.07 * var(--vehicle-edit-dock, 0)));
  }
  .edit-save-top::before {
    content: '';
    pointer-events: none;
    position: absolute;
    inset: -18px 0 -8px;
    background: linear-gradient(
      var(--color-bg-0) 0%,
      color-mix(in srgb, var(--color-bg-0) 94%, transparent) 58%,
      transparent
    );
    opacity: var(--vehicle-edit-dock, 0);
    z-index: -1;
  }
  .edit-save:not(.report)[data-tone='dirty'] {
    grid-template-columns: 44px minmax(0, 1fr) auto;
  }
  .edit-save:not(.report)[data-tone='dirty'] .edit-actions {
    display: flex;
  }
  .edit-save:not(.report)[data-tone='saved'] .edit-actions,
  .edit-save:not(.report)[data-tone='saved'] .state-copy small {
    display: none;
  }
  .edit-save:not(.report)[data-tone='saved'] .edit-state {
    gap: 4px;
    padding-inline-end: 12px;
  }
  .edit-save:not(.report)[data-tone='saved'] .state-icon {
    background: transparent;
  }
  .edit-save:not(.report)[data-tone='saved'] .edit-state p {
    color: var(--color-text-muted);
    font-weight: 550;
    font-size: 13px;
  }
  .edit-save:not(.report):is([data-tone='dirty'], [data-tone='saved']) .edit-actions button {
    border-radius: 24px;
    font-size: 14px;
  }
  @container vehicle-save-layout (max-width:930px) {
    .edit-save:not(.report)[data-tone='saved'] .edit-state {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .edit-save-top .edit-save:not(.report)[data-tone='saved'] {
      grid-template-columns: minmax(0, 1fr);
      justify-items: center;
    }
  }
  @container vehicle-save-layout (max-width:680px) {
    .edit-save-top .edit-save:not(.report):is([data-tone='dirty'], [data-tone='saved']) {
      padding-inline: 5px;
    }
    .edit-save-top .edit-save:not(.report)[data-tone='dirty'] {
      grid-template-columns: 44px minmax(0, 1fr);
    }
    .edit-save:not(.report)[data-tone='dirty'] .edit-state {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .edit-save:not(.report)[data-tone='dirty'] .edit-actions {
      justify-content: flex-end;
      gap: 4px;
    }
    .edit-save-top .edit-actions button {
      min-inline-size: 0;
      padding-inline: 10px;
    }
    .edit-save-top .edit-actions button.primary {
      min-inline-size: 0;
      flex: 0 1 184px;
    }
    .edit-save.report {
      min-block-size: 56px;
      padding-block: 5px;
    }
  }
  @container vehicle-save-layout (max-width:338px) {
    .edit-save:not(.report)[data-tone='dirty'] .edit-actions button {
      font-size: 13px;
      padding-inline: 6px;
    }
    .edit-save:not(.report)[data-tone='dirty'] .edit-actions button:not(.primary) {
      width: 44px;
    }
    .edit-save:not(.report)[data-tone='dirty'] .edit-actions button:not(.primary) :global(svg) {
      display: block;
      width: 17px;
      height: 17px;
    }
    .edit-save:not(.report)[data-tone='dirty'] .edit-actions .discard-label {
      display: none;
    }
  }
  .edit-content :global(:is(input, textarea, select):focus),
  .edit-content :global(:is(#preco, #identificacao, #fotografias, #notas, #publicacao)) {
    scroll-margin-block-start: var(
      --vehicle-editor-scroll-inset,
      calc(var(--crm-sticky-offset, 12px) + 72px)
    );
  }
  @media (max-width: 767px) {
    .vehicle-edit-page {
      padding-top: 16px;
    }
    .edit-content {
      margin-top: 12px;
    }
  }
</style>
