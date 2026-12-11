import { COENG, isKhmerConsonant, scanCluster, type ClusterScan } from './cluster.js';
import { normalizeKhmer } from './normalizer.js';
import { toArabicDigits } from './numbers.js';

/**
 * Khmer register series (1 = First Series / A-series, 2 = Second Series / O-series).
 */
export type KhmerSeries = 1 | 2;

/**
 * Parsed phonological representation of a single Khmer syllable.
 */
export interface KhmerSyllable {
  /** Original Khmer substring for this syllable. */
  raw: string;
  /** Phonetic onset consonant(s). */
  onset: string;
  /** Resolved register series after cluster sonorant inheritance and shifters. */
  register: KhmerSeries;
  /** Phonetic vowel nucleus. */
  vowel: string;
  /** Phonetic coda consonant. */
  coda: string;
  /** Combined phonetic form (`onset + vowel + coda`). */
  phonetic: string;
}

interface ConsonantInfo {
  series: KhmerSeries;
  onset: string;
  coda: string;
  sonorant: boolean;
  canBeCoda: boolean;
}

// 33 Khmer consonants: U+1780 .. U+17A2
const CONSONANTS: ReadonlyMap<number, ConsonantInfo> = new Map([
  [0x1780, { series: 1, onset: 'k', coda: 'k', sonorant: false, canBeCoda: true }], // ក
  [0x1781, { series: 1, onset: 'kh', coda: 'k', sonorant: false, canBeCoda: true }], // ខ
  [0x1782, { series: 2, onset: 'k', coda: 'k', sonorant: false, canBeCoda: true }], // គ
  [0x1783, { series: 2, onset: 'kh', coda: 'k', sonorant: false, canBeCoda: true }], // ឃ
  [0x1784, { series: 2, onset: 'ng', coda: 'ng', sonorant: true, canBeCoda: true }], // ង
  [0x1785, { series: 1, onset: 'ch', coda: 'ch', sonorant: false, canBeCoda: true }], // ច
  [0x1786, { series: 1, onset: 'chh', coda: 'ch', sonorant: false, canBeCoda: true }], // ឆ
  [0x1787, { series: 2, onset: 'ch', coda: 'ch', sonorant: false, canBeCoda: true }], // ជ
  [0x1788, { series: 2, onset: 'chh', coda: 'ch', sonorant: false, canBeCoda: true }], // ឈ
  [0x1789, { series: 2, onset: 'nh', coda: 'nh', sonorant: true, canBeCoda: true }], // ញ
  [0x178a, { series: 1, onset: 'd', coda: 't', sonorant: false, canBeCoda: true }], // ដ
  [0x178b, { series: 1, onset: 'th', coda: 't', sonorant: false, canBeCoda: true }], // ឋ
  [0x178c, { series: 2, onset: 'd', coda: 't', sonorant: false, canBeCoda: true }], // ឌ
  [0x178d, { series: 2, onset: 'th', coda: 't', sonorant: false, canBeCoda: true }], // ឍ
  [0x178e, { series: 1, onset: 'n', coda: 'n', sonorant: true, canBeCoda: true }], // ណ
  [0x178f, { series: 1, onset: 't', coda: 't', sonorant: false, canBeCoda: true }], // ត
  [0x1790, { series: 1, onset: 'th', coda: 't', sonorant: false, canBeCoda: true }], // ថ
  [0x1791, { series: 2, onset: 't', coda: 't', sonorant: false, canBeCoda: true }], // ទ
  [0x1792, { series: 2, onset: 'th', coda: 't', sonorant: false, canBeCoda: true }], // ធ
  [0x1793, { series: 2, onset: 'n', coda: 'n', sonorant: true, canBeCoda: true }], // ន
  [0x1794, { series: 1, onset: 'b', coda: 'p', sonorant: false, canBeCoda: true }], // ប
  [0x1795, { series: 1, onset: 'ph', coda: 'p', sonorant: false, canBeCoda: true }], // ផ
  [0x1796, { series: 2, onset: 'p', coda: 'p', sonorant: false, canBeCoda: true }], // ព
  [0x1797, { series: 2, onset: 'ph', coda: 'p', sonorant: false, canBeCoda: true }], // ភ
  [0x1798, { series: 2, onset: 'm', coda: 'm', sonorant: true, canBeCoda: true }], // ម
  [0x1799, { series: 2, onset: 'y', coda: 'i', sonorant: true, canBeCoda: true }], // យ
  [0x179a, { series: 2, onset: 'r', coda: 'r', sonorant: true, canBeCoda: true }], // រ
  [0x179b, { series: 2, onset: 'l', coda: 'l', sonorant: true, canBeCoda: true }], // ល
  [0x179c, { series: 2, onset: 'v', coda: 'v', sonorant: true, canBeCoda: true }], // វ
  [0x179d, { series: 1, onset: 's', coda: 'h', sonorant: false, canBeCoda: true }], // ឝ
  [0x179e, { series: 1, onset: 's', coda: 'h', sonorant: false, canBeCoda: true }], // ឞ
  [0x179f, { series: 1, onset: 's', coda: 'h', sonorant: false, canBeCoda: true }], // ស
  [0x17a0, { series: 1, onset: 'h', coda: '', sonorant: false, canBeCoda: false }], // ហ
  [0x17a1, { series: 1, onset: 'l', coda: 'l', sonorant: true, canBeCoda: true }], // ឡ
  [0x17a2, { series: 1, onset: '', coda: '', sonorant: false, canBeCoda: false }], // អ
]);

const INDEPENDENT_VOWELS: ReadonlyMap<number, string> = new Map([
  [0x17a3, 'a'], // ឣ (deprecated)
  [0x17a4, 'a'], // ឤ (deprecated)
  [0x17a5, 'ei'], // ឥ
  [0x17a6, 'ei'], // ឦ
  [0x17a7, 'o'], // ឧ
  [0x17a8, 'ok'], // ឨ (deprecated)
  [0x17a9, 'u'], // ឩ
  [0x17aa, 'ov'], // ឪ
  [0x17ab, 'roe'], // ឫ
  [0x17ac, 'roe'], // ឬ
  [0x17ad, 'loe'], // ឭ
  [0x17ae, 'loe'], // ឮ
  [0x17af, 'ae'], // ឯ
  [0x17b0, 'ai'], // ឰ
  [0x17b1, 'ao'], // ឱ
  [0x17b2, 'ao'], // ឲ
  [0x17b3, 'au'], // ឳ
]);

