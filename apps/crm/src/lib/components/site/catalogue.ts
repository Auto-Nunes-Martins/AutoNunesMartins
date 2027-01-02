type Unit = { brand: string; model: string; year: number; licensePlate?: string | null };

const normal = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-PT')
    .replace(/[^a-z0-9]/g, '');

export function matchesUnit(unit: Unit, query: string) {
  const words = query.trim().split(/\s+/).map(normal);
  const target = normal([unit.brand, unit.model, unit.year, unit.licensePlate].join(' '));
  return words.every((word) => target.includes(word));
}

export function unitName(unit: Unit) {
  return [unit.brand + ' ' + unit.model, unit.year, unit.licensePlate].filter(Boolean).join(' · ');
}

export function focusUnit(node: HTMLElement | null) {
  if (!node) return;
  node.focus({ preventScroll: true });
  node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
