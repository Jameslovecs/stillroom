import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  captionSubjects,
  cleanCaption,
  comparePhotos,
  derivePhotoInsights,
  normalizeCaptureDate,
  photoPairs,
  photoSearchText,
  sanitizePhotoAnalysis,
  sanitizePhotoQuality,
  summarizePhotos,
} from '../src/lib/photo-insights';
import { searchAssets, deriveInsights, buildReport } from '../src/lib/analysis';
import { readPhotoMetadata } from '../src/lib/photo-metadata';
import { db, trashAssets, restoreAssets } from '../src/lib/db';
import type { Asset, PhotoAnalysis } from '../src/lib/types';
const photo = (id: string, caption?: string, extra: Partial<Asset> = {}): Asset => ({
  id,
  name: 'Image ' + id,
  filename: id + '.jpg',
  mime: 'image/jpeg',
  size: 1,
  width: 800,
  height: 600,
  createdAt: 1,
  fileDate: 1,
  tags: [],
  notes: '',
  source: '',
  favorite: false,
  collectionIds: [],
  text: '',
  ocrStatus: 'skipped',
  palette: ['#aaaaaa'],
  colorFamily: 'neutral',
  hash: id,
  phash: '01010101'.repeat(8),
  demo: false,
  blob: new Blob(),
  thumbnail: new Blob(),
  preview: new Blob(),
  ...(caption
    ? {
        photoAnalysis: {
          version: 1,
          model: 'test',
          caption,
          subjects: captionSubjects(caption),
          generatedAt: 1,
          reviewed: false,
        } as PhotoAnalysis,
      }
    : {}),
  ...extra,
});
const shore = 'A sunset over the ocean, with a cloudy sky and a bench.';
describe('grounded photo descriptions', () => {
  it('recognizes scene and object words without matching substrings', () => {
    expect(captionSubjects('A person with a dog by the ocean.')).toEqual(
      expect.arrayContaining(['people', 'dog', 'coast', 'water']),
    );
    expect(captionSubjects('A carpet, cathode and bookshelf.')).not.toContain('car');
    expect(captionSubjects('A carpet, cathode and bookshelf.')).not.toContain('cat');
  });
  it('does not treat negated subjects as positive evidence', () => {
    expect(
      captionSubjects('There are no people on the slide. A dog is on the beach.'),
    ).not.toContain('people');
    expect(captionSubjects('There are no people on the slide. A dog is on the beach.')).toContain(
      'dog',
    );
    expect(captionSubjects('A beach without any boats.')).not.toContain('boat');
  });
  it('removes generation tokens and repeated sentences', () =>
    expect(cleanCaption('<s>A forest. A forest. </s>')).toBe('A forest.'));
  it('searches descriptions and Chinese subject labels', () => {
    const a = photo('a', 'A person at a playground with a slide.');
    expect(searchAssets([a], 'playground')).toEqual([a]);
    expect(searchAssets([a], '游乐场')).toEqual([a]);
    expect(searchAssets([a], '人物')).toEqual([a]);
    expect(searchAssets([a], 'tag:dog')).toEqual([]);
  });
  it('does not rely on filenames or handwritten tags for photo subjects', () => {
    const a = photo('a', undefined, { name: 'A dog on a beach', tags: ['dog'] });
    expect(photoSearchText(a)).toBe('');
    expect(summarizePhotos([a], 'en').analyzed).toBe(0);
  });
  it('does not accept arbitrary stored subject claims in a restored description', () => {
    const a = sanitizePhotoAnalysis({
      version: 1,
      caption: 'A forest.',
      subjects: ['people'],
      reviewed: true,
      model: 'test',
      generatedAt: 1,
    });
    expect(a?.subjects).toContain('forest');
    expect(a?.subjects).not.toContain('people');
  });
  it('rejects malformed or unsupported analysis records', () => {
    expect(sanitizePhotoAnalysis({ version: 9, caption: shore })).toBeUndefined();
    expect(sanitizePhotoAnalysis({ version: 1, caption: 42 })).toBeUndefined();
  });
});
describe('batch evidence and comparisons', () => {
  it('uses analyzed photos as the denominator', () => {
    const a = [photo('a', shore), photo('b', shore), photo('c')];
    const s = summarizePhotos(a, 'en');
    expect(s.analyzed).toBe(2);
    expect(s.total).toBe(3);
    expect(derivePhotoInsights(a, 'en')[0].description).toContain('2 of 2');
  });
  it('counts each photo once per subject', () => {
    const s = summarizePhotos([photo('a', 'Ocean ocean sea water.'), photo('b', 'A lake.')], 'en');
    expect(s.frequencies.find((x) => x.id === 'water')?.assets).toHaveLength(2);
  });
  it('excludes trash and never includes evidence outside the input scope', () => {
    const a = [photo('a', shore), photo('b', shore), photo('gone', shore, { deletedAt: 2 })];
    for (const i of derivePhotoInsights(a, 'en')) {
      expect(i.evidence.every((id) => ['a', 'b'].includes(id))).toBe(true);
      expect(i.evidence).not.toContain('gone');
    }
  });
  it('compares detected subjects without claiming their absence', () => {
    const p = comparePhotos(
      photo('a', shore),
      photo('b', shore + ' A person is sitting on a bench.'),
    );
    expect(p.shared).toContain('water');
    expect(p.onlyB).toContain('people');
    const i = derivePhotoInsights([p.a, p.b], 'en').find((x) => x.id.startsWith('compare-'));
    expect(i?.description).toContain('mentions');
    expect(i?.detail).toContain('Unmentioned does not mean absent');
  });
  it('does not call unrelated subjects a matching scene solely due to color', () => {
    const a = photo('a', 'A dog on a couch.', { phash: '0'.repeat(64) }),
      b = photo('b', 'A car on a road.', { phash: '1'.repeat(64) });
    expect(photoPairs([a, b])).toHaveLength(0);
  });
  it('does not duplicate every identical-evidence theme', () => {
    const s = summarizePhotos([photo('a', shore), photo('b', shore)], 'en');
    expect(s.themes).toHaveLength(1);
  });
  it('regenerates insights when a user corrects a description', () => {
    const a = photo('a', 'A dog on a beach.'),
      b = photo('b', 'A dog on a beach.');
    expect(
      summarizePhotos([a, b], 'en').frequencies.find((x) => x.id === 'dog')?.assets,
    ).toHaveLength(2);
    b.photoAnalysis = {
      ...b.photoAnalysis!,
      caption: 'A beach.',
      subjects: captionSubjects('A beach.'),
      reviewed: true,
    };
    expect(
      summarizePhotos([a, b], 'en').frequencies.find((x) => x.id === 'dog')?.assets,
    ).toHaveLength(1);
  });
  it('includes only explicit measured dark-pixel findings', () => {
    const q = { brightness: 0.1, darkFraction: 0.8, brightFraction: 0 };
    const result = derivePhotoInsights(
      [photo('a', undefined, { photoQuality: q }), photo('b', undefined, { photoQuality: q })],
      'en',
    );
    expect(result[0].kind).toBe('quality');
    expect(result[0].detail).toContain('not a quality rating');
  });
  it('exports scene descriptions and review state', () => {
    const a = photo('a', shore);
    const report = buildReport([a], deriveInsights([a], 'en'), 'Photos', 'en');
    expect(report).toContain(shore);
    expect(report).toContain('unreviewed');
  });
  it('handles a large batch with bounded comparison output', () => {
    const photos = Array.from({ length: 250 }, (_, i) =>
      photo(String(i), shore + (i % 2 ? ' A person.' : '')),
    );
    const s = summarizePhotos(photos, 'en');
    expect(s.analyzed).toBe(250);
    expect(s.pairs.length).toBeLessThanOrEqual(6);
    expect(s.pairs.every((p) => p.a.id !== p.b.id)).toBe(true);
  });
});
describe('capture dates and persistence', () => {
  beforeEach(async () => {
    await db.assets.clear();
  });
  it('validates real calendar dates and preserves camera local time', () => {
    expect(normalizeCaptureDate('2026:12:10 08:22:00')).toBe('2026-12-10T08:22:00');
    expect(normalizeCaptureDate('2024:02:29 10:00:00')).toBe('2024-02-29T10:00:00');
    for (const s of [
      '2026:02:30 10:00:00',
      '2026:13:01 10:00:00',
      '2026:12:10 25:00:00',
      'unknown',
    ])
      expect(normalizeCaptureDate(s)).toBeUndefined();
  });
  it('never invents capture time from imports or filesystem dates', () => {
    const list = [
      photo('a', shore, { createdAt: 123456, fileDate: 654321 }),
      photo('b', shore, { createdAt: 123456, fileDate: 654321 }),
    ];
    expect(summarizePhotos(list, 'en').dateMissing).toBe(2);
    expect(derivePhotoInsights(list, 'en').some((i) => i.kind === 'time')).toBe(false);
  });
  it('groups only explicit capture metadata', () => {
    const m = { capturedAt: '2026-12-10T08:22:00' };
    const list = [
      photo('a', shore, { photoMetadata: m }),
      photo('b', shore, { photoMetadata: m }),
      photo('c', shore),
    ];
    expect(derivePhotoInsights(list, 'en').find((i) => i.kind === 'time')?.evidence).toEqual([
      'a',
      'b',
    ]);
  });
  it('tolerates files without EXIF', async () =>
    expect(await readPhotoMetadata(new Blob(['not an image']))).toEqual({}));
  it('keeps analysis and corrections through trash and restoration', async () => {
    const a = photo('a', shore);
    a.photoAnalysis!.reviewed = true;
    await db.assets.put(a);
    await trashAssets(['a']);
    await restoreAssets(['a']);
    expect((await db.assets.get('a'))?.photoAnalysis).toEqual(a.photoAnalysis);
  });
});

