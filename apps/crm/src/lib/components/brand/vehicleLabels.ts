import type { VehicleStatus } from '@anm/types';

export const VEHICLE_LABELS: Record<VehicleStatus, string> = {
  AVAILABLE: 'Disponível',
  RESERVED: 'Reservado',
  SOLD: 'Vendido',
  DELIVERED: 'Entregue',
  DOCS_PENDING: 'Docs Pendentes',
  DRAFT: 'Rascunho',
  RETURNED: 'Devolvida ao cliente',
};
