import { PDFDocument } from 'pdf-lib';
import { createHash } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { buildDashboardPdf } from './dashboardPdf';
import { buildPdfTable } from './exports';
import type { DashboardPayload } from './dashboard';

// Pin the display identity separately from the configuration used by each stand.
vi.mock('$lib/brand/config', () => ({
  brand: {
    name: 'Auto Nunes Martins',
    caption: 'Comércio de Automóveis',
    primary: '#e30613',
    secondary: '#596885',
  },
}));
afterEach(() => vi.useRealTimers());

it('keeps the internal dashboard and table PDF layouts stable for a fixed brand', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-01T12:00:00.000Z'));
  const money = { current: '12345.67', previous: '10000.00', deltaPct: 23.46 };
  const series = Array.from({ length: 12 }, (_, index) => index + 1);
  const data = {
    kpis: {
      vendasMes: { count: 12, previousCount: 10, deltaPct: 20 },
      faturacaoMes: money,
      lucroMes: money,
      comissoesMes: money,
      despesasOperacionaisMes: money,
      resultadoAposDespesasMes: money,
      margemMedia: { current: 15.5, previous: 14.1, deltaPct: 9.93 },
      sparklines: {
        vendas: series,
        faturacao: series,
        lucro: series,
        comissoes: series,
        margem: series,
      },
    },
    salesChart: { months: series.map(String), sold: series, revenue: series.map((n) => n * 10000) },
    bestSellers: [{ rank: 1, brand: 'Fixture', model: 'Sintético', count: 2 }],
    alerts: {
      stockAged: 2,
      stockAgingDays: 60,
      tasksDueOrOverdue: 3,
      remindersToday: 1,
      draftVehicles: 4,
    },
  } as DashboardPayload;
  const fiscalPdf = await PDFDocument.load(
    await buildDashboardPdf({
      ...data,
      salesChart: { ...data.salesChart, monthKeys: ['2026-01'] },
      fiscalVat: {
        months: [{ month: '2026-01', payable: '23.00', deductible: '230.00', balance: '-207.00' }],
        pendingDocuments: 2,
      },
    }),
  );
  expect(fiscalPdf.getPageCount()).toBe(2);
  const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
  // The configurable report header uses this fixed clock and the locked pdf-lib version.
  expect(digest(await buildDashboardPdf(data))).toBe(
    '6fffebb0448df2c6d51c29e1b4cced6b11d127e2da8d74db4e2dfacfe6e4a020',
  );
  expect(
    digest(
      await buildPdfTable({
        title: 'Relatório sintético',
        headers: ['Nome', 'Valor'],
        rows: [
          ['José', '12,50 €'],
          ['Linha →', '0'],
        ],
      }),
    ),
  ).toBe('420ffcc2b13354dddca6b8c8c88266246e8aacd96e16988ca6ee88c18ba00d5e');
});
