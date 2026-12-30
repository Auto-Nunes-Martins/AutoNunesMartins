export const REVIEW_PREVIEW_CHARS = 120;

/** Keep short reviews intact; reserve one character for the ellipsis. */
export function reviewExcerpt(text: string, limit = REVIEW_PREVIEW_CHARS) {
  const characters = Array.from(text);
  if (characters.length <= limit) return { text, truncated: false };

  const prefix = characters.slice(0, Math.max(0, limit - 1)).join('');
  // A complete sentence reads more naturally than the first few words of the next one.
  const sentence = prefix.match(/^(.+[.!?])\s+/su)?.[1];
  if (sentence && Array.from(sentence).length >= Math.max(40, limit * .5))
    return { text: sentence, truncated: true };

  let preview = prefix.trimEnd();
  // Prefer a whole word, unless the review begins with a single long word.
  if (prefix === preview && characters[limit - 1] && !/\s/.test(characters[limit - 1]!)) {
    const wordBoundary = preview.search(/\s+\S*$/u);
    if (wordBoundary > 0) preview = preview.slice(0, wordBoundary).trimEnd();
  }
  return { text: `${preview.replace(/[.,;:…]+$/, '')}…`, truncated: true };
}
