import type { Asset, Insight, Lang, PhotoAnalysis, PhotoMetadata, PhotoQuality } from './types';
import { hashDistance } from './images';

// Labels describe visible content, never identities, health, or personal traits.
export const subjects = [
  [
    'coast',
    'Coast & beach',
    '海岸与沙滩',
    'beach|coast|seaside|seashore|ocean|sea|shoreline|waterfront',
  ],
  ['water', 'Water', '水面', 'water|lake|river|pond|ocean|sea|canal'],
  [
    'sunset',
    'Sunset & sunrise',
    '日落与日出',
    'sunset|sunrise|setting sun|sun is setting|rising sun|dusk|dawn',
  ],
  ['mountains', 'Mountains', '山地', 'mountain|mountains|mountainous|hill|hills|cliff|cliffs'],
  ['forest', 'Forest & woods', '森林', 'forest|woods|woodland|jungle'],
  ['trees', 'Trees', '树木', 'tree|trees|pine|palms|palm'],
  ['flowers', 'Flowers & plants', '花草', 'flower|flowers|plants|plant|blossoms|garden'],
  ['snow', 'Snow & ice', '冰雪', 'snow|snowy|ice|icy|glacier'],
  ['sky', 'Sky & clouds', '天空与云', 'sky|skies|cloud|clouds|cloudy'],
  ['night', 'Night scenes', '夜景', 'night|nighttime|night time|moon|stars|after dark'],
  ['park', 'Parks & gardens', '公园与花园', 'park|garden|gardens|lawn'],
  ['playground', 'Playgrounds', '游乐场', 'playground|slide|slides|swing|swings|jungle gym'],
  ['trail', 'Paths & trails', '小路与步道', 'path|paths|trail|trails|walkway|footpath'],
  ['street', 'Streets & roads', '街道与道路', 'street|streets|road|roads|highway|sidewalk'],
  ['buildings', 'Buildings', '建筑', 'building|buildings|architecture|skyscraper|tower|towers'],
  ['house', 'Homes', '住宅', 'house|houses|home|cottage|cabin'],
  ['bridge', 'Bridges', '桥梁', 'bridge|bridges'],
  ['kitchen', 'Kitchens', '厨房', 'kitchen|kitchens|stove|oven|refrigerator'],
  ['bedroom', 'Bedrooms', '卧室', 'bedroom|bed|beds'],
  ['livingroom', 'Living rooms', '客厅', 'living room|sofa|couch'],
  ['workspace', 'Workspaces', '工作空间', 'office|workspace|desk|computer|laptop|keyboard'],
  ['cafe', 'Cafés & restaurants', '咖啡馆与餐厅', 'cafe|café|restaurant|coffee shop|dining room'],
  ['shop', 'Shops & markets', '商店与市场', 'store|shop|market|supermarket'],
  ['people', 'People', '人物', 'person|people|man|woman|men|women|child|children|boy|girl|crowd'],
  ['dog', 'Dogs', '狗', 'dog|dogs|puppy|puppies'],
  ['cat', 'Cats', '猫', 'cat|cats|kitten|kittens'],
  ['birds', 'Birds', '鸟类', 'bird|birds|duck|ducks|seagull|seagulls'],
  [
    'wildlife',
    'Other animals',
    '其他动物',
    'horse|horses|cow|cows|sheep|deer|elephant|bear|fish|turtle|rabbit|lion',
  ],
  [
    'food',
    'Food',
    '食物',
    'food|meal|dish|pizza|bread|cake|salad|sandwich|fruit|vegetables|rice|noodles|breakfast|dinner',
  ],
  ['drinks', 'Drinks', '饮品', 'drink|coffee|tea|wine|beer|juice|bottle|cup|mug'],
  ['car', 'Cars', '汽车', 'car|cars|truck|trucks|vehicle|vehicles|bus'],
  ['bike', 'Bicycles', '自行车', 'bicycle|bicycles|bike|bikes|cycling|cyclist'],
  ['train', 'Trains', '火车', 'train|trains|railway|railroad|tram'],
  ['plane', 'Aircraft', '飞机', 'airplane|plane|aircraft|helicopter'],
  ['boat', 'Boats', '船只', 'boat|boats|ship|ships|sailboat|yacht|kayak|canoe'],
  ['bench', 'Benches', '长椅', 'bench|benches'],
  ['chairs', 'Chairs', '椅子', 'chair|chairs|stool|stools|seat|seats'],
  ['table', 'Tables', '桌子', 'table|tables|counter|countertop'],
  ['windows', 'Windows', '窗户', 'window|windows'],
  [
    'books',
    'Books & documents',
    '书籍与文档',
    'book|books|notebook|document|documents|paper|papers|receipt|page|pages',
  ],
  [
    'screen',
    'Screens & interfaces',
    '屏幕与界面',
    'screen|screens|screenshot|website|interface|monitor|phone|television',
  ],
  [
    'sign',
    'Signs & lettering',
    '标识与文字',
    'sign|signs|signage|lettering|text|words|poster|board',
  ],
  [
    'art',
    'Art & sculpture',
    '艺术与雕塑',
    'painting|paintings|sculpture|statue|artwork|drawing|mural',
  ],
  ['clothing', 'Clothing', '服装', 'shirt|shirts|jacket|coat|dress|hat|clothing|shoes'],
  [
    'sports',
    'Sports',
    '运动',
    'sport|sports|soccer|football|basketball|tennis|baseball|skateboard|surfboard|skiing',
  ],
  ['camping', 'Camping', '露营', 'tent|tents|camping|campfire'],
  ['walking', 'Walking & hiking', '步行与徒步', 'walking|hiking|hiker|hikers'],
  ['sitting', 'Seated subjects', '坐姿人物', 'sitting|seated'],
] as const;
import { PHOTO_VERSION } from './photo-model';
export { PHOTO_MODEL, PHOTO_REVISION, PHOTO_VERSION } from './photo-model';
const broad = new Set([
  'sky',
  'trees',
  'water',
  'windows',
  'table',
  'chairs',
  'clothing',
  'sitting',
]);
export function subjectLabel(id: string, lang: Lang) {
  const entry = subjects.find((x) => x[0] === id);
  return entry ? entry[lang === 'zh' ? 2 : 1] : id;
}
export function cleanCaption(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const clean = raw
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1600);
  const sentences = clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
  const seen = new Set<string>();
  return sentences
    .filter((s) => {
      const key = s.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const zhAliases: Record<string, string> = {
  coast: '海边|海岸|沙滩|海滩|海滨|海洋',
  water: '水面|海面|海水|湖面|湖泊|河流|河面|池塘|运河',
  sunset: '日落|夕阳|日出|落日|黄昏|黎明',
  mountains: '山峰|山脉|山地|山丘|悬崖',
  forest: '森林|树林|丛林',
  trees: '树木|松树|棕榈|大树',
  flowers: '花朵|鲜花|植物|花草',
  snow: '冰雪|积雪|雪地|冰川',
  sky: '天空|云层|乌云|白云|多云',
  night: '夜景|夜晚|星空|月亮',
  park: '公园|花园|草坪',
  playground: '游乐场|滑梯|秋千',
  trail: '步道|小路|徒步路线',
  street: '街道|马路|公路|人行道',
  buildings: '建筑|大楼|高楼',
  house: '房屋|住宅|小屋',
  bridge: '桥梁|大桥',
  kitchen: '厨房|炉灶|冰箱',
  bedroom: '卧室|床铺',
  livingroom: '客厅|沙发',
  workspace: '办公室|工作空间|书桌|电脑|键盘',
  cafe: '咖啡馆|餐厅|咖啡店',
  shop: '商店|市场|超市',
  people: '人物|人们|行人|一个人|两个人|男子|女子|男人|女人|小孩|孩子|儿童',
  dog: '狗|小犬',
  cat: '猫(?!头鹰)',
  birds: '鸟|鸭|海鸥',
  wildlife: '动物|马匹|绵羊|大象|兔子|鹿',
  food: '食物|饭菜|披萨|面包|蛋糕|沙拉|三明治|水果|蔬菜|米饭|面条',
  drinks: '饮料|咖啡|茶杯|酒杯|果汁',
  car: '汽车|卡车|轿车|公交车',
  bike: '自行车|单车|骑车',
  train: '火车|列车|铁路',
  plane: '飞机|直升机',
  boat: '船只|小船|轮船|帆船|游艇',
  bench: '长椅|长凳',
  chairs: '椅子|凳子|座椅',
  table: '桌子|餐桌|柜台',
  windows: '窗户|窗子',
  books: '书籍|笔记本|文件|文档|收据|纸张',
  screen: '屏幕|截图|网页|界面|手机|显示器',
  sign: '标识|标志|招牌|告示|文字|海报',
  art: '绘画|雕塑|雕像|艺术品',
  clothing: '衣服|服装|外套|衬衫|帽子',
  sports: '运动|足球|篮球|网球|滑板|冲浪|滑雪',
  camping: '露营|帐篷|篝火',
  walking: '步行|散步|徒步|行走',
  sitting: '坐着|坐在|坐姿',
};
export function captionSubjects(caption: string): string[] {
  const positive = caption
    .toLowerCase()
    .split(/[.!?;。！？；，]|\bbut\b/)
    .filter((s) => !/\b(no|not|without|absent|none|cannot|can't)\b|没有|未见|看不到|不存在/.test(s))
    .join(' ');
  return subjects
    .filter(
      (s) =>
        new RegExp(`\\b(?:${s[3]})\\b`, 'i').test(positive) ||
        (zhAliases[s[0]] && new RegExp(zhAliases[s[0]]).test(positive)),
    )
    .map((s) => s[0]);
}
export function photoSearchText(a: Asset) {
  if (!a.photoAnalysis) return '';
  return [
    a.photoAnalysis.caption,
    ...a.photoAnalysis.subjects.flatMap((id) => [subjectLabel(id, 'en'), subjectLabel(id, 'zh')]),
  ].join(' ');
}
export function normalizeCaptureDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const m = value.match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s] = m;
  const dt = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  if (
    +y < 1900 ||
    +y > 2100 ||
    dt.getUTCFullYear() !== +y ||
    dt.getUTCMonth() !== +mo - 1 ||
    dt.getUTCDate() !== +d ||
    +h > 23 ||
    +mi > 59 ||
    +s > 59
  )
    return undefined;
  return `${y}-${mo}-${d}T${h}:${mi}:${s}`;
}
export function sanitizePhotoAnalysis(v: unknown): PhotoAnalysis | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const a = v as Record<string, unknown>;
  const caption = cleanCaption(a.caption);
  if (!caption || a.version !== PHOTO_VERSION) return undefined;
  return {
    version: 1,
    model: typeof a.model === 'string' ? a.model.slice(0, 160) : 'restored',
    caption,
    subjects: captionSubjects(caption),
    generatedAt: Number.isFinite(a.generatedAt) ? Number(a.generatedAt) : Date.now(),
    reviewed: a.reviewed === true,
    ...(typeof a.originalCaption === 'string'
      ? { originalCaption: cleanCaption(a.originalCaption) }
      : {}),
  };
}
export function sanitizePhotoMetadata(v: unknown): PhotoMetadata | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const m = v as Record<string, unknown>;
  const capturedAt = normalizeCaptureDate(m.capturedAt);
  const camera = typeof m.camera === 'string' ? m.camera.slice(0, 120) : undefined;
  return capturedAt || camera ? { capturedAt, camera } : undefined;
}
export function sanitizePhotoQuality(v: unknown): PhotoQuality | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const q = v as Record<string, unknown>;
  if (
    !['brightness', 'darkFraction', 'brightFraction'].every(
      (key) =>
        typeof q[key] === 'number' &&
        Number.isFinite(q[key]) &&
        Number(q[key]) >= 0 &&
        Number(q[key]) <= 1,
    )
  )
    return undefined;
  return {
    brightness: Number(q.brightness),
    darkFraction: Number(q.darkFraction),
    brightFraction: Number(q.brightFraction),
  };
}
export interface PhotoPair {
  a: Asset;
  b: Asset;
  shared: string[];
  onlyA: string[];
  onlyB: string[];
  visualMatch: boolean;
  score: number;
}
export function comparePhotos(a: Asset, b: Asset): PhotoPair {
  const aa = a.photoAnalysis?.subjects || [],
    bb = b.photoAnalysis?.subjects || [];
  const shared = aa.filter((id) => bb.includes(id));
  const visualMatch =
    hashDistance(a.phash, b.phash) <= 22 && Math.abs(a.width / a.height - b.width / b.height) < 0.2;
  const weight = (id: string) => (broad.has(id) ? 0.4 : 1);
  const common = shared.reduce((sum, id) => sum + weight(id), 0);
  const union = [...new Set([...aa, ...bb])].reduce((sum, id) => sum + weight(id), 0);
  return {
    a,
    b,
    shared,
    onlyA: aa.filter((id) => !bb.includes(id)),
    onlyB: bb.filter((id) => !aa.includes(id)),
    visualMatch,
    score: common / Math.max(union, 1) + (visualMatch ? 0.4 : 0),
  };
}
export function photoPairs(assets: Asset[], limit = 6): PhotoPair[] {
  const analyzed = assets.filter((a) => !a.deletedAt && a.photoAnalysis);
  // Subject inverted lists limit comparisons for larger libraries. Sample each bucket across its full range.
  const buckets = new Map<string, Asset[]>();
  for (const a of analyzed)
    for (const id of a.photoAnalysis!.subjects) {
      const b = buckets.get(id) || [];
      b.push(a);
      buckets.set(id, b);
    }
  const candidates = new Map<string, PhotoPair>();
  for (const [id, bucket] of buckets) {
    if (id === 'sky') continue;
    for (let i = 0; i < bucket.length; i++)
      for (let offset = 1; offset <= Math.min(12, bucket.length - 1); offset++) {
        const j = (i + offset) % bucket.length;
        if (i >= j) continue;
        const a = bucket[i],
          b = bucket[j],
          key = [a.id, b.id].sort().join('|');
        if (candidates.has(key)) continue;
        const p = comparePhotos(a, b);
        if (
          p.shared.length >= 2 &&
          p.score >= 0.35 &&
          (p.visualMatch || p.shared.some((x) => !broad.has(x)))
        )
          candidates.set(key, p);
      }
  }
  const sorted = [...candidates.values()].sort((a, b) => b.score - a.score);
  const used = new Map<string, number>();
  return sorted
    .filter((p) => {
      if ((used.get(p.a.id) || 0) >= 2 || (used.get(p.b.id) || 0) >= 2) return false;
      used.set(p.a.id, (used.get(p.a.id) || 0) + 1);
      used.set(p.b.id, (used.get(p.b.id) || 0) + 1);
      return true;
    })
    .slice(0, limit);
}
export function summarizePhotos(assets: Asset[], lang: Lang) {
  const active = assets.filter((a) => !a.deletedAt),
    analyzed = active.filter((a) => a.photoAnalysis);
  const frequencies = subjects
    .map(([id]) => ({
      id,
      label: subjectLabel(id, lang),
      assets: analyzed.filter((a) => a.photoAnalysis!.subjects.includes(id)),
    }))
    .filter((s) => s.assets.length > 0)
    .sort(
      (a, b) =>
        b.assets.length - a.assets.length || Number(broad.has(a.id)) - Number(broad.has(b.id)),
    );
  const days = new Map<string, Asset[]>();
  for (const a of active) {
    const date = a.photoMetadata?.capturedAt?.slice(0, 10);
    if (date) days.set(date, [...(days.get(date) || []), a]);
  }
  const distinct: typeof frequencies = [];
  const signatures = new Set<string>();
  for (const f of [...frequencies].sort(
    (a, b) =>
      b.assets.length - a.assets.length || Number(broad.has(a.id)) - Number(broad.has(b.id)),
  )) {
    const sig = f.assets
      .map((a) => a.id)
      .sort()
      .join('|');
    if (signatures.has(sig)) continue;
    signatures.add(sig);
    distinct.push(f);
  }
  return {
    total: active.length,
    analyzed: analyzed.length,
    failed: active.filter((a) => a.photoError).length,
    unreviewed: analyzed.filter((a) => !a.photoAnalysis!.reviewed).length,
    frequencies,
    themes: distinct.filter((s) => s.assets.length >= 2).slice(0, 8),
    pairs: photoPairs(active),
    days: [...days].sort(([a], [b]) => a.localeCompare(b)),
    dateMissing: active.filter((a) => !a.photoMetadata?.capturedAt).length,
  };
}
export function derivePhotoInsights(assets: Asset[], lang: Lang): Insight[] {
  const zh = lang === 'zh',
    summary = summarizePhotos(assets, lang),
    results: Insight[] = [];
  for (const theme of summary.themes) {
    results.push({
      id: 'scene-' + theme.id,
      kind: 'scene',
      title: theme.label,
      description: zh
        ? `${summary.analyzed} 张已分析图片中，${theme.assets.length} 张的画面描述提到了这一主题。`
        : `${theme.assets.length} of ${summary.analyzed} analyzed images mention this subject in their scene descriptions.`,
      evidence: theme.assets.map((a) => a.id),
      detail: zh
        ? '根据本地视觉模型的描述归纳。模型可能遗漏或看错物体；可打开原图、修正描述并更新这些分组。'
        : 'Grouped from local model descriptions. Descriptions can omit or misidentify objects; open the source images and correct their descriptions to update these groups.',
    });
  }
  // Compare subject variations inside a shared context, including when camera angles differ.
  // The statement is deliberately about the descriptions, never inferred absence or location.
  const contexts = summary.themes.filter(
    (theme) =>
      theme.assets.length >= 2 &&
      [
        'coast',
        'water',
        'forest',
        'park',
        'street',
        'buildings',
        'kitchen',
        'workspace',
        'cafe',
        'food',
        'people',
      ].includes(theme.id),
  );
  for (const context of contexts.slice(0, 3)) {
    const distinctive = subjects
      .filter(([id]) => !broad.has(id) && id !== context.id && !['sign', 'sitting'].includes(id))
      .map(([id]) => ({
        id,
        items: context.assets.filter((a) => a.photoAnalysis!.subjects.includes(id)),
      }))
      .filter((x) => x.items.length > 0 && x.items.length < context.assets.length)
      .sort((a, b) => b.items.length - a.items.length)
      .slice(0, 4);
    if (distinctive.length)
      results.push({
        id: 'variation-' + context.id,
        kind: 'change',
        title: zh ? '同一主题下的不同内容' : 'Different subjects in a shared scene theme',
        description: zh
          ? `${context.assets.length} 张描述都提到了${context.label}。其中${distinctive.map((x) => `${x.items.length} 张另外提到${subjectLabel(x.id, lang)}`).join('，')}。`
          : `${context.assets.length} descriptions share ${context.label.toLowerCase()}. Within this group, ${distinctive.map((x) => `${x.items.length} ${x.items.length === 1 ? 'description mentions' : 'descriptions mention'} ${subjectLabel(x.id, lang).toLowerCase()}`).join('; ')}.`,
        evidence: context.assets.map((a) => a.id),
        detail: zh
          ? '逐张比较已保存的画面描述。共同主题不代表同一个地点；未提到不代表不存在。打开对比，核对每张原图。'
          : 'Compared across saved scene descriptions. A shared theme does not prove the same location; an unmentioned subject may still be present. Open the comparison to check each original.',
      });
  }
  for (const pair of summary.pairs.slice(0, 4)) {
    const labels = pair.shared
      .filter((id) => !broad.has(id))
      .concat(pair.shared.filter((id) => broad.has(id)))
      .slice(0, 3)
      .map((id) => subjectLabel(id, lang))
      .join(zh ? '、' : ', ');
    const a = pair.onlyA
        .slice(0, 3)
        .map((id) => subjectLabel(id, lang))
        .join(zh ? '、' : ', '),
      b = pair.onlyB
        .slice(0, 3)
        .map((id) => subjectLabel(id, lang))
        .join(zh ? '、' : ', ');
    results.push({
      id: `compare-${pair.a.id}-${pair.b.id}`,
      kind: 'change',
      title: zh ? `对比：${labels}` : `Compare: ${labels}`,
      description: zh
        ? `共同识别到：${labels}。${a ? `第一张另外提到${a}。` : ''}${b ? `第二张另外提到${b}。` : ''}`
        : `Shared detections: ${labels}.${a ? ` The first description also mentions ${a.toLowerCase()}.` : ''}${b ? ` The second also mentions ${b.toLowerCase()}.` : ''}`,
      evidence: [pair.a.id, pair.b.id],
      detail: zh
        ? '比较的是画面描述与构图相似度；未提到不代表不存在，也不能据此断定同一地点、人物或拍摄顺序。'
        : 'Compared using scene descriptions and image structure. Unmentioned does not mean absent. This does not establish the same location, identity, or capture order.',
    });
  }
  for (const [day, items] of summary.days.filter(([, a]) => a.length >= 2).slice(0, 5)) {
    results.push({
      id: 'capture-' + day,
      kind: 'time',
      title: zh ? `${day} 拍摄` : `Captured on ${day}`,
      description: zh
        ? `${items.length} 张照片记录了同一天的拍摄日期。`
        : `${items.length} photos have this capture date in their original metadata.`,
      evidence: items.map((a) => a.id),
      detail: zh
        ? '来自原图的 EXIF 拍摄时间，不使用上传日期推断。相机时间可能不准确，且可能没有时区。'
        : 'Read from original EXIF capture metadata, never inferred from upload dates. Camera clocks can be incorrect and may omit the time zone.',
    });
  }
  const dark = assets.filter(
    (a) => !a.deletedAt && a.photoQuality && a.photoQuality.darkFraction > 0.65,
  );
  if (dark.length >= 2)
    results.push({
      id: 'quality-dark',
      kind: 'quality',
      title: zh ? '暗部较多的照片' : 'Darker images to review',
      description: zh
        ? `${dark.length} 张图片中，超过 65% 的采样像素处于暗部。`
        : `More than 65% of sampled pixels are dark in ${dark.length} images.`,
      evidence: dark.map((a) => a.id),
      detail: zh
        ? '直接根据像素亮度测量，夜景或剪影可能是有意创作，不代表照片质量较差。'
        : 'Measured from pixel brightness. Night scenes or silhouettes may be intentional; this is a review cue, not a quality rating.',
    });
  return results;
}
