// Local illustration map for synthetic vehicles only. The public website and
// the normal application keep resolving real inventory photos as usual.
const distinct = new Set([4, 10, 13, 14, 15, 18, 19, 20, 21, 23, 24, 25, 26, 27]);
export function imageId(index) {
  if (distinct.has(index)) return 20 + index;
  return [9, 11, 12, 30].includes(index) ? 10 + (index % 9) : index % 9;
}

export function previewPhoto(_backend, source, _width) {
  const match = /^\/api\/public\/vehicles\/demonstracao-local-(\d{1,2})\/photos\/0(?:\?.*)?$/.exec(
    source,
  );
  if (!match) return 'data:,';
  return '/__stand/demo/' + imageId(Number(match[1])) + '.webp';
}
