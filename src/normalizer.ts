import { KHMER_FIX_RULES, ZERO_WIDTH_RE, type KhmerFixKind } from './textmap.js';

/**
 * Options for Khmer Unicode normalization.
 */
export interface NormalizeKhmerOptions {
  /** Collapse consecutive whitespace characters into a single space and trim ends. Default: false. */
  collapseWhitespace?: boolean;
  /** Keep zero-width characters (\u200B, \u200C, \u200D, \uFEFF, \u2060). Default: false. */
  keepZeroWidth?: boolean;
}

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

  for (const [pattern, replacement] of KHMER_FIX_RULES) {
    result = result.replace(pattern, replacement);
  }

  if (options.collapseWhitespace) {
    result = result.replace(WHITESPACE_RUN_RE, ' ').trim();
  }

  return result;
}

/** How many of each problem `normalizeKhmerWithReport` fixed. */
export interface KhmerCleanupReport {
  /** Zero-width spaces and joiners removed (common in text copied from Facebook, Word and the web). */
  zeroWidth: number;
  /** Doubled subscript marks (្្) collapsed. */
  repeatedCoeng: number;
  /** Vowels typed in two pieces and joined (េ + ា -> ោ, េ + ី -> ើ). */
  splitVowels: number;
  /** ំ typed before ា or ុ and put back in order. */
  swappedMarks: number;
  /** ៉ or ៊ typed after the vowel and moved before it. */
  shifterOrder: number;
  /** ្រ typed before another subscript and moved after it (ស្រ្តី -> ស្ត្រី). */
  subscriptRoOrder: number;
  /** All fixes added up. */
  total: number;
}

/**
 * Same cleanup as `normalizeKhmer`, plus a count of what was fixed, so you can tell
 * people that their pasted text had, say, 40 invisible spaces and 2 misordered marks.
 *
 * @example
 * normalizeKhmerWithReport('ស្រ្តី\u200Bទិញ').report
 * // { zeroWidth: 1, subscriptRoOrder: 1, total: 2, ... }
 */
export function normalizeKhmerWithReport(
  text: string,
  options: NormalizeKhmerOptions = {},
): { text: string; report: KhmerCleanupReport } {
  const report: KhmerCleanupReport = {
    zeroWidth: 0,
    repeatedCoeng: 0,
    splitVowels: 0,
    swappedMarks: 0,
    shifterOrder: 0,
    subscriptRoOrder: 0,
    total: 0,
  };
  if (!text) return { text: '', report };

  let result = text.normalize('NFC');
  if (!options.keepZeroWidth) {
    report.zeroWidth = result.match(ZERO_WIDTH_RE)?.length ?? 0;
    result = result.replace(ZERO_WIDTH_RE, '');
  }
  for (const [pattern, replacement, kind] of KHMER_FIX_RULES) {
    const n = result.match(pattern)?.length ?? 0;
    if (n) {
      report[kind as KhmerFixKind] += n;
      result = result.replace(pattern, replacement);
    }
  }
  if (options.collapseWhitespace) result = result.replace(WHITESPACE_RUN_RE, ' ').trim();
  report.total =
    report.zeroWidth + report.repeatedCoeng + report.splitVowels + report.swappedMarks + report.shifterOrder + report.subscriptRoOrder;
  return { text: result, report };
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
