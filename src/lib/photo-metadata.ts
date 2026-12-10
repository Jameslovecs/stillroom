import exifr from 'exifr';
import type { PhotoMetadata } from './types';
import { normalizeCaptureDate } from './photo-insights';
export async function readPhotoMetadata(blob: Blob): Promise<PhotoMetadata> {
  try {
    const m = await exifr.parse(blob, {
      pick: ['DateTimeOriginal', 'Make', 'Model'],
      reviveValues: false,
      gps: false,
    });
    if (!m) return {};
    const capturedAt = normalizeCaptureDate(m.DateTimeOriginal);
    const camera = [m.Make, m.Model]
      .filter((s) => typeof s === 'string')
      .join(' ')
      .slice(0, 120);
    return { capturedAt, camera: camera || undefined };
  } catch {
    return {};
  }
}
