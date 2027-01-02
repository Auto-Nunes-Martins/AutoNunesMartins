// Only a random idempotency key lives outside the form. Never persist amounts,
// dates, payer details, bank references or anything from a customer record.
const memory = new Map<string, string>();
const valid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function pendingReceipt(actor: string, sale: string) {
  const name = 'crm:receipt:' + encodeURIComponent(actor) + ':' + encodeURIComponent(sale);
  function read() {
    if (!actor) return undefined;
    try {
      const current = window.localStorage.getItem(name);
      return current && valid.test(current) ? current : memory.get(name);
    } catch {
      return memory.get(name);
    }
  }
  function isPersistent(id: string) {
    try {
      return !!actor && window.localStorage.getItem(name) === id;
    } catch {
      return false;
    }
  }
  function claim(id: string) {
    if (!actor || !valid.test(id)) return { id, persistent: false };
    const current = read();
    if (current && current !== id) return { id: current, persistent: isPersistent(current) };
    try {
      window.localStorage.setItem(name, id);
      return { id: read() ?? id, persistent: true };
    } catch {
      // Private browsing may disable storage. Keep the same request in this
      // running application, and disclose that a reload cannot recover it.
      memory.set(name, id);
      return { id, persistent: false };
    }
  }
  function release(id: string) {
    if (memory.get(name) === id) memory.delete(name);
    try {
      if (window.localStorage.getItem(name) === id) window.localStorage.removeItem(name);
    } catch {
      /* The page's own fallback was released above. */
    }
  }
  return { read, claim, release, isPersistent };
}
