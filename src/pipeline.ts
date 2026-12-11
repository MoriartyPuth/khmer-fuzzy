import { normalizeKhmer, type NormalizeKhmerOptions } from './normalizer.js';
import { toArabicDigits, toKhmerDigits } from './numbers.js';
import { toPhonetic, toSkeleton } from './search.js';
import { splitClusters, type SplitClustersOptions } from './syllables.js';

/**
 * A single text transform function used in `KhmerPipeline`.
 */
export type TextTransform = (text: string) => string;

/**
 * Composable, immutable pipeline for chaining built-in Khmer transforms and custom functions.
 */
export class KhmerPipeline {
  private readonly steps: readonly TextTransform[];

  constructor(steps: readonly TextTransform[] = []) {
    this.steps = [...steps];
  }

  /**
   * Create a new `KhmerPipeline` instance.
   */
  static create(steps: readonly TextTransform[] = []): KhmerPipeline {
    return new KhmerPipeline(steps);
  }

  /**
   * Append a custom transform function to the pipeline.
   */
  pipe(transform: TextTransform): KhmerPipeline {
    return new KhmerPipeline([...this.steps, transform]);
  }

  /**
   * Normalize Khmer Unicode text (NFC, split vowels, double coeng, zero-width chars).
   */
  normalize(options?: NormalizeKhmerOptions): KhmerPipeline {
    return this.pipe((text) => normalizeKhmer(text, options));
  }

  /**
   * Convert ASCII digits (`0`-`9`) to Khmer digits (`០`-`៩`).
   */
  toKhmerDigits(): KhmerPipeline {
    return this.pipe((text) => toKhmerDigits(text));
  }

  /**
   * Convert Khmer digits (`០`-`៩`) to ASCII digits (`0`-`9`).
   */
  toArabicDigits(): KhmerPipeline {
    return this.pipe((text) => toArabicDigits(text));
  }

  /**
   * Convert Khmer or Khmerglish text into its unified phonetic representation.
   */
  toPhonetic(): KhmerPipeline {
    return this.pipe((text) => toPhonetic(text));
  }

  /**
   * Reduce text (or phonetic output) to a consonant-dominant phonetic skeleton.
   */
  toSkeleton(): KhmerPipeline {
    return this.pipe((text) => toSkeleton(text));
  }

  /**
   * Trim leading and trailing whitespace.
   */
  trim(): KhmerPipeline {
    return this.pipe((text) => text.trim());
  }

  /**
   * Convert Latin characters to lowercase.
   */
  lowercase(): KhmerPipeline {
    return this.pipe((text) => text.toLowerCase());
  }

  /**
   * Replace matches of a pattern with a replacement string.
   */
  replace(pattern: string | RegExp, replacement: string): KhmerPipeline {
    return this.pipe((text) => text.replace(pattern, replacement));
  }

  /**
   * Execute all pipeline transforms sequentially on an input string.
   */
  run(input: string): string {
    let current = input;
    for (let i = 0; i < this.steps.length; i++) {
      current = this.steps[i]!(current);
    }
    return current;
  }

  /**
   * Execute the pipeline on an array of input strings.
   */
  runAll(inputs: readonly string[]): string[] {
    return inputs.map((item) => this.run(item));
  }

  /**
   * Run the pipeline and segment the resulting text into orthographic Khmer syllable clusters.
   */
  toClusters(input: string, options?: SplitClustersOptions): string[] {
    return splitClusters(this.run(input), options);
  }
}
