import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  deriveInsights,
  searchAssets,
  terms,
  cosine,
  buildReport,
  relatedAssets,
} from '../src/lib/analysis';
import { family, hashDistance } from '../src/lib/images';
import { db, trashAssets, restoreAssets, removeCollection, safeUrl, bytes } from '../src/lib/db';
import { restoreBackup } from '../src/lib/backup';
import type { Asset } from '../src/lib/types';
function asset(id: string, overrides: Partial<Asset> = {}): Asset {
  return {
    id,
    name: 'Photo ' + id,
    filename: id + '.jpg',
    mime: 'image/jpeg',
    size: 1024,
    width: 800,
    height: 600,
    createdAt: Date.now(),
    fileDate: Date.now(),
    tags: [],
    notes: '',
    source: '',
    favorite: false,
    collectionIds: [],
    text: '',
    ocrStatus: 'done',
    palette: ['#559944'],
    colorFamily: 'green',
    hash: id,
    phash: '10101010'.repeat(8),
    demo: false,
    blob: new Blob(),
    thumbnail: new Blob(),
    preview: new Blob(),
    ...overrides,
  };
}
beforeEach(async () => {
  await db.assets.clear();
  await db.collections.clear();
  await db.notes.clear();
});
describe('search', () => {
  const a = asset('a', {
      name: 'Quiet space',
      text: 'A handwritten plan for natural materials',
      tags: ['design'],
      notes: 'A favorite reference',
    }),
    b = asset('b', { name: '设计资料', text: '自然材料与空间', colorFamily: 'blue' });
  it('searches OCR, notes, title and tags', () => {
    for (const q of ['handwritten', 'reference', 'quiet', 'design'])
      expect(searchAssets([a, b], q).map((x) => x.id)).toEqual(['a']);
  });
  it('supports Chinese substrings', () =>
    expect(searchAssets([a, b], '自然材料').map((x) => x.id)).toEqual(['b']));
  it('supports exact phrases', () =>
    expect(searchAssets([a, b], '"natural materials"')).toHaveLength(1));
  it('combines filters with AND', () =>
    expect(searchAssets([a, b], 'tag:design color:blue')).toHaveLength(0));
  it('supports color and tag tokens', () =>
    expect(searchAssets([a, b], 'tag:design color:green')).toEqual([a]));
  it('handles blank queries', () => expect(searchAssets([a, b], '  ')).toHaveLength(2));
  it('does not execute markup in text', () =>
    expect(searchAssets([asset('x', { text: '<img onerror=alert(1)>' })], 'onerror')).toHaveLength(
      1,
    ));
});
describe('evidence and similarity', () => {
  it('never emits an evidence id outside its scope', () => {
    const a = [
      asset('a', { text: 'natural materials' }),
      asset('b', { text: 'natural light' }),
      asset('c', { text: 'natural spaces' }),
    ];
    for (const i of deriveInsights(a, 'en')) {
      expect(i.evidence.length).toBeGreaterThan(1);
      expect(i.evidence.every((id) => a.some((a) => a.id === id))).toBe(true);
    }
  });
  it('excludes trash from insights', () => {
    const result = deriveInsights(
      [asset('a', { text: 'design' }), asset('b', { text: 'design', deletedAt: 123 })],
      'en',
    );
    expect(result).toHaveLength(0);
  });
  it('finds shared words once per image, not once per occurrence', () => {
    const a = [asset('a', { text: 'natural natural natural' }), asset('b', { text: 'natural' })];
    const topic = deriveInsights(a, 'en').find((i) => i.kind === 'topic');
    expect(topic?.evidence).toHaveLength(2);
  });
  it('does not invent a pattern for one image', () =>
    expect(deriveInsights([asset('a')], 'en')).toEqual([]));
  it('deduplicates topics with identical evidence', () => {
    const topics = deriveInsights(
      [asset('a', { text: 'natural design' }), asset('b', { text: 'natural design' })],
      'en',
    ).filter((i) => i.kind === 'topic');
    expect(topics).toHaveLength(1);
  });
  it('reports repeated source domains', () => {
    expect(
      deriveInsights(
        [
          asset('a', { source: 'https://example.com/a' }),
          asset('b', { text: 'https://example.com/b' }),
        ],
        'en',
      ).some((i) => i.id === 'source-example.com'),
    ).toBe(true);
  });
  it('localizes observations', () => {
    expect(
      deriveInsights([asset('a', { text: 'design' }), asset('b', { text: 'design' })], 'zh')[0]
        .title,
    ).toContain('反复出现');
  });
  it('computes cosine similarity', () => {
    expect(cosine([1, 0], [1, 0])).toBe(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([0, 0], [0, 0])).toBe(0);
  });
  it('counts perceptual hash differences and rejects invalid hashes', () => {
    expect(hashDistance('0'.repeat(64), '1'.repeat(64))).toBe(64);
    expect(hashDistance('0'.repeat(64), '0'.repeat(64))).toBe(0);
    expect(hashDistance('', '')).toBe(64);
  });
  it('omits stop words', () =>
    expect(terms('the and your natural materials')).toEqual(['natural', 'materials']));
  it('matches a visual palette', () => {
    expect(family(10, 150, 20)).toBe('green');
    expect(family(150, 150, 150)).toBe('neutral');
    expect(family(10, 20, 240)).toBe('blue');
  });
  it('exports evidence and editable notes', () => {
    const a = asset('a', {
      notes: 'Test note',
      text: 'Receipt 24.00',
      source: 'https://example.com',
    });
    const report = buildReport([a], [], 'Research', 'en');
    expect(report).toContain('Test note');
    expect(report).toContain('Receipt 24.00');
    expect(report).toContain('https://example.com');
  });
  it('never recommends itself', () => {
    const a = asset('a');
    expect(relatedAssets(a, [a])).toEqual([]);
  });
});
describe('durable data safety', () => {
  it('soft-deletes and restores originals without losing metadata', async () => {
    const a = asset('a', { notes: 'Keep me', tags: ['idea'], blob: new Blob(['original']) });
    await db.assets.add(a);
    await trashAssets(['a']);
    expect((await db.assets.get('a'))?.deletedAt).toBeTruthy();
    await restoreAssets(['a']);
    const restored = await db.assets.get('a');
    expect(restored?.deletedAt).toBeUndefined();
    expect(restored?.notes).toBe('Keep me');
    expect(restored?.tags).toEqual(['idea']);
    expect(restored?.blob.size).toBe(8);
  });
  it('removes collections without deleting images', async () => {
    await db.collections.add({
      id: 'c',
      name: 'Test',
      description: '',
      createdAt: 1,
      demo: false,
      color: '#556644',
    });
    await db.assets.add(asset('a', { collectionIds: ['c', 'another'] }));
    await removeCollection('c');
    expect(await db.collections.get('c')).toBeUndefined();
    expect((await db.assets.get('a'))?.collectionIds).toEqual(['another']);
  });
  it('rejects dangerous source-link schemes', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl('data:text/html,test')).toBe('');
    expect(safeUrl('https://example.com')).toBe('https://example.com/');
  });
  it('formats storage sizes', () => {
    expect(bytes(1024)).toBe('1 KB');
    expect(bytes(1048576)).toBe('1.0 MB');
  });
  it('rejects oversized backups before reading them', async () => {
    const fake = { size: 251 * 1024 * 1024 } as File;
    await expect(restoreBackup(fake, () => {})).rejects.toThrow('250 MB');
  });
});

