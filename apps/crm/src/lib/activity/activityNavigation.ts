import { crmPath } from '$lib/paths';

/** Deleted entities have no detail destination. Keep their audit record as readable text. */
export function activityHref(row: {
  type: string;
  entityType: string;
  entityId: string;
  entityAvailable?: boolean;
  relatedVehicleId?: string;
  opportunityId?: string;
  semanticAction?: string;
}): string | null {
  if (row.semanticAction === 'vehicle-campaign' && row.entityId === 'publicVehicleCampaigns')
    return crmPath('/site/campanhas');
  if (row.semanticAction === 'homepage-highlights') return crmPath('/site/destaques');
  if (row.semanticAction?.startsWith('dashboard-highlight-')) return crmPath('/dashboard');
  if (row.entityAvailable === false) return null;
  if (!row.entityId || row.type === 'VEHICLE_DELETED') return null;
  if (row.type === 'CONTACT_REQUEST_RECEIVED' && row.entityType === 'contact' && row.opportunityId)
    return crmPath('/oportunidades?id=' + encodeURIComponent(row.opportunityId));
  switch (row.entityType) {
    case 'vehicle':
      return crmPath(`/viaturas/${row.entityId}`);
    case 'sale':
      return crmPath(`/vendas/${row.entityId}`);
    case 'customer':
      return crmPath(`/clientes/${row.entityId}`);
    case 'task':
      return crmPath(`/tarefas/${row.entityId}/editar`);
    case 'expense':
      return row.relatedVehicleId
        ? crmPath(`/viaturas/${encodeURIComponent(row.relatedVehicleId)}`)
        : null;
    default:
      return null;
  }
}
