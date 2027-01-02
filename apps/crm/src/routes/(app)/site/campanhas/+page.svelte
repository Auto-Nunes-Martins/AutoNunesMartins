<script lang="ts">
  import { enhance } from '$lib/auth/enhance';
  import { invalidateAll } from '$app/navigation';
  import { watchLocalChanges } from '$lib/forms/formFeedback';
  import { brand } from '$lib/brand/config';
  import { matchesUnit, unitName, focusUnit } from '$lib/components/site/catalogue';
  import { tick, untrack, onMount } from 'svelte';
  import { flip } from 'svelte/animate';
  import { reorderMotion, revealFraming } from '$lib/photos/reorderMotion';
  import { ChevronDown, Crop, Plus, RotateCcw } from 'lucide-svelte';
  import SelectionOrderActions from '$lib/components/site/SelectionOrderActions.svelte';
  import CampaignRemaining from '$lib/components/site/CampaignRemaining.svelte';
  import Button from '$lib/components/common/Button.svelte';
  import VehiclePlate from '$lib/components/vehicle/VehiclePlate.svelte';
  import NumericInput from '$lib/components/common/NumericInput.svelte';
  import CampaignVehiclePhoto from '$lib/components/vehicle/CampaignVehiclePhoto.svelte';
  import CampaignFramingEditor from '$lib/components/vehicle/CampaignFramingEditor.svelte';
  import VehicleCatalogue from '$lib/components/vehicle/VehicleCatalogue.svelte';
  import { formatEUR } from '$lib/utils/format';
  import { siteSavedFeedback, type SiteSaveSummary } from '$lib/components/site/siteSaveFeedback';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();
  type Editor = NonNullable<PageData['editor']>;
  type Item = Editor['items'][number];
  type Vehicle = Editor['candidates'][number];
  type Draft = {
    id: string;
    price: string;
    discount: string;
    days: number | undefined;
    saved?: Item;
    applyRequested?: boolean;
    error?: string;
    field?: 'price' | 'days' | 'expired' | 'vehicle';
    expired?: boolean;
    framingDirty: boolean;
    framingSaving: boolean;
  };

  let drafts = $state<Draft[]>(untrack(() => initialDrafts(data.editor)));
  let busy = $state(false);
  let baseline = $state.raw(untrack(() => data.editor));
  let expanded = $state<string | undefined>(untrack(() => data.editor?.items[0]?.vehicleId));
  let conflict = $state(false);
  let removed = $state<{ draft: Draft; index: number }[]>([]);
  let now = $state<number>();
  function elapsed(row: Draft) {
    return (
      row.expired ||
      (!!row.saved && applied(row) && now !== undefined && Date.parse(row.saved.endsAt) <= now)
    );
  }
  // An expired offer is no longer part of a freshly loaded editor. Even
  // changing its duration must not silently start a new offer at this point.
  const ended = $derived(drafts.some(elapsed));
  const stale = $derived(conflict || ended || baseline?.revision !== data.editor?.revision);
  const cropping = $derived(drafts.some((d) => d.framingDirty || d.framingSaving));
  const held = $derived(busy || cropping);
  let query = $state('');
  let framingOpen = $state<Record<string, boolean>>({});
  let reordering = $state(false);
  let feedback = $state('');
  let validation = $state('');
  const vehicles = $derived(baseline?.candidates ?? []);
  const vehicleById = $derived(new Map(vehicles.map((vehicle) => [vehicle.id, vehicle])));
  const selected = $derived(new Set(drafts.map((draft) => draft.id)));
  const available = $derived(vehicles.filter((vehicle) => matchesUnit(vehicle, query)));
  const changed = $derived(
    drafts.length !== (baseline?.items.length ?? 0) ||
      drafts.some(
        (draft, index) => draftChanged(draft) || draft.id !== baseline?.items[index]?.vehicleId,
      ),
  );

  onMount(() => {
    const release = watchLocalChanges(() => changed || held || recovery.length > 0);
    const refresh = () => {
      if (!document.hidden) now = Date.now();
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      release();
    };
  });
  // An unrelated revalidation must never silently discard another price or crop.
  $effect(() => {
    const next = data.editor;
    if (next && next.revision !== baseline?.revision && !changed && !held) {
      untrack(() => resetEditor(next));
    }
  });
  function resetEditor(next: PageData['editor']) {
    baseline = next;
    drafts = initialDrafts(next);
    if (!drafts.some((row) => row.id === expanded)) expanded = drafts[0]?.id;
    removed = [];
    conflict = false;
    validation = '';
  }
  type Proposal = { id: string; name: string; price: string; days?: number };
  // Explicitly review edits after a revision conflict. Never silently
  // overlay someone else's price or order, or restart an expired entry.
  let recovery = $state<Proposal[]>([]);
  function pendingProposals(): Proposal[] {
    const proposals = new Map(recovery.map((row) => [row.id, row]));
    for (const draft of drafts) {
      const car = vehicleById.get(draft.id);
      if (!car || !draftChanged(draft) || (!draft.saved && !draft.price)) continue;
      proposals.set(draft.id, {
        id: draft.id,
        name: unitName(car),
        price: draft.price,
        days: draft.days,
      });
    }
    return [...proposals.values()];
  }
  function dismiss(id: string) {
    recovery = recovery.filter((item) => item.id !== id);
    if (!recovery.length) void focusAt('campaign-selected-title');
  }
  function recover(proposal: Proposal) {
    const car = vehicleById.get(proposal.id);
    if (held || !car) return;
    if (!selected.has(car.id)) add(car);
    const draft = drafts.find((row) => row.id === car.id);
    if (!draft) return;
    draft.days = proposal.days;
    updatePrice(draft, proposal.price);
    expanded = draft.id;
    recovery = recovery.filter((item) => item.id !== proposal.id);
    void focusAt('campaign-' + draft.id);
  }
  function reviewError(reason: string, id: unknown, field: unknown) {
    if (typeof id !== 'string') return false;
    const draft = drafts.find((row) => row.id === id);
    if (
      !draft ||
      !(field === 'price' || field === 'days' || field === 'expired' || field === 'vehicle')
    )
      return false;
    draft.error = reason;
    draft.field = field;
    if (field === 'expired') draft.expired = true;
    validation = '';
    reviewFirst();
    return true;
  }
  async function restore() {
    if (held) return;
    const refresh = stale;
    const pending = refresh ? pendingProposals() : recovery;
    busy = true;
    try {
      if (refresh) await invalidateAll();
      if (!data.editor) throw Error();
      resetEditor(data.editor);
      recovery = refresh
        ? pending.filter((offer) => {
            const current = drafts.find((row) => row.id === offer.id);
            return (
              !current || current.days !== offer.days || cents(current.price) !== cents(offer.price)
            );
          })
        : pending;
      feedback = refresh ? 'As campanhas foram atualizadas.' : 'Seleção reposta.';
      await focusAt('campaign-selected-title');
    } catch {
      validation = 'Não foi possível consultar a seleção. Tente novamente.';
    } finally {
      busy = false;
    }
  }
  function initialDrafts(editor: PageData['editor']): Draft[] {
    return (editor?.items ?? []).map((item) => {
      const base = Number(editor?.candidates.find(({ id }) => id === item.vehicleId)?.price);
      return {
        id: item.vehicleId,
        framingDirty: false,
        framingSaving: false,
        price: item.price.replace('.', ','),
        discount: discountFromBase(Number(item.price), base),
        days: item.durationDays,
        saved: item,
      };
    });
  }

  function cents(value: string) {
    const cleaned = value.trim().replace(',', '.');
    return /^\d{1,10}(\.\d{1,2})?$/.test(cleaned) ? Math.round(Number(cleaned) * 100) : NaN;
  }

  // Don't rewrite the amount or interrupt entry at the decimal separator.
  function priceNotice(draft: Draft) {
    const vehicle = vehicleById.get(draft.id);
    if (!vehicle || (!draft.price && !draft.discount) || !draftChanged(draft)) return '';
    const raw = draft.price || draft.discount;
    if (/[.,]$/.test(raw)) return '';
    const amount = cents(raw);
    const limit = cents(vehicle.price);
    if (amount > 0 && amount < limit) return '';
    const price = formatEUR(vehicle.price);
    if (draft.price && amount === limit)
      return 'O preço é igual ao preço base. Para terminar a campanha, retira a viatura da seleção e guarda.';
    const field = draft.price ? 'O preço de campanha' : 'O desconto';
    return field + ' deve ser superior a zero e inferior a ' + price + '.';
  }
  const invalidPrice = $derived(drafts.some((draft) => !!priceNotice(draft)));

  function draftChanged(draft: Draft) {
    return (
      !draft.saved ||
      !!draft.applyRequested ||
      cents(draft.price) !== cents(draft.saved.price) ||
      draft.days !== draft.saved.durationDays
    );
  }

  function edit(draft: Draft, field: 'price' | 'days' = 'price') {
    // Changing the price cannot resolve a rejected duration (and vice versa).
    if (draft.field === field) {
      draft.error = '';
      draft.field = undefined;
    }
    feedback = '';
    validation = '';
  }

  function updatePrice(draft: Draft, value: string) {
    draft.price = value;
    draft.discount = discountFromBase(cents(value) / 100, Number(vehicleById.get(draft.id)?.price));
    edit(draft);
  }

  function discountFromBase(price: number, base: number) {
    return price > 0 && price < base
      ? ((Math.round(base * 100) - Math.round(price * 100)) / 100).toFixed(2).replace('.', ',')
      : '';
  }

  function updateDiscount(draft: Draft, vehicle: Vehicle, value: string) {
    draft.discount = value;
    const difference = cents(value);
    const base = cents(vehicle.price);
    draft.price =
      difference > 0 && difference < base
        ? ((base - difference) / 100).toFixed(2).replace('.', ',')
        : '';
    edit(draft);
  }

  function saveSummary(): SiteSaveSummary {
    const modified = drafts.filter((draft) => draftChanged(draft));
    const removed = (baseline?.items ?? []).filter((item) => !selected.has(item.vehicleId));
    const count = modified.length + removed.length;
    if (!count)
      return {
        kind: 'campaign',
        title: 'Ordem das campanhas atualizada',
        label: `${drafts.length} viaturas ordenadas`,
        detail: 'A ordem de apresentação no site foi guardada.',
      };
    if (count === 1) {
      const draft = modified[0];
      const id = draft?.id ?? removed[0]!.vehicleId;
      const vehicle = vehicleById.get(id);
      return {
        kind: 'campaign',
        title: draft
          ? draft.saved
            ? 'Campanha atualizada'
            : 'Viatura adicionada à campanha'
          : 'Viatura retirada da campanha',
        label: vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Viatura',
        vehicleId: vehicle ? id : undefined,
        detail: draft
          ? `${draft.days} ${draft.days === 1 ? 'dia' : 'dias'} · ${formatEUR(cents(draft.price) / 100)} · Poupança de ${formatEUR(cents(draft.discount) / 100)}`
          : 'A seleção de campanhas foi guardada.',
      };
    }
    return {
      kind: 'campaign',
      title: 'Campanhas guardadas',
      label: `${count} alterações guardadas`,
      detail: drafts.length
        ? `${drafts.length} ${drafts.length === 1 ? 'viatura na seleção de campanhas.' : 'viaturas na seleção de campanhas.'}`
        : 'A seleção de campanhas ficou vazia.',
    };
  }

  async function focusAt(id: string) {
    await tick();
    const target = document.getElementById(id);
    focusUnit(target);
  }

  function add(vehicle: Vehicle) {
    if (drafts.length >= 4 || selected.has(vehicle.id) || busy) return;
    if (removed.some((row) => row.draft.id === vehicle.id)) {
      undo(vehicle.id);
      return;
    }
    reordering = true;
    drafts = [
      ...drafts,
      {
        id: vehicle.id,
        price: '',
        discount: '',
        days: 7,
        framingDirty: false,
        framingSaving: false,
      },
    ];
    expanded = vehicle.id;
    feedback = `${vehicle.brand} ${vehicle.model} adicionada à seleção.`;
    validation = '';
    void focusAt(`campaign-${vehicle.id}`);
  }

  function remove(draft: Draft) {
    reordering = true;
    if (draft.framingDirty || draft.framingSaving) {
      expanded = draft.id;
      framingOpen[draft.id] = true;
      validation = 'Guarde ou reponha o enquadramento antes de retirar esta viatura.';
      void focusAt('campaign-' + draft.id);
      return;
    }
    const index = drafts.findIndex(({ id }) => id === draft.id);
    drafts = drafts.filter(({ id }) => id !== draft.id);
    if (draft.saved || draft.discount || draft.price) removed = [...removed, { draft, index }];
    feedback = 'Viatura retirada da seleção.';
    validation = '';
    const nearby = drafts[Math.min(index, drafts.length - 1)];
    if (expanded === draft.id) expanded = nearby?.id;
    void focusAt(nearby ? `campaign-${nearby.id}` : 'campaign-selected-title');
  }

  function undo(id: string) {
    const row = removed.find((r) => r.draft.id === id);
    if (busy || !row || drafts.length >= 4 || selected.has(id)) return;
    reordering = true;
    removed = removed.filter((r) => r.draft.id !== id);
    drafts.splice(row.index, 0, row.draft);
    feedback = 'Viatura reposta na seleção.';
    expanded = id;
    validation = '';
    void focusAt('campaign-' + id);
  }
  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (busy || target < 0 || target >= drafts.length) return;
    reordering = true;
    const next = [...drafts];
    [next[index], next[target]] = [next[target]!, next[index]!];
    drafts = next;
    feedback = `Campanha movida para a posição ${target + 1}. Guarde para atualizar o site.`;
    validation = '';
  }

  function toggleFraming(id: string) {
    reordering = false;
    framingOpen[id] = !framingOpen[id];
  }

  function applied(draft: Draft) {
    return !!draft.saved && (draft.saved.applied || draft.saved.referencePrice !== null);
  }
  function expectedEnd(draft: Draft) {
    if (
      !draft.saved ||
      !applied(draft) ||
      !draft.days ||
      draft.days > 365 ||
      !Number.isInteger(draft.days)
    )
      return null;
    if (draft.saved.durationDays === draft.days) return draft.saved.endsAt;
    return new Date(Date.parse(draft.saved.startsAt) + draft.days * 86400000).toISOString();
  }
  function termError(draft: Draft) {
    if (draft.field === 'days' && draft.error) return draft.error;
    if (elapsed(draft))
      return 'A campanha terminou durante a edição. Retira a viatura ou repõe os dados atuais.';
    if (
      draft.days === undefined ||
      !Number.isInteger(draft.days) ||
      draft.days < 1 ||
      draft.days > 365
    ) {
      return 'Indica uma duração de 1 a 365 dias.';
    }
    const target = expectedEnd(draft);
    if (!target || now === undefined || Date.parse(target) > now) return '';
    return 'Essa duração já terminou. Indica mais dias ou retira a viatura da campanha.';
  }
  const invalidRows = $derived(drafts.filter((d) => priceNotice(d) || d.error || termError(d)));
  const invalidTerm = $derived(drafts.some((d) => !!termError(d)));
  const retiring = $derived(
    removed.filter((r) => r.draft.saved && applied(r.draft) && !elapsed(r.draft)).length,
  );
  // A validation message and a fixed action can appear in the same frame.
  // Align only the field in use. Never pull the screen back while the user scrolls.
  function followPrice(form: HTMLFormElement) {
    const controller = new AbortController();
    const { signal } = controller;
    let frame = 0;
    let last: HTMLInputElement | undefined;
    function align() {
      const input =
        document.activeElement instanceof HTMLInputElement
          ? document.activeElement
          : document.activeElement === document.body
            ? last
            : undefined;
      const card = input?.closest<HTMLElement>('.campaign-card.active');
      if (!input || !card || !form.contains(input) || !input.closest('.fields')) return;
      const view = window.visualViewport;
      if (view && view.scale !== 1) return;
      const top = (view?.offsetTop ?? 0) + 74;
      let bottom = (view?.offsetTop ?? 0) + (view?.height ?? innerHeight) - 14;
      const footer = form.querySelector<HTMLElement>('.showcase-commit');
      if (footer && getComputedStyle(footer).position === 'sticky') {
        bottom = Math.min(bottom, footer.getBoundingClientRect().top - 18);
      } else if (!document.documentElement.hasAttribute('data-keyboard') && innerWidth < 768)
        bottom -= 76;
      const label = input.closest('label') ?? input;
      const head = label.getBoundingClientRect().top;
      const alert = input
        .getAttribute('aria-describedby')
        ?.split(' ')
        .map((id) => document.getElementById(id))
        .find((n) => n?.matches('[role=alert]'));
      const end = alert && input.closest('.days') ? card.querySelector('.term') : alert;
      const low = (end ?? alert ?? input).getBoundingClientRect().bottom;
      // When the keyboard leaves very little height, keep the label and amount in view first.
      const distance = Math.min(head - top, Math.max(0, low - bottom));
      if (Math.abs(distance) > 0.9) window.scrollBy({ top: distance, behavior: 'instant' });
    }
    function refresh() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(align);
    }
    function edited(event: Event) {
      last = event.target instanceof HTMLInputElement ? event.target : undefined;
      if (last) refresh();
    }
    form.addEventListener('focusin', edited, { signal });
    form.addEventListener('input', edited, { signal });
    form.addEventListener('focusout', refresh, { signal });
    form.addEventListener(
      'transitionend',
      (event) => {
        if (event.target instanceof HTMLElement && event.target.matches('.active .expander'))
          refresh();
      },
      { signal },
    );
    window.visualViewport?.addEventListener('resize', refresh, { signal });
    return {
      destroy() {
        controller.abort();
        cancelAnimationFrame(frame);
      },
    };
  }
  function reviewFirst() {
    const row =
      drafts.find((row) => row.framingDirty || row.framingSaving) ??
      drafts.find(elapsed) ??
      invalidRows[0];
    if (row) {
      expanded = row.id;
      if (row.framingDirty || row.framingSaving) framingOpen[row.id] = true;
      void tick().then(() => {
        const card = document.getElementById('campaign-' + row.id)?.closest('article');
        if (card && (row.framingDirty || row.framingSaving)) {
          const crop = card.querySelector<HTMLButtonElement>('.frame-photo');
          if (crop) {
            crop.focus({ preventScroll: true });
            revealFraming(crop);
          }
          return;
        }
        const field = card?.querySelector<HTMLInputElement>('.fields input[aria-invalid=true]');
        if (field) {
          field.focus({ preventScroll: true });
          field.scrollIntoView({ block: 'center' });
        } else void focusAt('campaign-' + row.id);
      });
    }
  }
  function prepareItems(selection = drafts) {
    const items = [];
    let firstInvalid: string | undefined;
    for (const draft of selection) {
      const vehicle = vehicleById.get(draft.id);
      const amount = cents(draft.price);
      const limit = cents(vehicle?.price ?? '');
      if (!vehicle) {
        draft.error = 'Retire esta viatura para guardar as campanhas.';
      } else if (!(amount > 0 && amount < limit)) {
        draft.error = 'Indique um preço positivo inferior ao preço base.';
      } else if (
        !draft.days ||
        !Number.isInteger(draft.days) ||
        draft.days < 1 ||
        draft.days > 365
      ) {
        draft.error = 'Indique uma duração de 1 a 365 dias.';
      } else {
        draft.error = '';
        items.push({
          vehicleId: draft.id,
          price: (amount / 100).toFixed(2),
          durationDays: draft.days,
          // Saved rows are updates. Omit the marker only on a fresh proposal.
          recheck: draft.saved ? draftChanged(draft) : undefined,
        });
      }
      if (draft.error) firstInvalid ??= `campaign-${draft.id}`;
    }
    if (firstInvalid) {
      expanded = firstInvalid.slice('campaign-'.length);
      void focusAt(firstInvalid);
      return;
    }
    return items;
  }
