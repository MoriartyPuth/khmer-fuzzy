/**
 * Internal: the one place that knows how a Khmer orthographic cluster is built.
 * Used by both `splitClusters` (syllables.ts) and the phonology parser (search.ts),
 * so the two can never disagree about where a cluster ends. Not part of the public API.
 */

/** ្ (U+17D2): joins the next consonant as a subscript. */
export const COENG = 0x17d2;

/** Consonants U+1780..U+17A2 (ក..អ). */
export function isKhmerConsonant(code: number): boolean {
  return code >= 0x1780 && code <= 0x17a2;
}

/** Independent vowels U+17A3..U+17B3 (ឣ..ឳ). */
export function isKhmerIndependentVowel(code: number): boolean {
  return code >= 0x17a3 && code <= 0x17b3;
}

/**
 * Marks that attach to a base: dependent vowels (U+17B6..U+17C5), signs and register
 * shifters (U+17C6..U+17D1), plus ៓ (U+17D3) and ៝ (U+17DD).
 */
export function isKhmerAttachment(code: number): boolean {
  return (code >= 0x17b6 && code <= 0x17d1) || code === 0x17d3 || code === 0x17dd;
}

export interface ClusterScan {
  /** Code of the base consonant or independent vowel. */
  baseCode: number;
  /** Subscript consonant codes, in order (the consonant after each ្). */
  subscripts: number[];
  /** Dependent vowels and signs attached to the cluster, in order. */
  attachments: number[];
  /** Index just past the end of the cluster. */
  nextIndex: number;
}

/**
 * Read one orthographic cluster starting at `start`: a base (consonant or independent
 * vowel), then any ្+consonant subscripts, then any attached vowels and signs.
 * Returns `null` when `text[start]` is not a Khmer base character.
 */
export function scanCluster(text: string, start: number): ClusterScan | null {
  const len = text.length;
  if (start >= len) return null;

  const baseCode = text.charCodeAt(start);
  if (!isKhmerConsonant(baseCode) && !isKhmerIndependentVowel(baseCode)) return null;

  let i = start + 1;
  const subscripts: number[] = [];
  while (i + 1 < len && text.charCodeAt(i) === COENG && isKhmerConsonant(text.charCodeAt(i + 1))) {
    subscripts.push(text.charCodeAt(i + 1));
    i += 2;
  }

  const attachments: number[] = [];
  while (i < len && isKhmerAttachment(text.charCodeAt(i))) {
    attachments.push(text.charCodeAt(i));
    i++;
  }

  return { baseCode, subscripts, attachments, nextIndex: i };
}
