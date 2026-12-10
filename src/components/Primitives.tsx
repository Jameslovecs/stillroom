import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X, Check, Heart, FileText, ScanEye } from 'lucide-react';
import type { Asset, Lang } from '../lib/types';
import { subjectLabel } from '../lib/photo-insights';
export function useBlobUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!blob) {
      setUrl('');
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
export function ImageThumb({
  asset,
  className = '',
  preview = false,
}: {
  asset: Asset;
  className?: string;
  preview?: boolean;
}) {
  const url = useBlobUrl(preview ? asset.preview : asset.thumbnail);
  return (
    <img
      className={className}
      src={url || undefined}
      alt={asset.name}
      loading="lazy"
      width={asset.width}
      height={asset.height}
    />
  );
}
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const listener = (e: Event) => {
      e.preventDefault();
      closeRef.current();
    };
    dialog.addEventListener('cancel', listener);
    return () => {
      dialog.removeEventListener('cancel', listener);
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={'modal ' + (wide ? 'wide' : '')}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="modal-inner">
        <div className="modal-heading">
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function AssetCard({
  asset,
  selected,
  selectMode,
  onOpen,
  onSelect,
  onFavorite,
  lang,
}: {
  asset: Asset;
  selected: boolean;
  selectMode: boolean;
  onOpen: () => void;
  onSelect: () => void;
  onFavorite: () => void;
  lang: Lang;
}) {
  return (
    <article
      className={'asset-card ' + (selected ? 'selected' : '') + (selectMode ? ' selecting' : '')}
    >
      <div className="asset-image">
        <button
          className="image-open"
          onClick={selectMode ? onSelect : onOpen}
          aria-label={`${lang === 'zh' ? '打开' : 'Open'} ${asset.name}`}
        >
          <ImageThumb asset={asset} />
        </button>
        <button
          className={'select-check ' + (selected ? 'checked' : '')}
          onClick={onSelect}
          aria-label={`${lang === 'zh' ? '选择' : 'Select'} ${asset.name}`}
          aria-pressed={selected}
        >
          {selected ? <Check size={15} /> : null}
        </button>
        <button
          className={'favorite-button ' + (asset.favorite ? 'is-favorite' : '')}
          onClick={onFavorite}
          aria-label={`${lang === 'zh' ? (asset.favorite ? '取消收藏' : '收藏') : asset.favorite ? 'Unfavorite' : 'Favorite'} ${asset.name}`}
        >
          <Heart size={16} fill={asset.favorite ? 'currentColor' : 'none'} />
        </button>
        {asset.photoAnalysis && (
          <span
            className="scene-badge"
            title={
              lang === 'zh'
                ? '已分析画面，打开查看描述'
                : 'Scene analyzed. Open to read the description.'
            }
          >
            <ScanEye size={14} />
          </span>
        )}
        {asset.text && !asset.photoAnalysis && (
          <span className="text-badge" title={lang === 'zh' ? '可搜索文字' : 'Searchable text'}>
            <FileText size={12} />
          </span>
        )}
      </div>
      <div className="asset-caption">
        <button onClick={onOpen} title={asset.name}>
          {asset.name}
        </button>
      </div>
      <div className="asset-meta">
        {asset.tags.slice(0, 2).join(' · ') ||
          asset.photoAnalysis?.subjects
            .slice(0, 2)
            .map((id) => subjectLabel(id, lang))
            .join(' · ') ||
          `${asset.width} × ${asset.height}`}
        {asset.ocrStatus === 'pending' && (
          <span className="pending-dot" title="Waiting for text recognition" />
        )}
      </div>
    </article>
  );
}
export function Empty({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}
