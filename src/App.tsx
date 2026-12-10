import { useState, useEffect, useMemo, useRef, useCallback, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Search,
  Plus,
  Images,
  Heart,
  Folder,
  FolderOpen,
  Lightbulb,
  StickyNote,
  Trash2,
  Settings as SettingsIcon,
  HelpCircle,
  ChevronRight,
  Upload,
  Download,
  X,
  Check,
  CheckCheck,
  SlidersHorizontal,
  LayoutGrid,
  Grid3X3,
  ScanText,
  ScanEye,
  Columns2,
  Tag,
  Menu,
  ShieldCheck,
  FileText,
  Palette,
  Layers,
  Loader2,
  Bookmark,
  ExternalLink,
  HardDrive,
  StopCircle,
  ImagePlus,
  ArchiveRestore,
  FolderPlus,
} from 'lucide-react';
import {
  db,
  newId,
  readSettings,
  writeSettings,
  bytes,
  trashAssets,
  restoreAssets,
  removeCollection,
} from './lib/db';
import { createAsset, colorNames } from './lib/images';
import { deriveInsights, searchAssets, buildReport } from './lib/analysis';
import { backupLibrary, restoreBackup, exportImages, download } from './lib/backup';
import { runOcr, setOcrListener, stopOcr } from './lib/ocr';
import {
  enableVision,
  setVisionListener,
  stopVision,
  visualSearch,
  visionReady,
  type VisionProgress,
} from './lib/vision';
import { seedDemo } from './lib/demo';
import type { Asset, Collection, Insight, SavedNote, Settings } from './lib/types';
import { AssetCard, ImageThumb, Modal, Empty } from './components/Primitives';
import Detail from './components/Detail';
import {
  AnalyzeDialog,
  PhotoOverview,
  PhotoProgress,
  CompareDialog,
  usePhotoProgress,
} from './components/PhotoAnalysis';
import { analyzePhotos, analysisBusy, getAnalysisProgress } from './lib/photo-analysis';
import { subjectLabel } from './lib/photo-insights';

