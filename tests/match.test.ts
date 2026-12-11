import { describe, expect, it } from 'vitest';
import { checkExtractedKhmer, searchDocument, searchDocuments } from '../src/document.js';
import { findMatches, highlight } from '../src/match.js';
import { createKhmerSearch } from '../src/search.js';

describe('findMatches', () => {
  it('finds a Khmerglish query inside a Khmer sentence, with original positions', () => {
    const text = 'ខ្ញុំចង់ទៅភ្នំពេញនៅថ្ងៃស្អែក។';
    const [m] = findMatches(text, 'pnom pen');
    expect(m?.text).toBe('ភ្នំពេញ');
    expect(text.slice(m!.start, m!.end)).toBe('ភ្នំពេញ');
  });

  it('maps matches back through messy original text (split vowel + zero-width space)', () => {
    const text = 'ទៅ កេា​ះកុង ថ្ងៃនេះ';
    const [m] = findMatches(text, 'koh kong');
    expect(m?.text).toBe('កេា​ះកុង');
  });

  it('finds English and Khmer mentions in mixed text, in reading order', () => {
    const text = 'I visited Phnom Penh. ខ្ញុំរស់នៅភ្នំពេញ។';
    expect(findMatches(text, 'phnom penh').map((m) => m.text)).toEqual(['Phnom Penh', 'ភ្នំពេញ']);
  });

  it('does not match across a sentence break', () => {
    expect(findMatches('ភ្នំ។ ពេញ', 'phnompenh')).toEqual([]);
  });

  it('returns nothing for empty input', () => {
    expect(findMatches('', 'x')).toEqual([]);
    expect(findMatches('ភ្នំពេញ', '  ')).toEqual([]);
  });
});

describe('highlight', () => {
  it('wraps ranges and escapes HTML', () => {
    expect(highlight('a <b> c', [{ start: 2, end: 5 }])).toBe('a <mark>&lt;b&gt;</mark> c');
  });

  it('merges overlapping ranges and supports custom markers', () => {
    expect(highlight('abcdef', [{ start: 1, end: 3 }, { start: 2, end: 4 }], { open: '[', close: ']', escapeHtml: false })).toBe('a[bcd]ef');
  });
});

describe('createKhmerSearch ranges', () => {
  const index = createKhmerSearch(
    [
      { km: 'ភ្នំពេញ', en: 'Phnom Penh' },
      { km: 'បាយសាច់ជ្រូក', en: 'Pork and rice' },
    ],
    { keys: [{ name: 'km', weight: 2 }, 'en'] },
  );

  it('highlights only the part of a word that matched', () => {
    const [top] = index.search('phnom');
    expect(top?.item.km).toBe('ភ្នំពេញ');
    expect(highlight(top!.item.km, top!.ranges)).toBe('<mark>ភ្នំ</mark>ពេញ');
  });

  it('highlights each word of a multi-word query', () => {
    const [top] = index.search('bay chrouk');
    expect(highlight(top!.item.km, top!.ranges)).toBe('<mark>បាយ</mark>សាច់<mark>ជ្រូក</mark>');
  });

  it('gives string datasets ranges too', () => {
    const [top] = createKhmerSearch(['សួស្តី', 'អរគុណ']).search('sursdey');
    expect(top?.ranges).toEqual([{ start: 0, end: 6 }]);
  });
});

describe('searchDocument', () => {
  const pages = [
    'ដំណើរទៅខេត្តសៀមរាប។ យើងបានទៅលេងប្រាសាទអង្គរវត្ត។',
    'មន្ទីរពេទ្យកាល់ម៉ែតនៅរាជធានីភ្នំពេញ។\nCalmette Hospital is in Phnom Penh.',
  ];

  it('returns page, position and the sentence around each hit', () => {
    const hits = searchDocument(pages, 'calmette');
    expect(hits.map((h) => h.page)).toEqual([1, 1]);
    const [first] = hits;
    expect(first?.passage.text).toBe('មន្ទីរពេទ្យកាល់ម៉ែតនៅរាជធានីភ្នំពេញ។');
    expect(highlight(first!.passage.text, [first!.passage.hit])).toContain('<mark>កាល់ម៉ែត</mark>');
  });

  it('accepts a single string and can sort by score', () => {
    const hits = searchDocument(pages.join('\n'), 'angkor wat', { sort: 'score' });
    expect(hits[0]?.text).toBe('អង្គរវត្ត');
  });

  it('cuts long passages around the hit', () => {
    const long = 'ក'.repeat(500) + ' ភ្នំពេញ ' + 'ក'.repeat(500);
    const [hit] = searchDocument(long, 'phnom penh', { maxPassageLength: 60 });
    expect(hit?.passage.text.length).toBeLessThanOrEqual(60);
    expect(hit?.passage.truncatedStart && hit.passage.truncatedEnd).toBe(true);
    expect(hit!.passage.text.slice(hit!.passage.hit.start, hit!.passage.hit.end)).toBe('ភ្នំពេញ');
  });
});

describe('checkExtractedKhmer', () => {
  const good = 'កាលពីសប្តាហ៍មុន ខ្ញុំបានធ្វើដំណើរទៅខេត្តសៀមរាបជាមួយគ្រួសារ។ យើងបានទៅលេងប្រាសាទអង្គរវត្ត និងប្រាសាទបាយ័ន។ មន្ទីរពេទ្យកាល់ម៉ែតនឹងបើកផ្នែកថ្មី។';

  it('accepts normal Khmer', () => expect(checkExtractedKhmer(good)).toBe('khmer'));
  it('reports text with no Khmer (e.g. legacy Limon fonts)', () => expect(checkExtractedKhmer('kñúM eTAPñMeBj')).toBe('no-khmer'));
  it('flags vowels stored before their consonants', () => expect(checkExtractedKhmer('េខត្ត េសៀមរាប '.repeat(20))).toBe('suspect'));
  it('flags text whose vowel signs and subscripts went missing', () => {
    expect(checkExtractedKhmer('កាលពសបាហមន ខបានធដណរខតសមរាបជាមយគសារ។ យងបានលងបាសាទអងរវត នងបាសាទបាយន។ មនរពទយកាលមតនងបកផនកថម។')).toBe('suspect');
  });
});

describe('searchDocuments', () => {
  const docs = [
    { name: 'trip.txt', pages: 'យើងបានទៅលេងប្រាសាទអង្គរវត្ត។ ក្រោយមកយើងត្រឡប់ទៅភ្នំពេញវិញ។' },
    { name: 'notice.pdf', pages: ['ទំព័រទីមួយ។', 'មន្ទីរពេទ្យនៅរាជធានីភ្នំពេញ។'] },
    { name: 'empty', pages: '' },
  ];

  it('tags each hit with its document, in document order', () => {
    const hits = searchDocuments(docs, 'phnom penh');
    expect(hits.map((h) => [h.document.name, h.documentIndex, h.page])).toEqual([
      ['trip.txt', 0, 0],
      ['notice.pdf', 1, 1],
    ]);
  });

  it('respects per-document and overall limits', () => {
    expect(searchDocuments(docs, 'phnom penh', { limit: 1 })).toHaveLength(1);
    expect(searchDocuments([{ pages: 'ភ្នំពេញ។ ភ្នំពេញ។ ភ្នំពេញ។' }], 'phnom penh', { limitPerDocument: 2 })).toHaveLength(2);
  });
});
