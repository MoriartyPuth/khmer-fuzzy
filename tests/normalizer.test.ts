import { describe, expect, it } from 'vitest';
import { isKhmer, khmerRatio, normalizeKhmer, normalizeKhmerWithReport } from '../src/normalizer.js';

describe('normalizer', () => {
  it('strips zero-width characters by default', () => {
    expect(normalizeKhmer('សួ\u200Bស្តី\u200C\u200D\uFEFF')).toBe('សួស្តី');
  });

  it('can preserve zero-width characters when keepZeroWidth is true', () => {
    expect(normalizeKhmer('សួ\u200Bស្តី', { keepZeroWidth: true })).toBe('សួ\u200Bស្តី');
  });

  it('fixes split vowels េ+ា -> ោ and េ+ី -> ើ', () => {
    expect(normalizeKhmer('ក\u17C1\u17B6')).toBe('កោ');
    expect(normalizeKhmer('ច្រ\u17C1\u17B8ន')).toBe('ច្រើន');
    expect(normalizeKhmer('ក\u17C1\u200B\u17B6ះ')).toBe('កោះ');
  });

  it('collapses repeated coeng signs ្្ -> ្', () => {
    expect(normalizeKhmer('ស\u17D2\u17D2តី')).toBe('ស្តី');
    expect(normalizeKhmer('ស\u17D2\u17D2\u17D2រី')).toBe('ស្រី');
  });

  it('fixes swapped ំ+ា -> ាំ and ំ+ុ -> ុំ and shifter order', () => {
    expect(normalizeKhmer('ច\u17C6\u17B6')).toBe('ចាំ');
    expect(normalizeKhmer('ខ្ញ\u17C6\u17BB')).toBe('ខ្ញុំ');
    expect(normalizeKhmer('ប\u17BB\u17C9ន្មាន')).toBe('ប៉ុន្មាន');
  });

  it('computes khmerRatio accurately', () => {
    expect(khmerRatio('')).toBe(0);
    expect(khmerRatio('   ')).toBe(0);
    expect(khmerRatio('សួស្តី កម្ពុជា')).toBe(1);
    expect(khmerRatio('Hello world')).toBe(0);
    expect(khmerRatio('កខabc')).toBeCloseTo(0.4, 5);
  });

  it('detects Khmer text with isKhmer and custom threshold', () => {
    expect(isKhmer('សួស្តី')).toBe(true);
    expect(isKhmer('Hello')).toBe(false);
    expect(isKhmer('កខabc', 0.3)).toBe(true);
    expect(isKhmer('កខabc', 0.5)).toBe(false);
  });

  it('moves coeng-ro after other subscripts', () => {
    expect(normalizeKhmer('ស្រ្តី')).toBe('ស្ត្រី');
    expect(normalizeKhmer('ស្ត្រី')).toBe('ស្ត្រី');
  });

  it('reports what normalizeKhmerWithReport fixed', () => {
    const messy = 'ស្រ្តី\u200Bទិញ\u200Bត្រី ក\u17C1\u17B6ះ ច\u17C6\u17B6';
    const { text, report } = normalizeKhmerWithReport(messy);
    expect(text).toBe(normalizeKhmer(messy));
    expect(report).toMatchObject({ zeroWidth: 2, subscriptRoOrder: 1, splitVowels: 1, swappedMarks: 1, total: 5 });
    expect(normalizeKhmerWithReport('ភ្នំពេញ').report.total).toBe(0);
  });
});

