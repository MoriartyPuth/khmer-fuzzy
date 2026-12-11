import {
  isKhmerPhoneticChar,
  normalizeLatinWord,
  parseKhmerSyllables,
  skeletonWord,
} from './phonology.js';
import {
  boundedPhoneticDistance,
  computeCharMask,
  popcount32,
  prepareQuery,
  scoreStringPair,
  type PreparedQuery,
} from './scoring.js';
import { normalizeWithMap } from './textmap.js';

/** A span of the original text: `text.slice(start, end)`. */
export interface KhmerTextRange {
  start: number;
  end: number;
}

/** A place in a text that sounds like the query. */
export interface KhmerTextMatch extends KhmerTextRange {
  /** `0` is an exact match, higher is looser (same scale as `createKhmerSearch`). */
  score: number;
  /** The matched part of the original text. */
  text: string;
}

export interface FindMatchesOptions {
  /** Highest score to accept, in `[0, 1]`. Default: `0.25` (stricter than list search's 0.45, since long text has more near-misses). */
  threshold?: number;
  /** Maximum matches to return. Default: no limit. */
  limit?: number;
}

/** A sound unit of the text: one Khmer syllable or one Latin word, with its place in the cleaned text. */
interface Unit {
  phonetic: string;
  skeleton: string;
  start: number;
  end: number;
  /** True when a sentence break (។ ៕ ? ! . newline) sits between this unit and the previous one. */
  breakBefore: boolean;
  /**
   * For a Khmer syllable written with a final consonant: the syllable without it
   * (`head`, ending at `split`) and that consonant read as the start of a word (`tail`).
   * Khmer has no spaces, so ខែម|ករា may really be ខែ|មករា; windows try both readings.
   */
  head?: string;
  headSkeleton?: string;
  tail?: string;
  tailSkeleton?: string;
  split?: number;
}

const SENTENCE_BREAK = new Set(['។', '៕', '?', '!', '.', '\n', '\r']);

function isAsciiWordChar(c: number): boolean {
  return (c >= 0x61 && c <= 0x7a) || (c >= 0x30 && c <= 0x39);
}

function buildUnits(norm: string): Unit[] {
  const units: Unit[] = [];
  let pendingBreak = false;
  let i = 0;
  while (i < norm.length) {
    const c = norm.charCodeAt(i);
    if (isKhmerPhoneticChar(c)) {
      const runStart = i;
      while (i < norm.length && isKhmerPhoneticChar(norm.charCodeAt(i))) i++;
      const run = norm.slice(runStart, i);
      for (const syl of parseKhmerSyllables(run)) {
        if (!syl.phonetic) continue;
        const unit: Unit = {
          phonetic: syl.phonetic,
          skeleton: skeletonWord(syl.phonetic),
          start: runStart + syl.start,
          end: runStart + syl.end,
          breakBefore: pendingBreak,
        };
        if (syl.codaStart !== undefined && syl.codaStart > syl.start) {
          const head = syl.onset + syl.vowel;
          const tail = parseKhmerSyllables(run.slice(syl.codaStart, syl.end))[0]?.onset ?? '';
          if (head && tail) {
            unit.head = head;
            unit.headSkeleton = skeletonWord(head);
            unit.tail = tail;
            unit.tailSkeleton = skeletonWord(tail);
            unit.split = runStart + syl.codaStart;
          }
        }
        units.push(unit);
        pendingBreak = false;
      }
      continue;
    }
    if (isAsciiWordChar(c)) {
      const start = i;
      while (i < norm.length && isAsciiWordChar(norm.charCodeAt(i))) i++;
      const phonetic = normalizeLatinWord(norm.slice(start, i));
      if (phonetic) {
        units.push({ phonetic, skeleton: skeletonWord(phonetic), start, end: i, breakBefore: pendingBreak });
        pendingBreak = false;
      }
      continue;
    }
    if (SENTENCE_BREAK.has(norm[i]!)) pendingBreak = true;
    i++;
  }
  return units;
}

interface Candidate {
  start: number; // in cleaned text
  end: number;
  score: number;
}

