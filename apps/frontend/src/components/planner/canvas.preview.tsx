'use client';

import React, { FC, useCallback, useEffect, useRef, useState } from 'react';
import { usePlanner } from './planner.store';
import { ASPECT, effectiveDurationMs, Overlay } from './planner.types';
import { fontStack } from './planner.fonts';
import { FrameMedia } from './frame.media';
import { usePreview } from './fullscreen.preview';
import {
  IconChevronLeft,
  IconChevronRight,
  IconExpand,
  IconPause,
  IconPlay,
} from './planner.icons';

const CANVAS_H = 600;

// Renders a single overlay. In edit mode it becomes a textarea so the text can
// be typed directly on the image; otherwise it is draggable and selectable.
const OverlayView: FC<{
  overlay: Overlay;
  canvasH: number;
  selected: boolean;
  editing: boolean;
  onSelect: () => void;
  onStartEdit: () => void;
  onCommitText: (text: string) => void;
  onDragTo: (xPct: number, yPct: number) => void;
  canvasRef: React.RefObject<HTMLDivElement>;
}> = ({
  overlay,
  canvasH,
  selected,
  editing,
  onSelect,
  onStartEdit,
  onCommitText,
  onDragTo,
  canvasRef,
}) => {
  const [draft, setDraft] = useState(overlay.text);
  useEffect(() => setDraft(overlay.text), [overlay.text, editing]);

  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    if (editing) return;
    e.stopPropagation();
    onSelect();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const curX = (overlay.xPct / 100) * rect.width;
    const curY = (overlay.yPct / 100) * rect.height;
    drag.current = {
      dx: e.clientX - (rect.left + curX),
      dy: e.clientY - (rect.top + curY),
    };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left - drag.current.dx;
    const y = e.clientY - rect.top - drag.current.dy;
    onDragTo(
      Math.max(0, Math.min(100, (x / rect.width) * 100)),
      Math.max(0, Math.min(100, (y / rect.height) * 100))
    );
  };

  const onPointerUp = (e: React.PointerEvent) => {
    drag.current = null;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const style: React.CSSProperties = {
    left: `${overlay.xPct}%`,
    top: `${overlay.yPct}%`,
    width: `${overlay.widthPct ?? 80}%`,
    fontFamily: fontStack(overlay.fontKey),
    fontSize: `${(overlay.sizePct / 100) * canvasH}px`,
    color: overlay.color,
    textAlign: overlay.align ?? 'left',
    fontWeight: overlay.weight ?? 'bold',
    fontStyle: overlay.italic ? 'italic' : 'normal',
    lineHeight: 1.15,
    background: overlay.background || 'transparent',
    padding: overlay.background ? '0.1em 0.3em' : 0,
    borderRadius: overlay.background ? '0.15em' : 0,
    textShadow: overlay.background ? 'none' : '0 1px 4px rgba(0,0,0,0.45)',
  };

  if (editing) {
    return (
      <textarea
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => onCommitText(draft)}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute resize-none outline-none bg-transparent border border-dashed border-white/70"
        style={style}
      />
    );
  }

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onStartEdit();
      }}
      className={`absolute cursor-move whitespace-pre-wrap select-none ${
        selected ? 'ring-1 ring-white/80' : ''
      }`}
      style={style}
    >
      {overlay.text || ' '}
    </div>
  );
};

export const CanvasPreview: FC = () => {
  const { state, selectFrame, selectOverlay, updateOverlay } = usePlanner();
  const { open: openPreview } = usePreview();
  const { plan, selectedFrameId, selectedOverlayId } = state;
  const frames = plan.data.frames;
  const canvasRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [editingOverlay, setEditingOverlay] = useState<string | undefined>();

  const index = Math.max(
    0,
    frames.findIndex((f) => f.id === selectedFrameId)
  );
  const frame = frames[index];

  const go = useCallback(
    (dir: number) => {
      if (!frames.length) return;
      const next = (index + dir + frames.length) % frames.length;
      selectFrame(frames[next].id);
    },
    [frames, index, selectFrame]
  );

  // Auto-advance while playing: each frame holds for its duration (video frames
  // use their trimmed length). A single timer keyed on the current frame.
  useEffect(() => {
    if (!playing || !frame) return;
    const dur = Math.max(500, effectiveDurationMs(frame));
    const t = setTimeout(() => {
      if (index === frames.length - 1) {
        setPlaying(false);
      } else {
        go(1);
      }
    }, dur);
    return () => clearTimeout(t);
  }, [playing, frame, index, frames.length, go]);

  const aspect = ASPECT[plan.format];
  const width = Math.round(CANVAS_H * aspect);

  if (!frame) {
    return (
      <div className="flex flex-col items-center justify-center text-textColor/50 text-[13px] gap-[6px] h-full">
        <div>No frames yet.</div>
        <div>Add photos or videos from an album to start planning.</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-[12px]">
      <div
        ref={canvasRef}
        onPointerDown={() => {
          selectOverlay(undefined);
          setEditingOverlay(undefined);
        }}
        className="relative overflow-hidden rounded-[10px] shadow-lg"
        style={{ width, height: CANVAS_H, background: frame.background }}
      >
        <FrameMedia frame={frame} playing={playing} />

        {/* Story progress bars */}
        {plan.kind === 'story' && frames.length > 0 && (
          <div className="absolute top-[8px] left-[8px] right-[8px] flex gap-[4px]">
            {frames.map((f, i) => (
              <div
                key={f.id}
                className="h-[3px] flex-1 rounded-full bg-white/35 overflow-hidden"
              >
                <div
                  className="h-full bg-white"
                  style={{
                    width: i < index ? '100%' : i === index ? '100%' : '0%',
                  }}
                />
              </div>
            ))}
          </div>
        )}

        {frame.overlays.map((o) => (
          <OverlayView
            key={o.id}
            overlay={o}
            canvasH={CANVAS_H}
            selected={o.id === selectedOverlayId}
            editing={o.id === editingOverlay}
            canvasRef={canvasRef}
            onSelect={() => selectOverlay(o.id)}
            onStartEdit={() => {
              selectOverlay(o.id);
              setEditingOverlay(o.id);
            }}
            onCommitText={(text) => {
              updateOverlay(frame.id, o.id, { text });
              setEditingOverlay(undefined);
            }}
            onDragTo={(xPct, yPct) =>
              updateOverlay(frame.id, o.id, { xPct, yPct })
            }
          />
        ))}
      </div>

      {/* Transport */}
      <div className="flex items-center gap-[14px] text-textColor">
        <button onClick={() => go(-1)} className="opacity-80 hover:opacity-100">
          <IconChevronLeft size={20} />
        </button>
        <button
          onClick={() => setPlaying((p) => !p)}
          className="w-[38px] h-[38px] rounded-full bg-forth text-white flex items-center justify-center"
        >
          {playing ? <IconPause size={18} /> : <IconPlay size={18} />}
        </button>
        <button onClick={() => go(1)} className="opacity-80 hover:opacity-100">
          <IconChevronRight size={20} />
        </button>
        <div className="text-[12px] text-textColor/60 w-[64px] text-center">
          {index + 1} / {frames.length}
        </div>
        <button
          onClick={openPreview}
          className="opacity-80 hover:opacity-100"
          title="Full screen (space bar)"
        >
          <IconExpand size={18} />
        </button>
      </div>
    </div>
  );
};
