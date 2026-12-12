'use client';

import React, {
  FC,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CheckmarkIcon,
  CloseIcon,
  TrashIcon,
  ResetIcon,
} from '@gitroom/frontend/components/ui/icons';

// A single media item. Postiz stores media as an ordered array of these on the
// post `image` column, so the ORDER of the array is the carousel order.
export type CullPic = {
  id: string;
  path: string;
  thumbnail?: string;
  [k: string]: any;
};

interface WorkItem {
  pic: CullPic;
  // 1-based position in the post queue, or null when not selected.
  queue: number | null;
  // explicitly culled out of the pool (hidden, restorable).
  removed: boolean;
}

const thumbOf = (p: CullPic) => p.thumbnail || p.path;

// Reassign consecutive 1..n numbers following the current queue order.
const renumber = (items: WorkItem[]): WorkItem[] => {
  const ordered = items
    .filter((i) => i.queue !== null && !i.removed)
    .sort((a, b) => (a.queue as number) - (b.queue as number));
  const pos = new Map<string, number>();
  ordered.forEach((i, idx) => pos.set(i.pic.id, idx + 1));
  return items.map((i) =>
    pos.has(i.pic.id) ? { ...i, queue: pos.get(i.pic.id)! } : { ...i, queue: null }
  );
};

const nextQueueNumber = (items: WorkItem[]) =>
  items.reduce((m, i) => (i.queue && i.queue > m ? i.queue : m), 0) + 1;

/**
 * Cull & Order modal. Operates purely on a pictures array + an onApply callback,
 * so it stays decoupled from the Postiz editor store (small upstream-merge
 * surface for the sync agent). Apply writes the queued subset, in queue order,
 * back through onApply -> the editor's native setImages -> native Save.
 */