const VOWEL_MAP_S1: ReadonlyMap<number, string> = new Map([
  [0x17b6, 'a'], // ា
  [0x17b7, 'e'], // ិ
  [0x17b8, 'ei'], // ី
  [0x17b9, 'oe'], // ឹ
  [0x17ba, 'oe'], // ឺ
  [0x17bb, 'o'], // ុ
  [0x17bc, 'u'], // ូ
  [0x17bd, 'uo'], // ួ
  [0x17be, 'ae'], // ើ
  [0x17bf, 'oe'], // ឿ
  [0x17c0, 'ie'], // ៀ
  [0x17c1, 'e'], // េ
  [0x17c2, 'ae'], // ែ
  [0x17c3, 'ai'], // ៃ
  [0x17c4, 'ao'], // ោ
  [0x17c5, 'au'], // ៅ
]);

const VOWEL_MAP_S2: ReadonlyMap<number, string> = new Map([
  [0x17b6, 'ea'], // ា
  [0x17b7, 'i'], // ិ
  [0x17b8, 'i'], // ី
  [0x17b9, 'u'], // ឹ
  [0x17ba, 'u'], // ឺ
  [0x17bb, 'u'], // ុ
  [0x17bc, 'u'], // ូ
  [0x17bd, 'uo'], // ួ
  [0x17be, 'oe'], // ើ
  [0x17bf, 'oe'], // ឿ
  [0x17c0, 'ie'], // ៀ
  [0x17c1, 'e'], // េ
  [0x17c2, 'e'], // ែ
  [0x17c3, 'ei'], // ៃ
  [0x17c4, 'o'], // ោ
  [0x17c5, 'ov'], // ៅ
]);

const SHIFTER_MUUSIKATOAN = 0x17c9; // ៉ -> forces Series 1
const SHIFTER_TRIISAP = 0x17ca; // ៊ -> forces Series 2
const NIKAHIT = 0x17c6; // ំ
const REAHMUK = 0x17c7; // ះ
const YUUKALEAPINTU = 0x17c8; // ៈ
const BANTOC = 0x17cb; // ់
const ROBAT = 0x17cc; // ៌
const TOANDAKHIAT = 0x17cd; // ៍ (silences consonant)
const SAMYOK_SANNYA = 0x17d0; // ័

function isPrimaryVowelCode(code: number): boolean {
  return (
    (code >= 0x17b6 && code <= 0x17c8) ||
    code === SAMYOK_SANNYA
  );
}

// Consonants that round Series-1 inherent vowel toward 'o' when acting as coda (ក ខ គ ឃ ង រ)
function roundsSeries1Inherent(codaCode: number): boolean {
  return (
    codaCode === 0x1780 ||
    codaCode === 0x1781 ||
    codaCode === 0x1782 ||
    codaCode === 0x1783 ||
    codaCode === 0x1784 ||
    codaCode === 0x179a
  );
}

// The phonology parser only starts syllables on consonants (independent vowels are
// handled separately), so treat any other base as "no cluster here".
function scanOrthographicCluster(text: string, start: number): ClusterScan | null {
  return isKhmerConsonant(text.charCodeAt(start)) ? scanCluster(text, start) : null;
}

function resolveClusterRegister(
  baseCode: number,
  subscripts: number[],
  attachments: number[],
): KhmerSeries {
  const baseInfo = CONSONANTS.get(baseCode)!;
  let series: KhmerSeries = baseInfo.series;

  // Sonorant inheritance in consonant clusters:
  // Obstruent subscripts establish their own register; sonorant subscripts inherit the preceding consonant's register.
  for (let i = 0; i < subscripts.length; i++) {
    const subInfo = CONSONANTS.get(subscripts[i]!);
    if (subInfo && !subInfo.sonorant) {
      series = subInfo.series;
    }
  }

  // Register shifters override cluster series
  for (let i = 0; i < attachments.length; i++) {
    const att = attachments[i]!;
    if (att === SHIFTER_MUUSIKATOAN) {
      series = 1;
    } else if (att === SHIFTER_TRIISAP) {
      series = 2;
    }
  }

  return series;
}

function resolveOnsetText(
  baseCode: number,
  subscripts: number[],
  attachments: number[],
): string {
  const baseInfo = CONSONANTS.get(baseCode)!;
  let baseOnset = baseInfo.onset;

  // ប (0x1794) shifts to 'p' with Muusikatoan (ប៉) or before sonorant/sibilant subscripts (ប្រ, ប្ល, ប្ស, ប្ន, ប្ម)
  if (baseCode === 0x1794) {
    if (attachments.includes(SHIFTER_MUUSIKATOAN)) {
      baseOnset = 'p';
    } else if (subscripts.length > 0) {
      const firstSub = subscripts[0]!;
      if (
        firstSub === 0x179a ||
        firstSub === 0x179b ||
        firstSub === 0x179f ||
        firstSub === 0x1793 ||
        firstSub === 0x1798
      ) {
        baseOnset = 'p';
      }
    }
  }

  // ហ + ្វ -> f
  if (baseCode === 0x17a0 && subscripts.length === 1 && subscripts[0] === 0x179c) {
    return 'f';
  }

  let out = baseOnset;
  for (let i = 0; i < subscripts.length; i++) {
    const subCode = subscripts[i]!;
    // Subscript ្ត (0x178F) voices to 'd' when not followed by subscript ្រ (e.g. សួស្តី, ស្តាប់, ប្តី, ក្តី vs ស្ត្រី)
    if (subCode === 0x178f && subscripts[i + 1] !== 0x179a) {
      out += 'd';
      continue;
    }
    const subInfo = CONSONANTS.get(subCode);
    if (subInfo) {
      out += subInfo.onset;
    }
  }
  return out;
}

