<script lang="ts">
  import { ArrowRight, ChevronDown, FilePenLine } from 'lucide-svelte';
  import { photoFallback } from '$lib/photos/vehicleImage';
  import { linkedRow } from '$lib/lists/linkedRow';
  import { crmPath } from '$lib/paths';
  import { formatDate, formatKm } from '$lib/utils/format';
  import type { VehicleListItem } from '$lib/server/vehicles';
  import Panel from '../common/Panel.svelte';
  import InfoTip from '../common/InfoTip.svelte';
  import BrandLogo from './BrandLogo.svelte';
  import VehiclePlate from './VehiclePlate.svelte';
  import TradeInBadge from './TradeInBadge.svelte';
  import DraftDeleteButton from './DraftDeleteButton.svelte';

  let {
    items,
    total,
    canCreate,
    busy,
  }: {
    items: VehicleListItem[];
    total: number;
    canCreate: boolean;
    busy: boolean;
  } = $props();

  const uid = $props.id();
  let open = $state(false);
  function details(v: VehicleListItem) {
    const priced = Number(v.salePrice) > 0;
    const photos = v.photos?.length || !!v.thumbnailUrl;
    if (!priced && !photos) return 'Sem preço nem fotos';
    if (!priced) return 'Preço por definir';
    if (!photos) return 'Sem fotografias';
    return 'Ficha por concluir';
  }
</script>