function collectCandidates(norm: string, units: Unit[], q: PreparedQuery, threshold: number): Candidate[] {
  const out: Candidate[] = [];
  // Doubled letters count once on both sides (ស្ស reads "ss", but people write "s").
  const single = (s: string): string => s.replace(/([a-z])\1+/g, '$1');
  const qPh = single(q.joinedPhonetic);
  const qSk = single(q.joinedSkeleton);

  // Exact spelling of the query anywhere (also catches partial Latin words).
  if (q.norm.length >= 2) {
    for (let at = norm.indexOf(q.norm); at !== -1; at = norm.indexOf(q.norm, at + 1)) {
      out.push({ start: at, end: at + q.norm.length, score: 0 });
    }
  }
  if (!qPh) return out;

  // Two consonants or fewer is weak evidence (ធ្នូ and ធានី are both "t-n"), so short
  // queries are judged on their whole sound and need a closer match.
  const shortQuery = qSk.length <= 2;
  const limit = threshold * Math.min(1, Math.max(0.6, qPh.length / 6));

  const maxLen = Math.ceil(qPh.length * 1.6) + 3;
  const minLen = Math.floor(qPh.length * 0.5);
  const qBits = q.maskBits;
  const minShared = qBits >= 3 ? Math.max(2, Math.floor(qBits * (1 - Math.min(0.85, threshold * 1.1)))) : qBits >= 2 ? 1 : 0;

  // Reading a syllable's final consonant as part of the next word is a fallback for when
  // the parser guessed the word boundary wrong; it must win clearly, not by a hair.
  const SPLIT_PENALTY = 0.06;
  const consider = (rawPh: string, rawSk: string, start: number, end: number, splits = 0): void => {
    if (rawPh.length < minLen || rawPh.length > maxLen) return;
    if (minShared > 0 && popcount32(computeCharMask(rawSk) & q.mask) < minShared) return;
    const ph = single(rawPh);
    let score: number;
    if (ph === qPh) score = 0.01;
    else if (shortQuery) {
      const longest = Math.max(ph.length, qPh.length) * 100;
      score = boundedPhoneticDistance(qPh, ph, longest) / longest;
    } else score = scoreStringPair(qPh, qSk, ph, single(rawSk), threshold);
    score += splits * SPLIT_PENALTY;
    if (score <= limit) out.push({ start, end, score });
  };

  for (let i = 0; i < units.length; i++) {
    const first = units[i]!;
    // Start at the whole first syllable, or only at its final consonant.
    const starts: [string, string, number][] = [[first.phonetic, first.skeleton, first.start]];
    if (first.tail) starts.push([first.tail, first.tailSkeleton!, first.split!]);

    for (const [ph0, sk0, start] of starts) {
      const startSplit = start === first.start ? 0 : 1;
      let ph = ph0;
      let sk = sk0;
      consider(ph, sk, start, first.end, startSplit);
      if (!startSplit && first.head) consider(first.head, first.headSkeleton!, start, first.split!, 1);
      for (let j = i + 1; j < units.length; j++) {
        const u = units[j]!;
        if (u.breakBefore) break;
        // End before the last syllable's final consonant, or after the whole syllable.
        if (u.head) consider(ph + u.head, sk + u.headSkeleton!, start, u.split!, startSplit + 1);
        ph += u.phonetic;
        sk += u.skeleton;
        if (ph.length > maxLen) break;
        consider(ph, sk, start, u.end, startSplit);
      }
    }
  }
  return out;
}

/** Keep the best candidates that don't overlap, in text order. */
function pickBest(cands: Candidate[]): Candidate[] {
  cands.sort((a, b) => a.score - b.score || a.end - a.start - (b.end - b.start) || a.start - b.start);
  const kept: Candidate[] = [];
  for (const c of cands) {
    if (!kept.some((k) => c.start < k.end && k.start < c.end)) kept.push(c);
  }
  return kept.sort((a, b) => a.start - b.start);
}

function toOriginal(original: string, map: number[], c: Candidate): KhmerTextMatch {
  let start = Infinity;
  let end = -1;
  for (let k = c.start; k < c.end; k++) {
    const o = map[k]!;
    if (o < start) start = o;
    if (o > end) end = o;
  }
  end += 1;
  // Never cut a letter cluster: a vowel sign, sign or subscript belongs with its base.
  const inCluster = (i: number): boolean => /\p{M}/u.test(original[i]!) || original[i - 1] === '\u17D2';
  while (start > 0 && inCluster(start)) start--;
  while (end < original.length && inCluster(end)) end++;
  return { start, end, score: Math.round(c.score * 10000) / 10000, text: original.slice(start, end) };
}