it('recognizes Chinese corrections and excludes negated subjects', () => {
  expect(captionSubjects('一个人坐在海边的长椅上。')).toEqual(
    expect.arrayContaining(['people', 'coast', 'bench', 'sitting']),
  );
  expect(captionSubjects('海边没有船只。旁边有滑梯。')).not.toContain('boat');
  expect(captionSubjects('海边没有船只。旁边有滑梯。')).toContain('playground');
});
it('explains subject variation with references to every source in the group', () => {
  const a = [
    photo('a', 'Water and sky.'),
    photo('b', 'A person by the water.'),
    photo('c', 'A playground by the water.'),
  ];
  const insight = derivePhotoInsights(a, 'en').find((x) => x.id === 'variation-water');
  expect(insight?.evidence.slice().sort()).toEqual(['a', 'b', 'c']);
  expect(insight?.description).toContain('1 description mentions people');
  expect(insight?.description).toContain('1 description mentions playgrounds');
  expect(insight?.detail).toContain('an unmentioned subject may still be present');
});

it('orders recurring themes by photo count before subject specificity', () => {
  const list = [
    photo('a', 'Water and a sign.'),
    photo('b', 'Water and a sign.'),
    photo('c', 'Water.'),
  ];
  expect(summarizePhotos(list, 'en').themes[0].id).toBe('water');
});

it('finds variations in multiple distinct scene groups in a mixed batch', () => {
  const list = [
    photo('a', 'A person by the water.'),
    photo('b', 'Water.'),
    photo('c', 'A dog in a forest.'),
    photo('d', 'A forest.'),
  ];
  const variations = derivePhotoInsights(list, 'en').filter((x) => x.id.startsWith('variation-'));
  expect(variations.map((x) => x.id).sort()).toEqual(['variation-forest', 'variation-water']);
  expect(variations.every((x) => x.evidence.length === 2)).toBe(true);
});

it('validates restored measurements rather than trusting arbitrary brightness values', () => {
  const valid = { brightness: 0.4, darkFraction: 0.2, brightFraction: 0.05 };
  expect(sanitizePhotoQuality(valid)).toEqual(valid);
  expect(sanitizePhotoQuality({ ...valid, brightness: NaN })).toBeUndefined();
  expect(sanitizePhotoQuality({ ...valid, darkFraction: 2 })).toBeUndefined();
});
