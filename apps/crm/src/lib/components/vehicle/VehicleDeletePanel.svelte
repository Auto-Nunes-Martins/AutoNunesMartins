<script lang="ts">
  import { Trash2, TriangleAlert } from 'lucide-svelte';
  import VehicleDeleteDialog from './VehicleDeleteDialog.svelte';
  let {
    id,
    brand,
    model,
    blocked = false,
    disabled = false,
    draftOnly = false,
    busy = $bindable(false),
    onredirect,
  }: {
    id: string;
    brand: string;
    model: string;
    blocked?: boolean;
    disabled?: boolean;
    draftOnly?: boolean;
    busy?: boolean;
    onredirect?: () => void;
  } = $props();
  let confirmationOpen = $state(false);
</script>

<section class="vehicle-deletion status-surface" data-tone="danger" aria-label="Eliminar viatura">
  <div>
    <h2>
      <TriangleAlert size={16} aria-hidden="true" />{draftOnly
        ? 'Eliminar rascunho'
        : 'Eliminar viatura'}
    </h2>
    <p>
      {blocked
        ? 'A eliminação está indisponível enquanto existir uma venda associada.'
        : 'Elimina permanentemente a ficha, as despesas e as fotografias associadas, incluindo os tamanhos derivados. O histórico de atividade é preservado. Para retirar apenas o anúncio, basta desativar a publicação no site.'}
    </p>
  </div>
  <button
    class="status-surface-action"
    type="button"
    onclick={() => (confirmationOpen = true)}
    disabled={blocked || disabled || busy}
    ><Trash2 size={15} aria-hidden="true" />{busy
      ? 'A eliminar…'
      : draftOnly
        ? 'Eliminar rascunho'
        : 'Eliminar viatura'}</button
  >
</section>
<VehicleDeleteDialog
  {id}
  {brand}
  {model}
  {blocked}
  {disabled}
  {draftOnly}
  {onredirect}
  bind:busy
  bind:open={confirmationOpen}
/>

<style>
  .vehicle-deletion {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: clamp(14px, 1.65vw, 22px);
    border-radius: var(--radius-card);
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 650;
    color: var(--status-foreground);
    margin: 0 0 6px;
  }
  h2 :global(svg) {
    flex: none;
  }
  p {
    font-size: 13px;
    line-height: 1.7;
    color: var(--color-text-muted);
    max-width: 86ch;
    margin: 0;
  }
  @media (max-width: 600px) {
    .vehicle-deletion {
      flex-direction: column;
      align-items: start;
      gap: 14px;
    }
  }
</style>