function resolveVowelAndTrailing(
  attachments: number[],
  series: KhmerSeries,
  codaCode: number | null,
  codaHasBantoc = false,
): { vowel: string; extraCoda: string } {
  let primaryVowelCode: number | null = null;
  let hasNikahit = false;
  let hasReahmuk = false;
  let hasYuuk = false;
  let hasBantoc = false;
  let hasSamyok = false;

  for (let i = 0; i < attachments.length; i++) {
    const att = attachments[i]!;
    if (att >= 0x17b6 && att <= 0x17c5) {
      primaryVowelCode = att;
    } else if (att === NIKAHIT) {
      hasNikahit = true;
    } else if (att === REAHMUK) {
      hasReahmuk = true;
    } else if (att === YUUKALEAPINTU) {
      hasYuuk = true;
    } else if (att === BANTOC) {
      hasBantoc = true;
    } else if (att === SAMYOK_SANNYA) {
      hasSamyok = true;
    }
  }

  // Handle ាំ (ា + ំ)
  if (primaryVowelCode === 0x17b6 && hasNikahit) {
    return { vowel: series === 1 ? 'a' : 'oa', extraCoda: 'm' };
  }

  // Handle ុំ (ុ + ំ)
  if (primaryVowelCode === 0x17bb && hasNikahit) {
    return { vowel: series === 1 ? 'o' : 'om', extraCoda: series === 1 ? 'm' : '' };
  }

  // Handle standalone ំ (Nikahit)
  if (primaryVowelCode === null && hasNikahit) {
    return { vowel: series === 1 ? 'a' : 'o', extraCoda: 'm' };
  }

  // Handle ះ (Reahmuk) combinations: ះ, េះ, ោះ, ុះ, ិះ
  if (hasReahmuk) {
    if (primaryVowelCode === null) {
      return { vowel: series === 1 ? 'a' : 'ea', extraCoda: 'h' };
    }
    if (primaryVowelCode === 0x17c1) {
      return { vowel: 'e', extraCoda: 'h' }; // េះ
    }
    if (primaryVowelCode === 0x17c4) {
      return { vowel: 'o', extraCoda: 'h' }; // ោះ
    }
    if (primaryVowelCode === 0x17bb) {
      return { vowel: series === 1 ? 'o' : 'u', extraCoda: 'h' }; // ុះ
    }
    if (primaryVowelCode === 0x17b7) {
      return { vowel: series === 1 ? 'e' : 'i', extraCoda: 'h' }; // ិះ
    }
    const baseV =
      (series === 1 ? VOWEL_MAP_S1 : VOWEL_MAP_S2).get(primaryVowelCode) ?? '';
    return { vowel: baseV, extraCoda: 'h' };
  }

  // Handle Samyok Sannya (័)
  if (hasSamyok && primaryVowelCode === null) {
    if (codaCode === 0x1799) {
      // ័យ
      return { vowel: series === 1 ? 'a' : 'e', extraCoda: '' };
    }
    return { vowel: series === 1 ? 'a' : 'oa', extraCoda: '' };
  }

  if (primaryVowelCode !== null) {
    // ា + bantoc in Series 2 shortens toward 'oa' (e.g. គាត់ koat) vs Series 1 'a' (សាច់ sach).
    // Bantoc normally sits on the coda consonant (គា|ត់), so check both places.
    if (primaryVowelCode === 0x17b6 && (hasBantoc || codaHasBantoc)) {
      return { vowel: series === 1 ? 'a' : 'oa', extraCoda: '' };
    }
    const v =
      (series === 1 ? VOWEL_MAP_S1 : VOWEL_MAP_S2).get(primaryVowelCode) ?? '';
    return { vowel: v, extraCoda: '' };
  }

  if (hasYuuk) {
    return { vowel: series === 1 ? 'a' : 'ea', extraCoda: '' };
  }

  // Inherent vowel (no explicit vowel mark)
  if (series === 1) {
    if (codaCode !== null && roundsSeries1Inherent(codaCode)) {
      return { vowel: 'o', extraCoda: '' };
    }
    return { vowel: 'a', extraCoda: '' };
  }

  return { vowel: 'o', extraCoda: '' };
}

function hasExplicitVowel(attachments: number[]): boolean {
  for (let i = 0; i < attachments.length; i++) {
    const att = attachments[i]!;
    if (isPrimaryVowelCode(att) || att === ROBAT) return true;
  }
  return false;
}

/**
 * Parse a contiguous Khmer script run into phonological syllables (onset + register + vowel + coda).
 */
