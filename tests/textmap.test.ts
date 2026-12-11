import { describe, expect, it } from 'vitest';
import { normalizeKhmer } from '../src/normalizer.js';
import { toArabicDigits } from '../src/numbers.js';
import { normalizeWithMap } from '../src/textmap.js';

const SAMPLES = [
  'ភ្នំពេញ',
  'សួ​ស្តី ២០២៦',
  'កេា​ះ',
  'ស្រ្តី ទិញ ត្រី',
  'ចំា ខ្ញំុ',
  'ក្្ក',
  'Café Phnom Penh, NUMBER 12',
  'emoji 🇰🇭 ok',
  'é combining',
  '',
];

const expected = (s: string) => toArabicDigits(normalizeKhmer(s)).replace(/[A-Z]/g, (c) => c.toLowerCase());

describe('normalizeWithMap', () => {
  it.each(SAMPLES)('matches normalizeKhmer for %j', (s) => {
    const { text, map } = normalizeWithMap(s);
    expect(text).toBe(expected(s));
    expect(map.length).toBe(text.length + 1);
    expect(map[text.length]).toBe(s.length);
    for (const i of map) expect(i).toBeGreaterThanOrEqual(0);
  });

  it('points cleaned characters back at the original text', () => {
    const original = 'សួ​ស្តី';
    const { text, map } = normalizeWithMap(original);
    // ស្តី in the cleaned text starts after the removed zero-width space
    const at = text.indexOf('ស្តី');
    expect(original.slice(map[at], map[at + 4])).toBe('ស្តី');
  });

  it('keeps reordered marks mapped to themselves', () => {
    const original = 'ស្រ្តី';
    const { text, map } = normalizeWithMap(original);
    expect(text).toBe('ស្ត្រី');
    for (let i = 0; i < text.length; i++) expect(original[map[i]!]).toBe(text[i]);
  });
});