</script>

<svelte:head><title>Campanhas · {brand.name}</title></svelte:head>

{#if !data.editor && !baseline}
  <section class="load-error">
    <h2>Campanhas</h2>
    <p role="alert">Não foi possível consultar os preços e as campanhas.</p>
    <button type="button" disabled={busy} onclick={restore}
      ><RotateCcw size={17} aria-hidden="true" />Tentar novamente</button
    >
  </section>
{:else}
  <form
    class="campaign-editor crm-entry"
    method="POST"
    use:followPrice
    novalidate
    aria-label="Campanhas"
    aria-busy={busy}
    use:enhance={({ formData, cancel }) => {
      now = Date.now();
      if (held || !changed || stale || invalidRows.length) {
        if (cropping || invalidRows.length) reviewFirst();
        return cancel();
      }
      const newDrafts = drafts.filter((draft) => !draft.saved);
      // A single appended offer can use the addition endpoint. Changes to
      // any saved price, the order or an expired slot require the full list.
      const adding =
        !baseline?.hasExpired &&
        newDrafts.length === 1 &&
        drafts.length === (baseline?.items.length ?? 0) + 1 &&
        baseline?.items.every((item, index) => drafts[index]?.id === item.vehicleId) &&
        !drafts.some((draft) => draft.saved && draftChanged(draft));
      const items = prepareItems(adding ? newDrafts : drafts);
      if (!items) return cancel();
      const summary = saveSummary();
      const revision = baseline?.revision;
      if (adding) {
        if (!items[0]) return cancel();
        const { vehicleId, price, durationDays } = items[0];
        formData.set(
          'addition',
          JSON.stringify({ revision, item: { vehicleId, price, durationDays } }),
        );
      } else {
        formData.set('campaigns', JSON.stringify({ revision, items }));
      }
      busy = true;
      validation = '';
      feedback = '';
      return async ({ result, update }) => {
        try {
          if (result.type === 'success') {
            await update({ reset: false });
            if (!data.editor || data.editor.revision === revision) {
              conflict = true;
              validation =
                'O servidor recebeu a seleção. Consulte as campanhas antes de voltar a guardar.';
              return;
            }
            resetEditor(data.editor);
            feedback = 'Campanhas guardadas.';
            siteSavedFeedback(summary);
          } else if (result.type === 'failure') {
            const reason = String(result.data?.error ?? 'Não foi possível guardar.');
            if (reviewError(reason, result.data?.vehicleId, result.data?.field)) return;
            conflict =
              result.status === 409 && /simult|recarreg|entretanto|enquanto editava/i.test(reason);
            validation =
              result.status === 405 && !adding
                ? 'Só é possível adicionar uma viatura de cada vez neste ambiente. Reveja a seleção.'
                : reason;
          } else if (result.type === 'redirect') await update();
          else throw Error();
        } catch {
          conflict = true;
          validation =
            'Não foi possível confirmar a gravação. Consulte as campanhas antes de repetir.';
        } finally {
          busy = false;
        }
      };
    }}
  >
    <div class="showcase-grid">
      <section class="curation" aria-labelledby="campaign-selected-title">
        <header class="selection-heading">
          <h2 tabindex="-1" id="campaign-selected-title">
            Em campanha<span>{drafts.length} / 4</span>
          </h2>
          {#if drafts.length < 4}
            <a
              class="catalog-link"
              href="#campaign-catalog-title"
              onclick={(e) => {
                e.preventDefault();
                void focusAt('campaign-catalog-title');
              }}><Plus size={17} aria-hidden="true" />Adicionar</a
            >
          {/if}
        </header>
        {#if recovery.length}
          <section class="recovery" aria-label="Propostas anteriores">
            <h3>Propostas por rever</h3>
            <p>
              A seleção atual está em baixo. Recupere apenas os valores que pretende. As alterações
              à ordem e as retiradas precisam de ser revistas.
            </p>
            {#each recovery as offer (offer.id)}
              {@const current = vehicleById.get(offer.id)}
              {@const exists = selected.has(offer.id)}
              <div class="proposal">
                <div>
                  <strong>{offer.name}</strong>
                  <p>
                    {offer.price ? formatEUR(cents(offer.price) / 100) : 'Sem preço'}&nbsp;· {offer.days
                      ? offer.days + (offer.days === 1 ? ' dia' : ' dias')
                      : 'Sem prazo'}
                  </p>
                  {#if !current}<p>Já não está disponível para campanha.</p>
                  {:else if !exists && drafts.length >= 4}<p>
                      Liberte um lugar antes de recuperar a proposta.
                    </p>{/if}
                </div>
                <div class="actions">
                  {#if current}<button
                      type="button"
                      class="resolve"
                      disabled={held || (!exists && drafts.length >= 4)}
                      onclick={() => recover(offer)}
                      >{exists ? 'Recuperar valores' : 'Preparar nova campanha'}</button
                    >{/if}
                  <button
                    type="button"
                    class="ignore"
                    disabled={held}
                    onclick={() => dismiss(offer.id)}>Ignorar</button
                  >
                </div>
              </div>
            {/each}
          </section>
        {/if}
        {#each removed as row (row.draft.id)}
          {@const car = vehicleById.get(row.draft.id)}
          <div class="retired">
            <div>
              <strong>{car ? unitName(car) : 'Viatura retirada'}</strong>
              <p>
                {elapsed(row.draft)
                  ? 'Campanha terminada.'
                  : applied(row.draft)
                    ? 'O desconto termina quando guardar.'
                    : 'Retirada da seleção.'}
              </p>
            </div>
            <button
              type="button"
              class="resolve"
              disabled={busy || drafts.length >= 4}
              onclick={() => undo(row.draft.id)}>Desfazer</button
            >
          </div>
        {/each}
        {#if !drafts.length && !removed.length}
          <p class="absence">
            {changed
              ? 'Ao guardar, deixa de haver campanhas.'
              : 'Escolha até quatro viaturas e indique o preço e a duração de cada campanha.'}
          </p>
        {/if}
        <ol class="selection">
          {#each drafts as draft, index (draft.id)}
            {@const vehicle = vehicleById.get(draft.id)}
            {@const active = expanded === draft.id}
            {@const notice = priceNotice(draft) || (draft.field === 'price' ? draft.error : '')}
            {@const savingEnd = expectedEnd(draft)}
            {@const diff = draftChanged(draft)}
            {@const name = vehicle ? vehicle.brand + ' ' + vehicle.model : 'Viatura indisponível'}
            <li
              class="campaign-row"
              animate:flip={{
                ...reorderMotion(),
                duration: reordering ? reorderMotion().duration : 0,
              }}
            >
              <article
                class="campaign-card"
                class:active
                data-campaign-vehicle={draft.id}
                aria-label={vehicle ? unitName(vehicle) : name}
              >
                <div class="heading">
                  <button
                    type="button"
                    id={'campaign-' + draft.id}
                    class="identity"
                    aria-expanded={active}
                    aria-controls={'prices-' + draft.id}
                    aria-describedby={termError(draft)
                      ? 'term-' + draft.id
                      : notice || draft.error
                        ? 'notice-' + draft.id
                        : undefined}
                    onclick={() => {
                      reordering = false;
                      expanded = active ? undefined : draft.id;
                    }}
                  >
                    {#if vehicle}
                      <span class="campaign-photo"
                        ><CampaignVehiclePhoto vehicleId={vehicle.id} compact /></span
                      >
                    {/if}
                    <span class="name">
                      <strong>{name}</strong>
                      <span class="unit-meta">
                        {#if vehicle?.licensePlate}<VehiclePlate
                            plate={vehicle.licensePlate}
                          />{/if}
                        {#if vehicle}{vehicle.year}{/if}
                      </span>
                    </span>
                    <ChevronDown size={18} aria-hidden="true" />
                  </button>
                  <div class="operations">
                    {#if vehicle}
                      <button
                        type="button"
                        class="frame-photo"
                        disabled={busy || draft.framingSaving}
                        aria-expanded={active && !!framingOpen[vehicle.id]}
                        aria-controls={active && framingOpen[vehicle.id]
                          ? 'campaign-framing-' + vehicle.id
                          : undefined}
                        onclick={(event) => {
                          expanded = vehicle.id;
                          if (!active) framingOpen[vehicle.id] = false;
                          toggleFraming(vehicle.id);
                          revealFraming(event.currentTarget);
                        }}
                      >
                        <Crop size={16} aria-hidden="true" />{draft.framingDirty
                          ? 'Foto por guardar'
                          : 'Enquadrar'}
                      </button>
                    {/if}
                    <SelectionOrderActions
                      {index}
                      count={drafts.length}
                      kind="campanha"
                      disabled={busy || draft.framingSaving}
                      removeLabel={'Retirar ' +
                        (vehicle ? unitName(vehicle) : name) +
                        ' da campanha'}
                      onmove={(direction) => move(index, direction)}
                      onremove={() => remove(draft)}
                    />
                  </div>
                </div>
                {#if vehicle}
                  <div class="price-summary">
                    <span>Preço base <strong>{formatEUR(vehicle.price)}</strong></span>
                    {#if !active && !notice && cents(draft.price) > 0}
                      <span class="proposed"
                        >{diff ? 'Proposta' : 'Campanha'}
                        <strong>{formatEUR(cents(draft.price) / 100)}</strong></span
                      >
                    {/if}
                    {#if diff}<span class="unfinished"
                        >{draft.saved ? 'Alterada' : 'Por guardar'}</span
                      >
                    {:else if !applied(draft)}<span class="unfinished">Por aplicar</span>{/if}
                  </div>
                {/if}
                <div id={'prices-' + draft.id} class="expander" inert={!active}>
                  <div>
                    {#if vehicle}
                      {#key vehicle.id}<CampaignFramingEditor
                          vehicleId={vehicle.id}
                          disabled={busy}
                          open={active && !!framingOpen[vehicle.id]}
                          bind:dirty={draft.framingDirty}
                          bind:saving={draft.framingSaving}
                        />{/key}
                      <fieldset disabled={busy} class="fields">
                        <legend class="sr-only">Editar campanha de {unitName(vehicle)}</legend>
                        <label class="promotion-field">
                          <span>Preço de campanha</span>
                          <NumericInput
                            unit="€"
                            value={draft.price}
                            min={0}
                            required
                            placeholder="Indicar preço"
                            aria-invalid={notice && draft.price ? 'true' : undefined}
                            aria-describedby={notice && draft.price
                              ? 'notice-' + draft.id
                              : undefined}
                            onvalue={(value) => updatePrice(draft, value)}
                          />
                        </label>
                        {#if notice && draft.price && active}
                          <p class="error amount-error" role="alert" id={'notice-' + draft.id}>
                            {notice}
                          </p>
                        {/if}
                        <label class="difference">
                          <span>Desconto</span>
                          <NumericInput
                            unit="€"
                            value={draft.discount}
                            min={0}
                            placeholder="Indicar"
                            aria-invalid={notice && !draft.price ? 'true' : undefined}
                            aria-describedby={notice && !draft.price
                              ? 'notice-' + draft.id
                              : undefined}
                            onvalue={(value) => updateDiscount(draft, vehicle, value)}
                          />
                        </label>
                        <label class="days">
                          <span>Duração total</span>
                          <NumericInput
                            unit="dias"
                            min={1}
                            max={365}
                            value={draft.days ?? ''}
                            required
                            aria-invalid={termError(draft) ? 'true' : undefined}
                            aria-describedby={termError(draft) ? 'term-' + draft.id : undefined}
                            onvalue={(value) => {
                              draft.days = value ? Number(value) : undefined;
                              edit(draft, 'days');
                            }}
                          />
                        </label>
                      </fieldset>
                      {#if draft.saved && !applied(draft) && !diff}
                        <div class="unapplied">
                          <p>Este preço ainda não se aplica no site.</p>
                          <button
                            type="button"
                            disabled={busy}
                            onclick={() => {
                              draft.applyRequested = true;
                              edit(draft);
                            }}>Aplicar este preço</button
                          >
                        </div>
                      {/if}
                    {:else}
                      <p class="error">
                        Esta viatura deixou de estar disponível para campanhas. Retire-a da seleção.
                      </p>
                    {/if}
                  </div>
                </div>
                {#if (notice && (!draft.price || !active)) || (!notice && draft.error && !termError(draft))}<p
                    class="error"
                    role="alert"
                    id={'notice-' + draft.id}
                  >
                    {notice || draft.error}
                  </p>{/if}
                {#if termError(draft)}<p class="error" role="alert" id={'term-' + draft.id}>
                    {termError(draft)}
                  </p>{/if}
                <div class="term">
                  {#if draft.saved && applied(draft)}
                    <CampaignRemaining
                      endsAt={elapsed(draft) || termError(draft)
                        ? draft.saved.endsAt
                        : (savingEnd ?? draft.saved.endsAt)}
                      ended={!!draft.expired}
                      saved={!!termError(draft)}
                      proposed={!elapsed(draft) &&
                        !termError(draft) &&
                        !!savingEnd &&
                        draft.days !== draft.saved.durationDays}
                    />
                    {#if active && diff && !elapsed(draft)}<span
                        >A duração conta desde o início da campanha.</span
                      >{/if}
                  {:else if diff}
                    <span>Começa quando guardar.</span>
                  {/if}
                  {#if !active && (notice || draft.error || draft.framingDirty || termError(draft))}<button
                      type="button"
                      class="resolve"
                      onclick={() => {
                        expanded = draft.id;
                        void focusAt('campaign-' + draft.id);
                      }}>Rever</button
                    >{/if}
                </div>
              </article>
            </li>
          {/each}
        </ol>
        <p class="sr-only" role="status">
          {feedback || (!changed && form?.saved ? 'Campanhas guardadas.' : '')}
        </p>
      </section>
      <VehicleCatalogue
        limit={4}
        vehicles={available}
        {selected}
        canAdd={!busy && drafts.length < 4}
        onAdd={add}
        bind:query
        searchLabel="Pesquisar no catálogo"
        placeholder="Modelo, ano ou matrícula"
        empty={query
          ? 'Nenhuma viatura corresponde à pesquisa.'
          : 'Sem viaturas publicadas elegíveis.'}
        focusTarget="campaign-catalog-title"
        fixedHeight
      >
        {#snippet thumbnail(vehicle)}<CampaignVehiclePhoto
            vehicleId={vehicle.id}
            compact
          />{/snippet}
        {#snippet detail(vehicle)}{formatEUR(vehicle.price)}{/snippet}
      </VehicleCatalogue>
    </div>
    {#if cropping}
      {#if changed || drafts.some((row) => row.framingDirty && (expanded !== row.id || !framingOpen[row.id]))}
        <div class="showcase-commit edit-photo">
          <span class="status-summary" role="status">Foto por guardar</span>
          <button type="button" class="resolve" onclick={reviewFirst}>Rever foto</button>
        </div>
      {/if}
    {:else if changed || stale || validation}
      <div class="showcase-commit">
        {#if validation}
          <p role="alert">{validation}</p>
        {:else if stale}
          {#if ended}
            <button type="button" class="resolve" onclick={reviewFirst}>Prazo terminado</button>
          {:else}
            <p role="alert">A seleção foi alterada entretanto. Consulte os dados atuais.</p>
          {/if}
        {:else if invalidRows.length}
          <button class="resolve" type="button" onclick={reviewFirst}
            >{invalidTerm
              ? 'Rever prazo'
              : invalidPrice || invalidRows[0]?.field === 'price'
                ? 'Rever preço'
                : 'Rever dados'}</button
          >
        {:else}
          <span class="status-summary" role="status"
            >{#if retiring}{retiring}
              {retiring === 1 ? 'campanha termina' : 'campanhas terminam'} ao guardar{:else}Seleção<span
                class="extra">&nbsp;a guardar</span
              >
              · {drafts.length}
              {drafts.length === 1 ? 'viatura' : 'viaturas'}{/if}</span
          >
        {/if}
        <div class="tools">
          <button type="button" class="revert" disabled={held} onclick={restore}
            >{stale ? 'Repor dados' : 'Repor'}</button
          >
          <Button
            type="submit"
            class="primary"
            loading={busy}
            disabled={held || !changed || stale || invalidRows.length > 0}
          >
            <span>Guardar<span class="extra">&nbsp;campanhas</span></span>
          </Button>
        </div>
      </div>
    {/if}
  </form>
{/if}

<style>
  .recovery {
    margin: 8px 0 16px;
    border-inline-start: 3px solid var(--color-warning);
    padding: 3px 0 4px 14px;
  }
  .recovery h3 {
    font: 670 16px/1.35 var(--font-sans);
  }
  .recovery p {
    font: 510 14px/1.48 var(--font-sans);
    color: var(--color-text-muted);
    margin-top: 5px;
  }
  .recovery strong {
    font: 655 14px/1.4 var(--font-sans);
  }
  .proposal,
  .proposal .actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 4px 16px;
    flex-wrap: wrap;
  }
  .proposal {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--color-border);
  }
  .proposal .actions {
    font: 620 13px/1.32 var(--font-sans);
  }
  .proposal button {
    min-height: 44px;
  }
  .ignore:enabled:is(:hover, :global([data-crm-press])) {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .campaign-editor {
    min-width: 0;
  }
  .selection {
    list-style: none;
    padding: 0;
  }
  .campaign-row {
    border-top: 1px solid var(--color-border);
    padding-block: 18px;
  }
  .campaign-row:first-child {
    padding-top: 10px;
    border-top: 0;
  }
  .campaign-card,
  .name,
  .expander > div,
  .fields,
  label {
    min-width: 0;
  }
  .campaign-card {
    font: 500 14px/1.45 var(--font-sans);
  }
  .heading,
  .operations,
  .identity,
  .price-summary,
  .unapplied,
  .term {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .identity {
    min-width: 0;
    flex: 1 1 270px;
    flex-wrap: nowrap;
    text-align: left;
    justify-content: flex-start;
    border-radius: 16px;
    scroll-margin-block: 110px 180px;
  }
  .identity:focus-visible {
    outline: 2px solid var(--brand-focus);
    outline-offset: 3px;
  }
  .identity:global([data-crm-press]) .name strong {
    color: var(--brand-text);
  }
  .identity :global(svg:last-child:not(.plate-band svg)) {
    flex-shrink: 0;
    transition: rotate 0.24s var(--ease-brand);
  }
  .identity[aria-expanded='true'] > :global(svg) {
    rotate: 180deg;
  }
  .operations {
    gap: 4px;
    justify-content: space-between;
    margin-left: auto;
  }
  .name {
    display: grid;
    align-content: center;
    flex: 1;
    gap: 7px;
    overflow-wrap: anywhere;
  }
  .name strong {
    font: 695 19px/1.24 var(--font-display);
    letter-spacing: -0.016em;
    text-wrap: pretty;
  }
  .campaign-photo {
    display: block;
    width: clamp(82px, 18cqw, 136px);
    flex: none;
  }
  .price-summary {
    margin: 14px 0;
    gap: 8px 18px;
    font: 540 14px/1.45 var(--font-sans);
    color: var(--color-text-muted);
  }
  .price-summary > span {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 8px;
  }
  .price-summary strong {
    font: 605 17px/1.3 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
    white-space: nowrap;
  }
  .proposed strong {
    color: var(--brand-text);
  }
  .unfinished {
    font-size: 13px;
    font-weight: 625;
    color: var(--color-warning);
  }
  .expander {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 1fr;
    transition:
      grid-template-rows 0.24s var(--ease-brand),
      visibility 0s;
  }
  .expander[inert] {
    grid-template-rows: 0fr;
    visibility: hidden;
    transition:
      grid-template-rows 0.24s var(--ease-brand),
      visibility 0s 0.24s;
  }
  .expander > div {
    min-height: 0;
    overflow: hidden;
    padding-inline: 5px;
    margin-inline: -5px;
  }
  .fields {
    display: grid;
    grid-template-columns: minmax(184px, 1.14fr) minmax(170px, 1fr) minmax(108px, 0.6fr);
    gap: 10px 14px;
    margin: 0;
    padding: 4px 0 14px;
    --color-control: var(--color-bg-1);
  }
  .fields label {
    display: grid;
    grid-template-rows: 1fr auto;
    align-items: end;
    gap: 6px;
    min-width: 0;
  }
  .fields label > span {
    font: 625 13px/1.45 var(--font-sans);
    color: var(--color-text);
  }
  .fields :global(input) {
    font: 555 18px/1.3 var(--font-numeric);
    font-variant-numeric: tabular-nums;
    border: 1px solid var(--crm-field-edge);
    border-radius: var(--crm-field-radius);
    height: 50px;
    background: var(--color-bg-1);
    padding-inline-start: 13px;
  }
  .fields :global(input::placeholder) {
    color: var(--color-text-muted);
    font: 500 15px var(--font-sans);
  }
  .fields .promotion-field :global(input) {
    font-size: 20px;
    font-weight: 625;
  }
  .fields .promotion-field :global(.crm-number-control.with-unit input),
  .fields .difference :global(.crm-number-control.with-unit input) {
    padding-inline-end: 29px !important;
  }
  .fields :global(input[aria-invalid='true']) {
    border-color: var(--color-danger);
  }
  .fields :global(.unit) {
    font-size: 14px;
  }
  .fields :global(input:focus-visible) {
    outline: 2px solid var(--brand-focus);
    outline-offset: 1px;
  }
  .term {
    gap: 5px 16px;
    color: var(--color-text-muted);
    font-size: 13px;
    min-height: 20px;
  }
  .term:empty {
    display: none;
  }
  .error {
    color: var(--color-danger);
    margin-bottom: 10px;
    font-weight: 555;
    line-height: 1.5;
  }
  .fields .amount-error {
    grid-column: 1/-1;
    grid-row: 2;
    margin: 0;
  }
  .showcase-commit .resolve {
    font-size: 13px;
    font-weight: 640;
  }
  .showcase-commit .tools {
    flex-shrink: 0;
  }
  .showcase-commit :global(button.primary:disabled:not([aria-busy='true'])) {
    transition: none;
  }
  .edit-photo {
    padding-block: 3px;
  }
  .retired {
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: space-between;
    font: 520 14px/1.44 var(--font-sans);
    padding-block: 15px;
    border-bottom: 1px solid var(--color-border);
  }
  .retired p {
    color: var(--color-text-muted);
    margin-top: 5px;
  }
  .retired .resolve:disabled {
    opacity: 0.55;
  }
  @container curation (max-width:330px) {
    .retired {
      font-size: 13px;
      gap: 12px;
    }
  }
  .resolve,
  .unapplied button,
  .load-error button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    color: var(--brand-text);
    font-weight: 625;
  }
  .load-error h2 {
    font-size: 22px;
    font-weight: 670;
    margin-bottom: 12px;
  }
  @media (hover: hover) {
    .identity:hover strong {
      color: var(--brand-text);
    }
    .resolve:hover,
    .unapplied button:hover,
    .load-error button:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  }
  @container curation (max-width:620px) {
    .heading {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }
    .operations {
      margin: 0;
    }
    .campaign-photo {
      width: clamp(78px, 25cqw, 112px);
    }
    .name strong {
      font-size: 17px;
    }
    .price-summary {
      margin: 8px 0 10px;
    }
    .price-summary strong {
      font-size: 16px;
    }
    .fields {
      column-gap: 10px;
    }
  }
  @container curation (max-width:513px) {
    .fields {
      grid-template-columns: minmax(0, 1fr) 116px;
    }
    .promotion-field {
      grid-column: 1/-1;
    }
    .fields .promotion-field :global(input) {
      font-size: 23px;
    }
  }
  @container curation (max-width:318px) {
    .fields {
      grid-template-columns: minmax(0, 1fr) 102px;
      column-gap: 8px;
    }
    .fields :global(input) {
      font-size: 16px;
    }
    .fields .days :global(input) {
      padding-inline-start: 9px;
    }
    .fields .days :global(.unit) {
      font-size: 12px;
    }
    .identity {
      gap: 9px;
    }
    .name strong {
      font-size: 16px;
    }
    .name .unit-meta {
      font-size: 13px;
      gap: 6px;
    }
    .operations .frame-photo {
      font-size: 12px;
      padding-inline: 8px;
      gap: 6px;
    }
    .resolve {
      font-size: 13px;
    }
    .operations .frame-photo :global(svg) {
      display: none;
    }
  }
</style>