export function parseKhmerSyllables(khmerRun: string): KhmerSyllable[] {
  const syllables: KhmerSyllable[] = [];
  const len = khmerRun.length;
  let i = 0;

  while (i < len) {
    // A syllable may start on a subscript when the consonant above it closed the
    // previous syllable (ប|ញ្ចុក, ក|ញ្ញា): skip the ្ and read the subscript as the onset.
    const rawStart = i;
    if (
      khmerRun.charCodeAt(i) === COENG &&
      i + 1 < len &&
      isKhmerConsonant(khmerRun.charCodeAt(i + 1))
    ) {
      i++;
    }

    const code = khmerRun.charCodeAt(i);

    if (code >= 0x17a3 && code <= 0x17b3) {
      // Independent vowel
      const v = INDEPENDENT_VOWELS.get(code) ?? '';
      const rawChar = khmerRun[i]!;
      syllables.push({
        raw: rawChar,
        onset: '',
        register: 1,
        vowel: v,
        coda: '',
        phonetic: v,
      });
      i++;
      continue;
    }

    const onsetScan = scanOrthographicCluster(khmerRun, i);
    if (!onsetScan) {
      i++;
      continue;
    }

    // If this entire cluster is silenced by Toandakhiat (៍), skip it
    if (onsetScan.attachments.includes(TOANDAKHIAT)) {
      i = onsetScan.nextIndex;
      continue;
    }

    const series = resolveClusterRegister(
      onsetScan.baseCode,
      onsetScan.subscripts,
      onsetScan.attachments,
    );
    const onset = resolveOnsetText(
      onsetScan.baseCode,
      onsetScan.subscripts,
      onsetScan.attachments,
    );

    let coda = '';
    let codaCode: number | null = null;
    let endIdx = onsetScan.nextIndex;

    // ំ (Nikahit) and ះ (Reahmuk) already close the syllable with their own coda
    // (-m / -h), so the following consonant always starts a new syllable
    // (e.g. ដំ|បង, កំ|ពង់, ព្រះ|សី).
    // Exception: ាំង is the vowel -ang with ង as its real coda (ឆ្នាំង, ខ្លាំង).
    const hasNikahit = onsetScan.attachments.includes(NIKAHIT);
    if (hasNikahit && onsetScan.attachments.includes(0x17b6)) {
      const ngScan = scanOrthographicCluster(khmerRun, onsetScan.nextIndex);
      if (
        ngScan &&
        ngScan.baseCode === 0x1784 &&
        ngScan.subscripts.length === 0 &&
        ngScan.attachments.every((a) => a === BANTOC)
      ) {
        const vowel = series === 1 ? 'a' : 'ea';
        syllables.push({
          raw: khmerRun.slice(rawStart, ngScan.nextIndex),
          onset,
          register: series,
          vowel,
          coda: 'ng',
          phonetic: `${onset}${vowel}ng`,
        });
        i = ngScan.nextIndex;
        continue;
      }
    }

    const isClosedBySign = hasNikahit || onsetScan.attachments.includes(REAHMUK);

    let codaHasBantoc = false;
    // Set when the coda comes from a mid-word split; the inherent vowel of such a
    // non-final syllable stays "a" (អក|សរ aksor, អង|គរ angkor), not "o" like final បង bong.
    let isMidWordCoda = false;

    // Look ahead to check if the next consonant acts as a coda of this syllable
    const nextScan = isClosedBySign ? null : scanOrthographicCluster(khmerRun, onsetScan.nextIndex);
    if (nextScan) {
      if (nextScan.attachments.includes(TOANDAKHIAT)) {
        // Silent final consonant marked with ៍ (e.g. ហ៍, ន៍, យ៍, ធិ៍): absorb and skip
        endIdx = nextScan.nextIndex;
      } else {
        const nextInfo = CONSONANTS.get(nextScan.baseCode);
        const nextHasVowel = hasExplicitVowel(nextScan.attachments);
        const nextHasShifter =
          nextScan.attachments.includes(SHIFTER_MUUSIKATOAN) ||
          nextScan.attachments.includes(SHIFTER_TRIISAP);
        const nextHasSubscript = nextScan.subscripts.length > 0;
        const nextHasBantoc = nextScan.attachments.includes(BANTOC);
        const nextIsRobat = nextScan.attachments.includes(ROBAT);

        const isGeminateOrSilentSubscript =
          nextHasSubscript &&
          (nextScan.baseCode === nextScan.subscripts[0] ||
            nextScan.nextIndex === len ||
            (CONSONANTS.get(nextScan.subscripts[0]!)?.sonorant ?? false));

        // Next consonant is a coda if:
        // 1. It can act as a coda and has no vowel/shifter, AND
        // 2. Either it has no subscript (e.g. រាប, ពេញ, វែង, ពង់, ចាម, អរ),
        //    OR it has Bantoc (់) / Robat (៌),
        //    OR it is a geminate/silent coda cluster (e.g. សិស្ស, មិត្ត, សត្វ, ពាក្យ, ពុទ្ធ).
        const canBeCodaCluster =
          (nextInfo?.canBeCoda ?? false) &&
          !nextHasVowel &&
          !nextHasShifter &&
          (!nextHasSubscript || nextHasBantoc || isGeminateOrSilentSubscript);

        // Bantoc (់) and Robat (៌) always mark the next cluster as this syllable's coda.
        if (canBeCodaCluster || nextHasBantoc || nextIsRobat) {
          codaCode = nextScan.baseCode;
          codaHasBantoc = nextHasBantoc;
          coda = nextIsRobat ? '' : (nextInfo?.coda ?? '');
          endIdx = nextScan.nextIndex;
        } else if (
          // Mid-word split: when this syllable has no written vowel and the next cluster
          // has a subscript, the consonant above the ្ closes this syllable and the
          // subscript starts the next one (បញ្ចុក = បញ|ចុក, កម្ពុជា = កម|ពុ|ជា).
          // Only a bare consonant splits this way; a cluster that already has its own
          // subscript (ភូមិន្ទ|ភ្នំ) is a word ending, not the start of a split.
          nextHasSubscript &&
          !nextHasShifter &&
          (nextInfo?.canBeCoda ?? false) &&
          onsetScan.subscripts.length === 0 &&
          !hasExplicitVowel(onsetScan.attachments)
        ) {
          codaCode = nextScan.baseCode;
          coda = nextInfo?.coda ?? '';
          endIdx = onsetScan.nextIndex + 1; // stop at the ្ before the subscript
          isMidWordCoda = true;
        }
      }
    }

    const { vowel, extraCoda } = resolveVowelAndTrailing(
      onsetScan.attachments,
      series,
      isMidWordCoda ? null : codaCode,
      codaHasBantoc,
    );

    const finalCoda = extraCoda || coda;
    const phonetic = `${onset}${vowel}${finalCoda}`;

    syllables.push({
      raw: khmerRun.slice(rawStart, endIdx),
      onset,
      register: series,
      vowel,
      coda: finalCoda,
      phonetic,
    });

    i = endIdx;
  }

  return syllables;
}

/**
 * Normalize a single Latin ("Khmerglish") word into the shared phonetic space.
 */
function normalizeLatinWord(word: string): string {
  let s = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!s) return '';

  // Digraphs & Pali/Sanskrit equivalents
  s = s
    .replace(/ny/g, 'nh')
    .replace(/qu/g, 'k')
    .replace(/ck/g, 'k')
    .replace(/sh/g, 's')
    .replace(/bh/g, 'ph')
    .replace(/dh/g, 'th')
    .replace(/gh/g, 'k')
    // A lone "c" is the k sound in Khmerglish (calmette, cambodia); "ch" stays a digraph.
    .replace(/c(?!h)/g, 'k');

  // Khmerglish vowel normalizations (order is critical: our/ur before ou)
  s = s
    .replace(/uor(?![aeiouy])/g, 'uo')
    .replace(/our(?![aeiouy])/g, 'uo')
    .replace(/ur(?![aeiouy])/g, 'uo')
    .replace(/ey/g, 'ei')
    .replace(/ay/g, 'ai')
    .replace(/oy/g, 'oi')
    .replace(/uy/g, 'ui')
    .replace(/ou/g, 'u')
    .replace(/oo/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/eu/g, 'oe')
    .replace(/ua/g, 'uo')
    .replace(/aw/g, 'ao')
    .replace(/ow/g, 'ov')
    .replace(/ew/g, 'oe');

  // Consonant w -> v
  s = s.replace(/w/g, 'v');

  // Collapse repeated adjacent letters
  s = s.replace(/([a-z])\1+/g, '$1');

  return s;
}

function isKhmerPhoneticChar(code: number): boolean {
  return (code >= 0x1780 && code <= 0x17d3) || code === 0x17dd;
}

function isKhmerDigitCode(code: number): boolean {
  return code >= 0x17e0 && code <= 0x17e9;
}

/**
 * Convert Khmer Unicode text, informal Latin ("Khmerglish"), or mixed text
 * into a unified phonetic representation.
 */
