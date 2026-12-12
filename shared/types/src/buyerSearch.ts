type Contact = { id: string; name: string; nif: string; phone: string; email?: string | null };
export type SaleBuyerContact = Contact & { _count: { sales: number } };

function foldName(value: string) {
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function parseBuyerQuery(input: string) {
  const text = input.trim();
  if (text.includes('@')) return { kind: 'email', value: text.toLowerCase() } as const;
  if (/^(?:PT\s*)?\+?[\d\s().-]+$/i.test(text)) {
    const digits = text.replace(/\D/g, '');
    if (/^PT/i.test(text)) return { kind: 'nif', value: digits } as const;
    if (/^(?:\+|00)/.test(text))
      return { kind: 'phone', value: digits.replace(/^00/, '') } as const;
    return { kind: 'number', value: digits } as const;
  }
  return { kind: 'name', value: foldName(text) } as const;
}

// Exact matches first, then prefixes. A single initial only matches the start of the name.
export function matchBuyers<T extends Contact>(contacts: readonly T[], input: string): T[] {
  const { kind, value } = parseBuyerQuery(input);
  if (!value) return [];
  function rank(contact: T) {
    if (kind === 'name') {
      const name = foldName(contact.name);
      if (name === value) return 0;
      if (name.startsWith(value)) return 1;
      return value.length > 1 && name.includes(' ' + value) ? 2 : 3;
    }
    if (kind === 'email') {
      const email = contact.email?.toLowerCase();
      return email === value ? 0 : email?.startsWith(value) ? 1 : 3;
    }
    const phone = contact.phone.replace(/\D/g, '').replace(/^00/, '');
    const national = phone.replace(/^351(?=\d{9}$)/, '');
    const numbers =
      kind === 'nif' ? [contact.nif] : kind === 'phone' ? [phone] : [contact.nif, phone, national];
    return numbers.includes(value) ? 0 : numbers.some((number) => number.startsWith(value)) ? 1 : 3;
  }
  return contacts
    .map((contact) => ({ contact, rank: rank(contact) }))
    .filter((match) => match.rank < 3)
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.contact.name.localeCompare(b.contact.name, 'pt') ||
        a.contact.id.localeCompare(b.contact.id),
    )
    .map((match) => match.contact);
}
