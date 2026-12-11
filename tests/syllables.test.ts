import { describe, expect, it } from 'vitest';
import { splitClusters } from '../src/syllables.js';

describe('syllables / splitClusters', () => {
  it('segments Khmer words into orthographic clusters', () => {
    expect(splitClusters('សួស្តី')).toEqual(['សួ', 'ស្តី']);
    expect(splitClusters('ភ្នំពេញ')).toEqual(['ភ្នំ', 'ពេ', 'ញ']);
    expect(splitClusters('ស្ត្រី')).toEqual(['ស្ត្រី']);
    expect(splitClusters('កំពង់ចាម')).toEqual(['កំ', 'ព', 'ង់', 'ចា', 'ម']);
    expect(splitClusters('ប៉ុន្មាន')).toEqual(['ប៉ុ', 'ន្មា', 'ន']);
  });

  it('normalizes split vowels and ZWSP before clustering by default', () => {
    expect(splitClusters('ក\u17C1\u17B6\u200Bះ')).toEqual(['កោះ']);
  });

  it('preserves whitespace by default and can omit it', () => {
    expect(splitClusters('សួស្តី កម្ពុជា')).toEqual(['សួ', 'ស្តី', ' ', 'ក', 'ម្ពុ', 'ជា']);
    expect(splitClusters('សួស្តី កម្ពុជា', { includeWhitespace: false })).toEqual([
      'សួ',
      'ស្តី',
      'ក',
      'ម្ពុ',
      'ជា',
    ]);
  });

  it('handles mixed text, digits, and punctuation losslessly', () => {
    const input = 'ឆ្នាំ ២០២៦!';
    const clusters = splitClusters(input);
    expect(clusters.join('')).toBe(input);
    expect(clusters).toEqual(['ឆ្នាំ', ' ', '២', '០', '២', '៦', '!']);
  });
});