export function toPhonetic(input: string): string {
  if (!input) return '';

  const normalized = toArabicDigits(normalizeKhmer(input));
  const outParts: string[] = [];
  const len = normalized.length;
  let i = 0;

  while (i < len) {
    const code = normalized.charCodeAt(i);

    if (isKhmerPhoneticChar(code)) {
      const start = i;
      while (i < len && isKhmerPhoneticChar(normalized.charCodeAt(i))) {
        i++;
      }
      const syllables = parseKhmerSyllables(normalized.slice(start, i));
      let joined = '';
      for (let s = 0; s < syllables.length; s++) {
        joined += syllables[s]!.phonetic;
      }
      if (joined) outParts.push(joined);
      continue;
    }

    if (isKhmerDigitCode(code)) {
      outParts.push(String(code - 0x17e0));
      i++;
      continue;
    }

    if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a) || (code >= 0x30 && code <= 0x39)) {
      const start = i;
      while (i < len) {
        const c = normalized.charCodeAt(i);
        if (
          (c >= 0x41 && c <= 0x5a) ||
          (c >= 0x61 && c <= 0x7a) ||
          (c >= 0x30 && c <= 0x39)
        ) {
          i++;
        } else {
          break;
        }
      }
      const normWord = normalizeLatinWord(normalized.slice(start, i));
      if (normWord) outParts.push(normWord);
      continue;
    }

    // Preserve word-boundary whitespace cleanly
    if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d || code === 0xa0) {
      if (outParts.length > 0 && outParts[outParts.length - 1] !== ' ') {
        outParts.push(' ');
      }
      i++;
      continue;
    }

    // Punctuation (Khmer khan/punctuation or ASCII punctuation) acts as soft separator if preceded by token
    if (outParts.length > 0 && outParts[outParts.length - 1] !== ' ') {
      outParts.push(' ');
    }
    i++;
  }

  return outParts.join('').trim();
}

function skeletonWord(phoneticWord: string): string {
  let s = phoneticWord.toLowerCase();
  if (!s) return '';

  // Normalize aspirated digraphs and palatal affricate
  s = s
    .replace(/chh/g, 'c')
    .replace(/ch/g, 'c')
    .replace(/kh/g, 'k')
    .replace(/ph/g, 'p')
    .replace(/th/g, 't')
    .replace(/nh/g, 'n');

  // Drop non-onset / trailing 'r' (e.g. phsar -> phsa, orkun -> okun)
  s = s.replace(/r(?![aeiou])/g, '');

  // Preserve leading vowel existence with 'a' placeholder
  const startsWithVowel = /^[aeiou]/.test(s);

  // Strip vowels
  s = s.replace(/[aeiou]/g, '');

  if (startsWithVowel) {
    s = 'a' + s;
  }

  return s;
}

/**
 * Reduce a phonetic string (or Khmer/Khmerglish input) to a consonant-dominant
 * phonetic skeleton for fast fuzzy matching and SQL/database indexing.
 */
export function toSkeleton(phonetic: string): string {
  if (!phonetic) return '';

  // If caller passed Khmer script directly, convert to phonetic first
  let source = phonetic;
  for (let i = 0; i < source.length; i++) {
    if (isKhmerPhoneticChar(source.charCodeAt(i))) {
      source = toPhonetic(source);
      break;
    }
  }

  const words = source.trim().split(/\s+/);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const sk = skeletonWord(words[i]!);
    if (sk) out.push(sk);
  }
  return out.join(' ');
}

// ============================================================================
// Fuzzy Search Engine: createKhmerSearch<T>
// ============================================================================

/**
 * Weighted field specification for `createKhmerSearch`.
 */
export interface KhmerSearchKeyOption<T> {
  name: (keyof T & string) | (string & {});
  /**
   * Relative importance of this field (must be > 0). Default: `1`.
   * Matches on lower-weight fields score up to `0.2` worse than the same match on the
   * highest-weight field, scaled by `1 - weight / maxWeight`.
   */
  weight?: number;
}

/**
 * Key definition accepted by `createKhmerSearch` (string field path or weighted object).
 */
export type KhmerSearchKey<T> = (keyof T & string) | (string & {}) | KhmerSearchKeyOption<T>;

/**
 * Configuration options for `createKhmerSearch`.
 */
export interface KhmerSearchOptions<T> {
  /** Fields to index and search. Omit when searching `string[]`. */
  keys?: KhmerSearchKey<T>[];
  /** Match score cutoff in `[0, 1]` where `0` is exact and `1` matches anything. Default: `0.45`. */
  threshold?: number;
  /** Maximum number of results to return. Default: `50`. */
  limit?: number;
}

/**
 * Search match item returned by `search()`.
 */
export interface KhmerSearchResult<T> {
  item: T;
  /** Match score in `[0, 1]`, lower is better (`0` = exact match). */
  score: number;
  /** Original index of the item in the indexed dataset. */
  refIndex: number;
  /** Name of the field that produced the best score (for object datasets). */
  matchedField?: string;
}

/**
 * Search override options passed per `.search(query, options)` call.
 */
export interface KhmerSearchCallOptions {
  threshold?: number;
  limit?: number;
}

/**
 * Search engine instance returned by `createKhmerSearch`.
 */
export interface KhmerSearchIndex<T> {
  search(query: string, options?: KhmerSearchCallOptions): KhmerSearchResult<T>[];
  add(item: T): void;
  addAll(items: readonly T[]): void;
  remove(predicate: (item: T, refIndex: number) => boolean): number;
  size(): number;
}

interface IndexedToken {
  phonetic: string;
  skeleton: string;
  charMask: number;
}

interface IndexedSpan {
  phonetic: string;
  skeleton: string;
  charMask: number;
  start: number;
  spanLen: number;
}

interface IndexedField {
  keyName: string;
  weight: number;
  norm: string;
  phoneticJoined: string;
  skeletonJoined: string;
  syllables: IndexedToken[];
  spans: IndexedSpan[];
  charMask: number;
}

interface IndexedRecord<T> {
  item: T;
  refIndex: number;
  fields: IndexedField[];
  combinedMask: number;
}

interface QueryToken {
  norm: string;
  phonetic: string;
  skeleton: string;
  mask: number;
  minSharedBits: number;
}

interface PreparedQuery {
  norm: string;
  joinedPhonetic: string;
  joinedSkeleton: string;
  tokens: QueryToken[];
  mask: number;
  maskBits: number;
}

// Module-level scratch buffer for zero-allocation bounded Levenshtein
let dpPrev = new Int32Array(256);
let dpCurr = new Int32Array(256);

function ensureDpCapacity(needed: number): void {
  if (needed > dpPrev.length) {
    const nextSize = Math.max(needed, dpPrev.length * 2);
    dpPrev = new Int32Array(nextSize);
    dpCurr = new Int32Array(nextSize);
  }
}

function isVowelAscii(ch: number): boolean {
  return ch === 0x61 || ch === 0x65 || ch === 0x69 || ch === 0x6f || ch === 0x75;
}

function substitutionCost(a: number, b: number): number {
  if (a === b) return 0;
  // Low substitution cost between coda -s and -h (e.g. khpos vs khpoh)
  if ((a === 0x73 && b === 0x68) || (a === 0x68 && b === 0x73)) return 30;
  // Vowel drift in Khmerglish (a/o/e/i/u)
  if (isVowelAscii(a) && isVowelAscii(b)) return 35;
  // Voicing / stop pairs in Khmerglish (b/p, d/t, g/k)
  if (
    (a === 0x62 && b === 0x70) ||
    (a === 0x70 && b === 0x62) ||
    (a === 0x64 && b === 0x74) ||
    (a === 0x74 && b === 0x64)
  ) {
    return 55;
  }
  return 100;
}

