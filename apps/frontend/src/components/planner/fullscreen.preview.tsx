'use client';

import React, {
  createContext,
  FC,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePlanner } from './planner.store';
import { Frame } from './planner.types';
import { FrameMedia } from './frame.media';
import { isTyping, previewAction } from './preview.keys';
import { IconPlay, IconX } from './planner.icons';

// What the space bar would open. Album photos bring their own list; without one
// the preview walks through the frames of the current plan.
interface PreviewTarget {
  id: string;
  album?: Frame[];
}

interface PreviewContextValue {
  pointAt: (target: PreviewTarget | null) => void;
  open: () => void;
}

const PreviewContext = createContext<PreviewContextValue | null>(null);

export function usePreview(): PreviewContextValue {
  const ctx = useContext(PreviewContext);
  if (!ctx) {
    throw new Error('usePreview must be used inside PreviewProvider');
  }
  return ctx;
}

// Full-screen, view-only preview for the Planner, driven by the space bar.
export const PreviewProvider: FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { state, selectFrame } = usePlanner();
  const { selectedFrameId } = state;
  const planFrames = state.plan.data.frames;

  const pointed = useRef<PreviewTarget | null>(null);
  const [target, setTarget] = useState<PreviewTarget | null>(null);
  const [playing, setPlaying] = useState(true);

  const frames = target?.album ?? planFrames;
  const index = target ? frames.findIndex((f) => f.id === target.id) : -1;
  const frame = index >= 0 ? frames[index] : null;

  const show = useCallback(
    (next: PreviewTarget) => {
      setTarget(next);
      setPlaying(true);
      if (!next.album) {
        selectFrame(next.id);
      }
    },
    [selectFrame]
  );

  const open = useCallback(() => {
    const p = pointed.current;
    const stillThere = p && (p.album ?? planFrames).some((f) => f.id === p.id);
    const id = stillThere ? p.id : selectedFrameId ?? planFrames[0]?.id;
    if (id) {
      show({ id, album: stillThere ? p.album : undefined });
    }
  }, [planFrames, selectedFrameId, show]);

  const close = useCallback(() => setTarget(null), []);
  const togglePlay = useCallback(() => setPlaying((p) => !p), []);

  const step = useCallback(
    (dir: number) => {
      const next = frames[index + dir];
      if (next) {
        show({ id: next.id, album: target?.album });
      }
    },
    [frames, index, show, target]
  );

  const isVideo = frame?.assetType === 'VIDEO';

  useEffect(() => {
    const actionFor = (e: KeyboardEvent) =>
      isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey
        ? null
        : previewAction(e.code, !!frame, isVideo);

    const onKeyDown = (e: KeyboardEvent) => {
      const action = actionFor(e);
      if (!action) return;
      e.preventDefault();
      // Holding the space bar must not flicker the preview open and closed.
      if (e.repeat && e.code === 'Space') return;
      if (action === 'open') open();
      else if (action === 'close') close();
      else if (action === 'togglePlay') togglePlay();
      else step(action === 'prev' ? -1 : 1);
    };
    // A focused button is pressed when the space bar is released.
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTyping(e.target)) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [frame, isVideo, open, close, togglePlay, step]);

  const pointAt = useCallback((next: PreviewTarget | null) => {
    pointed.current = next;
  }, []);
  const value = useMemo<PreviewContextValue>(
    () => ({ pointAt, open }),
    [pointAt, open]
  );

  return (
    <PreviewContext.Provider value={value}>
      {children}
      {frame && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full screen preview"
          className="fixed inset-0 z-[700] flex items-center justify-center bg-black/95 select-none"
          onClick={isVideo ? togglePlay : close}
        >
          <div className="w-[96vw] h-[92vh]">
            <FrameMedia
              key={frame.id}
              frame={{ ...frame, fit: 'contain', background: 'transparent' }}
              playing={playing}
              sound
            />
          </div>
          {isVideo && !playing && (
            <div className="absolute w-[72px] h-[72px] rounded-full bg-black/60 text-white flex items-center justify-center pointer-events-none">
              <IconPlay size={30} />
            </div>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              close();
            }}
            className="absolute top-[18px] right-[18px] text-white/70 hover:text-white"
            title="Close (Esc)"
          >
            <IconX size={24} />
          </button>
          <div className="absolute bottom-[10px] inset-x-0 text-center text-white/70 text-[12px] pointer-events-none">
            {index + 1} / {frames.length}
            {isVideo
              ? '  ·  space to start or stop  ·  esc to close'
              : '  ·  space or esc to close'}
            {'  ·  arrow keys to move'}
          </div>
        </div>
      )}
    </PreviewContext.Provider>
  );
};
