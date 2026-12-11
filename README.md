# khmer-fuzzy

Zero-runtime-dependency TypeScript library for **generalized Khmer language processing** and **Khmer Phonetic Fuzzy Search** across Node.js, browsers, Bun, and Deno.

## Features

- **Phonological Khmer Fuzzy Search (`createKhmerSearch`)** — Models Khmer's 2-series register phonology (Series A vs Series O consonants, sonorant inheritance in consonant clusters, register shifters `៉` `\u17C9` and `៊` `\u17CA`, final consonant shifts `-ប/-ព/-ភ -> p`, `-ដ/-ត/-ទ -> t`, `-ស -> h`, silent `៍` `\u17CD`, and `ំ`/`ាំ`/`ះ` syllables) alongside Khmerglish Latin normalization without hardcoded word lists.
- **Unicode Normalization (`normalizeKhmer`, `khmerRatio`, `isKhmer`)** — NFC normalization, zero-width character stripping, split vowel recomposition (`េ+ា -> ោ`, `េ+ី -> ើ`), and collapsed repeated `្` subscripts.
- **Orthographic Syllable Clustering (`splitClusters`)** — Cleanly groups base consonants, coeng subscripts, register shifters, dependent vowels, and signs.
- **Khmer Numbers & Currency (`toKhmerDigits`, `toArabicDigits`, `numberToWords`, `formatRiel`)** — Full number-to-words conversion and Cambodian Riel (`៛`) formatting.
- **Khmer Calendar (`formatKhmerDate`)** — Localized Gregorian dates with weekday names and Khmer digit options.
- **Composable Text Pipeline (`KhmerPipeline`)** — Immutable chaining of built-in and custom transforms.
- **Tree-shakeable ESM + CJS + `.d.ts`** — Zero runtime dependencies; no Node or DOM globals inside `src/`.

---

## Installation

```bash
npm install khmer-fuzzy
```

Or import directly from subpaths for minimal bundle size:

```ts
import { createKhmerSearch, toPhonetic, toSkeleton } from 'khmer-fuzzy/search';
import { normalizeKhmer } from 'khmer-fuzzy/normalizer';
```

---

## Quick Start

```ts
import {
  createKhmerSearch,
  toPhonetic,
  toSkeleton,
  normalizeKhmer,
  splitClusters,
  numberToWords,
  formatRiel,
  formatKhmerDate,
  KhmerPipeline,
} from 'khmer-fuzzy';

const places = [
  { id: 1, name: 'ភ្នំពេញ', type: 'city' },
  { id: 2, name: 'សៀមរាប', type: 'city' },
  { id: 3, name: 'បាយសាច់ជ្រូក', type: 'food' },
  { id: 4, name: 'កំពង់ចាម', type: 'city' },
];

const index = createKhmerSearch(places, {
  keys: [{ name: 'name', weight: 2 }, 'type'],
  threshold: 0.45,
  limit: 10,
});

index.search('pnom pen');     // -> ភ្នំពេញ
index.search('bay chrouk');   // -> បាយសាច់ជ្រូក
index.search('កំពងចាម');      // -> កំពង់ចាម

toPhonetic('សួស្តី');          // -> 'suosdei'
toPhonetic('soursdey');       // -> 'suosdei'
toSkeleton('suosdei');        // -> 'ssd'

normalizeKhmer('ក\u17C1\u17B6\u200Bះ'); // -> 'កោះ'
splitClusters('ភ្នំពេញ');     // -> ['ភ្នំ', 'ពេ', 'ញ']
numberToWords(12500);         // -> 'មួយម៉ឺនពីរពាន់ប្រាំរយ'
formatRiel(4000, { khmerDigits: true }); // -> '៤,០០០ ៛'
formatKhmerDate(new Date('2026-12-08'), { weekday: true });
// -> 'ថ្ងៃអង្គារ ទី៨ ខែធ្នូ ឆ្នាំ២០២៦'
```

---

## Framework Integration Examples

### 1. React Hook (`useKhmerSearch`)

```tsx
import { useMemo, useState } from 'react';
import { createKhmerSearch, type KhmerSearchOptions } from 'khmer-fuzzy';

export function useKhmerSearch<T>(
  items: readonly T[],
  options: KhmerSearchOptions<T>,
) {
  const [query, setQuery] = useState('');

  const index = useMemo(
    () => createKhmerSearch(items, options),
    [items, options.threshold, options.limit],
  );

  const results = useMemo(
    () => (query.trim() ? index.search(query) : []),
    [index, query],
  );

  return { query, setQuery, results, index };
}
```

### 2. Vue 3 Composable (`useKhmerSearch`)

```ts
import { computed, ref, type Ref } from 'vue';
import { createKhmerSearch, type KhmerSearchOptions } from 'khmer-fuzzy';

export function useKhmerSearch<T>(
  items: Ref<readonly T[]>,
  options: KhmerSearchOptions<T>,
) {
  const query = ref('');
  const index = computed(() => createKhmerSearch(items.value, options));
  const results = computed(() =>
    query.value.trim() ? index.value.search(query.value) : [],
  );

  return { query, results };
}
```