/**
 * Weighted Levenshtein distance scaled by 100, bounded by `maxScaledCost`.
 * Returns `maxScaledCost + 1` immediately when exceeded.
 */
function boundedPhoneticDistance(a: string, b: string, maxScaledCost: number): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n * 100 <= maxScaledCost ? n * 100 : maxScaledCost + 1;
  if (n === 0) return m * 100 <= maxScaledCost ? m * 100 : maxScaledCost + 1;
  if (Math.abs(m - n) * 100 > maxScaledCost) return maxScaledCost + 1;

  ensureDpCapacity(n + 1);
  for (let j = 0; j <= n; j++) {
    dpPrev[j] = j * 100;
  }

  for (let i = 1; i <= m; i++) {
    const ca = a.charCodeAt(i - 1);
    dpCurr[0] = i * 100;
    let rowMin = dpCurr[0]!;

    for (let j = 1; j <= n; j++) {
      const cb = b.charCodeAt(j - 1);
      const del = dpPrev[j]! + 100;
      const ins = dpCurr[j - 1]! + 100;
      const sub = dpPrev[j - 1]! + substitutionCost(ca, cb);
      const best = del < ins ? (del < sub ? del : sub) : ins < sub ? ins : sub;
      dpCurr[j] = best;
      if (best < rowMin) rowMin = best;
    }

    if (rowMin > maxScaledCost) {
      return maxScaledCost + 1;
    }

    const tmp = dpPrev;
    dpPrev = dpCurr;
    dpCurr = tmp;
  }

  const finalCost = dpPrev[n]!;
  return finalCost <= maxScaledCost ? finalCost : maxScaledCost + 1;
}

function computeCharMask(str: string): number {
  let mask = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c >= 0x61 && c <= 0x7a) {
      mask |= 1 << (c - 0x61);
    } else if (c >= 0x30 && c <= 0x39) {
      mask |= 1 << (26 + (c % 6));
    }
  }
  return mask;
}

