import JSZip from 'jszip';
import { db, newId } from './db';
import { createAsset } from './images';
import type { Asset, Collection, SavedNote } from './types';
import {
  sanitizePhotoAnalysis,
  sanitizePhotoMetadata,
  sanitizePhotoQuality,
} from './photo-insights';
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export async function backupLibrary(onProgress: (n: number) => void) {
  const assets = (await db.assets.toArray()).filter((a) => !a.demo),
    collections = (await db.collections.toArray()).filter((a) => !a.demo),
    notes = (await db.notes.toArray()).filter((n) => !n.demo);
  const zip = new JSZip();
  const records = [];
  let i = 0;
  for (const a of assets) {
    const { blob, thumbnail, preview, ...meta } = a;
    const path = `images/${a.id}`;
    zip.file(path, await blob.arrayBuffer());
    records.push({ ...meta, path });
    onProgress(Math.round((++i / Math.max(1, assets.length)) * 70));
  }
  zip.file(
    'stillroom.json',
    JSON.stringify(
      {
        format: 'stillroom',
        version: 1,
        exportedAt: new Date().toISOString(),
        assets: records,
        collections,
        notes,
      },
      null,
      2,
    ),
  );
  const output = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, (m) =>
    onProgress(70 + Math.round(m.percent * 0.3)),
  );
  download(output, `stillroom-backup-${new Date().toISOString().slice(0, 10)}.zip`);
}
function text(v: unknown, max = 100000) {
  return typeof v === 'string' ? v.slice(0, max) : '';
}
function strings(v: unknown) {
  return Array.isArray(v)
    ? v
        .filter((x) => typeof x === 'string')
        .map((x) => x.slice(0, 200))
        .slice(0, 100)
    : [];
}
export async function restoreBackup(file: File, onProgress: (n: number) => void) {
  if (file.size > 250 * 1024 * 1024) throw new Error('Choose a backup smaller than 250 MB.');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const entries = Object.values(zip.files);
  if (entries.length > 2500) throw new Error('This backup contains too many files.');
  // Inspect declared decompressed lengths before allocating data (ZIP bomb protection).
  let expanded = 0;
  for (const e of entries) {
    const size =
      (e as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize || 0;
    if (size > 35 * 1024 * 1024) throw new Error('An entry exceeds the 35 MB safety limit.');
    expanded += size;
  }
  if (expanded > 500 * 1024 * 1024)
    throw new Error('This backup is too large to restore in one operation.');
  const entry = zip.file('stillroom.json');
  if (!entry) throw new Error('This is not a Stillroom backup.');
  const data = JSON.parse(await entry.async('string'));
  if (
    data.format !== 'stillroom' ||
    data.version !== 1 ||
    !Array.isArray(data.assets) ||
    data.assets.length > 2000
  )
    throw new Error('Unsupported or damaged Stillroom backup.');
  const existing = (await db.assets.toArray()).filter((a) => !a.demo);
  const hashes = new Map(existing.map((a) => [a.hash, a.id]));
  const idMap = new Map<string, string>(),
    colMap = new Map<string, string>();
  const currentCollections = (await db.collections.toArray()).filter((c) => !c.demo);
  const collections: Collection[] = (Array.isArray(data.collections) ? data.collections : [])
    .slice(0, 1000)
    .map((c: Record<string, unknown>) => {
      const existingCollection = currentCollections.find(
        (x) => x.id === c.id || (x.name === c.name && x.description === c.description),
      );
      const id = existingCollection?.id || newId();
      colMap.set(text(c.id), id);
      return {
        id,
        name: text(c.name, 120) || 'Restored collection',
        description: text(c.description, 2000),
        createdAt: Date.now(),
        demo: false,
        color: /^#[a-f0-9]{6}$/i.test(String(c.color)) ? String(c.color) : '#76856b',
      };
    });
  const assets: Asset[] = [];
  const duplicateMemberships = new Map<string, string[]>();
  const duplicateAnalysis = new Map<
    string,
    Pick<Asset, 'photoAnalysis' | 'photoMetadata' | 'photoQuality'>
  >();
  for (let i = 0; i < data.assets.length; i++) {
    const a = data.assets[i];
    if (!a || typeof a !== 'object' || typeof a.path !== 'string' || !a.path.startsWith('images/'))
      throw new Error('Invalid image record.');
    const image = zip.file(a.path);
    if (!image) throw new Error('A backup image is missing.');
    const blob = await image.async('blob');
    const asset = await createAsset(
      new File([blob], text(a.filename, 250) || 'restored.jpg', {
        type: text(a.mime, 80),
        lastModified: Number.isFinite(a.fileDate) ? a.fileDate : Date.now(),
      }),
      false,
    );
    const prior = hashes.get(asset.hash);
    if (prior) {
      idMap.set(text(a.id), prior);
      duplicateAnalysis.set(prior, {
        photoAnalysis: sanitizePhotoAnalysis(a.photoAnalysis),
        photoMetadata: sanitizePhotoMetadata(a.photoMetadata),
        photoQuality: sanitizePhotoQuality(a.photoQuality),
      });
      const memberships = strings(a.collectionIds)
        .map((x) => colMap.get(x))
        .filter((id): id is string => !!id);
      duplicateMemberships.set(prior, [
        ...new Set([...(duplicateMemberships.get(prior) || []), ...memberships]),
      ]);
      onProgress(Math.round(((i + 1) / data.assets.length) * 90));
      continue;
    }
    Object.assign(asset, {
      name: text(a.name, 250) || asset.name,
      photoAnalysis: sanitizePhotoAnalysis(a.photoAnalysis),
      photoQuality: sanitizePhotoQuality(a.photoQuality),
      photoMetadata: sanitizePhotoMetadata(a.photoMetadata) || asset.photoMetadata,
      tags: strings(a.tags),
      notes: text(a.notes),
      source: text(a.source, 2000),
      favorite: !!a.favorite,
      collectionIds: strings(a.collectionIds)
        .map((x) => colMap.get(x))
        .filter(Boolean),
      text: text(a.text),
      ocrStatus: ['done', 'skipped', 'error', 'pending'].includes(a.ocrStatus)
        ? a.ocrStatus
        : 'skipped',
      createdAt: Number.isFinite(a.createdAt) ? a.createdAt : Date.now(),
      deletedAt: Number.isFinite(a.deletedAt) ? a.deletedAt : undefined,
    });
    idMap.set(text(a.id), asset.id);
    hashes.set(asset.hash, asset.id);
    assets.push(asset);
    onProgress(Math.round(((i + 1) / data.assets.length) * 90));
  }
  const notes: SavedNote[] = (Array.isArray(data.notes) ? data.notes : [])
    .slice(0, 2000)
    .map((n: Record<string, unknown>) => ({
      id: newId(),
      title: text(n.title, 250),
      body: text(n.body),
      assetIds: strings(n.assetIds)
        .map((id) => idMap.get(id))
        .filter((id): id is string => !!id),
      createdAt: Date.now(),
      demo: false,
    }));
  await db.transaction('rw', db.assets, db.collections, db.notes, async () => {
    await db.assets.bulkAdd(assets);
    await db.collections.bulkAdd(
      collections.filter((c) => !currentCollections.some((x) => x.id === c.id)),
    );
    for (const [id, memberships] of duplicateMemberships)
      await db.assets
        .where('id')
        .equals(id)
        .modify((a) => {
          a.collectionIds = [...new Set([...a.collectionIds, ...memberships])];
        });
    for (const [id, data] of duplicateAnalysis)
      await db.assets
        .where('id')
        .equals(id)
        .modify((a) => {
          if (!a.photoAnalysis && data.photoAnalysis) a.photoAnalysis = data.photoAnalysis;
          if (!a.photoMetadata && data.photoMetadata) a.photoMetadata = data.photoMetadata;
          if (!a.photoQuality && data.photoQuality) a.photoQuality = data.photoQuality;
        });
    const currentNotes = (await db.notes.toArray()).filter((n) => !n.demo);
    await db.notes.bulkAdd(
      notes.filter(
        (n) =>
          !currentNotes.some(
            (x) =>
              x.title === n.title &&
              x.body === n.body &&
              x.assetIds.slice().sort().join(',') === n.assetIds.slice().sort().join(','),
          ),
      ),
    );
  });
  onProgress(100);
  return assets.length;
}
export async function exportImages(assets: Asset[]) {
  const zip = new JSZip();
  for (const [i, a] of assets.entries())
    zip.file(
      `${String(i + 1).padStart(3, '0')}-${a.filename.replace(/[^\p{L}\p{N}._ -]/gu, '_')}`,
      await a.blob.arrayBuffer(),
    );
  zip.file(
    'metadata.json',
    JSON.stringify(
      assets.map(({ blob, thumbnail, preview, embedding, ...a }) => a),
      null,
      2,
    ),
  );
  download(await zip.generateAsync({ type: 'blob' }), 'stillroom-images.zip');
}