type ImportState = {
  current: number;
  total: number;
  name: string;
  errors: string[];
  skipped: number;
  done: boolean;
  addedIds?: string[];
};
export default function App() {
  const [settings, setSettings] = useState(readSettings);
  const photoProgress = usePhotoProgress();
  const photosBusy = photoProgress.phase === 'loading' || photoProgress.phase === 'analyzing';
  const [photoTargets, setPhotoTargets] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const t = (en: string, zh: string) => (settings.lang === 'zh' ? zh : en);
  const [view, setView] = useState('library'),
    [query, setQuery] = useState(''),
    [color, setColor] = useState(''),
    [kind, setKind] = useState(''),
    [tag, setTag] = useState(''),
    [sort, setSort] = useState('newest'),
    [filters, setFilters] = useState(false),
    [mobileNav, setMobileNav] = useState(false),
    [showTitles, setShowTitles] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set()),
    [selectMode, setSelectMode] = useState(false),
    [detailId, setDetailId] = useState<string | null>(null),
    [modal, setModal] = useState<string | null>(null),
    [toastMsg, setToastMsg] = useState(''),
    [dragging, setDragging] = useState(false),
    [booting, setBooting] = useState(true),
    [bootError, setBootError] = useState('');
  const [importState, setImportState] = useState<ImportState | null>(null),
    [ocr, setOcr] = useState<{
      id: string;
      status: string;
      progress: number;
      remaining: number;
    } | null>(null),
    [busy, setBusy] = useState(''),
    [progress, setProgress] = useState(0),
    [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(
      null,
    );
  const [evidence, setEvidence] = useState<Insight | null>(null),
    [collectionName, setCollectionName] = useState(''),
    [collectionDescription, setCollectionDescription] = useState(''),
    [editingCollection, setEditingCollection] = useState<Collection | null>(null),
    [batchTag, setBatchTag] = useState(''),
    [noteTitle, setNoteTitle] = useState(''),
    [noteBody, setNoteBody] = useState(''),
    [noteIds, setNoteIds] = useState<string[]>([]),
    [editingNote, setEditingNote] = useState<SavedNote | null>(null);
  const [vision, setVision] = useState<VisionProgress>({ status: 'off', progress: 0, message: '' }),
    [searchMode, setSearchMode] = useState<'text' | 'visual'>('text'),
    [visualResults, setVisualResults] = useState<{ id: string; score: number }[] | null>(null),
    [searching, setSearching] = useState(false),
    [displayLimit, setDisplayLimit] = useState(80);
  const fileRef = useRef<HTMLInputElement>(null),
    folderRef = useRef<HTMLInputElement>(null),
    restoreRef = useRef<HTMLInputElement>(null),
    searchRef = useRef<HTMLInputElement>(null),
    toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    importLock = useRef(false);
  const allAssets = useLiveQuery(() => db.assets.toArray(), []) || [],
    allCollections = useLiveQuery(() => db.collections.toArray(), []) || [],
    allNotes = useLiveQuery(() => db.notes.toArray(), []) || [];
  const isDemo = settings.mode === 'demo';
  const assets = useMemo(() => allAssets.filter((a) => a.demo === isDemo), [allAssets, isDemo]);
  const active = useMemo(() => assets.filter((a) => !a.deletedAt), [assets]);
  const collections = allCollections.filter((c) => c.demo === isDemo);
  const notes = allNotes.filter((n) => n.demo === isDemo).sort((a, b) => b.createdAt - a.createdAt);
  const toast = useCallback((s: string) => {
    setToastMsg(s);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 6000);
  }, []);
  const updateSettings = (v: Partial<Settings>) => setSettings((s) => ({ ...s, ...v }));
  useEffect(() => {
    writeSettings(settings);
    document.documentElement.lang = settings.lang === 'zh' ? 'zh-CN' : 'en';
  }, [settings]);
  useEffect(() => {
    seedDemo()
      .catch((e) => setBootError(String(e)))
      .finally(() => setBooting(false));
    setOcrListener(setOcr);
    setVisionListener(setVision);
    return () => {
      setOcrListener(() => {});
      setVisionListener(() => {});
    };
  }, []);
  useEffect(() => {
    setSelected(new Set());
    setSelectMode(false);
    setDisplayLimit(80);
    setVisualResults(null);
  }, [view, settings.mode, query, color, kind, tag]);
  useEffect(() => {
    if (modal === 'settings')
      void Promise.all([navigator.storage?.estimate(), navigator.storage?.persisted()]).then(
        ([e, p]) => setStorage({ usage: e?.usage || 0, quota: e?.quota || 0, persisted: !!p }),
      );
  }, [modal]);
  const nav = (v: string) => {
    setView(v);
    setQuery('');
    setColor('');
    setKind('');
    setTag('');
    setEvidence(null);
    setMobileNav(false);
  };
  const changeMode = (m: 'demo' | 'mine') => {
    updateSettings({ mode: m });
    nav('library');
  };
  const importFiles = async (files: File[]) => {
    if (importLock.current || !files.length) return;
    importLock.current = true;
    setModal(null);
    setDetailId(null);
    changeMode('mine');
    const limited = files.slice(0, 250),
      errors: string[] =
        files.length > 250
          ? [
              t(
                'Only the first 250 files were processed. Import the rest in another batch.',
                '本次只处理前 250 个文件，请分批导入其余文件。',
              ),
            ]
          : [];
    const addedIds: string[] = [];
    let skipped = 0;
    setImportState({
      current: 0,
      total: limited.length,
      name: '',
      errors: [],
      skipped: 0,
      done: false,
    });
    const hashes = new Set((await db.assets.toArray()).filter((a) => !a.demo).map((a) => a.hash));
    for (let i = 0; i < limited.length; i++) {
      const f = limited[i];
      setImportState({
        current: i,
        total: limited.length,
        name: f.name,
        errors: [...errors],
        skipped,
        done: false,
      });
      try {
        const a = await createAsset(f, settings.autoOcr);
        if (hashes.has(a.hash)) {
          skipped++;
        } else {
          await db.assets.add(a);
          addedIds.push(a.id);
          hashes.add(a.hash);
        }
      } catch (e) {
        errors.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    setImportState({
      current: limited.length,
      total: limited.length,
      name: '',
      errors,
      skipped,
      done: true,
      addedIds,
    });
    importLock.current = false;
    if (settings.autoAnalyze && settings.analysisEnabled && addedIds.length && !analysisBusy())
      void analyzePhotos(addedIds).then(() => {
        if (settings.autoOcr && getAnalysisProgress().phase === 'complete' && !analysisBusy())
          void runOcr(settings.ocrLanguage, addedIds);
      });
    else if (settings.autoOcr && !analysisBusy()) void runOcr(settings.ocrLanguage);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
        return;
      if (e.key === '/' && !modal && !detailId) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setSelected(new Set());
        setSelectMode(false);
        setMobileNav(false);
      }
    };
    const paste = (e: ClipboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      const files = Array.from(e.clipboardData?.files || []).filter((f) =>
        f.type.startsWith('image/'),
      );
      if (files.length) {
        e.preventDefault();
        void importFiles(files);
      }
    };
    const dragover = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        setDragging(true);
      }
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        setDragging(false);
        void importFiles(Array.from(e.dataTransfer.files));
      }
    };
    document.addEventListener('keydown', key);
    document.addEventListener('paste', paste);
    window.addEventListener('dragover', dragover);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('paste', paste);
      window.removeEventListener('dragover', dragover);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [settings, modal, detailId]);
  const currentCollection = collections.find((c) => 'collection:' + c.id === view);
  const scope = useMemo(() => {
    let list = view === 'trash' ? assets.filter((a) => a.deletedAt) : active;
    if (view === 'favorites') list = list.filter((a) => a.favorite);
    if (view === 'unfiled') list = list.filter((a) => a.collectionIds.length === 0);
    if (view.startsWith('collection:'))
      list = list.filter((a) => a.collectionIds.includes(view.slice(11)));
    if (view === 'evidence' && evidence)
      list = list.filter((a) => evidence.evidence.includes(a.id));
    return list;
  }, [view, assets, active, evidence]);
  const filtered = useMemo(() => {
    let list =
      searchMode === 'visual' && visualResults
        ? visualResults.map((r) => scope.find((a) => a.id === r.id)).filter((a): a is Asset => !!a)
        : searchAssets(scope, query);
    if (color) list = list.filter((a) => a.colorFamily === color);
    if (tag) list = list.filter((a) => a.tags.includes(tag));
    if (kind === 'analyzed') list = list.filter((a) => a.photoAnalysis);
    if (kind === 'unanalyzed') list = list.filter((a) => !a.photoAnalysis);
    if (kind === 'unreviewed')
      list = list.filter((a) => a.photoAnalysis && !a.photoAnalysis.reviewed);
    if (kind === 'text') list = list.filter((a) => a.text);
    if (kind === 'pending')
      list = list.filter((a) => a.ocrStatus === 'pending' || a.ocrStatus === 'error');
    if (kind === 'portrait') list = list.filter((a) => a.height > a.width);
    if (kind === 'landscape') list = list.filter((a) => a.width > a.height);
    if (!(searchMode === 'visual' && visualResults))
      list = list
        .slice()
        .sort((a, b) =>
          sort === 'oldest'
            ? a.createdAt - b.createdAt
            : sort === 'name'
              ? a.name.localeCompare(b.name)
              : sort === 'size'
                ? b.size - a.size
                : b.createdAt - a.createdAt,
        );
    return list;
  }, [scope, query, color, tag, kind, sort, searchMode, visualResults]);
  const insights = useMemo(() => deriveInsights(active, settings.lang), [active, settings.lang]);
  const tagList = [...new Set(active.flatMap((a) => a.tags))].sort();
  const selectedAssets = assets.filter((a) => selected.has(a.id));
  const detail = assets.find((a) => a.id === detailId);
  const title =
    currentCollection?.name ||
    {
      library: t('Library', '资料库'),
      favorites: t('Favorites', '收藏'),
      unfiled: t('Unfiled', '未分类'),
      discover: t('Discoveries', '发现'),
      collections: t('Collections', '集合'),
      notes: t('Research notes', '研究笔记'),
      trash: t('Trash', '回收站'),
      evidence: evidence?.title || t('Connected images', '相关图片'),
    }[view] ||
    '';
  const openAnalysis = (list: Asset[]) => {
    setPhotoTargets(list.filter((a) => !a.deletedAt).map((a) => a.id));
    setModal('photo-analysis');
  };
  const openComparison = (ids: string[]) => {
    setCompareIds(ids.slice(0, 6));
    setModal('compare');
  };
  const select = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const withBusy = async (label: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setModal(null);
    setBusy(label);
    setProgress(0);
    try {
      await fn();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  };
  const doTrash = async (ids: string[]) => {
    await trashAssets(ids);
    setSelected(new Set());
    setDetailId(null);
    toast(
      t('Moved to Trash. You can restore it from the sidebar.', '已移至回收站，可从侧栏恢复。'),
    );
  };
  const openCollection = (c?: Collection) => {
    setEditingCollection(c || null);
    setCollectionName(c?.name || '');
    setCollectionDescription(c?.description || '');
    setModal('collection');
  };
  const saveCollection = async () => {
    if (!collectionName.trim()) return;
    const c: Collection = {
      id: editingCollection?.id || newId(),
      name: collectionName.trim(),
      description: collectionDescription.trim(),
      demo: isDemo,
      createdAt: editingCollection?.createdAt || Date.now(),
      color:
        editingCollection?.color ||
        ['#768369', '#b58c6a', '#7a90a2', '#b18c98'][collections.length % 4],
    };
    await db.collections.put(c);
    if (selected.size)
      await db.assets
        .where('id')
        .anyOf([...selected])
        .modify((a) => {
          a.collectionIds = [...new Set([...a.collectionIds, c.id])];
        });
    setModal(null);
    nav('collection:' + c.id);
  };
  const openNote = (n?: SavedNote, insight?: Insight) => {
    setEditingNote(n || null);
    setNoteTitle(n?.title || insight?.title || '');
    setNoteBody(n?.body || (insight ? insight.description + '\n\n' + insight.detail : ''));
    setNoteIds(n?.assetIds || insight?.evidence || [...selected]);
    setModal('note');
  };
  const saveNote = async () => {
    if (!noteTitle.trim()) return;
    await db.notes.put({
      id: editingNote?.id || newId(),
      title: noteTitle.trim(),
      body: noteBody,
      assetIds: noteIds,
      createdAt: editingNote?.createdAt || Date.now(),
      demo: isDemo,
    });
    setModal(null);
    toast(t('Note saved', '笔记已保存'));
  };
  const report = () => {
    const list = selected.size ? selectedAssets : scope;
    download(
      new Blob(
        [
          buildReport(
            list,
            deriveInsights(list, settings.lang),
            title || 'Stillroom',
            settings.lang,
          ),
        ],
        { type: 'text/markdown;charset=utf-8' },
      ),
      'stillroom-research.md',
    );
    toast(t('Research report exported', '研究报告已导出'));
  };
  const doVisualSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    try {
      if (!visionReady() || scope.some((a) => !a.embedding)) await enableVision(scope);
      setVisualResults(await visualSearch(query, scope));
    } catch (e) {
      toast(String(e));
    } finally {
      setSearching(false);
    }
  };
  const fileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void importFiles(Array.from(e.target.files || []));
    e.target.value = '';
  };
  const pending = active.filter((a) => a.ocrStatus === 'pending' || a.ocrStatus === 'error').length;
  return (
    <div className="app-shell">
      <input
        type="file"
        ref={fileRef}
        className="hidden-input"
        multiple
        accept="image/*,.heic,.heif"
        onChange={fileChange}
      />
      <input
        type="file"
        ref={folderRef}
        className="hidden-input"
        multiple
        {...({ webkitdirectory: '' } as any)}
        onChange={fileChange}
      />
      <input
        type="file"
        ref={restoreRef}
        className="hidden-input"
        accept=".zip"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f)
            void withBusy(t('Restoring backup', '恢复备份'), async () => {
              const n = await restoreBackup(f, setProgress);
              changeMode('mine');
              toast(
                t(
                  `${n} images restored. Existing images were kept.`,
                  `已恢复 ${n} 张图片，原有图片已保留。`,
                ),
              );
            });
          e.target.value = '';
        }}
      />
      {mobileNav && <div className="nav-scrim" onClick={() => setMobileNav(false)} />}
      <aside className={'sidebar ' + (mobileNav ? 'open' : '')}>
        <button className="brand" onClick={() => nav('library')} aria-label="Stillroom home">
          <span className="brand-mark">
            <Images size={23} strokeWidth={1.7} />
          </span>
          <span>Stillroom</span>
        </button>
        <div className="nav-section-label">{t('Library', '资料库')}</div>
        <nav aria-label={t('Main navigation', '主导航')}>
          {[
            ['library', Images, t('All images', '所有图片'), active.length],
            ['favorites', Heart, t('Favorites', '收藏'), active.filter((a) => a.favorite).length],
            [
              'unfiled',
              Layers,
              t('Unfiled', '未分类'),
              active.filter((a) => !a.collectionIds.length).length,
            ],
            ['discover', Lightbulb, t('Discoveries', '发现'), insights.length],
            ['notes', StickyNote, t('Research notes', '研究笔记'), notes.length],
          ].map(([v, Icon, label, count]) => {
            const I = Icon as typeof Images;
            return (
              <button
                key={String(v)}
                className={'nav-item ' + (view === v ? 'active' : '')}
                onClick={() => nav(String(v))}
              >
                <I size={18} />
                <span>{String(label)}</span>
                {Number(count) > 0 && <span className="nav-count">{String(count)}</span>}
              </button>
            );
          })}
        </nav>
        <div className="nav-section-label collection-label">
          <button onClick={() => nav('collections')}>{t('Collections', '集合')}</button>
          <button
            className="tiny-button"
            onClick={() => openCollection()}
            aria-label={t('New collection', '新建集合')}
          >
            <Plus size={16} />
          </button>
        </div>
        <div className="collection-nav">
          {collections.map((c) => (
            <button
              className={'nav-item ' + (currentCollection?.id === c.id ? 'active' : '')}
              key={c.id}
              onClick={() => nav('collection:' + c.id)}
            >
              <Folder size={17} />
              <span>{c.name}</span>
              <span className="nav-count">
                {active.filter((a) => a.collectionIds.includes(c.id)).length}
              </span>
            </button>
          ))}
          {!collections.length && (
            <button className="subtle-create" onClick={() => openCollection()}>
              <Plus size={15} />
              {t('New collection', '新建集合')}
            </button>
          )}
        </div>
        <div className="sidebar-bottom">
          <div className="local-note">
            <HardDrive size={14} />
            <span>{t('Stored on this device', '保存在此设备')}</span>
          </div>
          <button
            className={'nav-item ' + (view === 'trash' ? 'active' : '')}
            onClick={() => nav('trash')}
          >
            <Trash2 size={17} />
            <span>{t('Trash', '回收站')}</span>
            {assets.filter((a) => a.deletedAt).length > 0 && (
              <span className="nav-count">{assets.filter((a) => a.deletedAt).length}</span>
            )}
          </button>
          <div className="sidebar-footer">
            <button onClick={() => setModal('settings')}>
              <SettingsIcon size={16} />
              {t('Settings', '设置')}
            </button>
            <button onClick={() => setModal('help')} aria-label={t('Help', '帮助')}>
              <HelpCircle size={18} />
            </button>
            <button
              className="language-toggle"
              onClick={() => updateSettings({ lang: settings.lang === 'en' ? 'zh' : 'en' })}
            >
              {settings.lang === 'en' ? '中文' : 'EN'}
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label={t('Open navigation', '打开导航')}
            onClick={() => setMobileNav(true)}
          >
            <Menu size={21} />
          </button>
          <div className="breadcrumb">
            <Images size={19} />
            <span>{title}</span>
          </div>
          <div className="topbar-right">
            <div className="library-switch" aria-label={t('Choose library', '选择资料库')}>
              <button
                className={!isDemo ? 'active' : ''}
                aria-pressed={!isDemo}
                onClick={() => changeMode('mine')}
              >
                {t('My library', '我的资料库')}
              </button>
              <button
                className={isDemo ? 'active' : ''}
                aria-pressed={isDemo}
                onClick={() => changeMode('demo')}
              >
                {t('Sample', '示例')}
              </button>
            </div>
          </div>
        </header>
        <main>
          {isDemo && (
            <div className="demo-banner">
              <span>
                {t(
                  'Sample library. Changes here won’t affect your images.',
                  '示例资料库。在这里的操作不会影响你的图片。',
                )}
              </span>
              <button onClick={() => changeMode('mine')}>
                {t('Use my library', '使用个人资料库')}
              </button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <h1>{title}</h1>
              {currentCollection?.description ? (
                <p>{currentCollection.description}</p>
              ) : view === 'discover' ? (
                <p>
                  {t(
                    'Scenes, recurring subjects, and connections across your images.',
                    '画面、重复主题与图片之间的联系。',
                  )}
                </p>
              ) : view === 'notes' ? (
                <p>{t('Notes and their image references.', '笔记及关联图片。')}</p>
              ) : view === 'collections' ? (
                <p>{t('Organize images by project or topic.', '按项目或主题整理图片。')}</p>
              ) : view === 'trash' ? (
                <p>
                  {t(
                    'Deleted images stay here until you remove them permanently.',
                    '删除的图片会保留在此处，直到永久移除。',
                  )}
                </p>
              ) : view === 'evidence' ? (
                <p>{evidence?.description}</p>
              ) : null}
            </div>
            <div className="heading-actions">
              {!['notes', 'collections', 'trash'].includes(view) && (
                <button
                  className="button secondary analyze-action"
                  disabled={!scope.length || photosBusy}
                  onClick={() => openAnalysis(selected.size ? selectedAssets : scope)}
                >
                  <ScanEye size={17} />
                  {photosBusy ? t('Analyzing…', '分析中…') : t('Analyze photos', '分析照片')}
                </button>
              )}
              {view === 'notes' ? (
                <button className="button primary" onClick={() => openNote()}>
                  <Plus size={17} />
                  {t('New note', '新建笔记')}
                </button>
              ) : view === 'collections' ? (
                <button className="button primary" onClick={() => openCollection()}>
                  <Plus size={17} />
                  {t('New collection', '新建集合')}
                </button>
              ) : view === 'discover' ? (
                <button className="button secondary" onClick={report} disabled={!active.length}>
                  <Download size={16} />
                  {t('Export report', '导出报告')}
                </button>
              ) : view === 'trash' ? (
                <button
                  className="button secondary danger"
                  disabled={!scope.length}
                  onClick={() => setModal('empty-trash')}
                >
                  <Trash2 size={16} />
                  {t('Empty trash', '清空回收站')}
                </button>
              ) : (
                <>
                  <button
                    className="button secondary only-desktop"
                    onClick={() => setModal('select-export')}
                    disabled={!scope.length}
                  >
                    <Download size={16} />
                    {t('Export', '导出')}
                  </button>
                  <button className="button primary" onClick={() => setModal('import')}>
                    <Plus size={18} />
                    {t('Add images', '添加图片')}
                  </button>
                </>
              )}
            </div>
          </div>
          <PhotoProgress
            lang={settings.lang}
            onView={() => {
              const first = allAssets.find((a) => photoProgress.ids.includes(a.id));
              if (first) updateSettings({ mode: first.demo ? 'demo' : 'mine' });
              nav('discover');
            }}
          />
          {currentCollection && (
            <div className="collection-tools">
              <span style={{ background: currentCollection.color }} />
              <span>
                {scope.length} {t('images in this collection', '张图片')}
              </span>
              <button onClick={() => openCollection(currentCollection)}>
                {t('Edit collection', '编辑集合')}
              </button>
              <button onClick={() => setModal('delete-collection')}>
                {t('Delete collection', '删除集合')}
              </button>
            </div>
          )}
          {bootError && (
            <div className="notice error">
              {t(
                'Could not open browser storage. Allow site storage and reload.',
                '无法打开浏览器存储，请允许本站使用存储并重新加载。',
              )}
              <button onClick={() => location.reload()}>{t('Reload', '重新加载')}</button>
            </div>
          )}
          {view === 'discover' ? (
            <>
              <PhotoOverview
                assets={active}
                lang={settings.lang}
                onAnalyze={() => openAnalysis(active)}
                onSubject={(id) => {
                  nav('library');
                  setQuery(subjectLabel(id, settings.lang));
                }}
              />
              <div className="discovery-summary">
                <span>
                  {active.length} {t('images in library', '张图片在资料库中')}
                </span>
                <span>
                  {insights.length} {t('groups found', '个相关组')}
                </span>
                <span>
                  {t('Open a group to review its source images.', '打开分组以查看原图。')}
                </span>
              </div>
              {!insights.length ? (
                <Empty
                  icon={<Lightbulb size={32} />}
                  title={t('No related groups yet', '暂无相关分组')}
                  description={t(
                    'Add more images, scan their text, or add tags and notes. Shared details will appear here.',
                    '添加更多图片、识别文字或写下标签与笔记，共同点就会出现在这里。',
                  )}
                  action={
                    <button className="button primary" onClick={() => setModal('import')}>
                      {t('Add images', '添加图片')}
                    </button>
                  }
                />
              ) : (
                <div className="insight-grid">
                  {insights.map((i) => (
                    <article key={i.id} className="insight-card">
                      <div className="insight-kind">
                        {i.kind === 'scene' ? (
                          <ScanEye size={16} />
                        ) : i.kind === 'change' ? (
                          <Columns2 size={16} />
                        ) : i.kind === 'time' ? (
                          <Images size={16} />
                        ) : i.kind === 'quality' ? (
                          <ScanEye size={16} />
                        ) : i.kind === 'color' ? (
                          <Palette size={16} />
                        ) : i.kind === 'similar' ? (
                          <Layers size={16} />
                        ) : i.kind === 'text' ? (
                          <FileText size={16} />
                        ) : (
                          <Tag size={16} />
                        )}
                        <span>
                          {i.kind === 'scene'
                            ? t('Photo subject', '画面主题')
                            : i.kind === 'change'
                              ? t('Photo comparison', '照片对比')
                              : i.kind === 'time'
                                ? t('Capture date', '拍摄日期')
                                : i.kind === 'quality'
                                  ? t('Review cue', '核对提示')
                                  : i.kind === 'topic'
                                    ? t('Shared text', '共同词语')
                                    : i.kind === 'color'
                                      ? t('Color', '颜色')
                                      : i.kind === 'similar'
                                        ? t('Similar images', '相似图片')
                                        : t('Source', '来源')}
                        </span>
                        <span className="evidence-count">
                          {i.evidence.length} {t('images', '张')}
                        </span>
                      </div>
                      <h2>{i.title}</h2>
                      <p>{i.description}</p>
                      <div className="evidence-strip">
                        {i.evidence.slice(0, 4).map((id) => {
                          const a = active.find((a) => a.id === id);
                          return a ? (
                            <button key={id} title={a.name} onClick={() => setDetailId(id)}>
                              <ImageThumb asset={a} />
                            </button>
                          ) : null;
                        })}
                      </div>
                      <details className="method-details">
                        <summary>{t('How was this found?', '如何发现的？')}</summary>
                        <p>{i.detail}</p>
                      </details>
                      <div className="insight-actions">
                        {i.kind === 'change' && i.evidence.length <= 6 && (
                          <button onClick={() => openComparison(i.evidence)}>
                            <Columns2 size={15} />
                            {t('Compare photos', '对比照片')}
                          </button>
                        )}
                        <button
                          onClick={() => {
                            nav('evidence');
                            setEvidence(i);
                          }}
                        >
                          {t('View images', '查看图片')}
                          <ChevronRight size={15} />
                        </button>
                        <button
                          className="icon-button"
                          aria-label={t('Save as research note', '存为研究笔记')}
                          onClick={() => openNote(undefined, i)}
                        >
                          <Bookmark size={17} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          ) : view === 'collections' ? (
            <div className="collections-grid">
              {collections.map((c) => {
                const items = active.filter((a) => a.collectionIds.includes(c.id));
                return (
                  <button
                    className="collection-card"
                    key={c.id}
                    onClick={() => nav('collection:' + c.id)}
                  >
                    <div className="collection-cover">
                      {items.length ? (
                        items.slice(0, 4).map((a) => <ImageThumb key={a.id} asset={a} />)
                      ) : (
                        <Folder size={48} strokeWidth={1} style={{ color: c.color }} />
                      )}
                    </div>
                    <h2>
                      <Folder size={19} style={{ color: c.color }} />
                      {c.name}
                    </h2>
                    <p>{c.description || t('A place for related images.', '收藏有关联的图片。')}</p>
                    <span>
                      {items.length} {t('images', '张图片')}
                    </span>
                  </button>
                );
              })}
              <button
                className="collection-card create-collection-card"
                onClick={() => openCollection()}
              >
                <Plus size={28} />
                <h2>{t('New collection', '新建集合')}</h2>
                <p>
                  {t(
                    'An idea, a project, a curious connection.',
                    '一个想法、一个项目、一条有趣的联系。',
                  )}
                </p>
              </button>
            </div>
          ) : view === 'notes' ? (
            notes.length ? (
              <div className="notes-grid">
                {notes.map((n) => (
                  <article className="note-card" key={n.id}>
                    <span className="small muted">
                      {new Date(n.createdAt).toLocaleDateString(
                        settings.lang === 'zh' ? 'zh-CN' : 'en-US',
                        { month: 'short', day: 'numeric' },
                      )}
                    </span>
                    <button className="note-title" onClick={() => openNote(n)}>
                      {n.title}
                    </button>
                    <p>{n.body.slice(0, 350)}</p>
                    <div className="note-evidence">
                      {n.assetIds.slice(0, 4).map((id) => {
                        const a = active.find((a) => a.id === id);
                        return a ? (
                          <button key={id} onClick={() => setDetailId(id)} title={a.name}>
                            <ImageThumb asset={a} />
                          </button>
                        ) : null;
                      })}
                    </div>
                    <div className="note-footer">
                      <button onClick={() => openNote(n)}>{t('Open note', '打开笔记')}</button>
                      <button
                        className="icon-button danger"
                        onClick={() => {
                          setEditingNote(n);
                          setModal('delete-note');
                        }}
                        aria-label={t('Delete note', '删除笔记')}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <Empty
                icon={<StickyNote size={32} />}
                title={t('No notes', '暂无笔记')}
                description={t(
                  'Save a discovery as a note, or select images and write down the connection you see.',
                  '把发现存为笔记，或选择图片，记录你看见的联系。',
                )}
                action={
                  <button className="button primary" onClick={() => openNote()}>
                    <Plus size={16} />
                    {t('Write a note', '写一条笔记')}
                  </button>
                }
              />
            )
          ) : (
            <>
              {view === 'evidence' && (
                <button className="back-link" onClick={() => nav('discover')}>
                  <ChevronRight size={15} style={{ transform: 'rotate(180deg)' }} />
                  {t('Back to discoveries', '返回发现')}
                </button>
              )}
              <div className="library-toolbar">
                <div className="search-box">
                  <Search size={18} />
                  <input
                    ref={searchRef}
                    placeholder={
                      searchMode === 'visual'
                        ? t('Describe an image in English…', '用英文描述画面…')
                        : t('Search', '搜索')
                    }
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchMode === 'visual') void doVisualSearch();
                    }}
                    aria-label={t('Search library', '搜索资料库')}
                  />
                  {query ? (
                    <button
                      onClick={() => {
                        setQuery('');
                        setVisualResults(null);
                      }}
                      aria-label="Clear search"
                    >
                      <X size={15} />
                    </button>
                  ) : (
                    <kbd>/</kbd>
                  )}
                  {vision.status === 'ready' && (
                    <select
                      className="search-mode"
                      aria-label="Search mode"
                      value={searchMode}
                      onChange={(e) => {
                        setSearchMode(e.target.value as 'text' | 'visual');
                        setVisualResults(null);
                      }}
                    >
                      <option value="text">{t('Text', '文字')}</option>
                      <option value="visual">{t('Visual', '画面')}</option>
                    </select>
                  )}
                </div>
                {searchMode === 'visual' && (
                  <button
                    className="button primary"
                    aria-label={t('Search visually', '搜索画面')}
                    onClick={() => void doVisualSearch()}
                    disabled={searching || !query}
                  >
                    {searching ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
                  </button>
                )}
                <button
                  className={
                    'button filter-button ' + (filters || color || kind || tag ? 'active' : '')
                  }
                  onClick={() => setFilters(!filters)}
                >
                  <SlidersHorizontal size={16} />
                  {t('Filters', '筛选')}
                  {(color || kind || tag) && <span className="filter-dot" />}
                </button>
                <select
                  className="sort-select"
                  aria-label={t('Sort images', '图片排序')}
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="newest">{t('Newest first', '最新优先')}</option>
                  <option value="oldest">{t('Oldest first', '最早优先')}</option>
                  <option value="name">{t('Name A–Z', '名称顺序')}</option>
                  <option value="size">{t('Largest first', '大文件优先')}</option>
                </select>
                <button
                  className={'title-toggle icon-button ' + (showTitles ? 'active' : '')}
                  aria-label={t('Show image titles', '显示图片标题')}
                  title={t('Show image titles', '显示图片标题')}
                  aria-pressed={showTitles}
                  onClick={() => setShowTitles(!showTitles)}
                >
                  <FileText size={17} />
                </button>
                <div className="density-toggle">
                  <button
                    className={settings.grid === 'comfortable' ? 'active' : ''}
                    aria-label={t('Comfortable grid', '舒适布局')}
                    onClick={() => updateSettings({ grid: 'comfortable' })}
                  >
                    <LayoutGrid size={18} />
                  </button>
                  <button
                    className={settings.grid === 'compact' ? 'active' : ''}
                    aria-label={t('Compact grid', '紧凑布局')}
                    onClick={() => updateSettings({ grid: 'compact' })}
                  >
                    <Grid3X3 size={18} />
                  </button>
                </div>
              </div>
              {filters && (
                <div className="filter-panel">
                  <div className="color-filter">
                    <span>{t('Color', '颜色')}</span>
                    {Object.entries(colorNames).map(([k, c]) => (
                      <button
                        key={k}
                        className={color === k ? 'chosen' : ''}
                        style={{ background: c.hex }}
                        aria-label={c[settings.lang]}
                        title={c[settings.lang]}
                        onClick={() => setColor(color === k ? '' : k)}
                      >
                        {color === k && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                  <select
                    aria-label={t('Filter by type', '按类型筛选')}
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                  >
                    <option value="">{t('Any type', '所有类型')}</option>
                    <option value="analyzed">{t('Analyzed photos', '已分析照片')}</option>
                    <option value="unanalyzed">{t('Not analyzed', '尚未分析')}</option>
                    <option value="unreviewed">{t('Descriptions to review', '描述待核对')}</option>
                    <option value="text">{t('With text', '含文字')}</option>
                    <option value="pending">{t('Needs a scan', '需要识别')}</option>
                    <option value="portrait">{t('Portrait', '竖向')}</option>
                    <option value="landscape">{t('Landscape', '横向')}</option>
                  </select>
                  <select
                    aria-label={t('Filter by tag', '按标签筛选')}
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                  >
                    <option value="">{t('All tags', '所有标签')}</option>
                    {tagList.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => {
                      setColor('');
                      setTag('');
                      setKind('');
                      setQuery('');
                    }}
                  >
                    {t('Reset', '重置')}
                  </button>
                </div>
              )}
              <div className="results-row">
                <span>
                  {filtered.length} {t(filtered.length === 1 ? 'image' : 'images', '张图片')}
                  {query && searchMode === 'text' && (
                    <span>
                      {' '}
                      {t('matching', '匹配')} “{query}”
                    </span>
                  )}
                  {visualResults && (
                    <span> · {t('ranked by visual similarity', '按画面相似度排序')}</span>
                  )}
                </span>
                <div>
                  {pending > 0 && !isDemo && !ocr && !photosBusy && (
                    <button
                      onClick={() =>
                        void runOcr(
                          settings.ocrLanguage,
                          active
                            .filter((a) => a.ocrStatus === 'pending' || a.ocrStatus === 'error')
                            .map((a) => a.id),
                        )
                      }
                    >
                      <ScanText size={14} />
                      {t(`Scan ${pending} images`, `识别 ${pending} 张图片`)}
                    </button>
                  )}
                  <button
                    className={selectMode ? 'active' : ''}
                    onClick={() => {
                      setSelectMode(!selectMode);
                      setSelected(new Set());
                    }}
                  >
                    <CheckCheck size={15} />
                    {selectMode ? t('Done', '完成') : t('Select', '选择')}
                  </button>
                </div>
              </div>
              {selected.size > 0 && (
                <div className="selection-bar">
                  {view !== 'trash' && (
                    <button
                      disabled={selected.size < 2 || selected.size > 6}
                      onClick={() => openComparison([...selected])}
                      title={t('Select 2–6 images to compare', '选择 2–6 张图片进行对比')}
                    >
                      <Columns2 size={16} />
                      {t('Compare', '对比')}
                    </button>
                  )}
                  {view !== 'trash' && (
                    <button disabled={photosBusy} onClick={() => openAnalysis(selectedAssets)}>
                      <ScanEye size={16} />
                      {t('Analyze', '分析')}
                    </button>
                  )}
                  <button
                    onClick={() =>
                      setSelected(
                        selected.size === filtered.length
                          ? new Set()
                          : new Set(filtered.map((a) => a.id)),
                      )
                    }
                  >
                    <CheckCheck size={16} />
                    {selected.size} {t('selected', '已选')}
                  </button>
                  {view === 'trash' ? (
                    <>
                      <button
                        onClick={() =>
                          void restoreAssets([...selected]).then(() => {
                            setSelected(new Set());
                            toast(t('Images restored', '图片已恢复'));
                          })
                        }
                      >
                        <ArchiveRestore size={16} />
                        {t('Restore', '恢复')}
                      </button>
                      <button className="danger" onClick={() => setModal('delete-selected')}>
                        <Trash2 size={16} />
                        {t('Delete forever', '永久删除')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => setModal('add-to-collection')}>
                        <FolderPlus size={16} />
                        {t('Collect', '加入集合')}
                      </button>
                      <button
                        onClick={() => {
                          setBatchTag('');
                          setModal('batch-tag');
                        }}
                      >
                        <Tag size={16} />
                        {t('Tag', '标签')}
                      </button>
                      <button
                        onClick={() =>
                          void db.assets
                            .where('id')
                            .anyOf([...selected])
                            .modify({ favorite: true })
                            .then(() => toast(t('Added to favorites', '已加入收藏')))
                        }
                      >
                        <Heart size={16} />
                        <span className="only-desktop">{t('Favorite', '收藏')}</span>
                      </button>
                      <button onClick={() => openNote()}>
                        <StickyNote size={16} />
                        <span className="only-desktop">{t('Note', '笔记')}</span>
                      </button>
                      <button
                        onClick={() =>
                          void withBusy(t('Exporting images', '导出图片'), () =>
                            exportImages(selectedAssets),
                          )
                        }
                      >
                        <Download size={16} />
                        <span className="only-desktop">{t('Export', '导出')}</span>
                      </button>
                      {currentCollection && (
                        <button
                          onClick={() =>
                            void db.assets
                              .where('id')
                              .anyOf([...selected])
                              .modify((a) => {
                                a.collectionIds = a.collectionIds.filter(
                                  (id) => id !== currentCollection.id,
                                );
                              })
                              .then(() => setSelected(new Set()))
                          }
                        >
                          {t('Remove from collection', '移出集合')}
                        </button>
                      )}
                      <button
                        className="danger"
                        onClick={() => void doTrash([...selected])}
                        aria-label={t('Move selected to trash', '移至回收站')}
                      >
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                  <button
                    className="clear-selection"
                    onClick={() => setSelected(new Set())}
                    aria-label="Clear selection"
                  >
                    <X size={17} />
                  </button>
                </div>
              )}
              {booting || searching ? (
                <div className="loading-state">
                  <Loader2 className="spin" size={24} />
                  <span>
                    {searching
                      ? t('Finding images by their visual content…', '正在根据画面内容寻找图片…')
                      : t('Opening library…', '正在打开资料库…')}
                  </span>
                </div>
              ) : !filtered.length ? (
                <Empty
                  icon={
                    query || color || kind || tag ? (
                      <Search size={34} />
                    ) : view === 'trash' ? (
                      <Trash2 size={34} />
                    ) : (
                      <Images size={34} />
                    )
                  }
                  title={
                    query || color || kind || tag
                      ? t('No results', '没有匹配结果')
                      : view === 'trash'
                        ? t('Trash is empty', '回收站为空')
                        : view === 'favorites'
                          ? t('No favorites', '暂无收藏')
                          : t('No images', '暂无图片')
                  }
                  description={
                    query || color || kind || tag
                      ? t(
                          'Try another word or clear the filters. Text search includes titles, tags, notes, and recognized words.',
                          '试试其他关键词或清除筛选。搜索覆盖标题、标签、笔记及识别文字。',
                        )
                      : view === 'trash'
                        ? t(
                            'Images you remove will appear here until you delete them permanently.',
                            '移除的图片会留在这里，直到你永久删除。',
                          )
                        : view === 'favorites'
                          ? t(
                              'Tap the heart on any image to keep it here.',
                              '点击图片上的爱心，就能在这里找到它。',
                            )
                          : t(
                              'Add photos, screenshots, or scans to your library.',
                              '添加照片、截图或扫描件。',
                            )
                  }
                  action={
                    query || color || kind || tag ? (
                      <button
                        className="button secondary"
                        onClick={() => {
                          setQuery('');
                          setColor('');
                          setKind('');
                          setTag('');
                        }}
                      >
                        {t('Clear search & filters', '清除搜索与筛选')}
                      </button>
                    ) : view !== 'trash' && view !== 'favorites' ? (
                      <div className="empty-actions">
                        <button className="button primary" onClick={() => setModal('import')}>
                          <Plus size={17} />
                          {t('Add your first images', '添加第一批图片')}
                        </button>
                        {!isDemo && (
                          <button className="text-button" onClick={() => changeMode('demo')}>
                            {t('Take a look at the sample library', '先看看示例资料库')}
                          </button>
                        )}
                      </div>
                    ) : undefined
                  }
                />
              ) : (
                <>
                  <div
                    className={'asset-grid ' + settings.grid + (showTitles ? ' show-titles' : '')}
                  >
                    {filtered.slice(0, displayLimit).map((a) => (
                      <AssetCard
                        key={a.id}
                        asset={a}
                        lang={settings.lang}
                        selected={selected.has(a.id)}
                        selectMode={selectMode || selected.size > 0 || view === 'trash'}
                        onOpen={() => setDetailId(a.id)}
                        onSelect={() => select(a.id)}
                        onFavorite={() => void db.assets.update(a.id, { favorite: !a.favorite })}
                      />
                    ))}
                  </div>
                  {filtered.length > displayLimit && (
                    <div className="load-more">
                      <button
                        className="button secondary"
                        onClick={() => setDisplayLimit((n) => n + 80)}
                      >
                        {t('Show more images', '显示更多图片')} ({filtered.length - displayLimit})
                      </button>
                    </div>
                  )}
                  <div className="library-end">
                    {filtered.length} {t(filtered.length === 1 ? 'image' : 'images', '张图片')}
                  </div>
                </>
              )}
            </>
          )}
        </main>
      </div>
      {ocr && (
        <div className="processing-status" role="status">
          <Loader2 size={17} className="spin" />
          <div>
            <strong>{t('Reading your images', '正在识别图片')}</strong>
            <span>
              {ocr.status === 'recognizing text'
                ? `${Math.round(ocr.progress * 100)}%`
                : t('Preparing text recognition…', '准备文字识别…')}
            </span>
          </div>
          <button
            className="icon-button"
            onClick={() => {
              stopOcr();
              toast(t('Will pause after the current image.', '当前图片完成后暂停。'));
            }}
            aria-label="Pause recognition"
          >
            <StopCircle size={18} />
          </button>
        </div>
      )}
      {busy && (
        <div className="busy-overlay" role="status">
          <Loader2 className="spin" size={26} />
          <strong>{busy}</strong>
          {progress > 0 && <progress max={100} value={progress} />}
          <p>{t('Keep this tab open for a moment.', '请暂时保持此页面打开。')}</p>
        </div>
      )}
      {dragging && (
        <div className="drop-overlay">
          <ImagePlus size={48} />
          <h2>{t('Drop images to import', '拖入图片以导入')}</h2>
          <p>{t('Drop to add to your own library', '放下即可加入你的个人资料库')}</p>
        </div>
      )}
      {toastMsg && (
        <div className="toast" role="status">
          <Check size={17} />
          <span>{toastMsg}</span>
          <button onClick={() => setToastMsg('')} aria-label="Dismiss">
            <X size={15} />
          </button>
        </div>
      )}
      {detail && !detail.deletedAt && (
        <Detail
          key={detail.id}
          asset={detail}
          assets={filtered.length ? filtered : active}
          collections={collections}
          lang={settings.lang}
          onClose={() => setDetailId(null)}
          onNavigate={setDetailId}
          onTrash={() => void doTrash([detail.id])}
          onOcr={() => {
            void runOcr(settings.ocrLanguage, [detail.id]);
            toast(t('Text recognition started', '文字识别已开始'));
          }}
          toast={toast}
          onAnalyze={() => openAnalysis([detail])}
          analysisBusy={photosBusy}
        />
      )}
      {modal === 'photo-analysis' && (
        <AnalyzeDialog
          assets={allAssets.filter((a) => photoTargets.includes(a.id))}
          lang={settings.lang}
          autoAnalyze={settings.analysisEnabled ? settings.autoAnalyze : true}
          onClose={() => setModal(null)}
          onStart={(auto) => {
            updateSettings({ analysisEnabled: true, autoAnalyze: auto });
            setModal(null);
            void analyzePhotos(photoTargets);
          }}
        />
      )}
      {modal === 'compare' && (
        <CompareDialog
          assets={compareIds
            .map((id) => assets.find((a) => a.id === id))
            .filter((a): a is Asset => !!a && !a.deletedAt)}
          lang={settings.lang}
          onClose={() => setModal(null)}
          onOpen={(id) => {
            setModal(null);
            setDetailId(id);
          }}
          onAnalyze={() => openAnalysis(assets.filter((a) => compareIds.includes(a.id)))}
        />
      )}
      {importState && (
        <Modal
          title={
            importState.done
              ? t('Import complete', '导入完成')
              : t('Importing images', '正在导入图片')
          }
          onClose={() => {
            if (importState.done) setImportState(null);
          }}
        >
          <div className="import-progress">
            <Images size={34} />
            <strong>
              {importState.current} / {importState.total}
            </strong>
            <progress max={importState.total} value={importState.current} />
            <p>
              {importState.done
                ? t(
                    `${importState.total - importState.skipped - importState.errors.filter((e) => !e.startsWith('Only') && !e.startsWith('本次')).length} added · ${importState.skipped} duplicate files skipped`,
                    `${importState.total - importState.skipped - importState.errors.filter((e) => !e.startsWith('Only') && !e.startsWith('本次')).length} 张已添加 · 跳过 ${importState.skipped} 张重复图片`,
                  )
                : importState.name}
            </p>
          </div>
          {importState.skipped > 0 && (
            <p className="small muted">
              {t(
                'Exact duplicates already in your library or trash were skipped.',
                '已跳过资料库或回收站中存在的完全相同文件。',
              )}
            </p>
          )}
          {importState.errors.length > 0 && (
            <details open className="import-errors">
              <summary>
                {t('Some files need attention', '部分文件需要处理')} ({importState.errors.length})
              </summary>
              {importState.errors.map((e, i) => (
                <p key={i}>{e}</p>
              ))}
            </details>
          )}
          {importState.done && !photosBusy && (importState.addedIds?.length || 0) > 0 && (
            <button
              className="button primary full import-analyze"
              onClick={() => {
                openAnalysis(allAssets.filter((a) => importState.addedIds?.includes(a.id)));
                setImportState(null);
              }}
            >
              <ScanEye size={17} />
              {t('Analyze imported photos', '分析刚导入的照片')}
            </button>
          )}
          {importState.done && (
            <button className="button primary full" onClick={() => setImportState(null)}>
              {t('Explore your library', '查看资料库')}
            </button>
          )}
        </Modal>
      )}
      {modal === 'import' && (
        <Modal title={t('Add images', '添加图片')} onClose={() => setModal(null)}>
          <button className="upload-zone" onClick={() => fileRef.current?.click()}>
            <div>
              <Upload size={30} />
            </div>
            <h3>{t('Drop your images here', '把图片拖到这里')}</h3>
            <p>{t('or choose files from your device', '或从设备选择文件')}</p>
            <span>JPG · PNG · WebP · HEIC · GIF · AVIF · SVG</span>
          </button>
          <div className="import-options">
            <button className="button secondary" onClick={() => folderRef.current?.click()}>
              <FolderOpen size={17} />
              {t('Choose a folder', '选择文件夹')}
            </button>
            <span className="small muted">
              {t('You can also paste an image with ⌘/Ctrl + V.', '也可使用 ⌘/Ctrl + V 粘贴图片。')}
            </span>
          </div>
          <div className="import-setting">
            <label>
              <input
                type="checkbox"
                checked={settings.autoOcr}
                onChange={(e) => updateSettings({ autoOcr: e.target.checked })}
              />
              <span>
                <strong>{t('Recognize text in images', '识别图片中的文字')}</strong>
                <small>
                  {t(
                    'Runs on your device. First scan downloads language data.',
                    '在你的设备上运行，首次识别会下载语言数据。',
                  )}
                </small>
              </span>
            </label>
            <select
              aria-label={t('Recognition language', '识别语言')}
              value={settings.ocrLanguage}
              onChange={(e) =>
                updateSettings({ ocrLanguage: e.target.value as Settings['ocrLanguage'] })
              }
            >
              <option value="eng">English</option>
              <option value="eng+chi_sim">English + 简体中文</option>
            </select>
          </div>
          <div className="privacy-caption">
            <ShieldCheck size={16} />
            <span>
              {t(
                'Your images stay in this browser. Up to 30 MB each, 250 per batch.',
                '图片保存在此浏览器中。每张最大 30 MB，每批最多 250 张。',
              )}
            </span>
          </div>
          <details className="help-details">
            <summary>{t('Bringing images from Apple Photos?', '从 Apple 照片导入？')}</summary>
            <p>
              {t(
                'On Mac, select photos and choose File → Export → Export Photos, then drag the exported files here. On iPhone, tap the upload area and choose Photo Library. Stillroom cannot automatically read your iCloud library.',
                '在 Mac 上选择照片，通过“文件 → 导出 → 导出照片”导出后拖入此处。在 iPhone 上点击上传区域，选择照片图库。Stillroom 无法自动读取你的 iCloud 图库。',
              )}
            </p>
          </details>
        </Modal>
      )}
      {modal === 'collection' && (
        <Modal
          title={
            editingCollection ? t('Edit collection', '编辑集合') : t('New collection', '新建集合')
          }
          onClose={() => setModal(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveCollection();
            }}
          >
            <label className="field-label">
              {t('Collection name', '集合名称')}
              <input
                autoFocus
                required
                maxLength={120}
                value={collectionName}
                onChange={(e) => setCollectionName(e.target.value)}
                placeholder={t('e.g. Spaces to slow down', '例如：慢下来的空间')}
              />
            </label>
            <label className="field-label">
              {t('A few words about it', '简单描述')}
              <textarea
                rows={3}
                maxLength={2000}
                value={collectionDescription}
                onChange={(e) => setCollectionDescription(e.target.value)}
                placeholder={t(
                  'What brings these images together?',
                  '是什么把这些图片连接在一起？',
                )}
              />
            </label>
            {selected.size > 0 && (
              <p className="muted">
                {selected.size} {t('selected images will be added.', '张已选图片将加入集合。')}
              </p>
            )}
            <button type="submit" className="button primary full" disabled={!collectionName.trim()}>
              {editingCollection
                ? t('Save collection', '保存集合')
                : t('Create collection', '创建集合')}
            </button>
          </form>
        </Modal>
      )}
      {modal === 'add-to-collection' && (
        <Modal title={t('Add to a collection', '加入集合')} onClose={() => setModal(null)}>
          <div className="collection-picker">
            {collections.map((c) => (
              <button
                key={c.id}
                onClick={() =>
                  void db.assets
                    .where('id')
                    .anyOf([...selected])
                    .modify((a) => {
                      a.collectionIds = [...new Set([...a.collectionIds, c.id])];
                    })
                    .then(() => {
                      setModal(null);
                      toast(t('Images added to collection', '图片已加入集合'));
                    })
                }
              >
                <Folder size={20} style={{ color: c.color }} />
                {c.name}
                <Plus size={16} />
              </button>
            ))}
          </div>
          <button className="button secondary full" onClick={() => openCollection()}>
            <Plus size={16} />
            {t('New collection', '新建集合')}
          </button>
        </Modal>
      )}
      {modal === 'batch-tag' && (
        <Modal title={t('Add a shared tag', '添加共同标签')} onClose={() => setModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const tags = batchTag
                .split(/[,，]/)
                .map((t) => t.trim())
                .filter(Boolean);
              void db.assets
                .where('id')
                .anyOf([...selected])
                .modify((a) => {
                  a.tags = [...new Set([...a.tags, ...tags])];
                })
                .then(() => {
                  setModal(null);
                  toast(t('Tags added', '标签已添加'));
                });
            }}
          >
            <label className="field-label">
              {t('Tags, separated by commas', '标签，用逗号分隔')}
              <input
                autoFocus
                required
                value={batchTag}
                onChange={(e) => setBatchTag(e.target.value)}
                placeholder={t('e.g. inspiration, project one', '例如：灵感，第一个项目')}
              />
            </label>
            <button className="button primary full" type="submit" disabled={!batchTag.trim()}>
              {t(`Tag ${selected.size} images`, `为 ${selected.size} 张图片添加标签`)}
            </button>
          </form>
        </Modal>
      )}
      {modal === 'note' && (
        <Modal title={t('Research note', '研究笔记')} onClose={() => setModal(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveNote();
            }}
          >
            <label className="field-label">
              {t('Title', '标题')}
              <input
                autoFocus
                required
                value={noteTitle}
                maxLength={250}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder={t('Note title', '笔记标题')}
              />
            </label>
            <label className="field-label">
              {t('Your thoughts', '你的思考')}
              <textarea
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                rows={8}
                placeholder={t('Add a note…', '添加笔记…')}
              />
            </label>
            <div className="note-evidence">
              {noteIds.map((id) => {
                const a = active.find((a) => a.id === id);
                return a ? (
                  <div key={id}>
                    <ImageThumb asset={a} />
                    <button
                      aria-label="Remove reference"
                      onClick={() => setNoteIds((ids) => ids.filter((i) => i !== id))}
                      type="button"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ) : null;
              })}
            </div>
            <p className="small muted">
              {t(
                `${noteIds.length} linked images. Select images in your library to start a note with references.`,
                `${noteIds.length} 张关联图片。在资料库选择图片后创建笔记，可以保留引用。`,
              )}
            </p>
            <button type="submit" className="button primary full" disabled={!noteTitle.trim()}>
              {t('Save note', '保存笔记')}
            </button>
          </form>
        </Modal>
      )}
      {modal === 'select-export' && (
        <Modal title={t('Export', '导出')} onClose={() => setModal(null)}>
          <div className="export-options">
            <button
              onClick={() => {
                setModal(null);
                void withBusy(t('Exporting images', '导出图片'), () =>
                  exportImages(selected.size ? selectedAssets : scope),
                );
              }}
            >
              <Images size={24} />
              <div>
                <strong>{t('Original images + metadata', '原图与元数据')}</strong>
                <p>
                  {t(
                    'A ZIP of this view, with titles, tags, notes and recognized text.',
                    '导出当前视图的 ZIP，包含标题、标签、笔记与识别文字。',
                  )}
                </p>
              </div>
            </button>
            <button
              onClick={() => {
                report();
                setModal(null);
              }}
            >
              <FileText size={24} />
              <div>
                <strong>{t('Research report', '研究报告')}</strong>
                <p>
                  {t(
                    'Discoveries, evidence, and your image index as Markdown.',
                    '将发现、依据与图片索引导出为 Markdown。',
                  )}
                </p>
              </div>
            </button>
            <button
              onClick={() => {
                setModal(null);
                void withBusy(t('Backing up your library', '正在备份资料库'), () =>
                  backupLibrary(setProgress),
                );
              }}
            >
              <HardDrive size={24} />
              <div>
                <strong>{t('Full personal library backup', '完整个人资料库备份')}</strong>
                <p>
                  {t(
                    'All your original images, collections, notes and trash. Excludes samples. Restore it in Settings.',
                    '包含所有个人原图、集合、笔记及回收站，不含示例。可在设置中恢复。',
                  )}
                </p>
              </div>
            </button>
          </div>
        </Modal>
      )}
      {['delete-collection', 'delete-note', 'empty-trash', 'delete-selected'].includes(
        modal || '',
      ) && (
        <Modal
          title={
            modal === 'delete-collection'
              ? t('Delete this collection?', '删除此集合？')
              : modal === 'delete-note'
                ? t('Delete this note?', '删除此笔记？')
                : t('Permanently delete these images?', '永久删除这些图片？')
          }
          onClose={() => setModal(null)}
        >
          <p className="confirm-text">
            {modal === 'delete-collection'
              ? t(
                  'Your images will stay in the library. Only this collection will be removed.',
                  '图片仍保留在资料库中，只删除集合。',
                )
              : modal === 'delete-note'
                ? t(
                    'This note will be removed. Its referenced images will stay in your library.',
                    '此笔记将被删除，引用的图片仍会保留。',
                  )
                : t(
                    'This cannot be undone. Export a backup first if you might need these originals later.',
                    '此操作不可撤销。如果之后可能用到这些原图，请先导出备份。',
                  )}
          </p>
          <div className="button-row end">
            <button className="button secondary" onClick={() => setModal(null)}>
              {t('Keep it', '保留')}
            </button>
            <button
              className="button destructive"
              onClick={() =>
                void (async () => {
                  if (modal === 'delete-collection' && currentCollection) {
                    await removeCollection(currentCollection.id);
                    nav('collections');
                  } else if (modal === 'delete-note' && editingNote)
                    await db.notes.delete(editingNote.id);
                  else {
                    const ids =
                      modal === 'empty-trash'
                        ? assets.filter((a) => a.deletedAt).map((a) => a.id)
                        : [...selected];
                    await db.assets.bulkDelete(ids);
                    setSelected(new Set());
                  }
                  setModal(null);
                  toast(t('Deleted', '已删除'));
                })()
              }
            >
              {t('Delete', '删除')}
            </button>
          </div>
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal title={t('Settings', '设置')} onClose={() => setModal(null)} wide>
          <div className="settings-grid">
            <section>
              <h3>{t('Preferences', '偏好设置')}</h3>
              <label className="field-label">
                {t('Language', '语言')}
                <select
                  value={settings.lang}
                  onChange={(e) => updateSettings({ lang: e.target.value as 'en' | 'zh' })}
                >
                  <option value="en">English</option>
                  <option value="zh">简体中文</option>
                </select>
              </label>
              <label className="setting-toggle">
                <input
                  type="checkbox"
                  checked={settings.autoOcr}
                  onChange={(e) => updateSettings({ autoOcr: e.target.checked })}
                />
                <span>{t('Recognize text after importing', '导入后自动识别文字')}</span>
              </label>
              <label className="field-label">
                {t('Text recognition language', '文字识别语言')}
                <select
                  value={settings.ocrLanguage}
                  onChange={(e) =>
                    updateSettings({ ocrLanguage: e.target.value as Settings['ocrLanguage'] })
                  }
                >
                  <option value="eng">English</option>
                  <option value="eng+chi_sim">English + 简体中文</option>
                </select>
              </label>
              <p className="small muted">
                {t(
                  'Text recognition runs locally with Tesseract. First use downloads language files; recognition itself never uploads your images.',
                  '文字识别使用本地 Tesseract。首次使用需下载语言文件，识别过程不会上传图片。',
                )}
              </p>
              <hr />
              <h3>{t('Photo analysis', '照片分析')}</h3>
              <p>
                {t(
                  'Generate scene descriptions and batch insights on this device. First run downloads about 285 MB. Results are saved with each photo.',
                  '在本设备生成画面描述与批量洞察。首次下载约 285 MB，结果随照片保存。',
                )}
              </p>
              <label className="setting-toggle">
                <input
                  type="checkbox"
                  checked={settings.autoAnalyze}
                  onChange={(e) =>
                    updateSettings({
                      autoAnalyze: e.target.checked,
                      analysisEnabled: e.target.checked || settings.analysisEnabled,
                    })
                  }
                />
                <span>{t('Analyze new imports automatically', '自动分析新导入的照片')}</span>
              </label>
              <button
                className="button secondary"
                disabled={photosBusy || !active.length}
                onClick={() => openAnalysis(active)}
              >
                <ScanEye size={16} />
                {t('Analyze unprocessed photos', '分析尚未处理的照片')}
              </button>
              <hr />
              <h3>{t('Visual search', '按画面内容搜索')}</h3>
              <p>
                {t(
                  'Download a free visual model to search photos by description and compare visual meaning. Images are processed on this device.',
                  '下载免费视觉模型，按描述搜索照片并比较画面内容。图片始终在本设备处理。',
                )}
              </p>
              <p className="small muted">
                {t(
                  'Optional · about 170 MB download · best on desktop · English queries. Model files come from Hugging Face. Rankings are suggestions, not exact matches.',
                  '可选 · 下载约 170 MB · 建议桌面端使用 · 英文搜索词。模型来自 Hugging Face，排序仅供参考。',
                )}
              </p>
              {vision.status === 'loading' || vision.status === 'indexing' ? (
                <div className="vision-progress">
                  <progress max={100} value={vision.progress} />
                  <p>
                    {vision.status === 'loading'
                      ? t('Downloading model…', '正在下载模型…')
                      : t(
                          `Indexing ${(vision.done || 0) + 1} of ${vision.total}`,
                          `正在分析 ${(vision.done || 0) + 1} / ${vision.total}`,
                        )}
                  </p>
                  <button className="button secondary" onClick={stopVision}>
                    {t('Stop', '停止')}
                  </button>
                </div>
              ) : (
                <button
                  className="button secondary"
                  disabled={photosBusy}
                  onClick={() =>
                    void enableVision(active)
                      .then(() =>
                        toast(
                          t(
                            'Visual search is ready. Choose Visual in the search box.',
                            '视觉搜索已就绪，可在搜索框切换为画面搜索。',
                          ),
                        ),
                      )
                      .catch(() => {})
                  }
                >
                  <Search size={16} />
                  {vision.status === 'ready'
                    ? t('Index new images', '分析新图片')
                    : t('Enable visual search', '启用视觉搜索')}
                </button>
              )}
              {vision.status === 'error' && (
                <p className="error-text">
                  {t(
                    'The visual model could not start. You can retry; text search still works.',
                    '视觉模型启动失败，可以重试。文字搜索仍然可用。',
                  )}
                  <details>
                    <summary>{t('Technical details', '技术详情')}</summary>
                    {vision.message}
                  </details>
                </p>
              )}
              {vision.status === 'ready' && (
                <p className="success-text">
                  <Check size={15} />
                  {t('Ready for visual search in this tab.', '当前页面已可使用视觉搜索。')}
                </p>
              )}
            </section>
            <section>
              <h3>{t('Storage and backup', '存储与备份')}</h3>
              <div className="storage-card">
                <HardDrive size={24} />
                <strong>{storage ? bytes(storage.usage) : '…'}</strong>
                <span>{t('used by this site', '本站存储用量')}</span>
                {storage && <progress value={storage.usage} max={storage.quota || 1} />}
                <p>
                  {t(
                    'Stored in this browser, on this device. No account, no cloud sync, no analytics.',
                    '保存在本设备的此浏览器中，无需账户，不使用云同步或行为分析。',
                  )}
                </p>
              </div>
              <p className="small muted">
                {t(
                  'Clearing site data or using a private window can remove your library. Keep a backup for anything you want to keep.',
                  '清除网站数据或使用无痕窗口可能导致资料丢失。重要内容请保留备份。',
                )}
              </p>
              <div className="stack-buttons">
                <button
                  className="button primary"
                  onClick={() =>
                    void withBusy(t('Backing up your library', '正在备份资料库'), () =>
                      backupLibrary(setProgress),
                    )
                  }
                >
                  <Download size={16} />
                  {t('Download full backup', '下载完整备份')}
                </button>
                <button className="button secondary" onClick={() => restoreRef.current?.click()}>
                  <ArchiveRestore size={16} />
                  {t('Restore from backup', '从备份恢复')}
                </button>
                <button
                  className="button secondary"
                  onClick={() =>
                    void navigator.storage?.persist().then((ok) => {
                      setStorage((s) => (s ? { ...s, persisted: ok } : s));
                      toast(
                        ok
                          ? t(
                              'Persistent storage granted. Keep backups too.',
                              '已获持久存储权限，仍建议备份。',
                            )
                          : t(
                              'Your browser manages this automatically. Keep a backup.',
                              '浏览器自动管理此权限，请保留备份。',
                            ),
                      );
                    })
                  }
                  disabled={storage?.persisted}
                >
                  <ShieldCheck size={16} />
                  {storage?.persisted
                    ? t('Persistent storage enabled', '持久存储已启用')
                    : t('Request persistent storage', '申请持久存储')}
                </button>
              </div>
              <hr />
              <h3>{t('Sample library', '示例资料库')}</h3>
              <p className="small muted">
                {t(
                  'Samples are kept separate from your personal images and never included in your backup.',
                  '示例与个人图片分开存放，不会加入你的备份。',
                )}
              </p>
              <button
                className="button secondary"
                onClick={() => {
                  changeMode(isDemo ? 'mine' : 'demo');
                  setModal(null);
                }}
              >
                {isDemo
                  ? t('Open my library', '打开个人资料库')
                  : t('Explore sample library', '探索示例资料库')}
              </button>
            </section>
          </div>
        </Modal>
      )}
      {modal === 'help' && (
        <Modal title={t('About Stillroom', '关于 Stillroom')} onClose={() => setModal(null)} wide>
          <div className="help-grid">
            <section>
              <h3>{t('Getting started', '从这里开始')}</h3>
              <div className="help-step">
                <Upload size={21} />
                <div>
                  <strong>{t('Import images', '导入图片')}</strong>
                  <p>
                    {t(
                      'Drop images anywhere, choose a folder, or paste a screenshot. Originals are preserved. Exact duplicates are skipped.',
                      '拖入图片、选择文件夹或粘贴截图。原图会被保留，完全相同的文件会被跳过。',
                    )}
                  </p>
                </div>
              </div>
              <div className="help-step">
                <Search size={21} />
                <div>
                  <strong>{t('Search your library', '搜索资料库')}</strong>
                  <p>
                    {t(
                      'Analyze photos to search their scene descriptions and subjects in English or Chinese. Titles, tags, notes, and recognized text are searchable too. Try tag:design, color:green, or a “quoted phrase”.',
                      '分析照片后，可以用中英文搜索画面主题。标题、标签、笔记和识别文字也可搜索。可尝试 tag:design、color:green 和带引号的精确短语。',
                    )}
                  </p>
                </div>
              </div>
              <div className="help-step">
                <Lightbulb size={21} />
                <div>
                  <strong>{t('Review discoveries', '查看发现')}</strong>
                  <p>
                    {t(
                      'Choose Analyze photos, then open Discoveries for recurring scenes, differences between descriptions, and capture-date groups. Compare images side by side, correct descriptions in the Scene tab, or save a finding as a note.',
                      '点击“分析照片”，在发现页查看重复场景、描述中的差异及拍摄日期分组。可以并排对比，在“画面”标签中修正描述，或把发现保存为笔记。',
                    )}
                  </p>
                </div>
              </div>
              <div className="help-step">
                <Download size={21} />
                <div>
                  <strong>{t('Back up your library', '保留一份备份')}</strong>
                  <p>
                    {t(
                      'Export original images, a Markdown report, or a full restorable ZIP backup. Restore in Settings to move your library to another browser.',
                      '导出原图、Markdown 报告或可恢复的完整 ZIP 备份。在设置中恢复，就能将资料库转移到另一浏览器。',
                    )}
                  </p>
                </div>
              </div>
            </section>
            <section>
              <h3>{t('Private by design', '隐私如何保护')}</h3>
              <p>
                {t(
                  'Stillroom has no server-side image storage. Your files, notes, and analysis live in IndexedDB in this browser. Opening the public website does not expose your library to anyone else.',
                  'Stillroom 不在服务器保存图片。文件、笔记与分析保存在此浏览器的 IndexedDB 中。网站公开不会让别人看到你的资料库。',
                )}
              </p>
              <p>
                {t(
                  'The website host receives normal page requests. OCR downloads language data from jsDelivr. Photo analysis and optional visual search download models from Hugging Face. These services do not receive your images or descriptions. No tracking scripts or API keys are used.',
                  '网站托管方接收常规页面请求。文字识别从 jsDelivr 下载语言文件；照片分析与可选视觉搜索从 Hugging Face 下载模型。这些服务不接收你的图片或描述。本站不使用追踪脚本或 API 密钥。',
                )}
              </p>
              <h3>{t('What to expect', '使用边界')}</h3>
              <p>
                {t(
                  'Photo analysis runs locally and downloads about 285 MB on first use. Keep the page open; pause and resume a batch anytime. Model descriptions are in English and can be wrong; subject labels, search, and insights support Chinese. Dates come from original EXIF metadata. The app does not identify people or infer exact locations, and does not sync with iCloud.',
                  '照片分析在本地运行，首次下载约 285 MB。请保持页面打开，可随时暂停并继续。模型描述为英文，可能识别错误；主题标签、搜索与洞察支持中文。拍摄日期来自原图的 EXIF 元数据。应用不识别人物身份、不推断确切地点，也不与 iCloud 同步。',
                )}
              </p>
              <p>
                {t(
                  'HEIC support depends on the browser and file encoding; export JPEG from Photos if a file cannot be decoded. GIF imports show a still preview, but retain the original animation for download.',
                  'HEIC 支持取决于浏览器与文件编码；若无法读取，请从照片应用导出 JPEG。GIF 预览为静态画面，下载时保留原动画。',
                )}
              </p>
              <a
                className="source-link"
                href="https://github.com/Jameslovecs/stillroom"
                target="_blank"
                rel="noreferrer"
              >
                {t('Source code & setup guide', '源代码与部署指南')}
                <ExternalLink size={15} />
              </a>
            </section>
          </div>
          <div className="about-foot">
            Stillroom 1.0 ·{' '}
            {t(
              'Original sample illustrations + Unsplash photography.',
              '原创示例插图与 Unsplash 摄影。',
            )}
            <a href="/credits.html" target="_blank" rel="noreferrer">
              {t('Credits', '鸣谢')}
            </a>
          </div>
        </Modal>
      )}
    </div>
  );
}