<Panel {busy}>
  <div class="drafts">
    <header>
      <span class="symbol"><FilePenLine size={17} aria-hidden="true" /></span>
      <h2>
        <button
          class="resume"
          aria-expanded={open}
          aria-controls={uid}
          onclick={() => (open = !open)}
          >{total === 1 ? 'Rascunho' : 'Rascunhos'}{#if total > 1}
            <span class="count">{total}</span>{/if}</button
        >
      </h2>
      {#if items[0] && total === 1}
        {@const draft = items[0]}
        <a
          class="resume-link"
          href={crmPath(
            canCreate ? '/viaturas/nova?viatura=' + draft.id : '/viaturas/' + draft.id + '/editar',
          )}
          title={draft.brand + ' ' + draft.model}
          >Retomar {draft.brand} {draft.model.split(' ')[0]}</a
        >
      {/if}
      <InfoTip
        label="Sobre os rascunhos"
        text="A viatura entra no stock ao concluir a ficha."
        note="A publicação no site é opcional."
      />
      <button
        type="button"
        class="fold crm-secondary"
        aria-expanded={open}
        aria-controls={uid}
        aria-label={open ? 'Recolher rascunhos' : 'Mostrar rascunhos'}
        onclick={() => (open = !open)}
      >
        <ChevronDown size={18} aria-hidden="true" />
      </button>
    </header>
    <div id={uid} class="content" class:open inert={!open} aria-hidden={!open}>
      <div>
        <ul>
          {#each items as v (v.id)}
            {@const href = crmPath(
              canCreate ? `/viaturas/nova?viatura=${v.id}` : `/viaturas/${v.id}/editar`,
            )}
            <li class="linked-row" use:linkedRow>
              <a {href} class="row-link">
                <div class="thumbnail">
                  {#if v.thumbnailUrl}
                    <img
                      src={v.thumbnailUrl}
                      alt=""
                      loading="lazy"
                      use:photoFallback={v.thumbnailOriginalUrl ?? v.thumbnailUrl}
                    />
                  {:else}
                    <BrandLogo name={v.brand} size={32} />
                  {/if}
                </div>
                <div class="record">
                  <strong>{v.brand} {v.model}</strong>
                  <div class="specs">
                    {#if v.licensePlate}<VehiclePlate plate={v.licensePlate} />{/if}
                    <span
                      >{v.year}{#if v.mileage != null}
                        &nbsp;·&nbsp; {formatKm(v.mileage)}{/if}</span
                    >
                    {#if v.isTradeIn}<TradeInBadge />{/if}
                  </div>
                </div>
              </a>
              <div class="progress">
                <span>{details(v)}</span>
                <time datetime={v.updatedAt}>Editada a {formatDate(v.updatedAt)}</time>
              </div>
              <div class="actions">
                <a {href} class="complete crm-secondary crm-action">
                  Completar ficha <ArrowRight size={15} aria-hidden="true" />
                </a>
                <DraftDeleteButton id={v.id} label={`${v.brand} ${v.model}`} />
              </div>
            </li>
          {/each}
        </ul>
        {#if total > items.length}
          <footer>
            A mostrar os {items.length} rascunhos mais recentes de {total}.
            <a href={crmPath('/viaturas?status=DRAFT')}>Ver todos os rascunhos</a>
          </footer>
        {/if}
      </div>
    </div>
  </div>
</Panel>

<style>
  .drafts {
    container: drafts / inline-size;
    --pad: 20px;
  }
  header,
  .row-link,
  .actions,
  .specs,
  .complete {
    display: flex;
    align-items: center;
  }
  header {
    gap: 10px;
    padding: 8px 12px 8px var(--pad);
    background: linear-gradient(
      110deg,
      color-mix(in srgb, var(--color-warning) 6%, transparent),
      transparent 55%
    );
  }
  .symbol,
  .fold {
    display: grid;
    place-items: center;
    border-radius: var(--radius-card);
  }
  .symbol {
    width: 32px;
    height: 32px;
    color: var(--color-warning);
    background: color-mix(in srgb, currentColor 9%, transparent);
  }
  h2 {
    font: 650 17px/1.2 var(--font-sans);
    letter-spacing: -0.025em;
  }
  .count,
  footer,
  .specs {
    font: 500 12px/1.4 var(--font-sans);
    color: var(--color-text-muted);
  }
  .count {
    margin-left: 3px;
    font-variant-numeric: tabular-nums;
  }
  .fold {
    width: 40px;
    height: 40px;
    margin-left: auto;
    color: var(--color-text-muted);
  }
  .fold[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .content {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .content.open {
    grid-template-rows: 1fr;
    opacity: 1;
  }
  .content > div {
    min-height: 0;
    overflow: clip;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    border-top: 1px solid var(--color-border);
    padding: 15px var(--pad);
    gap: 12px 24px;
    align-items: center;
    transition: background-color 200ms;
  }
  .row-link {
    gap: 16px;
  }
  .record {
    min-width: 0;
  }
  strong {
    display: block;
    overflow-wrap: anywhere;
    font: 650 15px/1.4 var(--font-sans);
  }
  .specs {
    flex-wrap: wrap;
    gap: 6px 9px;
    margin-top: 6px;
    font-variant-numeric: tabular-nums;
  }
  .specs :global(.trade-in-badge) {
    min-height: 22px;
    padding: 3px 5px;
  }
  .thumbnail {
    display: grid;
    place-items: center;
    flex: none;
    width: 76px;
    height: 56px;
    background: var(--color-control, var(--color-bg-0));
    border-radius: 6px;
    overflow: hidden;
  }
  .thumbnail img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .progress {
    display: grid;
    gap: 4px;
    font: 550 13px/1.4 var(--font-sans);
  }
  .progress span {
    color: var(--color-warning);
  }
  time {
    color: var(--color-text-muted);
    font: 500 12px/1.4 var(--font-sans);
  }
  .actions {
    gap: 8px;
  }
  .complete {
    min-height: 38px;
    justify-content: center;
    gap: 10px;
    padding: 0 14px;
    font: 600 13px/1 var(--font-sans);
    background: var(--color-bg-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-btn);
  }
  .complete :global(svg) {
    color: var(--color-text-muted);
  }
  footer {
    padding: 14px var(--pad);
    border-top: 1px solid var(--color-border);
  }
  footer a {
    margin-left: 6px;
    color: var(--color-text);
    text-decoration: underline;
  }
  li:focus-within {
    background: var(--color-interaction-hover);
  }
  @media (hover: hover) {
    li:hover {
      background: color-mix(in srgb, var(--color-text) 3%, transparent);
    }
    li:has(a:hover) .complete {
      border-color: var(--color-border-strong);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .content {
      transition:
        grid-template-rows 310ms var(--ease-brand),
        opacity 210ms ease;
    }
    .fold :global(svg) {
      transition: transform 280ms var(--ease-brand);
    }
    .complete :global(svg) {
      transition:
        transform 200ms var(--ease-brand),
        color 180ms;
    }
    li:has(a:hover, a:focus-visible) .complete :global(svg) {
      transform: translateX(3px);
      color: var(--color-text);
    }
  }
  @container drafts (max-width: 820px) {
    li {
      grid-template-columns: 1fr auto;
      column-gap: 6px;
      padding: 14px;
    }
    .row-link {
      grid-column: 1 / -1;
      gap: 10px;
      align-items: start;
    }
    .complete {
      min-height: 44px;
      padding: 0 10px;
      gap: 5px;
    }
    header {
      gap: 6px;
      padding: 6px 8px 6px 14px;
    }
    .fold {
      width: 44px;
      height: 44px;
    }
    .thumbnail {
      width: 52px;
      height: 48px;
    }
    .actions {
      gap: 5px;
    }
    .progress {
      font-size: 12px;
    }
    time {
      font-size: 11px;
    }
  }
  @container drafts (max-width: 440px) {
    li {
      grid-template-columns: minmax(0, 1fr);
    }
    .progress {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
    }
    .actions {
      gap: 10px;
    }
    .complete {
      flex: 1;
    }
    .specs {
      margin-left: -62px;
      margin-top: 12px;
    }
    strong {
      min-height: 43px;
      display: flex;
      align-items: center;
    }
  }
  @container drafts (max-width: 345px) {
    .symbol,
    .complete :global(svg) {
      display: none;
    }
    .count {
      font-size: 11px;
    }
  }
  .drafts header {
    justify-content: flex-start;
    padding: 0;
    gap: 8px;
    min-height: 48px;
    border-bottom: 1px solid var(--color-border);
    background: none;
  }
  .drafts header .symbol {
    background: none;
    width: 20px;
    flex-shrink: 0;
  }
  .drafts h2 {
    flex: none;
  }
  .resume,
  .resume-link {
    display: block;
    min-height: 44px;
    line-height: 44px;
    text-align: left;
    white-space: nowrap;
    font-size: 14px;
    font-weight: 600;
  }
  .resume-link {
    margin-left: 5px;
    color: var(--color-text);
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
    color: var(--color-text-muted);
  }
  .resume-link:hover,
  .resume:hover {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .drafts .fold {
    margin-left: 0;
    background: none;
    min-width: 44px;
    min-height: 44px;
  }
  .drafts .fold:hover {
    background: var(--color-interaction-hover);
  }
  @container drafts (max-width:380px) {
    .drafts header .symbol {
      display: none;
    }
    .drafts header {
      gap: 4px;
    }
  }
  @container drafts (max-width:600px) {
    .drafts .fold {
      margin-left: auto;
    }
    .drafts .resume-link {
      margin-left: 6px;
      color: var(--brand-text);
    }
  }
  @container drafts (min-width:601px) {
    .drafts header {
      border: 0;
      gap: 12px;
    }
    .drafts .resume-link {
      background: var(--color-bg-1);
      border-radius: 24px;
      padding: 0 15px;
      color: var(--color-text);
      font-size: 14px;
    }
    .drafts .resume-link:hover {
      color: var(--brand-text);
    }
  }
</style>
