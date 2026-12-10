import type { Asset } from './types';
import { newId } from './db';
import { readPhotoMetadata } from './photo-metadata';
export const colorNames: Record<string, { en: string; zh: string; hex: string }> = {
  red: { en: 'Red', zh: '红色', hex: '#b86055' },
  orange: { en: 'Orange', zh: '橙色', hex: '#c58d62' },
  yellow: { en: 'Yellow', zh: '黄色', hex: '#c5b55b' },
  green: { en: 'Green', zh: '绿色', hex: '#6f8568' },
  blue: { en: 'Blue', zh: '蓝色', hex: '#6a8fba' },
  purple: { en: 'Purple', zh: '紫色', hex: '#9d83ad' },
  pink: { en: 'Pink', zh: '粉色', hex: '#ca90a3' },
  neutral: { en: 'Neutral', zh: '中性色', hex: '#aba99f' },
};
export function family(r: number, g: number, b: number): string {
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min;
  if (d < 26 || max < 45 || min > 225) return 'neutral';
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return h < 15 || h >= 345
    ? 'red'
    : h < 43
      ? 'orange'
      : h < 70
        ? 'yellow'
        : h < 165
          ? 'green'
          : h < 255
            ? 'blue'
            : h < 290
              ? 'purple'
              : 'pink';
}
function canvasBlob(c: HTMLCanvasElement, type = 'image/webp', quality = 0.86): Promise<Blob> {
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('Could not decode this image.'))), type, quality),
  );
}
export async function decodeImage(blob: Blob) {
  const u = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = u;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(u);
  }
}
export async function createAsset(file: File, autoOcr = true): Promise<Asset> {
  if (file.size > 30 * 1024 * 1024)
    throw new Error('This image is larger than 30 MB. Export a smaller copy first.');
  if (
    !/\.(jpe?g|png|webp|gif|avif|heic|heif|bmp|svg)$/i.test(file.name) &&
    !file.type.startsWith('image/')
  )
    throw new Error('Choose a JPG, PNG, WebP, GIF, AVIF, HEIC or SVG image.');
  let renderBlob: Blob = file;
  if (/\.(heic|heif)$/i.test(file.name) || /heic|heif/.test(file.type)) {
    try {
      await decodeImage(file);
    } catch {
      const { default: convert } = await import('heic2any');
      const result = await convert({ blob: file, toType: 'image/jpeg', quality: 0.9 });
      renderBlob = Array.isArray(result) ? result[0] : result;
    }
  }
  const img = await decodeImage(renderBlob);
  const width = img.naturalWidth,
    height = img.naturalHeight;
  if (!width || !height || width * height > 100000000)
    throw new Error('This image is too large to process safely. Try a smaller export.');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  async function scaled(max: number) {
    const ratio = Math.min(1, max / Math.max(width, height));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvasBlob(canvas);
  }
  const thumbnail = await scaled(640),
    preview = await scaled(2200);
  canvas.width = 64;
  canvas.height = 64;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 64, 64);
  ctx.drawImage(img, 0, 0, 64, 64);
  const pixels = ctx.getImageData(0, 0, 64, 64).data;
  const counts = new Map<string, { n: number; r: number; g: number; b: number }>();
  const families: Record<string, number> = {};
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2];
    const key = [r, g, b].map((n) => Math.round(n / 32) * 32).join(',');
    const item = counts.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    item.n++;
    item.r += r;
    item.g += g;
    item.b += b;
    counts.set(key, item);
    const f = family(r, g, b);
    families[f] = (families[f] || 0) + 1;
  }
  const palette = [...counts.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, 5)
    .map(
      (c) =>
        '#' +
        [c.r, c.g, c.b]
          .map((n) =>
            Math.round(n / c.n)
              .toString(16)
              .padStart(2, '0'),
          )
          .join(''),
    );
  const colorFamily = Object.entries(families).sort((a, b) => b[1] - a[1])[0][0];
  canvas.width = 9;
  canvas.height = 8;
  ctx.drawImage(img, 0, 0, 9, 8);
  const d = ctx.getImageData(0, 0, 9, 8).data;
  let phash = '';
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const i = (y * 9 + x) * 4;
      phash += d[i] + d[i + 1] + d[i + 2] > d[i + 4] + d[i + 5] + d[i + 6] ? '1' : '0';
    }
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())),
  )
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
  return {
    id: newId(),
    photoMetadata: await readPhotoMetadata(file),
    name: file.name.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' '),
    filename: file.name,
    mime: file.type || 'image/jpeg',
    size: file.size,
    width,
    height,
    createdAt: Date.now(),
    fileDate: file.lastModified || Date.now(),
    tags: [],
    notes: '',
    source: '',
    favorite: false,
    collectionIds: [],
    text: '',
    ocrStatus: autoOcr ? 'pending' : 'skipped',
    palette,
    colorFamily,
    hash,
    phash,
    demo: false,
    blob: file,
    thumbnail,
    preview,
  };
}
export function hashDistance(a: string, b: string) {
  if (a.length !== 64 || b.length !== 64) return 64;
  let n = 0;
  for (let i = 0; i < 64; i++) if (a[i] !== b[i]) n++;
  return n;
}
