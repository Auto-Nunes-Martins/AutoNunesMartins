export function normalizeDecimal(value: string): string {
  return value.replace(/[ \u00a0\u202f]/g, '').replace(',', '.');
}

/** Keep all digits, including trailing cents, when formatting an editable amount. */
export function displayNumber(value: string, group: boolean): string {
  const parts = /^(-?)(\d*)(?:\.(\d*))?$/.exec(normalizeDecimal(value));
  if (!parts) return value;
  const digits = parts[2]!;
  const first = group ? digits.length % 3 || 3 : digits.length;
  let integer = parts[1] + digits.slice(0, first);
  for (let i = first; i < digits.length; i += 3) integer += '\u00a0' + digits.slice(i, i + 3);
  return parts[3] === undefined ? integer : integer + ',' + parts[3];
}

export function readNumber(text: string, decimal: boolean, pasted = false): string | null {
  let raw = text.replace(/[ \u00a0\u202f]/g, '');
  if (pasted && decimal) raw = raw.replace(/^€|€$/g, '');
  if (pasted && /^\d{1,3}(?:\.\d{3})+(?:,\d{0,2})?$/.test(raw)) raw = raw.replaceAll('.', '');
  raw = normalizeDecimal(raw);
  if (!(decimal ? /^\d*(?:\.\d{0,2})?$/ : /^\d*$/).test(raw)) return null;
  return raw.startsWith('.') ? '0' + raw : raw;
}

export function numericError(raw: string, min?: number, max?: number, decimal = false): string {
  if (!raw) return '';
  if (!(decimal ? /^\d+(?:\.\d{1,2})?$/ : /^\d+$/).test(raw) ||
      !Number.isSafeInteger(decimal ? Math.round(Number(raw) * 100) : Number(raw)))
    return decimal ? 'Indique um valor com até duas casas decimais.' : 'Indique um número inteiro válido.';
  if (min !== undefined && Number(raw) < min) return 'O mínimo é ' + min + '.';
  if (max !== undefined && Number(raw) > max) return 'O máximo é ' + max + '.';
  return '';
}
