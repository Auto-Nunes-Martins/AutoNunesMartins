import { error, type RequestHandler } from '@sveltejs/kit';
import { vehiclesApi, type VehicleListParams } from '$lib/server/vehicles';
import { buildCsv, buildPdfTable } from '$lib/server/exports';
import { readyToShow, selectedVehicleIds } from '$lib/components/vehicle/stock';
import { vehiclesFilters } from '$lib/lists/listFilters';
import type { Fuel, VehicleStatus } from '@anm/types';

const FUEL_LABELS: Record<Fuel, string> = {
  GASOLINE: 'Gasolina',
  DIESEL: 'Gasóleo',
  HYBRID: 'Híbrido',
  PLUGIN_HYBRID: 'Híbrido Plug-in',
  ELECTRIC: 'Elétrico',
  LPG: 'GPL',
};

const STATUS_LABELS: Record<VehicleStatus, string> = {
  AVAILABLE: 'Disponível',
  RESERVED: 'Reservado',
  SOLD: 'Vendido',
  DELIVERED: 'Entregue',
  DOCS_PENDING: 'Documentação em falta',
  DRAFT: 'Rascunho',
  RETURNED: 'Devolvida ao cliente',
};

function fmtDate(s: string): string {
  return new Date(s).toLocaleDateString('pt-PT');
}

function fmtEur(s: string | null): string {
  if (!s) return '';
  return new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(s));
}

export const GET: RequestHandler = async (event) => {
  const sp = event.url.searchParams;
  const selection = selectedVehicleIds(sp);
  if (!selection) error(400, 'Seleção inválida.');
  const format = sp.get('format') === 'pdf' ? 'pdf' : 'csv';

  const params: VehicleListParams = {
    ...(selection.length ? { notStatus: 'DRAFT' as const } : vehiclesFilters(event.url)),
    page: 1,
    pageSize: 100,
  };

  // Page through everything
  let items: Awaited<ReturnType<typeof vehiclesApi.list>>['items'] = [];
  let page = 1;
  while (true) {
    const result = await vehiclesApi.list(event, { ...params, page, pageSize: 100 });
    if (selection.length) {
      items = items.concat(
        result.items.filter((item) => selection.includes(item.id) && readyToShow(item)),
      );
      if (selection.every((id) => items.some((item) => item.id === id))) break;
    } else items = items.concat(result.items);
    if (page >= result.totalPages) break;
    page += 1;
    if (page > 100) break; // safety cap
  }

  if (selection.length) {
    items = selection.map((id) => {
      const item = items.find((v) => v.id === id);
      if (!item) error(409, 'O stock mudou. Reveja a seleção.');
      return item;
    });
  }

  const headers = [
    'Marca',
    'Modelo',
    'Ano',
    'VIN',
    'Km',
    'Combustível',
    'Aquisição',
    'PVP',
    'Estado',
  ];
  const rows = items.map((v) => [
    v.brand,
    v.model,
    String(v.year),
    v.vin ?? '',
    String(v.mileage ?? ''),
    FUEL_LABELS[v.fuel],
    fmtDate(v.acquisitionDate),
    v.salePrice ? fmtEur(v.salePrice) : '',
    STATUS_LABELS[v.status],
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const filename = `viaturas_${selection.length ? 'selecao_' : ''}${today}.${format}`;

  if (format === 'csv') {
    const csv = buildCsv(headers, rows);
    return new Response(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="${filename}"`,
      },
    });
  }

  try {
    const pdf = await buildPdfTable({
      title: selection.length ? 'Viaturas · Seleção interna' : 'Viaturas · Inventário',
      subtitle: `${items.length} resultado${items.length === 1 ? '' : 's'}`,
      headers,
      rows,
      columnWidths: [90, 110, 40, 130, 50, 70, 65, 70, 70],
    });
    return new Response(new Blob([pdf as BlobPart], { type: 'application/pdf' }), {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error('PDF export failed:', err);
    throw error(500, 'Falha ao gerar PDF');
  }
};
