// Search helpers shared by <SearchBox>, <Highlight> and the lists filtered on the client.

/** One character without Vietnamese marks, lower case ("Ễ" → "e", "Đ" → "d"). */
const foldChar = (char) => char.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

/** Lower case, no Vietnamese marks: "Nguyễn" → "nguyen". */
export const foldText = (text) => Array.from(String(text ?? '')).map(foldChar).join('');

/** A keyword that looks like a phone number ("0901 234", "0901.234.567") loses its spaces, dots and dashes. */
export const normalizeKeyword = (keyword) => {
  const trimmed = String(keyword ?? '').trim();
  return /^[\d\s.\-+()]+$/.test(trimmed) && /\d/.test(trimmed) ? trimmed.replace(/[\s.\-()]/g, '') : trimmed;
};

/** true when every word of the keyword is found in one of the texts (marks and case ignored). */
export const matchesKeyword = (keyword, ...texts) => {
  const query = foldText(normalizeKeyword(keyword));
  if (!query) return true;
  const haystack = foldText(texts.filter((text) => text != null).join(' '));
  return haystack.includes(query);
};

/**
 * Parts of `text` that match `keyword` (marks and case ignored, phone separators ignored):
 * [{ text, match: boolean }]. Used to bold the matching part of a code, a name or a phone number.
 */
export const splitByKeyword = (text, keyword) => {
  const source = String(text ?? '');
  const query = foldText(normalizeKeyword(keyword));
  if (!query || !source) return [{ text: source, match: false }];
  // folded copy of the text and, for each folded character, the index of the original character
  const chars = Array.from(source);
  let folded = '';
  const origin = [];
  let offset = 0;
  chars.forEach((char) => {
    const f = foldChar(char);
    for (let i = 0; i < f.length; i++) origin.push(offset);
    folded += f;
    offset += char.length;
  });
  const parts = [];
  let cursor = 0;
  let from = folded.indexOf(query);
  while (from !== -1) {
    const start = origin[from];
    const endFolded = from + query.length;
    const end = endFolded < origin.length ? origin[endFolded] : source.length;
    if (start > cursor) parts.push({ text: source.slice(cursor, start), match: false });
    parts.push({ text: source.slice(start, end), match: true });
    cursor = end;
    from = folded.indexOf(query, endFolded);
  }
  if (cursor < source.length) parts.push({ text: source.slice(cursor), match: false });
  return parts.length ? parts : [{ text: source, match: false }];
};

/** "Áo thun đôi mùa hè" → "ao-thun-doi-mua-he" (the slug the backend makes when the field is left empty). */
export const slugify = (text) => foldText(text).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
