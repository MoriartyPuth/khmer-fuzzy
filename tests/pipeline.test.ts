import { describe, expect, it } from 'vitest';
import { KhmerPipeline } from '../src/pipeline.js';

describe('KhmerPipeline', () => {
  it('chains built-in and custom transforms immutably', () => {
    const base = KhmerPipeline.create().normalize().trim();
    const phoneticPipe = base.toPhonetic().pipe((s) => `[${s}]`);
    const digitPipe = base.toArabicDigits();

    expect(phoneticPipe.run(' សួ\u200Bស្តី ')).toBe('[suosdei]');
    expect(digitPipe.run(' ឆ្នាំ ២០២៦ ')).toBe('ឆ្នាំ 2026');
    expect(base.run(' ក\u17C1\u17B6 ')).toBe('កោ');
  });

  it('supports runAll and toClusters', () => {
    const pipe = new KhmerPipeline().normalize().replace(/\s+/g, ' ').trim();
    expect(pipe.runAll([' សួ\u200Bស្តី ', ' ភ្នំ\u200Bពេញ '])).toEqual(['សួស្តី', 'ភ្នំពេញ']);
    expect(pipe.toClusters(' សួ\u200Bស្តី ')).toEqual(['សួ', 'ស្តី']);
  });
});