export const CullOrderModal: FC<{
  pictures: CullPic[];
  onApply: (next: CullPic[]) => void;
  onClose: () => void;
}> = ({ pictures, onApply, onClose }) => {
  const t = useT();
  const [items, setItems] = useState<WorkItem[]>(() =>
    pictures.map((pic) => ({ pic, queue: null, removed: false }))
  );
  // Full-screen preview ("lightbox"). previewId is the pic currently shown, or
  // null when the lightbox is closed. hoverRef tracks the photo under the cursor
  // so Space can open exactly the one you're looking at; previewRef mirrors
  // previewId so the keydown handler can read it without re-subscribing.
  const [previewId, setPreviewId] = useState<string | null>(null);
  const hoverRef = useRef<string | null>(null);
  const previewRef = useRef<string | null>(null);
  useEffect(() => {
    previewRef.current = previewId;
  }, [previewId]);

  const queued = useMemo(
    () =>
      items
        .filter((i) => i.queue !== null && !i.removed)
        .sort((a, b) => (a.queue as number) - (b.queue as number)),
    [items]
  );
  const removedCount = useMemo(
    () => items.filter((i) => i.removed).length,
    [items]
  );
  const notSelected = items.length - queued.length - removedCount;
  const previewPic = useMemo(
    () => items.find((i) => i.pic.id === previewId)?.pic ?? null,
    [items, previewId]
  );

  const toggleQueue = useCallback((id: string) => {
    setItems((prev) => {
      const next = prev.map((i) => {
        if (i.pic.id !== id || i.removed) return i;
        if (i.queue === null) return { ...i, queue: nextQueueNumber(prev) };
        return { ...i, queue: null };
      });
      return renumber(next);
    });
  }, []);

  const move = useCallback((id: string, dir: 'back' | 'forward') => {
    setItems((prev) => {
      const ordered = prev
        .filter((i) => i.queue !== null && !i.removed)
        .sort((a, b) => (a.queue as number) - (b.queue as number));
      const idx = ordered.findIndex((i) => i.pic.id === id);
      const target = dir === 'back' ? idx - 1 : idx + 1;
      if (idx < 0 || target < 0 || target >= ordered.length) return prev;
      const a = ordered[idx].pic.id;
      const b = ordered[target].pic.id;
      const qa = ordered[idx].queue;
      const qb = ordered[target].queue;
      return renumber(
        prev.map((i) =>
          i.pic.id === a
            ? { ...i, queue: qb }
            : i.pic.id === b
            ? { ...i, queue: qa }
            : i
        )
      );
    });
  }, []);

  const toggleRemoved = useCallback((id: string) => {
    setItems((prev) =>
      renumber(
        prev.map((i) =>
          i.pic.id === id
            ? { ...i, removed: !i.removed, queue: i.removed ? i.queue : null }
            : i
        )
      )
    );
  }, []);

  const selectAllInOrder = useCallback(() => {
    setItems((prev) =>
      renumber(
        prev.map((i, idx) =>
          i.removed ? i : { ...i, queue: idx + 1 }
        )
      )
    );
  }, []);

  const reset = useCallback(() => {
    setItems(pictures.map((pic) => ({ pic, queue: null, removed: false })));
  }, [pictures]);

  // Spacebar opens a full-screen preview of the photo under the cursor (falling
  // back to the first photo). Space or Esc closes it; ArrowLeft/Right step
  // through the pool. View-only — culling and reordering still happen on the
  // grid underneath. Ignored while typing in an input/textarea.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPreviewId((cur) =>
          cur ? null : hoverRef.current ?? items[0]?.pic.id ?? null
        );
      } else if (e.key === 'Escape' && previewRef.current) {
        e.preventDefault();
        setPreviewId(null);
      } else if (
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        previewRef.current
      ) {
        e.preventDefault();
        const dir = e.key === 'ArrowLeft' ? -1 : 1;
        setPreviewId((cur) => {
          if (!cur) return cur;
          const order = items.map((i) => i.pic.id);
          const n = order.indexOf(cur) + dir;
          return n >= 0 && n < order.length ? order[n] : cur;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items]);

  const apply = useCallback(() => {
    onApply(queued.map((i) => i.pic));
    onClose();
  }, [queued, onApply, onClose]);

  return (
    <>
    <div
      className="fixed inset-0 z-[600] flex items-center justify-center bg-black/70 p-[16px]"
      onClick={onClose}
    >
      <div
        className="bg-newBgColor text-textColor w-full max-w-[1100px] max-h-[90vh] rounded-[12px] flex flex-col overflow-hidden border border-newColColor"
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div className="flex items-center gap-[12px] px-[20px] py-[14px] border-b border-newColColor">
          <div className="text-[16px] font-[600] flex-1">
            {t('cull_and_order', 'Cull & Order')}
          </div>
          <div className="text-[12px] opacity-70">
            {queued.length} {t('selected', 'selected')}
            {' · '}
            {notSelected} {t('not_selected', 'not selected')}
            {removedCount > 0 ? ' · ' + removedCount + ' ' + t('removed', 'removed') : ''}
          </div>
          <button
            type="button"
            onClick={selectAllInOrder}
            className="flex items-center gap-[6px] px-[10px] h-[32px] rounded-[8px] bg-newColColor text-[12px]"
          >
            {t('select_all', 'Select all (keep order)')}
          </button>
          <button
            type="button"
            onClick={reset}
            className="flex items-center gap-[6px] px-[10px] h-[32px] rounded-[8px] bg-newColColor text-[12px]"
          >
            <ResetIcon /> {t('reset', 'Reset')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-[32px] h-[32px] rounded-[8px] bg-newColColor flex items-center justify-center"
          >
            <CloseIcon />
          </button>
        </div>

        {/* queue strip */}
        <div className="px-[20px] py-[12px] border-b border-newColColor">
          <div className="text-[11px] uppercase tracking-wide opacity-60 mb-[8px]">
            {t('post_order', 'Post order')}
          </div>
          {queued.length === 0 ? (
            <div className="text-[13px] opacity-50 py-[10px]">
              {t(
                'cull_empty_hint',
                'Tap photos below to add them to the queue. They number themselves in the order you tap.'
              )}
            </div>
          ) : (
            <div className="flex gap-[10px] overflow-x-auto pb-[6px]">
              {queued.map((i, idx) => (
                <div
                  key={i.pic.id}
                  onMouseEnter={() => (hoverRef.current = i.pic.id)}
                  className="relative shrink-0 w-[92px] h-[92px] rounded-[8px] overflow-hidden group border border-newColColor"
                >
                  <img
                    src={thumbOf(i.pic)}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-[4px] start-[4px] w-[22px] h-[22px] rounded-full bg-black/80 text-white text-[12px] font-[700] flex items-center justify-center">
                    {i.queue}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/60">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => move(i.pic.id, 'back')}
                      className="flex-1 h-[22px] flex items-center justify-center text-white disabled:opacity-30"
                    >
                      <ChevronLeftIcon />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleQueue(i.pic.id)}
                      className="flex-1 h-[22px] flex items-center justify-center text-white"
                    >
                      <CloseIcon />
                    </button>
                    <button
                      type="button"
                      disabled={idx === queued.length - 1}
                      onClick={() => move(i.pic.id, 'forward')}
                      className="flex-1 h-[22px] flex items-center justify-center text-white disabled:opacity-30"
                    >
                      <ChevronRightIcon />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* pool grid */}
        <div className="flex-1 overflow-y-auto px-[20px] py-[14px]">
          <div className="grid grid-cols-3 mobile:grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-[10px]">
            {items.map((i) => (
              <div
                key={i.pic.id}
                onMouseEnter={() => (hoverRef.current = i.pic.id)}
                className={clsx(
                  'relative aspect-square rounded-[8px] overflow-hidden cursor-pointer border transition',
                  i.queue !== null
                    ? 'border-[2px] border-forth'
                    : 'border border-newColColor',
                  i.removed && 'opacity-40'
                )}
                onClick={() => !i.removed && toggleQueue(i.pic.id)}
              >
                <img
                  src={thumbOf(i.pic)}
                  alt=""
                  className="w-full h-full object-cover"
                />
                {i.queue !== null && (
                  <div className="absolute top-[6px] start-[6px] w-[26px] h-[26px] rounded-full bg-forth text-white text-[13px] font-[700] flex items-center justify-center shadow">
                    {i.queue}
                  </div>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleRemoved(i.pic.id);
                  }}
                  className="absolute top-[6px] end-[6px] w-[26px] h-[26px] rounded-full bg-black/70 text-white flex items-center justify-center"
                  title={
                    i.removed
                      ? t('restore', 'Restore')
                      : t('remove', 'Remove')
                  }
                >
                  {i.removed ? <ResetIcon /> : <TrashIcon />}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* footer */}
        <div className="flex items-center gap-[12px] px-[20px] py-[14px] border-t border-newColColor">
          <div className="flex-1 text-[12px] opacity-70">
            {notSelected > 0
              ? t(
                  'cull_warn',
                  'Only queued photos will be kept on the post. Unselected photos are dropped.'
                )
              : t('cull_ready', 'All photos queued.')}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-[16px] h-[38px] rounded-[8px] bg-newColColor text-[13px]"
          >
            {t('cancel', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={apply}
            disabled={queued.length === 0}
            className="flex items-center gap-[8px] px-[18px] h-[38px] rounded-[8px] bg-forth text-white text-[13px] font-[600] disabled:opacity-40"
          >
            <CheckmarkIcon />
            {t('apply_order', 'Apply')} ({queued.length})
          </button>
        </div>
      </div>
    </div>
    {previewPic && (
      <div
        className="fixed inset-0 z-[700] flex items-center justify-center bg-black/90 select-none cursor-zoom-out"
        onClick={() => setPreviewId(null)}
      >
        <img
          src={previewPic.path}
          alt=""
          className="max-w-[96vw] max-h-[96vh] object-contain rounded-[4px]"
        />
        <div className="absolute bottom-[18px] inset-x-0 text-center text-white/70 text-[12px] pointer-events-none">
          {t('cull_preview_hint', 'space / esc to close  ·  ← → to move')}
        </div>
      </div>
    )}
    </>
  );
};

/** Toolbar trigger button that opens the Cull & Order modal. */
export const CullOrderButton: FC<{
  pictures: CullPic[];
  onApply: (next: CullPic[]) => void;
  disabled?: boolean;
}> = ({ pictures, onApply, disabled }) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const count = pictures?.length || 0;
  if (count < 2) return null;
  return (
    <>
      <div
        data-tooltip-id="tooltip"
        data-tooltip-content={t('cull_and_order', 'Cull & Order')}
        onClick={() => !disabled && setOpen(true)}
        className={clsx(
          'select-none cursor-pointer rounded-[6px] mobile:rounded-[8px] h-[30px] mobile:h-[40px] px-[8px] bg-newColColor mobile:bg-newSettings flex gap-[6px] justify-center items-center text-[12px] font-[600]',
          disabled && 'opacity-40 pointer-events-none'
        )}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <path d="M14 17h7M17.5 14v6" />
        </svg>
        <span className="mobile:hidden">{t('cull_and_order', 'Cull & Order')}</span>
      </div>
      {open && (
        <CullOrderModal
          pictures={pictures || []}
          onApply={onApply}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
};
