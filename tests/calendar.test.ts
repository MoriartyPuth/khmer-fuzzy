import { describe, expect, it } from 'vitest';
import { formatKhmerDate } from '../src/calendar.js';

describe('calendar', () => {
  it('formats Khmer date with Khmer digits by default', () => {
    const d = new Date(Date.UTC(2026, 11, 8)); // Tuesday, Dec 8, 2026
    expect(formatKhmerDate(d, { timeZone: 'utc' })).toBe('ថ្ងៃទី៨ ខែធ្នូ ឆ្នាំ២០២៦');
  });

  it('includes weekday when weekday: true', () => {
    const d = new Date(Date.UTC(2026, 11, 8)); // Tuesday = ថ្ងៃអង្គារ
    expect(formatKhmerDate(d, { weekday: true, timeZone: 'utc' })).toBe(
      'ថ្ងៃអង្គារ ទី៨ ខែធ្នូ ឆ្នាំ២០២៦',
    );
  });

  it('supports Arabic digits and short format', () => {
    const d = new Date(Date.UTC(2026, 0, 15)); // Thursday, Jan 15, 2026
    expect(
      formatKhmerDate(d, {
        weekday: true,
        khmerDigits: false,
        format: 'short',
        timeZone: 'utc',
      }),
    ).toBe('ថ្ងៃព្រហស្បតិ៍ 15 មករា 2026');
  });

  it('throws on invalid dates', () => {
    expect(() => formatKhmerDate('not-a-date')).toThrow(RangeError);
  });
});
