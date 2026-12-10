import 'fake-indexeddb/auto';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
vi.mock('../src/lib/ocr', () => ({ releaseOcr: vi.fn(async () => {}) }));
vi.mock('../src/lib/vision', () => ({ stopVision: vi.fn() }));
vi.mock('../src/lib/photo-metadata', () => ({ readPhotoMetadata: vi.fn(async () => ({})) }));
import { db } from '../src/lib/db';
import { analyzePhotos, getAnalysisProgress, pauseAnalysis } from '../src/lib/photo-analysis';
import type { Asset } from '../src/lib/types';
let messages: { worker: TestWorker; id: string; type: string }[] = [];
let behavior: (worker: TestWorker, message: any) => void;
class TestWorker {
  onmessage: ((e: any) => void) | null = null;
  onerror: ((e: any) => void) | null = null;
  onmessageerror: ((e: any) => void) | null = null;
  terminated = false;
  postMessage(message: any) {
    if (message.type === 'caption') messages.push({ worker: this, ...message });
    queueMicrotask(() => {
      if (message.type === 'init') this.reply({ id: message.id, type: 'ready' });
      else behavior(this, message);
    });
  }
  reply(data: any) {
    if (!this.terminated) this.onmessage?.({ data });
  }
  terminate() {
    this.terminated = true;
  }
}
const result = (w: TestWorker, m: any) =>
  w.reply({
    id: m.id,
    type: 'result',
    caption: 'A person by the water.',
    quality: { brightness: 0.5, darkFraction: 0.1, brightFraction: 0.1 },
  });
const asset = (id: string): Asset => ({
  id,
  name: id,
  filename: id + '.jpg',
  mime: 'image/jpeg',
  size: 1,
  width: 10,
  height: 10,
  createdAt: 1,
  fileDate: 1,
  tags: [],
  notes: '',
  source: '',
  favorite: false,
  collectionIds: [],
  text: '',
  ocrStatus: 'skipped',
  palette: [],
  colorFamily: 'blue',
  hash: id,
  phash: '0'.repeat(64),
  demo: false,
  blob: new Blob(),
  thumbnail: new Blob(),
  preview: new Blob(),
});
beforeEach(async () => {
  pauseAnalysis();
  await db.assets.clear();
  messages = [];
  behavior = result;
  vi.stubGlobal('Worker', TestWorker);
});
afterEach(() => {
  pauseAnalysis();
  vi.unstubAllGlobals();
});
it('saves real queue results per image and skips them on subsequent runs', async () => {
  await db.assets.bulkAdd([asset('a'), asset('b')]);
  await analyzePhotos(['a', 'b']);
  expect(messages).toHaveLength(2);
  expect((await db.assets.get('a'))?.photoAnalysis?.subjects).toContain('people');
  await analyzePhotos(['a', 'b']);
  expect(messages).toHaveLength(2);
});
it('pauses immediately, retains completed work, and resumes only remaining photos', async () => {
  await db.assets.bulkAdd([asset('a'), asset('b')]);
  behavior = (w, m) => {
    if (messages.length === 1) result(w, m);
  };
  const task = analyzePhotos(['a', 'b']);
  await vi.waitFor(() => expect(messages.length).toBe(2));
  pauseAnalysis();
  await task;
  expect(getAnalysisProgress().phase).toBe('paused');
  expect((await db.assets.get('a'))?.photoAnalysis).toBeTruthy();
  expect((await db.assets.get('b'))?.photoAnalysis).toBeUndefined();
  behavior = result;
  await analyzePhotos(['a', 'b']);
  expect(messages).toHaveLength(3);
  expect((await db.assets.get('b'))?.photoAnalysis).toBeTruthy();
});
it('continues past an image error and retries only failed photos', async () => {
  await db.assets.bulkAdd([asset('a'), asset('b')]);
  behavior = (w, m) => {
    if (messages.length === 1) w.reply({ id: m.id, type: 'error', message: 'decode failed' });
    else result(w, m);
  };
  await analyzePhotos(['a', 'b']);
  expect(getAnalysisProgress().failed).toBe(1);
  expect(getAnalysisProgress().done).toBe(2);
  expect((await db.assets.get('a'))?.photoError).toBe('decode failed');
  behavior = result;
  await analyzePhotos(['a', 'b']);
  expect(messages).toHaveLength(3);
  expect((await db.assets.get('a'))?.photoError).toBeUndefined();
});
it('does not resurrect images deleted during inference', async () => {
  await db.assets.put(asset('a'));
  behavior = () => {};
  const task = analyzePhotos(['a']);
  await vi.waitFor(() => expect(messages.length).toBe(1));
  await db.assets.delete('a');
  result(messages[0].worker, messages[0]);
  await task;
  expect(await db.assets.get('a')).toBeUndefined();
});
it('preserves a reviewed correction when explicitly reanalyzing', async () => {
  const a = asset('a');
  a.photoAnalysis = {
    version: 1,
    model: 'manual',
    caption: 'A playground.',
    subjects: ['playground'],
    generatedAt: 1,
    reviewed: true,
  };
  await db.assets.put(a);
  await analyzePhotos(['a'], true);
  const saved = (await db.assets.get('a'))?.photoAnalysis;
  expect(saved?.caption).toBe('A playground.');
  expect(saved?.originalCaption).toBe('A person by the water.');
  expect(saved?.reviewed).toBe(true);
});
it('stops after repeated runtime failures with accurate progress counts', async () => {
  await db.assets.bulkAdd(['a', 'b', 'c', 'd'].map(asset));
  behavior = (w, m) => w.reply({ id: m.id, type: 'error', message: 'runtime failure' });
  await analyzePhotos(['a', 'b', 'c', 'd']);
  expect(messages).toHaveLength(3);
  expect(getAnalysisProgress()).toMatchObject({ phase: 'error', done: 3, failed: 3 });
});
