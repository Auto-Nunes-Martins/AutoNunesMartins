import { error, type RequestHandler } from '@sveltejs/kit';
import { saleOriginLabels } from '@anm/types/sale';
import { salesFilters } from '$lib/lists/listFilters';
import { salesApi } from '$lib/server/sales';
import { buildCsv, buildPdfTable } from '$lib/server/exports';

function fmtDate(s: string): string {
  return new Date(s).toLocaleDateString('pt-PT');
}
function fmtEur(s: string): string {
  return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(s));
}

export const GET: RequestHandler = async (event) => {
  const sp = event.url.searchParams;
  const format = sp.get('format') === 'pdf' ? 'pdf' : 'csv';

  // Walk every page using the same filters as the sales list.
  const result = await salesApi.listAll(event, salesFilters(event.url));

  const headers = [
    'Viatura',
    'Cliente',
    'Data',
    'Compra',
    'Venda',
    'Custo das despesas',
    'IVA da viatura',
    'Comissão líquida',
    'Resultado estimado',
    'Margem%',
    ...(format === 'csv' ? ['Origem do negócio'] : []),
  ];
  const rows = result.items.map((s) => [
    `${s.vehicle.brand} ${s.vehicle.model} ${s.vehicle.year}`,
    s.customer.name,
    fmtDate(s.saleDate),
    fmtEur(s.purchasePrice),
    fmtEur(s.salePrice),
    fmtEur(s.expensesTotal),
    fmtEur(s.vatAmount),
    fmtEur(s.commission),
    fmtEur(s.realProfit),
    `${s.marginPct.toFixed(1)}%`,
    ...(format === 'csv' ? [saleOriginLabels[s.origin] ?? saleOriginLabels.UNKNOWN] : []),
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const filename = `vendas_${today}.${format}`;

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
    const commissionTotal = Number(result.totals.commission);
    const commissionPart =
      commissionTotal > 0 ? `  ·  incl. ${fmtEur(result.totals.commission)} comissões` : '';
    const subtitle = `${result.totals.count} venda${result.totals.count === 1 ? '' : 's'}  ·  Total: ${fmtEur(result.totals.profit)}${commissionPart}`;
    const pdf = await buildPdfTable({
      title: 'Vendas',
      subtitle,
      headers,
      rows,
      columnWidths: [140, 100, 55, 55, 55, 55, 55, 60, 65, 50],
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