function popcount32(x: number): number {
  let v = x | 0;
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function readNestedField(obj: unknown, path: string): string {
  if (typeof obj === 'string') return obj;
  if (obj === null || typeof obj !== 'object') return '';

  const record = obj as Record<string, unknown>;
  if (!path.includes('.')) {
    const val = record[path];
    return val === null || val === undefined ? '' : String(val);
  }

  const parts = path.split('.');
  let cur: unknown = obj;
  for (let i = 0; i < parts.length; i++) {
    if (cur === null || typeof cur !== 'object') return '';
    cur = (cur as Record<string, unknown>)[parts[i]!];
  }
  return cur === null || cur === undefined ? '' : String(cur);
}

function buildIndexedTokens(normalizedText: string): IndexedToken[] {
  const tokens: IndexedToken[] = [];
  const len = normalizedText.length;
  let i = 0;

  while (i < len) {
    const c = normalizedText.charCodeAt(i);
    if (isKhmerPhoneticChar(c)) {
      const start = i;
      while (i < len && isKhmerPhoneticChar(normalizedText.charCodeAt(i))) {
        i++;
      }
      const syls = parseKhmerSyllables(normalizedText.slice(start, i));
      for (let s = 0; s < syls.length; s++) {
        const p = syls[s]!.phonetic;
        if (p) {
          const sk = skeletonWord(p);
          tokens.push({ phonetic: p, skeleton: sk, charMask: computeCharMask(sk) });
        }
      }
      continue;
    }

    if (isKhmerDigitCode(c)) {
      const d = String(c - 0x17e0);
      tokens.push({ phonetic: d, skeleton: d, charMask: computeCharMask(d) });
      i++;
      continue;
    }

    if ((c >= 0x61 && c <= 0x7a) || (c >= 0x30 && c <= 0x39)) {
      const start = i;
      while (i < len) {
        const ch = normalizedText.charCodeAt(i);
        if ((ch >= 0x61 && ch <= 0x7a) || (ch >= 0x30 && ch <= 0x39)) {
          i++;
        } else {
          break;
        }
      }
      const p = normalizeLatinWord(normalizedText.slice(start, i));
      if (p) {
        const sk = skeletonWord(p);
        tokens.push({ phonetic: p, skeleton: sk, charMask: computeCharMask(sk) });
      }
      continue;
    }

    i++;
  }

  return tokens;
}

function indexField(keyName: string, weight: number, rawValue: string): IndexedField {
  const norm = toArabicDigits(normalizeKhmer(rawValue)).trim().toLowerCase();
  const syllables = buildIndexedTokens(norm);

  let phoneticJoined = '';
  for (let i = 0; i < syllables.length; i++) {
    phoneticJoined += syllables[i]!.phonetic;
  }
  const skeletonJoined = skeletonWord(phoneticJoined);
  const charMask = computeCharMask(skeletonJoined);

  // Precompute 1..3-syllable spans once at index time so search() does zero string allocations
  const spans: IndexedSpan[] = [];
  const maxSpan = Math.min(3, syllables.length);
  for (let start = 0; start < syllables.length; start++) {
    let spanPhon = '';
    let spanSkel = '';
    let spanMask = 0;
    for (let spanLen = 1; spanLen <= maxSpan && start + spanLen <= syllables.length; spanLen++) {
      const syl = syllables[start + spanLen - 1]!;
      spanPhon += syl.phonetic;
      spanSkel += syl.skeleton;
      spanMask |= syl.charMask;
      spans.push({
        phonetic: spanPhon,
        skeleton: spanSkel,
        charMask: spanMask,
        start,
        spanLen,
      });
    }
  }

  return {
    keyName,
    weight,
    norm,
    phoneticJoined,
    skeletonJoined,
    syllables,
    spans,
    charMask,
  };
}

function prepareQuery(query: string, threshold: number): PreparedQuery | null {
  const norm = toArabicDigits(normalizeKhmer(query)).trim().toLowerCase();
  if (!norm) return null;

  const rawWords = norm.split(/\s+/).filter(Boolean);
  const tokens: QueryToken[] = [];
  let joinedPhonetic = '';

  for (let i = 0; i < rawWords.length; i++) {
    const w = rawWords[i]!;
    const p = toPhonetic(w).replace(/\s+/g, '');
    const sk = toSkeleton(p).replace(/\s+/g, '');
    if (p || sk) {
      const tMask = computeCharMask(sk);
      const tBits = popcount32(tMask);
      const minSharedBits =
        tBits >= 4
          ? Math.max(1, Math.floor(tBits * (1 - Math.min(0.85, threshold * 1.15))))
          : tBits >= 2
            ? 1
            : 0;
      tokens.push({ norm: w, phonetic: p, skeleton: sk, mask: tMask, minSharedBits });
      joinedPhonetic += p;
    }
  }

  if (!joinedPhonetic && !norm) return null;

  const joinedSkeleton = skeletonWord(joinedPhonetic);
  const mask = computeCharMask(joinedSkeleton);

  return {
    norm,
    joinedPhonetic,
    joinedSkeleton,
    tokens,
    mask,
    maskBits: popcount32(mask),
  };
}

function scoreStringPair(
  qPhonetic: string,
  qSkeleton: string,
  tPhonetic: string,
  tSkeleton: string,
  threshold: number,
): number {
  if (!qPhonetic || !tPhonetic) return 1;

  if (qPhonetic === tPhonetic) return 0.01;
  if (tPhonetic.startsWith(qPhonetic) && qPhonetic.length >= 2) {
    return 0.04 + 0.04 * (1 - qPhonetic.length / tPhonetic.length);
  }

  let best = 1;
  const maxPhonLen = Math.max(qPhonetic.length, tPhonetic.length);
  const maxPhonCost = Math.floor(maxPhonLen * 100 * Math.min(0.95, threshold + 0.15));
  const phonLenDiffTooLarge = Math.abs(qPhonetic.length - tPhonetic.length) * 100 > maxPhonCost;

  let skelClose = false;
  if (qSkeleton && tSkeleton) {
    if (qSkeleton === tSkeleton) {
      skelClose = true;
      const phonDist = phonLenDiffTooLarge
        ? maxPhonCost + 1
        : boundedPhoneticDistance(qPhonetic, tPhonetic, maxPhonCost);
      const phonRatio = phonDist <= maxPhonCost ? phonDist / (maxPhonLen * 100) : 1;
      best = 0.03 + 0.08 * phonRatio;
      return best;
    } else if (tSkeleton.startsWith(qSkeleton) && qSkeleton.length >= 2) {
      skelClose = true;
      const phonDist = phonLenDiffTooLarge
        ? maxPhonCost + 1
        : boundedPhoneticDistance(qPhonetic, tPhonetic, maxPhonCost);
      const phonRatio = phonDist <= maxPhonCost ? phonDist / (maxPhonLen * 100) : 1;
      best = 0.08 + 0.05 * (1 - qSkeleton.length / tSkeleton.length) + 0.04 * phonRatio;
    } else {
      const maxSkelLen = Math.max(qSkeleton.length, tSkeleton.length);
      const maxSkelCost = Math.floor(maxSkelLen * 100 * Math.min(0.95, threshold + 0.15));
      const skelDist = boundedPhoneticDistance(qSkeleton, tSkeleton, maxSkelCost);
      if (skelDist <= maxSkelCost) {
        skelClose = true;
        const skelScore = skelDist / (maxSkelLen * 100) + 0.06;
        if (skelScore < best) best = skelScore;
      }
    }
  }

  // Only run full phonetic Levenshtein when lengths are compatible AND skeleton wasn't wildly off
  if (!phonLenDiffTooLarge && (skelClose || qPhonetic.length <= 4)) {
    const phonDist = boundedPhoneticDistance(qPhonetic, tPhonetic, maxPhonCost);
    if (phonDist <= maxPhonCost) {
      const phonRatio = phonDist / (maxPhonLen * 100);
      if (phonRatio < best) best = phonRatio;
    }
  }

  return best;
}

function scoreField(field: IndexedField, query: PreparedQuery, threshold: number): number {
  if (!field.norm) return 1;

  // Case 0: Direct raw string checks
  if (field.norm === query.norm) return 0;
  if (field.norm.startsWith(query.norm)) {
    return 0.02 + 0.02 * (1 - query.norm.length / field.norm.length);
  }
  if (query.norm.length >= 2) {
    const idx = field.norm.indexOf(query.norm);
    if (idx !== -1) {
      return 0.06 + 0.05 * (1 - query.norm.length / field.norm.length);
    }
  }

  // Case 1: Whole-string joined phonetic & skeleton comparison
  let best = scoreStringPair(
    query.joinedPhonetic,
    query.joinedSkeleton,
    field.phoneticJoined,
    field.skeletonJoined,
    threshold,
  );
  if (best <= 0.03) return best;

  // Also check phonetic substring containment for multi-syllable Khmer phrases
  if (query.joinedPhonetic.length >= 4 && field.phoneticJoined.includes(query.joinedPhonetic)) {
    const subScore = 0.07 + 0.04 * (1 - query.joinedPhonetic.length / field.phoneticJoined.length);
    if (subScore < best) best = subScore;
  }

  // Case 2: Token-to-syllable-span matching using precomputed spans
  const spans = field.spans;
  const sylCount = field.syllables.length;
  const qTokens = query.tokens;
  if (spans.length > 0 && qTokens.length > 0 && (qTokens.length > 1 || sylCount > 1)) {
    // Fast bitmask check: every query token must have plausible consonant overlap in this field
    for (let qi = 0; qi < qTokens.length; qi++) {
      const qt = qTokens[qi]!;
      if (qt.minSharedBits > 0) {
        const fieldOverlap = field.charMask & qt.mask;
        if (fieldOverlap === 0 || (qt.minSharedBits > 1 && popcount32(fieldOverlap) < qt.minSharedBits)) {
          return best;
        }
      }
    }

    let tokenScoreSum = 0;
    let prevMatchStart = -1;
    let outOfOrderCount = 0;
    let coveredSyllables = 0;
    let failedEarly = false;
    const maxTokenAllowed = threshold + 0.2;

    for (let qi = 0; qi < qTokens.length; qi++) {
      const qt = qTokens[qi]!;
      let bestTokenScore = 1;
      let bestStart = -1;
      let bestSpanLen = 1;
      const qtPhonLen = qt.phonetic.length;
      const qtSkelLen = qt.skeleton.length;
      const qtMask = qt.mask;
      const qtMinShared = qt.minSharedBits;

      for (let si = 0; si < spans.length; si++) {
        const span = spans[si]!;

        if (qtMinShared > 0) {
          const overlap = span.charMask & qtMask;
          if (overlap === 0 || (qtMinShared > 1 && popcount32(overlap) < qtMinShared)) {
            continue;
          }
        }

        const maxLenDiff = Math.ceil(Math.max(qtPhonLen, span.phonetic.length) * (threshold + 0.25));
        if (
          Math.abs(qtPhonLen - span.phonetic.length) > maxLenDiff &&
          Math.abs(qtSkelLen - span.skeleton.length) > maxLenDiff
        ) {
          continue;
        }

        const s =
          scoreStringPair(qt.phonetic, qt.skeleton, span.phonetic, span.skeleton, threshold + 0.15) +
          span.start * 0.005;

        if (s < bestTokenScore) {
          bestTokenScore = s;
          bestStart = span.start;
          bestSpanLen = span.spanLen;
          if (bestTokenScore <= 0.015) break;
        }
      }

      if (bestTokenScore > maxTokenAllowed) {
        failedEarly = true;
        break;
      }

      tokenScoreSum += bestTokenScore;
      coveredSyllables += bestSpanLen;
      if (bestStart !== -1) {
        if (bestStart < prevMatchStart) {
          outOfOrderCount++;
        }
        prevMatchStart = bestStart;
      }
    }

    if (!failedEarly) {
      let tokenAvg = tokenScoreSum / qTokens.length;
      if (outOfOrderCount > 0) {
        tokenAvg += 0.1 * outOfOrderCount;
      }
      const uncoveredRatio = Math.max(0, (sylCount - coveredSyllables) / sylCount);
      tokenAvg += uncoveredRatio * 0.04;

      if (tokenAvg < best) best = tokenAvg;
    }
  }

  return best;
}

/**
 * Score added to a match on a field with weight `w`: `WEIGHT_PENALTY * (1 - w / maxWeight)`.
 * The highest-weight field gets no penalty. With weights 2 and 1, an exact match on the
 * weight-1 field scores 0.1, so any closer match on the weight-2 field ranks first.
 */
const WEIGHT_PENALTY = 0.2;

/**
 * Create a zero-dependency Fuse.js-style Khmer phonetic & fuzzy search index.
 */
export function createKhmerSearch<T>(
  items: readonly T[],
  options: KhmerSearchOptions<T> = {},
): KhmerSearchIndex<T> {
  const defaultThreshold = options.threshold ?? 0.45;
  const defaultLimit = options.limit ?? 50;

  const normalizedKeys: { name: string; weight: number }[] = (options.keys ?? []).map((k) =>
    typeof k === 'string'
      ? { name: k, weight: 1 }
      : { name: String(k.name), weight: k.weight ?? 1 },
  );

  let maxWeight = 0;
  for (let i = 0; i < normalizedKeys.length; i++) {
    const { name, weight } = normalizedKeys[i]!;
    if (!Number.isFinite(weight) || weight <= 0) {
      throw new RangeError(`Key "${name}" has invalid weight ${String(weight)}; weights must be > 0`);
    }
    if (weight > maxWeight) maxWeight = weight;
  }

  const records: IndexedRecord<T>[] = [];
  let nextRefIndex = 0;

  function indexItem(item: T): IndexedRecord<T> {
    const fields: IndexedField[] = [];
    let combinedMask = 0;

    if (normalizedKeys.length === 0) {
      const f = indexField('', 1, typeof item === 'string' ? item : String(item));
      fields.push(f);
      combinedMask = f.charMask;
    } else {
      for (let i = 0; i < normalizedKeys.length; i++) {
        const keySpec = normalizedKeys[i]!;
        const val = readNestedField(item, keySpec.name);
        if (val) {
          const f = indexField(keySpec.name, keySpec.weight, val);
          fields.push(f);
          combinedMask |= f.charMask;
        }
      }
    }

    return {
      item,
      refIndex: nextRefIndex++,
      fields,
      combinedMask,
    };
  }

  for (let i = 0; i < items.length; i++) {
    records.push(indexItem(items[i]!));
  }

  return {
    search(query: string, callOptions: KhmerSearchCallOptions = {}): KhmerSearchResult<T>[] {
      const threshold = callOptions.threshold ?? defaultThreshold;
      const limit = callOptions.limit ?? defaultLimit;

      const prepared = prepareQuery(query, threshold);
      if (!prepared) return [];

      const qMask = prepared.mask;
      const qBits = prepared.maskBits;
      const minSharedBits =
        qBits >= 3 ? Math.max(2, Math.floor(qBits * (1 - Math.min(0.85, threshold * 1.1)))) : qBits >= 2 ? 1 : 0;

      const matches: KhmerSearchResult<T>[] = [];

      for (let i = 0; i < records.length; i++) {
        const rec = records[i]!;

        // Ultra-fast 32-bit consonant bitmask pre-filter
        if (minSharedBits > 0) {
          const shared = popcount32(rec.combinedMask & qMask);
          if (shared < minSharedBits) continue;
        }

        let bestScore = 1;
        let bestField: string | undefined;

        for (let fIdx = 0; fIdx < rec.fields.length; fIdx++) {
          const field = rec.fields[fIdx]!;
          const rawScore = scoreField(field, prepared, threshold);
          if (rawScore > threshold) continue;

          // Lower-weight fields are pushed down so a good match on the highest-weight
          // field outranks an exact match on a minor one (see WEIGHT_PENALTY).
          const weightPenalty =
            normalizedKeys.length > 1 ? WEIGHT_PENALTY * (1 - field.weight / maxWeight) : 0;
          const weightedScore = Math.min(1, rawScore + weightPenalty);

          if (weightedScore < bestScore) {
            bestScore = weightedScore;
            bestField = field.keyName || undefined;
          }
        }

        if (bestScore <= threshold) {
          const res: KhmerSearchResult<T> = {
            item: rec.item,
            score: Math.round(bestScore * 10000) / 10000,
            refIndex: rec.refIndex,
          };
          if (bestField !== undefined) {
            res.matchedField = bestField;
          }
          matches.push(res);
        }
      }

      matches.sort((a, b) => {
        if (a.score !== b.score) return a.score - b.score;
        return a.refIndex - b.refIndex;
      });

      return limit >= 0 && matches.length > limit ? matches.slice(0, limit) : matches;
    },

    add(item: T): void {
      records.push(indexItem(item));
    },

    addAll(newItems: readonly T[]): void {
      for (let i = 0; i < newItems.length; i++) {
        records.push(indexItem(newItems[i]!));
      }
    },

    remove(predicate: (item: T, refIndex: number) => boolean): number {
      let removed = 0;
      for (let i = records.length - 1; i >= 0; i--) {
        const rec = records[i]!;
        if (predicate(rec.item, rec.refIndex)) {
          records.splice(i, 1);
          removed++;
        }
      }
      return removed;
    },

    size(): number {
      return records.length;
    },
  };
}