function findInPrepared(original: string, query: string, threshold: number): KhmerTextMatch[] {
  if (!original || !query.trim()) return [];
  const { text: norm, map } = normalizeWithMap(original);
  const q = prepareQuery(query, threshold);
  if (!q) return [];
  const units = buildUnits(norm);
  return pickBest(collectCandidates(norm, units, q, threshold)).map((c) => toOriginal(original, map, c));
}

/**
 * Find every place in `text` that sounds like `query`, with positions in the original
 * `text` so you can highlight them. Works on any length of text: a name, a sentence,
 * a page or a whole document. Matches never cross a sentence break (។ ? ! . or a new line).
 *
 * @example
 * findMatches('ខ្ញុំចង់ទៅភ្នំពេញ។', 'pnom pen')
 * // [{ start: 10, end: 17, score: 0.04, text: 'ភ្នំពេញ' }]
 */
export function findMatches(text: string, query: string, options: FindMatchesOptions = {}): KhmerTextMatch[] {
  const found = findInPrepared(text, query, options.threshold ?? 0.25);
  return options.limit !== undefined && options.limit >= 0 ? found.slice(0, options.limit) : found;
}

/** Matches whose score is close to the best one; weaker leftovers would only add noise. */
function nearBest(found: KhmerTextMatch[]): KhmerTextMatch[] {
  if (found.length === 0) return found;
  const best = Math.min(...found.map((m) => m.score));
  return found.filter((m) => m.score <= best + 0.1);
}

/**
 * Ranges to highlight for a record that already matched. A one-word query highlights
 * where it sounds best; a several-word query highlights the whole phrase when it matches
 * almost exactly, otherwise the best place for each word.
 * @internal
 */
export function matchRanges(text: string, query: string, threshold: number): KhmerTextRange[] {
  const words = query.trim().split(/\s+/).filter(Boolean);
  const whole = nearBest(findInPrepared(text, query, threshold));
  const wholeIsTight = whole.some((m) => m.score <= 0.06);
  if (words.length < 2 || wholeIsTight) return whole.map(({ start, end }) => ({ start, end }));

  const ranges: KhmerTextRange[] = [];
  for (const w of words) {
    const best = findInPrepared(text, w, threshold + 0.1).sort((a, b) => a.score - b.score)[0];
    if (best && !ranges.some((r) => best.start < r.end && r.start < best.end)) {
      ranges.push({ start: best.start, end: best.end });
    }
  }
  if (ranges.length === 0) return whole.map(({ start, end }) => ({ start, end }));
  return ranges.sort((a, b) => a.start - b.start);
}

export interface HighlightOptions {
  /** Inserted before each match. Default: `'<mark>'`. */
  open?: string;
  /** Inserted after each match. Default: `'</mark>'`. */
  close?: string;
  /** Escape `& < > " '` in the text so the result is safe HTML. Default: `true`. */
  escapeHtml?: boolean;
}

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtmlText = (s: string): string => s.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]!);

/**
 * Wrap the given ranges of `text` in markers, e.g. `<mark>…</mark>`.
 * Overlapping or touching ranges are merged.
 *
 * @example
 * const text = 'ខ្ញុំចង់ទៅភ្នំពេញ';
 * highlight(text, findMatches(text, 'phnom penh'));
 * // 'ខ្ញុំចង់ទៅ<mark>ភ្នំពេញ</mark>'
 */
export function highlight(
  text: string,
  ranges: readonly KhmerTextRange[],
  options: HighlightOptions = {},
): string {
  const { open = '<mark>', close = '</mark>', escapeHtml = true } = options;
  const esc = escapeHtml ? escapeHtmlText : (s: string) => s;
  const sorted = ranges
    .map((r) => ({ start: Math.max(0, r.start), end: Math.min(text.length, r.end) }))
    .filter((r) => r.end > r.start)
    .sort((a, b) => a.start - b.start);
  let out = '';
  let pos = 0;
  let i = 0;
  while (i < sorted.length) {
    const start = Math.max(sorted[i]!.start, pos);
    let end = sorted[i]!.end;
    i++;
    while (i < sorted.length && sorted[i]!.start <= end) {
      end = Math.max(end, sorted[i]!.end);
      i++;
    }
    if (end <= start) continue;
    out += esc(text.slice(pos, start)) + open + esc(text.slice(start, end)) + close;
    pos = end;
  }
  return out + esc(text.slice(pos));
}