### 3. Express Search Endpoint

```ts
import express from 'express';
import { createKhmerSearch } from 'khmer-fuzzy';

const app = express();
const catalog = [
  { id: 1, title: 'សៀមរាប', category: 'city' },
  { id: 2, title: 'បាយសាច់ជ្រូក', category: 'food' },
];

const searchIndex = createKhmerSearch(catalog, {
  keys: [{ name: 'title', weight: 2 }, 'category'],
  threshold: 0.45,
});

app.get('/api/search', (req, res) => {
  const q = String(req.query.q ?? '');
  const limit = Number(req.query.limit ?? 20);
  res.json({ results: searchIndex.search(q, { limit }) });
});
```

### 4. Prisma / SQL Phonetic Column Pattern

For database-backed datasets that exceed in-memory indexing, store precomputed `phoneticKey` and `phoneticSkeleton` columns indexed in SQL, then re-rank candidates with `createKhmerSearch`:

```ts
import { createKhmerSearch, toPhonetic, toSkeleton } from 'khmer-fuzzy';

// 1. On write (Prisma model with `phoneticKey` and `phoneticSkeleton` indexed columns)
export async function createProduct(prisma: any, name: string) {
  const phoneticKey = toPhonetic(name);
  const phoneticSkeleton = toSkeleton(phoneticKey);

  return prisma.product.create({
    data: { name, phoneticKey, phoneticSkeleton },
  });
}

// 2. On search: narrow rows in SQL via indexed skeleton/phonetic prefix, then rank with khmer-fuzzy
export async function searchProducts(prisma: any, query: string) {
  const qPhon = toPhonetic(query);
  const qSkel = toSkeleton(qPhon);
  const prefix = qSkel.slice(0, 2);

  const candidates = await prisma.product.findMany({
    where: {
      OR: [
        { phoneticSkeleton: { contains: prefix } },
        { phoneticKey: { contains: qPhon.slice(0, 3) } },
      ],
    },
    take: 250,
  });

  const ranker = createKhmerSearch(candidates, { keys: ['name'] });
  return ranker.search(query, { limit: 20 });
}
```

---

## API Reference

### Search (`khmer-fuzzy/search`)
- `toPhonetic(input: string): string` — Convert Khmer script or Khmerglish Latin into a unified phonetic string.
- `toSkeleton(phonetic: string): string` — Reduce phonetic text to a consonant-dominant skeleton.
- `parseKhmerSyllables(khmerRun: string): KhmerSyllable[]` — Parse Khmer text into `{ raw, onset, register, vowel, coda, phonetic }`.
- `createKhmerSearch<T>(items, options?)` — Create a reusable search index with `.search(query, overrides?)`, `.add(item)`, `.addAll(items)`, `.remove(predicate)`, and `.size()`.
  - **Key weights:** each item's score comes from its best-matching field. A match on a field with weight `w` scores `0.2 × (1 − w / maxWeight)` worse than the same match on the highest-weight field. With `[{ name: 'name', weight: 2 }, 'type']`, an exact match on `type` scores `0.1`, so any closer match on `name` ranks first. Weights must be greater than 0.

### Normalizer (`khmer-fuzzy/normalizer`)
- `normalizeKhmer(text, options?)` — NFC, strip zero-width chars, collapse repeated `្`, recompose split vowels `េ+ា -> ោ` and `េ+ី -> ើ`.
- `khmerRatio(text): number` — Ratio `[0, 1]` of Khmer characters among non-whitespace characters.
- `isKhmer(text, threshold = 0.5): boolean` — Check if text meets the Khmer character ratio threshold.

### Syllables (`khmer-fuzzy/syllables`)
- `splitClusters(text, options?)` — Segment text into orthographic Khmer syllable clusters.

### Numbers (`khmer-fuzzy/numbers`)
- `toKhmerDigits(input)` / `toArabicDigits(input)` — Bidirectional digit conversion.
- `numberToWords(input)` — Convert integers and decimals into Khmer words.
- `formatRiel(amount, options?)` — Format Cambodian Riel amounts with `៛`, `រៀល`, or `KHR`.

### Calendar (`khmer-fuzzy/calendar`)
- `formatKhmerDate(date, options?)` — Format dates with optional `weekday`, `khmerDigits`, `format: 'long' | 'short'`, and `timeZone`.

### Pipeline (`khmer-fuzzy/pipeline`)
- `new KhmerPipeline()` / `KhmerPipeline.create()` — Immutable chainable transforms: `.normalize()`, `.toKhmerDigits()`, `.toArabicDigits()`, `.toPhonetic()`, `.toSkeleton()`, `.trim()`, `.lowercase()`, `.replace()`, `.pipe(fn)`, `.run(text)`, `.runAll(texts)`, `.toClusters(text)`.

---

## Development & Demo

```bash
npm install
npm run typecheck
npm test
npm run build
```

To inspect the interactive demo locally after building:

```bash
npx serve .
# Open http://localhost:3000/demo/index.html
```
