import { db, newId } from './db';
import type { PhotoAnalysis } from './types';
import { PHOTO_MODEL, PHOTO_VERSION, captionSubjects, cleanCaption } from './photo-insights';
import { readPhotoMetadata } from './photo-metadata';
import { releaseOcr } from './ocr';
import { stopVision } from './vision';
export type AnalysisProgress = {
  phase: 'idle' | 'loading' | 'analyzing' | 'paused' | 'complete' | 'error';
  done: number;
  total: number;
  failed: number;
  progress: number;
  name: string;
  error: string;
  ids: string[];
};
let state: AnalysisProgress = {
  phase: 'idle',
  done: 0,
  total: 0,
  failed: 0,
  progress: 0,
  name: '',
  error: '',
  ids: [],
};
const listeners = new Set<() => void>();
export const getAnalysisProgress = () => state;
export function subscribeAnalysis(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
const update = (patch: Partial<AnalysisProgress>) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};
let worker: Worker | null = null,
  epoch = 0;
const requests = new Map<
  string,
  { resolve: (data: any) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }
>();
const stopped = new Error('Photo analysis paused.');
function terminate(reason = stopped) {
  worker?.terminate();
  worker = null;
  for (const req of requests.values()) {
    clearTimeout(req.timer);
    req.reject(reason);
  }
  requests.clear();
}
export function analysisBusy() {
  return state.phase === 'loading' || state.phase === 'analyzing';
}
export function pauseAnalysis() {
  if (!analysisBusy()) return;
  epoch++;
  terminate();
  update({ phase: 'paused', name: '', error: '' });
}
function send(type: string, data: Record<string, unknown> = {}, timeout = 180000) {
  return new Promise<any>((resolve, reject) => {
    const id = newId();
    const timer = setTimeout(() => {
      requests.delete(id);
      reject(
        new Error(
          type === 'init'
            ? 'The model download timed out. Check your connection and retry.'
            : 'This image took too long to analyze. Try again on a desktop browser.',
        ),
      );
      terminate(new Error('Analysis worker timed out.'));
    }, timeout);
    requests.set(id, { resolve, reject, timer });
    worker!.postMessage({ id, type, ...data });
  });
}
export async function analyzePhotos(ids: string[], force = false) {
  if (analysisBusy()) return;
  const run = ++epoch;
  const candidates = (await db.assets.bulkGet([...new Set(ids)])).filter(
    (a) => a && !a.deletedAt && (force || !a.photoAnalysis),
  );
  if (run !== epoch) return;
  if (!candidates.length) {
    update({
      phase: 'complete',
      done: 0,
      total: 0,
      failed: 0,
      progress: 100,
      name: '',
      error: '',
      ids: [],
    });
    return;
  }
  update({
    phase: 'loading',
    done: 0,
    total: candidates.length,
    failed: 0,
    progress: 0,
    name: '',
    error: '',
    ids: candidates.map((a) => a!.id),
  });
  try {
    stopVision();
    await releaseOcr();
    if (run !== epoch) return;
    worker = new Worker(new URL('./photo.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      if (run !== epoch) return;
      const d = e.data;
      if (d.type === 'progress') {
        update({ progress: d.progress });
        return;
      }
      const req = requests.get(d.id);
      if (!req) return;
      clearTimeout(req.timer);
      requests.delete(d.id);
      d.type === 'error' ? req.reject(new Error(d.message)) : req.resolve(d);
    };
    worker.onerror = (e) =>
      terminate(
        new Error(e.message || 'The photo model could not start. Try a recent desktop browser.'),
      );
    worker.onmessageerror = () =>
      terminate(new Error('The browser could not read the model response.'));
    await send('init', {}, 900000);
    let done = 0,
      failed = 0,
      consecutiveErrors = 0;
    for (const candidate of candidates) {
      if (run !== epoch) break;
      const a = await db.assets.get(candidate!.id);
      if (!a || a.deletedAt) {
        done++;
        continue;
      }
      update({
        phase: 'analyzing',
        done,
        failed,
        progress: Math.round((done / candidates.length) * 100),
        name: a.name,
      });
      try {
        const result = await send('caption', { blob: a.preview });
        if (run !== epoch) break;
        const caption = cleanCaption(result.caption);
        if (caption.length < 8)
          throw new Error('No useful description was returned. Try another image or retry.');
        const metadata = a.photoMetadata?.capturedAt
          ? a.photoMetadata
          : await readPhotoMetadata(a.blob);
        const current = await db.assets.get(a.id);
        if (current && !current.deletedAt) {
          // Keep user-reviewed corrections when the model is run again.
          const prior = current.photoAnalysis;
          const analysis: PhotoAnalysis = prior?.reviewed
            ? { ...prior, originalCaption: caption }
            : {
                version: PHOTO_VERSION,
                model: PHOTO_MODEL,
                caption,
                subjects: captionSubjects(caption),
                generatedAt: Date.now(),
                reviewed: false,
              };
          await db.assets.update(a.id, {
            photoAnalysis: analysis,
            photoMetadata: metadata,
            photoQuality: result.quality,
            photoError: undefined,
          });
        }
        consecutiveErrors = 0;
      } catch (error) {
        if (run !== epoch) break;
        const message = error instanceof Error ? error.message : 'Could not analyze this photo.';
        await db.assets.update(a.id, { photoError: message.slice(0, 500) });
        failed++;
        consecutiveErrors++;
        if (!worker || consecutiveErrors >= 3) {
          update({ done: done + 1, failed });
          throw error;
        }
      }
      done++;
      update({ done, failed, progress: Math.round((done / candidates.length) * 100) });
    }
    if (run === epoch) update({ phase: 'complete', name: '', progress: 100, error: '' });
  } catch (error) {
    if (run === epoch)
      update({
        phase: 'error',
        name: '',
        error: error instanceof Error ? error.message : 'Could not analyze photos.',
      });
  } finally {
    if (run === epoch) terminate();
  }
}
