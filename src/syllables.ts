import { scanCluster } from './cluster.js';
import { normalizeKhmer } from './normalizer.js';

/**
 * Options for orthographic Khmer syllable clustering.
 */
export interface SplitClustersOptions {
  /** Normalize Khmer text before clustering (fixes split vowels, ZWSP, double coeng). Default: true. */
  normalize?: boolean;
  /** Include whitespace tokens in the output array. Default: true. */
  includeWhitespace?: boolean;
}

function isWhitespaceCode(code: number): boolean {
  return (
    code === 0x20 ||
    code === 0x09 ||
    code === 0x0a ||
    code === 0x0d ||
    code === 0x0c ||
    code === 0x0b ||
    code === 0xa0
  );
}

/**
 * Segment Khmer text into orthographic syllable clusters (consonant/independent-vowel base
 * plus any subscript coeng consonants, register shifters, dependent vowels, and signs).
 *
 * Non-Khmer characters and Khmer digits/punctuation are emitted as individual tokens so
 * joining the result reconstructs the normalized string when `includeWhitespace` is true.
 */
export function splitClusters(text: string, options: SplitClustersOptions = {}): string[] {
  const { normalize = true, includeWhitespace = true } = options;
  if (!text) return [];

  const source = normalize ? normalizeKhmer(text) : text;
  const clusters: string[] = [];
  const len = source.length;
  let i = 0;

  while (i < len) {
    const code = source.charCodeAt(i);

    if (isWhitespaceCode(code)) {
      if (includeWhitespace) {
        clusters.push(source[i]!);
      }
      i++;
      continue;
    }

    // Base consonant/independent vowel + subscripts + attached vowels and signs
    const cluster = scanCluster(source, i);
    if (cluster) {
      clusters.push(source.slice(i, cluster.nextIndex));
      i = cluster.nextIndex;
      continue;
    }

    // Handle surrogate pairs cleanly for non-BMP characters (e.g. emojis)
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < len) {
      const next = source.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        clusters.push(source.slice(i, i + 2));
        i += 2;
        continue;
      }
    }

    clusters.push(source[i]!);
    i++;
  }

  return clusters;
}
