import { crmPath } from '$lib/paths';
import { sessionFetch } from '$lib/auth/session';
import { listNavigationCache } from '$lib/lists/navigationCache';
import { confirmsChange, type SaleChange, type SaleState } from './saleConfirmation';

export async function checkSaleChange(id: string, change: SaleChange) {
  listNavigationCache.clear();
  try {
    const response = await sessionFetch(crmPath('/vendas/' + encodeURIComponent(id) + '/estado'), {
      cache: 'no-store',
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) return 'unknown';
    const current: SaleState = await response.json();
    if (current.id !== id || current.cancelled) return 'unknown';
    if (confirmsChange(current, id, change)) return 'saved';
    // Keep a receipt which has subsequently been voided distinct from a
    // missing receipt. A retry of that UUID must never present it as paid.
    if (change.type === 'receipt' && current.receipts.some((row) => row.id === change.id))
      return 'voided';
    return 'different';
  } catch {
    return 'unknown';
  }
}
