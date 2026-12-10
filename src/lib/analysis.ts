import type { Asset, Insight, Lang } from './types';
import { colorNames, hashDistance } from './images';
import { photoSearchText, derivePhotoInsights } from './photo-insights';
const stop = new Set(
  'the and for with this that from your have are was you will can all our not but into its has been their they them then than www com png jpg jpeg image screenshot photo untitled sample saved screen img http https text here there where what when how about just more some also these those each only new get one two now out use using see don does very much could would should at in on of to a an is it as by or be so we my me us'.split(
    ' ',
  ),
);
export function terms(text: string): string[] {
  const words = text.toLocaleLowerCase().match(/[a-z][a-z0-9-]{2,}|[\u4e00-\u9fff]{2,6}/g) || [];
  return [...new Set(words.filter((w) => !stop.has(w) && !/^\d+$/.test(w)))];
}
export function normalizeSearch(text: string) {
  return text.toLocaleLowerCase().replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '$1');
}
export function searchAssets(assets: Asset[], query: string): Asset[] {
  const q = normalizeSearch(query.trim());
  if (!q) return assets;
  const parts = q.match(/"[^"]+"|\S+/g) || [];
  return assets.filter((a) => {
    const hay = normalizeSearch(
      [
        a.name,
        a.filename,
        a.text,
        a.notes,
        photoSearchText(a),
        a.source,
        ...a.tags,
        a.colorFamily,
        colorNames[a.colorFamily]?.zh,
      ].join(' '),
    );
    return parts.every((p) => {
      if (p.startsWith('tag:')) return a.tags.some((t) => t.toLowerCase().includes(p.slice(4)));
      if (p.startsWith('color:')) return a.colorFamily === p.slice(6);
      return hay.includes(p.replace(/^"|"$/g, ''));
    });
  });
}
export function relatedAssets(asset: Asset, others: Asset[]): Asset[] {
  const base = new Set(
    terms(
      asset.name + ' ' + asset.text + ' ' + asset.tags.join(' ') + ' ' + photoSearchText(asset),
    ),
  );
  return others
    .filter((a) => a.id !== asset.id)
    .map((a) => {
      const overlap = terms(
        a.name + ' ' + a.text + ' ' + a.tags.join(' ') + ' ' + photoSearchText(a),
      ).filter((t) => base.has(t)).length;
      const similarity = 1 - hashDistance(asset.phash, a.phash) / 64;
      const sem = asset.embedding && a.embedding ? cosine(asset.embedding, a.embedding) : 0;
      return {
        a,
        score:
          overlap +
          (a.colorFamily === asset.colorFamily ? 0.5 : 0) +
          (similarity > 0.85 ? 3 : 0) +
          (sem > 0.7 ? sem * 4 : 0),
      };
    })
    .filter((x) => x.score > 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.a);
}
export function cosine(a: number[], b: number[]) {
  if (a.length !== b.length) return 0;
  let dot = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return dot / (Math.sqrt(aa * bb) || 1);
}
export function deriveInsights(assets: Asset[], lang: Lang): Insight[] {
  const zh = lang === 'zh',
    result: Insight[] = [];
  const active = assets.filter((a) => !a.deletedAt);
  if (active.length < 2) return [];
  const wordMap = new Map<string, string[]>();
  for (const a of active)
    for (const w of terms([a.name, a.text, a.notes, ...a.tags].join(' '))) {
      wordMap.set(w, [...(wordMap.get(w) || []), a.id]);
    }
  const seen = new Set<string>();
  for (const [word, ids] of [...wordMap]
    .filter(([, ids]) => ids.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)) {
    const signature = ids.slice().sort().join('|');
    if (seen.has(signature)) continue;
    seen.add(signature);
    result.push({
      id: 'topic-' + word,
      kind: 'topic',
      title: zh ? `反复出现的「${word}」` : `“${word}”`,
      description: zh
        ? `${ids.length} 张图片的标题、标签、笔记或识别文字中出现了这个词。`
        : `This word appears in the titles, tags, notes or extracted text of ${ids.length} images.`,
      evidence: ids,
      detail: zh
        ? '词语共现，不代表语义结论。查看原图，再决定是否归为一个集合。'
        : 'A shared word is a starting point, not a conclusion. Review the images and collect the ones that belong together.',
    });
    if (result.length >= 5) break;
  }
  const groups: Record<string, Asset[]> = {};
  for (const a of active) (groups[a.colorFamily] ||= []).push(a);
  for (const [color, items] of Object.entries(groups)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 2)) {
    if (items.length < 3) continue;
    result.push({
      id: 'color-' + color,
      kind: 'color',
      title: zh
        ? `${colorNames[color]?.zh || color}色系`
        : `${color.charAt(0).toUpperCase() + color.slice(1)} tones`,
      description: zh
        ? `${items.length} 张图片（${Math.round((items.length / active.length) * 100)}%）以这个色系为主。`
        : `${items.length} images (${Math.round((items.length / active.length) * 100)}% of this view) share this dominant color family.`,
      evidence: items.map((x) => x.id),
      color: colorNames[color]?.hex,
      detail: zh
        ? '基于缩小图像的像素统计。相似颜色不一定意味着相同主题。'
        : 'Measured from image pixels. A shared palette can connect references, but does not imply a shared subject.',
    });
  }
  const paired = new Set<string>();
  for (let i = 0; i < active.length && result.length < 12; i++) {
    if (paired.has(active[i].id)) continue;
    const a = active[i];
    const similar = active
      .slice(i + 1)
      .filter(
        (b) =>
          !paired.has(b.id) &&
          Math.abs(a.width / a.height - b.width / b.height) < 0.12 &&
          hashDistance(a.phash, b.phash) <= 6,
      );
    if (similar.length) {
      const ids = [a.id, ...similar.map((x) => x.id)];
      ids.forEach((x) => paired.add(x));
      result.push({
        id: 'similar-' + a.id,
        kind: 'similar',
        title: zh ? '相似图片' : 'Similar images',
        description: zh
          ? `${ids.length} 张图片有相似的明暗结构，可以对比版本或检查重复。`
          : `${ids.length} images have a similar light-and-dark structure. Compare versions or check for duplicates.`,
        evidence: ids,
        detail: zh
          ? '感知哈希提供候选项，不会自动删除。相似的构图也可能被匹配。'
          : 'Perceptual hashing suggests candidates; it never deletes anything. Simple layouts can also look similar to this detector.',
      });
    }
  }
  const links = new Map<string, string[]>();
  for (const a of active) {
    const urls =
      (a.text + ' ' + a.source).match(
        /(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/gi,
      ) || [];
    for (const url of new Set(
      urls.map((u) => {
        try {
          return new URL(u.startsWith('http') ? u : 'https://' + u).hostname.replace(/^www\./, '');
        } catch {
          return '';
        }
      }),
    )) {
      if (url) links.set(url, [...(links.get(url) || []), a.id]);
    }
  }
  for (const [host, ids] of links)
    if (ids.length >= 2)
      result.push({
        id: 'source-' + host,
        kind: 'text',
        title: zh ? `共同来源：${host}` : `Source: ${host}`,
        description: zh
          ? `${ids.length} 张图片提到了这个网站。`
          : `${ids.length} images mention this website in their text or source link.`,
        evidence: ids,
        detail: zh
          ? '来自提取文字或你填写的来源网址。OCR 可能识别错误，请核对原图。'
          : 'Found in extracted text or source URLs you added. Check the original: OCR can misread addresses.',
      });
  return [...derivePhotoInsights(active, lang), ...result];
}
export function buildReport(assets: Asset[], insights: Insight[], title: string, lang: Lang) {
  const zh = lang === 'zh';
  return `# ${title}\n\n${zh ? '导出日期' : 'Exported'}: ${new Date().toISOString().slice(0, 10)}\n${assets.length} ${zh ? '张图片' : 'images'}\n\n${insights
    .map(
      (i) =>
        `## ${i.title}\n\n${i.description}\n\n${i.detail}\n\n${i.evidence
          .map((id) => {
            const a = assets.find((a) => a.id === id);
            return a ? `- ${a.name} (${a.filename})${a.source ? ' — ' + a.source : ''}` : '';
          })
          .filter(Boolean)
          .join('\n')}`,
    )
    .join(
      '\n\n',
    )}\n\n## ${zh ? '图片索引' : 'Image index'}\n\n${assets.map((a) => `### ${a.name}\n\n- File: ${a.filename}\n- Tags: ${a.tags.join(', ')}\n${a.source ? '- Source: ' + a.source + '\n' : ''}${a.photoAnalysis ? '\nScene description (' + (a.photoAnalysis.reviewed ? 'reviewed' : 'model-generated, unreviewed') + '): ' + a.photoAnalysis.caption + '\n' : ''}${a.photoMetadata?.capturedAt ? '\nCapture time (EXIF, camera local time): ' + a.photoMetadata.capturedAt + '\n' : ''}${a.notes ? '\n' + a.notes + '\n' : ''}${a.text ? '\n' + a.text + '\n' : ''}`).join('\n')}`;
}
