import { useState, useSyncExternalStore, useEffect } from 'react';
import { Camera, Check, Pause, Play, ScanEye, Loader2, Columns2, RefreshCw } from 'lucide-react';
import type { Asset, Lang, PhotoAnalysis } from '../lib/types';
import { Modal, ImageThumb } from './Primitives';
import { db } from '../lib/db';
import {
  analyzePhotos,
  getAnalysisProgress,
  pauseAnalysis,
  subscribeAnalysis,
} from '../lib/photo-analysis';
import {
  captionSubjects,
  comparePhotos,
  PHOTO_MODEL,
  subjectLabel,
  summarizePhotos,
} from '../lib/photo-insights';
export function usePhotoProgress() {
  return useSyncExternalStore(subscribeAnalysis, getAnalysisProgress);
}
export function AnalyzeDialog({
  assets,
  lang,
  autoAnalyze,
  onStart,
  onClose,
}: {
  assets: Asset[];
  lang: Lang;
  autoAnalyze: boolean;
  onStart: (auto: boolean) => void;
  onClose: () => void;
}) {
  const t = (a: string, b: string) => (lang === 'zh' ? b : a);
  const [auto, setAuto] = useState(autoAnalyze);
  const pending = assets.filter((a) => !a.photoAnalysis && !a.deletedAt);
  return (
    <Modal title={t('Analyze photos', '分析照片')} onClose={onClose}>
      <div className="analysis-dialog-intro">
        <ScanEye size={28} />
        <div>
          <h3>
            {t(
              `${pending.length} ${pending.length === 1 ? 'photo' : 'photos'} to analyze`,
              `${pending.length} 张照片待分析`,
            )}
          </h3>
          <p>
            {t(
              'Read scenes and visible subjects, then find connections across your photos.',
              '识别场景与可见内容，再汇总照片之间的联系。',
            )}
          </p>
        </div>
      </div>
      <div className="analysis-examples">
        <p>{t('You’ll get', '你会得到')}</p>
        <ul>
          <li>
            {t(
              'A searchable, editable description for each photo',
              '每张照片的可搜索、可修正的画面描述',
            )}
          </li>
          <li>
            {t('Recurring subjects and side-by-side comparisons', '反复出现的主题与照片并排对比')}
          </li>
          <li>
            {t(
              'Capture-date groups when the originals contain dates',
              '原图有拍摄日期时，按拍摄日期归纳',
            )}
          </li>
        </ul>
      </div>
      <p className="analysis-download">
        {t(
          'Free · no account or API key. The first run downloads about 285 MB of model and runtime files. Photos stay on this device.',
          '免费，无需账户或 API 密钥。首次运行约需下载 285 MB 的模型及运行文件，照片保留在本设备上。',
        )}
      </p>
      <p className="muted">
        {t(
          'Keep this page open. Phones may be slower; pause anytime and keep completed results. Descriptions may miss or misidentify details.',
          '请保持页面打开。手机处理可能较慢，可随时暂停，已完成的结果会保留。描述可能遗漏或误识别细节。',
        )}
      </p>
      <label className="setting-toggle">
        <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
        <span>{t('Also analyze new photos after importing', '之后导入新照片时也自动分析')}</span>
      </label>
      <button
        className="button primary full"
        disabled={!pending.length}
        onClick={() => onStart(auto)}
      >
        <ScanEye size={17} />
        {pending.length
          ? t('Start analysis', '开始分析')
          : t('All selected photos are analyzed', '所选照片均已分析')}
      </button>
    </Modal>
  );
}
export function PhotoProgress({ lang, onView }: { lang: Lang; onView: () => void }) {
  const p = usePhotoProgress(),
    t = (a: string, b: string) => (lang === 'zh' ? b : a);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if (p.phase === 'loading') setDismissed(false);
  }, [p.phase]);
  if (p.phase === 'idle' || dismissed) return null;
  const running = p.phase === 'loading' || p.phase === 'analyzing';
  return (
    <div className={'photo-progress ' + (p.phase === 'error' ? 'has-error' : '')} role="status">
      <div className="photo-progress-icon">
        {running ? (
          <Loader2 size={20} className="spin" />
        ) : p.phase === 'paused' ? (
          <Pause size={20} />
        ) : (
          <Check size={20} />
        )}
      </div>
      <div className="photo-progress-body">
        <strong>
          {p.phase === 'loading'
            ? t('Preparing photo analysis', '正在准备照片分析')
            : p.phase === 'analyzing'
              ? t(`Analyzing ${p.done + 1} of ${p.total}`, `正在分析 ${p.done + 1} / ${p.total}`)
              : p.phase === 'paused'
                ? t('Analysis paused', '分析已暂停')
                : p.phase === 'error'
                  ? t('Analysis needs a retry', '分析需要重试')
                  : t('Analysis complete', '分析完成')}
        </strong>
        <span>
          {p.phase === 'loading'
            ? t(
                `Downloading or opening the local model · ${p.progress}%`,
                `正在下载或加载本地模型 · ${p.progress}%`,
              )
            : p.phase === 'analyzing'
              ? p.name
              : t(
                  `${p.done - p.failed} saved in this run${p.failed ? ` · ${p.failed} need a retry` : ''}`,
                  `本次已保存 ${p.done - p.failed} 张${p.failed ? ` · ${p.failed} 张需重试` : ''}`,
                )}
        </span>
        {running && <progress max={100} value={p.progress} />}
        {p.error && <p>{p.error}</p>}
      </div>
      <div className="photo-progress-actions">
        {running ? (
          <button className="button secondary" onClick={pauseAnalysis}>
            <Pause size={15} />
            {t('Pause', '暂停')}
          </button>
        ) : (
          <>
            {(p.phase === 'paused' || p.phase === 'error' || p.failed > 0) && (
              <button className="button secondary" onClick={() => void analyzePhotos(p.ids)}>
                <Play size={15} />
                {t('Continue', '继续')}
              </button>
            )}
            <button className="button secondary" onClick={onView}>
              {t('View insights', '查看洞察')}
            </button>
            <button
              className="icon-button"
              onClick={() => setDismissed(true)}
              aria-label={t('Dismiss analysis status', '关闭分析状态')}
            >
              ×
            </button>
          </>
        )}
      </div>
    </div>
  );
}
export function PhotoOverview({
  assets,
  lang,
  onSubject,
  onAnalyze,
}: {
  assets: Asset[];
  lang: Lang;
  onSubject: (id: string) => void;
  onAnalyze: () => void;
}) {
  const s = summarizePhotos(assets, lang),
    t = (a: string, b: string) => (lang === 'zh' ? b : a);
  return (
    <section
      className="photo-overview"
      aria-label={t('Photo understanding overview', '照片分析概览')}
    >
      <div className="analysis-stats">
        <span>
          <strong>{s.analyzed}</strong> {t('analyzed', '张已分析')}
        </span>
        <span>
          <strong>{s.total - s.analyzed}</strong> {t('not analyzed', '张待分析')}
        </span>
        <span>
          <strong>{s.unreviewed}</strong> {t('descriptions to review', '条描述待核对')}
        </span>
        {s.days.length > 0 && (
          <span>
            <strong>{s.days.length}</strong> {t('capture dates', '个拍摄日期')}
          </span>
        )}
      </div>
      {!s.analyzed ? (
        <div className="analysis-intro">
          <ScanEye size={25} />
          <div>
            <h2>{t('See what your photos have in common', '读出照片之间的联系')}</h2>
            <p>
              {t(
                'Analyze your photos to get scene descriptions, recurring subjects, and comparisons. Text and color matches appear below.',
                '分析照片后，这里会显示画面描述、重复主题和照片对比。现有的文字与颜色匹配显示在下方。',
              )}
            </p>
          </div>
          <button className="button primary" disabled={!s.total} onClick={onAnalyze}>
            {t('Analyze photos', '分析照片')}
          </button>
        </div>
      ) : (
        <>
          <p className="analysis-summary">
            {s.themes.length
              ? t(
                  `${s.themes.length === 1 ? 'The most recurring subject is' : 'The most recurring subjects are'} ${s.themes
                    .slice(0, 3)
                    .map((x) => x.label.toLowerCase())
                    .join(', ')}.`,
                  `最常重复的主题包括${s.themes
                    .slice(0, 3)
                    .map((x) => x.label)
                    .join('、')}。`,
                )
              : t(
                  'These photos have individual descriptions. Add or analyze more photos to find recurring subjects.',
                  '这些照片已生成各自的描述。继续添加或分析照片，可发现重复主题。',
                )}{' '}
            {s.total > s.analyzed
              ? t(
                  `This covers ${s.analyzed} of ${s.total} photos.`,
                  `当前覆盖 ${s.total} 张照片中的 ${s.analyzed} 张。`,
                )
              : t(`Based on ${s.analyzed} analyzed photos.`, `基于 ${s.analyzed} 张已分析照片。`)}
          </p>
          <div className="subject-chips">
            {s.frequencies.slice(0, 18).map((subject) => (
              <button key={subject.id} onClick={() => onSubject(subject.id)}>
                {subject.label}
                <span>{subject.assets.length}</span>
              </button>
            ))}
          </div>
          <p className="analysis-caption-note">
            {t(
              'Subjects come from photo descriptions. Review the source images; recognition can miss details.',
              '主题来自画面描述。请核对原图，识别可能遗漏细节。',
            )}
            {s.dateMissing > 0 &&
              ' ' +
                t(
                  `${s.dateMissing} photos have no original capture date; upload dates are not used to invent a timeline.`,
                  `${s.dateMissing} 张没有原始拍摄日期，不会用上传日期推断拍摄顺序。`,
                )}
          </p>
        </>
      )}
    </section>
  );
}
export function PhotoDescription({
  asset,
  lang,
  onAnalyze,
  onDirtyChange,
}: {
  asset: Asset;
  lang: Lang;
  onAnalyze: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const t = (a: string, b: string) => (lang === 'zh' ? b : a),
    p = usePhotoProgress();
  const [editing, setEditing] = useState(false),
    [draft, setDraft] = useState(asset.photoAnalysis?.caption || ''),
    [saving, setSaving] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (!editing) setDraft(asset.photoAnalysis?.caption || '');
  }, [asset.photoAnalysis?.caption, editing]);
  useEffect(() => {
    onDirtyChange?.(editing && draft !== (asset.photoAnalysis?.caption || ''));
    return () => onDirtyChange?.(false);
  }, [editing, draft, asset.photoAnalysis?.caption, onDirtyChange]);
  const busy = p.phase === 'loading' || p.phase === 'analyzing';
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const prior = asset.photoAnalysis;
      const caption = draft.trim();
      if (!caption) return;
      const result: PhotoAnalysis = {
        version: 1,
        model: prior?.model || 'manual',
        caption,
        subjects: captionSubjects(caption),
        generatedAt: prior?.generatedAt || Date.now(),
        reviewed: true,
        originalCaption: prior?.originalCaption || prior?.caption,
      };
      await db.assets.update(asset.id, { photoAnalysis: result, photoError: undefined });
      setEditing(false);
    } catch {
      setError(t('Could not save. Check browser storage.', '无法保存，请检查浏览器存储。'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="photo-description">
      <div className="description-label">
        <ScanEye size={16} />
        <strong>{t('Scene description', '画面描述')}</strong>
        {asset.photoAnalysis && (
          <span>
            {asset.photoAnalysis.reviewed ? t('Reviewed', '已核对') : t('Not reviewed', '待核对')}
          </span>
        )}
      </div>
      {asset.photoAnalysis || editing ? (
        <>
          {editing ? (
            <>
              <textarea
                className="caption-editor"
                aria-label={t('Edit scene description', '编辑画面描述')}
                rows={6}
                maxLength={1600}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <div className="button-row">
                <button
                  className="button primary"
                  disabled={!draft.trim() || saving}
                  onClick={() => void save()}
                >
                  {t('Save description', '保存描述')}
                </button>
                <button className="button secondary" onClick={() => setEditing(false)}>
                  {t('Cancel', '取消')}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="scene-caption">{asset.photoAnalysis!.caption}</p>
              <div className="subject-chips">
                {asset.photoAnalysis!.subjects.map((id) => (
                  <span key={id}>{subjectLabel(id, lang)}</span>
                ))}
              </div>
              <div className="button-row">
                <button className="button secondary" onClick={() => setEditing(true)}>
                  {t('Edit description', '修正描述')}
                </button>
                {!asset.photoAnalysis!.reviewed && (
                  <button
                    className="button secondary"
                    onClick={() => {
                      setDraft(asset.photoAnalysis!.caption);
                      void db.assets
                        .update(asset.id, {
                          photoAnalysis: { ...asset.photoAnalysis!, reviewed: true },
                        })
                        .catch(() => setError(t('Could not save review.', '无法保存核对状态。')));
                    }}
                  >
                    <Check size={14} />
                    {t('Mark reviewed', '标记已核对')}
                  </button>
                )}
              </div>
            </>
          )}
          <p className="analysis-caption-note">
            {asset.photoAnalysis?.model === PHOTO_MODEL
              ? t(
                  'The initial description was generated locally by Florence-2. Your corrections update search and insights. Check details against the original.',
                  '初始英文描述由本地 Florence-2 生成。你的修正会更新搜索与洞察。主题支持中文，请核对原图。',
                )
              : t('User-provided or restored description.', '用户填写或从备份恢复的描述。')}
          </p>
          {asset.photoAnalysis?.originalCaption && (
            <details className="method-details">
              <summary>{t('Original model description', '原始模型描述')}</summary>
              <p>{asset.photoAnalysis.originalCaption}</p>
            </details>
          )}
        </>
      ) : (
        <>
          <p>
            {t(
              'Analyze this photo to identify its scene and visible subjects. The description becomes searchable and contributes to your library’s insights.',
              '分析此照片以识别场景与可见内容。描述可被搜索，也会用于生成资料库洞察。',
            )}
          </p>
          <button className="button primary" disabled={busy} onClick={onAnalyze}>
            <ScanEye size={16} />
            {busy ? t('Analysis in progress', '分析进行中') : t('Analyze this photo', '分析此照片')}
          </button>
          <button className="text-button" onClick={() => setEditing(true)}>
            {t('Write a description', '手动填写描述')}
          </button>
        </>
      )}
      {asset.photoError && (
        <p className="error-text">
          {t('This photo needs a retry: ', '此照片需要重试：')}
          {asset.photoError}
        </p>
      )}
      {error && <p className="error-text">{error}</p>}
      {asset.photoMetadata?.capturedAt && (
        <div className="photo-meta-row">
          <Camera size={15} />
          <span>
            {asset.photoMetadata.capturedAt.replace('T', ' ')}
            <small>
              {t('Original capture time · camera local time', '原始拍摄时间 · 相机本地时间')}
            </small>
          </span>
        </div>
      )}
      {asset.photoMetadata?.camera && <p className="small muted">{asset.photoMetadata.camera}</p>}
    </section>
  );
}
export function CompareDialog({
  assets,
  lang,
  onClose,
  onOpen,
  onAnalyze,
}: {
  assets: Asset[];
  lang: Lang;
  onClose: () => void;
  onOpen: (id: string) => void;
  onAnalyze: () => void;
}) {
  const t = (a: string, b: string) => (lang === 'zh' ? b : a);
  const analyzed = assets.filter((a) => a.photoAnalysis),
    missing = assets.length - analyzed.length;
  const shared = analyzed.length
    ? analyzed[0].photoAnalysis!.subjects.filter((id) =>
        analyzed.every((a) => a.photoAnalysis!.subjects.includes(id)),
      )
    : [];
  return (
    <Modal title={t('Compare photos', '对比照片')} onClose={onClose} wide>
      {missing > 0 && (
        <div className="compare-notice">
          <span>
            {t(
              `${missing} photos need analysis before their contents can be compared.`,
              `${missing} 张照片需要先分析画面内容。`,
            )}
          </span>
          <button className="button primary" onClick={onAnalyze}>
            {t('Analyze photos', '分析照片')}
          </button>
        </div>
      )}
      {shared.length > 0 && (
        <p className="shared-subjects">
          <strong>{t('Shared detections: ', '共同识别到：')}</strong>
          {shared.map((id) => subjectLabel(id, lang)).join(lang === 'zh' ? '、' : ', ')}
        </p>
      )}
      <div className={'compare-grid ' + (assets.length === 2 ? 'pair' : '')}>
        {assets.map((a) => {
          const unique =
            a.photoAnalysis?.subjects.filter(
              (id) => !assets.some((b) => b.id !== a.id && b.photoAnalysis?.subjects.includes(id)),
            ) || [];
          return (
            <article className="compare-photo" key={a.id}>
              <button className="compare-image" onClick={() => onOpen(a.id)}>
                <ImageThumb asset={a} preview />
              </button>
              <h3>{a.name}</h3>
              {a.photoMetadata?.capturedAt && (
                <p className="small muted">{a.photoMetadata.capturedAt.replace('T', ' ')}</p>
              )}
              <p>{a.photoAnalysis?.caption || t('Not analyzed yet.', '尚未分析。')}</p>
              {unique.length > 0 && (
                <div className="comparison-differences">
                  <strong>{t('Only mentioned here', '仅此描述提到')}</strong>
                  <div className="subject-chips">
                    {unique.map((id) => (
                      <span key={id}>{subjectLabel(id, lang)}</span>
                    ))}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
      <p className="analysis-caption-note">
        {t(
          'Differences are between model descriptions, not proof that an object is absent from another photo. Check the originals. These comparisons do not establish identities or exact locations.',
          '差异来自模型描述，不代表其他照片里没有这些物体。请核对原图；此比较不推断人物身份或确切地点。',
        )}
      </p>
    </Modal>
  );
}
