import type { VehicleStatus } from '@anm/types';

export const VEHICLE_LABELS: Record<VehicleStatus, string> = {
  AVAILABLE: 'Disponível',
  RESERVED: 'Reservada',
  SOLD: 'Vendida',
  DELIVERED: 'Entregue',
  DOCS_PENDING: 'Documentação em falta',
  DRAFT: 'Rascunho',
  RETURNED: 'Devolvida ao cliente',
};