describe('backup validation and atomicity', () => {
  async function zipFile(manifest: unknown, files: Record<string, string> = {}) {
    const { default: JSZip } = await import('jszip');
    const z = new JSZip();
    if (manifest !== undefined)
      z.file('stillroom.json', typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
    for (const [k, v] of Object.entries(files)) z.file(k, v);
    return new File([await z.generateAsync({ type: 'uint8array' })], 'backup.zip');
  }
  it('rejects an unrelated ZIP', async () => {
    await expect(
      restoreBackup(await zipFile(undefined, { file: 'hello' }), () => {}),
    ).rejects.toThrow('not a Stillroom backup');
  });
  it('rejects unsupported format versions', async () => {
    await expect(
      restoreBackup(await zipFile({ format: 'stillroom', version: 99, assets: [] }), () => {}),
    ).rejects.toThrow('Unsupported');
  });
  it('rejects malformed JSON', async () => {
    await expect(restoreBackup(await zipFile('{broken'), () => {})).rejects.toThrow();
  });
  it('restores an empty valid library without deleting existing records', async () => {
    await db.assets.add(asset('existing'));
    expect(
      await restoreBackup(
        await zipFile({ format: 'stillroom', version: 1, assets: [], collections: [], notes: [] }),
        () => {},
      ),
    ).toBe(0);
    expect(await db.assets.count()).toBe(1);
  });
  it('does not write collections when image validation fails', async () => {
    const f = await zipFile({
      format: 'stillroom',
      version: 1,
      assets: [{ id: 'x', path: 'images/missing' }],
      collections: [{ id: 'c', name: 'Must not persist' }],
    });
    await expect(restoreBackup(f, () => {})).rejects.toThrow('missing');
    expect(await db.collections.count()).toBe(0);
    expect(await db.assets.count()).toBe(0);
  });
  it('rejects references outside the image namespace', async () => {
    const f = await zipFile({
      format: 'stillroom',
      version: 1,
      assets: [{ id: 'x', path: '../../secret.jpg' }],
    });
    await expect(restoreBackup(f, () => {})).rejects.toThrow('Invalid image record');
  });
  it('does not duplicate named collections when restoring repeatedly', async () => {
    const f = await zipFile({
      format: 'stillroom',
      version: 1,
      assets: [],
      collections: [{ id: 'c', name: 'Research', description: 'Notes' }],
    });
    await restoreBackup(f, () => {});
    await restoreBackup(f, () => {});
    expect(await db.collections.count()).toBe(1);
  });
  it('deduplicates restored research notes', async () => {
    const f = await zipFile({
      format: 'stillroom',
      version: 1,
      assets: [],
      notes: [{ title: 'Idea', body: 'Keep this', assetIds: [] }],
    });
    await restoreBackup(f, () => {});
    await restoreBackup(f, () => {});
    expect(await db.notes.count()).toBe(1);
  });
});
it('searches Chinese OCR even when recognition inserts spaces', () => {
  expect(
    searchAssets([asset('a', { text: '研究 笔记 自然 材料 与 安静 空间' })], '自然材料'),
  ).toHaveLength(1);
});
