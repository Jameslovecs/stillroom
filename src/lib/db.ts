import Dexie, { type EntityTable } from 'dexie';
import type { Asset, Collection, SavedNote, Settings } from './types';
export const db = new Dexie('stillroom-library') as Dexie & {
  assets: EntityTable<Asset, 'id'>;
  collections: EntityTable<Collection, 'id'>;
  notes: EntityTable<SavedNote, 'id'>;
};
db.version(1).stores({
  assets: 'id,hash,createdAt,deletedAt,*tags,*collectionIds',
  collections: 'id,createdAt',
  notes: 'id,createdAt',
});
export const defaults: Settings = {
  lang: 'en',
  ocrLanguage: 'eng',
  autoOcr: true,
  grid: 'comfortable',
  mode: 'demo',
  analysisEnabled: false,
  autoAnalyze: false,
};
export function readSettings(): Settings {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem('stillroom-settings') || '{}') };
  } catch {
    return defaults;
  }
}
export function writeSettings(s: Settings) {
  localStorage.setItem('stillroom-settings', JSON.stringify(s));
}
export function newId() {
  return crypto.randomUUID();
}
export function safeUrl(s: string) {
  try {
    const u = new URL(s);
    return ['https:', 'http:'].includes(u.protocol) ? u.href : '';
  } catch {
    return '';
  }
}
export function bytes(n: number) {
  return n >= 1048576
    ? `${(n / 1048576).toFixed(1)} MB`
    : n >= 1024
      ? `${Math.round(n / 1024)} KB`
      : `${n} B`;
}
export async function trashAssets(ids: string[]) {
  await db.assets.where('id').anyOf(ids).modify({ deletedAt: Date.now() });
}
export async function restoreAssets(ids: string[]) {
  await db.assets
    .where('id')
    .anyOf(ids)
    .modify((a) => {
      delete a.deletedAt;
    });
}
export async function removeCollection(id: string) {
  await db.transaction('rw', db.assets, db.collections, async () => {
    await db.assets
      .where('collectionIds')
      .equals(id)
      .modify((a) => {
        a.collectionIds = a.collectionIds.filter((x) => x !== id);
      });
    await db.collections.delete(id);
  });
}
