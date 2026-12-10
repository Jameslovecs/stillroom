import { useEffect, useRef, useState } from 'react';
import {
  X,
  Heart,
  Download,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  ScanText,
  Check,
  Plus,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Asset, Collection, Lang } from '../lib/types';
import { db, bytes, safeUrl } from '../lib/db';
import { relatedAssets } from '../lib/analysis';
import { download } from '../lib/backup';
import { ImageThumb, Modal } from './Primitives';
import { PhotoDescription } from './PhotoAnalysis';
export default function Detail({
  asset,
  assets,
  collections,
  lang,
  onClose,
  onNavigate,
  onTrash,
  onOcr,
  toast,
  onAnalyze,
  analysisBusy,
}: {
  asset: Asset;
  assets: Asset[];
  collections: Collection[];
  lang: Lang;
  onClose: () => void;
  onNavigate: (id: string) => void;
  onTrash: () => void;
  onOcr: () => void;
  toast: (s: string) => void;
  onAnalyze: () => void;
  analysisBusy: boolean;
}) {
  const t = (en: string, zh: string) => (lang === 'zh' ? zh : en);
  const [name, setName] = useState(asset.name),
    [notes, setNotes] = useState(asset.notes),
    [text, setText] = useState(asset.text),
    [tags, setTags] = useState(asset.tags.join(', ')),
    [source, setSource] = useState(asset.source),
    [tab, setTab] = useState(asset.photoAnalysis ? 'scene' : 'details'),
    [zoom, setZoom] = useState(false);
  const [captionDirty, setCaptionDirty] = useState(false);
  const previousText = useRef(asset.text);
  useEffect(() => {
    setText((current) => (current === previousText.current ? asset.text : current));
    previousText.current = asset.text;
  }, [asset.text]);
  const dirty =
    name !== asset.name ||
    notes !== asset.notes ||
    text !== asset.text ||
    tags !== asset.tags.join(', ') ||
    source !== asset.source;
  const save = async () => {
    try {
      await db.assets.update(asset.id, {
        name: name.trim() || asset.filename,
        notes,
        text,
        tags: [
          ...new Set(
            tags
              .split(/[,，]/)
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ],
        source: safeUrl(source) || source.trim(),
      });
      toast(t('Changes saved', '已保存更改'));
    } catch {
      toast(t('Could not save. Check browser storage.', '保存失败，请检查浏览器存储。'));
    }
  };
  const close = () => {
    if (!(dirty || captionDirty) || confirm(t('Discard unsaved changes?', '放弃尚未保存的更改？')))
      onClose();
  };
  const navigate = (id: string) => {
    if (!(dirty || captionDirty) || confirm(t('Discard unsaved changes?', '放弃尚未保存的更改？')))
      onNavigate(id);
  };
  const index = assets.findIndex((a) => a.id === asset.id);
  const related = relatedAssets(asset, assets);
  return (
    <Modal title={t('Image details', '图片详情')} onClose={close} wide>
      <div className="detail-layout">
        <div className="detail-visual">
          <div className={'detail-image ' + (zoom ? 'zoomed' : '')} onClick={() => setZoom(!zoom)}>
            <ImageThumb asset={asset} preview />
          </div>
          <div className="image-toolbar">
            <button
              className="icon-button"
              disabled={index <= 0}
              onClick={() => navigate(assets[index - 1].id)}
              aria-label={t('Previous image', '上一张')}
            >
              <ChevronLeft size={20} />
            </button>
            <span>
              {index + 1} / {assets.length}
            </span>
            <button
              className="icon-button"
              disabled={index >= assets.length - 1}
              onClick={() => navigate(assets[index + 1].id)}
              aria-label={t('Next image', '下一张')}
            >
              <ChevronRight size={20} />
            </button>
            <span className="flex-spacer" />
            <button
              className="icon-button"
              onClick={() => setZoom(!zoom)}
              aria-label={t('Toggle zoom', '缩放')}
            >
              {zoom ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
            </button>
            <button
              className="icon-button"
              onClick={() => download(asset.blob, asset.filename)}
              aria-label={t('Download original', '下载原图')}
            >
              <Download size={18} />
            </button>
            <button
              className={'icon-button ' + (asset.favorite ? 'active' : '')}
              aria-label={t('Favorite', '收藏')}
              onClick={() => void db.assets.update(asset.id, { favorite: !asset.favorite })}
            >
              <Heart size={18} fill={asset.favorite ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
        <div className="detail-info">
          <input
            className="title-input"
            aria-label={t('Image title', '图片标题')}
            value={name}
            maxLength={250}
            onChange={(e) => setName(e.target.value)}
          />
          <p className="muted small">
            {asset.filename} · {bytes(asset.size)} · {asset.width} × {asset.height}
          </p>
          <div className="tabs">
            <button className={tab === 'scene' ? 'active' : ''} onClick={() => setTab('scene')}>
              {t('Scene', '画面分析')}
            </button>
            <button className={tab === 'details' ? 'active' : ''} onClick={() => setTab('details')}>
              {t('Details', '详情')}
            </button>
            <button className={tab === 'text' ? 'active' : ''} onClick={() => setTab('text')}>
              {t('Extracted text', '识别文字')}
              {asset.text && <span className="tab-count">{asset.text.length}</span>}
            </button>
          </div>
          {tab === 'scene' ? (
            <PhotoDescription
              asset={asset}
              lang={lang}
              onAnalyze={onAnalyze}
              onDirtyChange={setCaptionDirty}
            />
          ) : tab === 'details' ? (
            <>
              <label className="field-label">
                {t('Your note', '你的笔记')}
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder={t('Add a note…', '添加笔记…')}
                />
              </label>
              <label className="field-label">
                {t('Tags', '标签')}
                <input
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder={t('Add tags, separated by commas', '用逗号分隔标签')}
                />
              </label>
              <label className="field-label">
                {t('Source link', '来源链接')}
                <div className="inline-input">
                  <input
                    type="url"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    placeholder="https://"
                  />
                  {safeUrl(source) && (
                    <a
                      className="icon-button"
                      href={safeUrl(source)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open source"
                    >
                      <ExternalLink size={16} />
                    </a>
                  )}
                </div>
              </label>
              <div className="field-label">
                {t('Collections', '集合')}
                <div className="collection-checks">
                  {collections.length ? (
                    collections.map((c) => (
                      <label key={c.id}>
                        <input
                          type="checkbox"
                          checked={asset.collectionIds.includes(c.id)}
                          onChange={(e) =>
                            void db.assets.update(asset.id, {
                              collectionIds: e.target.checked
                                ? [...asset.collectionIds, c.id]
                                : asset.collectionIds.filter((x) => x !== c.id),
                            })
                          }
                        />
                        {c.name}
                      </label>
                    ))
                  ) : (
                    <span className="muted">
                      {t('Create a collection from the sidebar.', '从侧栏创建一个集合。')}
                    </span>
                  )}
                </div>
              </div>
              <div className="field-label">
                {t('Color palette', '调色板')}
                <div className="palette-row">
                  {asset.palette.map((c, i) => (
                    <button
                      key={i}
                      title={c}
                      style={{ background: c }}
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(c)
                          .then(() => toast(t('Color copied: ', '已复制颜色：') + c))
                          .catch(() => toast(c))
                      }
                    >
                      <span>{c}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="text-status">
                <ScanText size={16} />
                <span>
                  {asset.demo
                    ? t('Sample transcription', '示例转录')
                    : asset.ocrStatus === 'done' && !asset.text
                      ? t('No reliable text found', '未发现可靠文字')
                      : asset.ocrStatus === 'done'
                        ? t(
                            `Recognized · ${Math.round(asset.ocrConfidence || 0)}% OCR confidence`,
                            `识别完成 · OCR 置信度 ${Math.round(asset.ocrConfidence || 0)}%`,
                          )
                        : asset.ocrStatus === 'error'
                          ? t('Recognition needs a retry', '识别失败，可重试')
                          : asset.ocrStatus === 'pending'
                            ? t('Waiting to recognize', '等待识别')
                            : t('Not scanned yet', '尚未识别')}
                </span>
              </div>
              <textarea
                className="extracted-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={12}
                placeholder={t(
                  'Recognize text in this image, or add a transcription.',
                  '识别图片文字，或手动添加转录。',
                )}
              />
              <p className="small muted">
                {t(
                  'Text recognition can make mistakes. You can correct it here.',
                  '文字识别可能有误，你可以在这里修正。',
                )}
              </p>
              <div className="button-row">
                <button
                  className="button secondary"
                  onClick={onOcr}
                  disabled={asset.demo || analysisBusy}
                >
                  <ScanText size={16} />
                  {t('Scan again', '重新识别')}
                </button>
                <button
                  className="button secondary"
                  disabled={!text}
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(text)
                      .then(() => toast(t('Text copied', '文字已复制')))
                  }
                >
                  <Copy size={16} />
                  {t('Copy', '复制')}
                </button>
              </div>
            </>
          )}
          <div className="detail-save">
            <button className="button primary" disabled={!dirty} onClick={() => void save()}>
              <Check size={16} />
              {t('Save changes', '保存更改')}
            </button>
            <button
              className="icon-button danger"
              onClick={onTrash}
              aria-label={t('Move to trash', '移至回收站')}
            >
              <Trash2 size={18} />
            </button>
          </div>
          {related.length > 0 && (
            <div className="related">
              <h3>{t('Related images', '相关图片')}</h3>
              <p className="small muted">
                {t('Shared words, colors or visual structure.', '共同词语、颜色或画面结构。')}
              </p>
              <div className="related-grid">
                {related.map((a) => (
                  <button key={a.id} onClick={() => navigate(a.id)} title={a.name}>
                    <ImageThumb asset={a} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
