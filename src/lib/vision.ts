import { db, newId } from './db';
import type { Asset } from './types';
import { cosine } from './analysis';
let worker: Worker | null = null;
let ready = false;
const requests = new Map<string, { resolve: (data: any) => void; reject: (e: Error) => void }>();
export type VisionProgress = {
  status: 'loading' | 'indexing' | 'ready' | 'error' | 'off';
  progress: number;
  message: string;
  done?: number;
  total?: number;
};
let listener: (p: VisionProgress) => void = () => {};
export function setVisionListener(fn: typeof listener) {
  listener = fn;
}
function send(type: string, data: Record<string, unknown> = {}) {
  return new Promise<any>((resolve, reject) => {
    const id = newId();
    requests.set(id, { resolve, reject });
    worker!.postMessage({ id, type, ...data });
  });
}
export function stopVision() {
  worker?.terminate();
  worker = null;
  ready = false;
  requests.forEach((r) => r.reject(new Error('Visual search stopped.')));
  requests.clear();
  listener({ status: 'off', progress: 0, message: '' });
}
export async function enableVision(assets: Asset[]) {
  try {
    if (!worker) {
      worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => {
        const d = e.data;
        if (d.type === 'progress') {
          listener({ status: 'loading', progress: d.progress, message: d.file });
          return;
        }
        const req = requests.get(d.id);
        if (!req) return;
        requests.delete(d.id);
        d.type === 'error' ? req.reject(new Error(d.message)) : req.resolve(d);
      };
      worker.onerror = (e) => {
        requests.forEach((r) => r.reject(new Error(e.message || 'Model worker could not start.')));
        requests.clear();
      };
    }
    if (!ready) {
      listener({ status: 'loading', progress: 0, message: 'Downloading visual search model' });
      await send('init');
      ready = true;
    }
    const pending = assets.filter((a) => !a.embedding);
    for (let i = 0; i < pending.length; i++) {
      listener({
        status: 'indexing',
        progress: (i / pending.length) * 100,
        message: pending[i].name,
        done: i,
        total: pending.length,
      });
      const { embedding } = await send('image', { blob: pending[i].thumbnail });
      await db.assets.update(pending[i].id, { embedding });
    }
    listener({ status: 'ready', progress: 100, message: '' });
  } catch (e) {
    listener({
      status: 'error',
      progress: 0,
      message: e instanceof Error ? e.message : 'Could not load model',
    });
    throw e;
  }
}
export async function visualSearch(query: string, assets: Asset[]) {
  if (!ready) throw new Error('Enable visual search in Settings first.');
  const { embedding } = await send('query', { query });
  return assets
    .filter((a) => a.embedding)
    .map((a) => ({ id: a.id, score: cosine(embedding, a.embedding!) }))
    .sort((a, b) => b.score - a.score);
}
export function visionReady() {
  return ready;
}
