export type Lang = 'en' | 'zh';
export type OcrStatus = 'pending' | 'done' | 'error' | 'skipped';
export interface Asset {
  id: string;
  name: string;
  filename: string;
  mime: string;
  size: number;
  width: number;
  height: number;
  createdAt: number;
  fileDate: number;
  tags: string[];
  notes: string;
  source: string;
  favorite: boolean;
  collectionIds: string[];
  text: string;
  ocrStatus: OcrStatus;
  ocrConfidence?: number;
  ocrError?: string;
  palette: string[];
  colorFamily: string;
  hash: string;
  phash: string;
  embedding?: number[];
  deletedAt?: number;
  demo: boolean;
  blob: Blob;
  thumbnail: Blob;
  preview: Blob;
}
export interface Collection {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  demo: boolean;
  color: string;
}
export interface SavedNote {
  id: string;
  title: string;
  body: string;
  assetIds: string[];
  createdAt: number;
  demo: boolean;
}
export interface Settings {
  lang: Lang;
  ocrLanguage: 'eng' | 'eng+chi_sim';
  autoOcr: boolean;
  grid: 'comfortable' | 'compact';
  mode: 'mine' | 'demo';
}
export interface Insight {
  id: string;
  kind: 'topic' | 'color' | 'similar' | 'text' | 'time';
  title: string;
  description: string;
  evidence: string[];
  detail: string;
  color?: string;
}
