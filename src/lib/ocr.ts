import { createWorker, type Worker } from 'tesseract.js';
import { db } from './db';
let worker: Worker | null = null;
let language = '';
let running = false;
let stopped = false;
let currentId = '';
let epoch = 0;
type Progress = { id: string; status: string; progress: number; remaining: number };
let callback: (p: Progress | null) => void = () => {};
export function setOcrListener(fn: typeof callback) {
  callback = fn;
}
export function stopOcr() {
  stopped = true;
}
export async function releaseOcr() {
  stopped = true;
  epoch++;
  const current = worker;
  worker = null;
  language = '';
  running = false;
  callback(null);
  if (current) await current.terminate().catch(() => {});
}
export async function runOcr(lang: string, onlyIds?: string[]) {
  if (running) return;
  const run = ++epoch;
  running = true;
  stopped = false;
  try {
    let list = (await db.assets.toArray()).filter(
      (a) =>
        !a.deletedAt && !a.demo && (onlyIds ? onlyIds.includes(a.id) : a.ocrStatus === 'pending'),
    );
    if (!list.length) return;
    if (worker && language !== lang) {
      await worker.terminate();
      worker = null;
    }
    if (!worker) {
      currentId = list[0].id;
      callback({ id: currentId, status: 'loading', progress: 0, remaining: list.length });
      const created = await createWorker(lang, 1, {
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr/core',
        logger: (m) => {
          if (run !== epoch) return;
          callback({
            id: currentId,
            status: m.status,
            progress: m.progress || 0,
            remaining: list.length,
          });
        },
      });
      if (run !== epoch) {
        await created.terminate();
        return;
      }
      worker = created;
      language = lang;
    }
    for (const a of list) {
      if (stopped || run !== epoch) break;
      currentId = a.id;
      callback({ id: a.id, status: 'recognizing text', progress: 0, remaining: list.length });
      try {
        const { data } = await worker.recognize(a.preview);
        const existing = await db.assets.get(a.id);
        if (run === epoch && existing && !existing.deletedAt)
          await db.assets.update(a.id, {
            text: data.confidence >= 35 ? data.text.trim() : '',
            ocrConfidence: data.confidence,
            ocrStatus: 'done',
            ocrError: undefined,
          });
      } catch (e) {
        if (run !== epoch) break;
        await db.assets.update(a.id, {
          ocrStatus: 'error',
          ocrError: e instanceof Error ? e.message : 'Recognition failed',
        });
      }
    }
  } catch (e) {
    if (run !== epoch) return;
    const pending = (await db.assets.toArray()).filter(
      (a) =>
        !a.demo &&
        !a.deletedAt &&
        a.ocrStatus === 'pending' &&
        (!onlyIds || onlyIds.includes(a.id)),
    );
    for (const a of pending)
      await db.assets.update(a.id, {
        ocrStatus: 'error',
        ocrError: e instanceof Error ? e.message : 'Recognition unavailable',
      });
    if (worker) {
      await worker.terminate();
      worker = null;
    }
  } finally {
    if (run === epoch) {
      running = false;
      callback(null);
    }
  }
}
