/**
 * Options for Khmer Unicode normalization.
 */
export interface NormalizeKhmerOptions {
  /** Collapse consecutive whitespace characters into a single space and trim ends. Default: false. */
  collapseWhitespace?: boolean;
  /** Keep zero-width characters (\u200B, \u200C, \u200D, \uFEFF, \u2060). Default: false. */
  keepZeroWidth?: boolean;
}

const ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF\u2060]/g;
const DOUBLE_COENG_RE = /\u17D2{2,}/g;
const SPLIT_OO_RE = /\u17C1\u17B6/g; // េ + ា -> ោ
const SPLIT_OE_RE = /\u17C1\u17B8/g; // េ + ី -> ើ
const SWAPPED_AM_RE = /\u17C6\u17B6/g; // ំ + ា -> ាំ
const SWAPPED_UM_RE = /\u17C6\u17BB/g; // ំ + ុ -> ុំ
const SHIFTER_AFTER_VOWEL_RE = /([\u17B6-\u17C5])([\u17C9\u17CA])/g;
// Coeng-ro (្រ) must follow any other subscript (ស្ត្រី, not ស្រ្តី)
const MISORDERED_COENG_RO_RE = /\u17D2\u179A((?:\u17D2[\u1780-\u17A2])+)/g;
const WHITESPACE_RUN_RE = /\s+/g;

/**
 * Check whether a single Unicode code point is within the Khmer or Khmer Symbols block.
 */
export function isKhmerCodePoint(code: number): boolean {
  return (code >= 0x1780 && code <= 0x17ff) || (code >= 0x19e0 && code <= 0x19ff);
}

/**
 * Normalize Khmer Unicode text:
 * 1. Apply Unicode NFC normalization.
 * 2. Strip zero-width characters (ZWSP, ZWNJ, ZWJ, BOM, WJ) unless `keepZeroWidth` is true.
 * 3. Collapse repeated coeng subscripts (`្្` -> `្`).
 * 4. Recompose split vowels (`េ+ា` -> `ោ`, `េ+ី` -> `ើ`) and fix swapped diacritic order.
 * 5. Move a coeng-ro subscript after other subscripts (`ស្រ្តី` -> `ស្ត្រី`).
 */
export function normalizeKhmer(text: string, options: NormalizeKhmerOptions = {}): string {
  if (!text) return '';

  let result = text.normalize('NFC');

  if (!options.keepZeroWidth) {
    result = result.replace(ZERO_WIDTH_RE, '');
  }

  result = result
    .replace(DOUBLE_COENG_RE, '\u17D2')
    .replace(SPLIT_OO_RE, '\u17C4')
    .replace(SPLIT_OE_RE, '\u17BE')
    .replace(SWAPPED_AM_RE, '\u17B6\u17C6')
    .replace(SWAPPED_UM_RE, '\u17BB\u17C6')
    .replace(SHIFTER_AFTER_VOWEL_RE, '$2$1')
    .replace(MISORDERED_COENG_RO_RE, '$1\u17D2\u179A');

  if (options.collapseWhitespace) {
    result = result.replace(WHITESPACE_RUN_RE, ' ').trim();
  }

  return result;
}

/**
 * Compute the ratio (0 to 1) of Khmer script characters among non-whitespace characters.
 */
export function khmerRatio(text: string): number {
  if (!text) return 0;

  let khmerCount = 0;
  let totalNonSpace = 0;

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // Skip whitespace
    if (
      code === 0x20 ||
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      code === 0x0c ||
      code === 0x0b ||
      code === 0xa0 ||
      code === 0x200b
    ) {
      continue;
    }
    totalNonSpace++;
    if (isKhmerCodePoint(code)) {
      khmerCount++;
    }
  }

  return totalNonSpace === 0 ? 0 : khmerCount / totalNonSpace;
}

/**
 * Determine whether the input string is predominantly Khmer script.
 *
 * @param text Input string to inspect
 * @param threshold Minimum ratio (0..1) of Khmer characters required. Default: 0.5
 */
export function isKhmer(text: string, threshold = 0.5): boolean {
  const ratio = khmerRatio(text);
  if (threshold <= 0) {
    return ratio > 0;
  }
  return ratio >= threshold;
}
