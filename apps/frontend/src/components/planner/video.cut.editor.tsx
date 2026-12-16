'use client';

import React, { FC, useRef, useState } from 'react';
import { Segment } from './planner.types';
import { IconPlus, IconScissors, IconTrash } from './planner.icons';

function uid() {
  return 's_' + Math.random().toString(36).slice(2, 9);
}

const MIN_LEN = 200; // ms, the shortest a keeper segment may be

function sortSegs(segs: Segment[]) {
  return [...segs].sort((a, b) => a.inMs - b.inMs);
}

// A timeline for cutting ONE clip into several keeper segments. Each block is a
// kept piece; drag its edges to trim, drag its body to move, click empty space
// to add. Pure editor — it only emits the new segment list.
export const VideoCutEditor: FC<{
  durationMs: number;
  segments: Segment[];
  onChange: (segments: Segment[]) => void;
}> = ({ durationMs, segments, onChange }) => {
  const barRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(
    segments[0]?.id ?? null
  );
  const drag = useRef<{
    id: string;
    mode: 'move' | 'in' | 'out';
    startX: number;
    inMs: number;
    outMs: number;
  } | null>(null);

  const pct = (ms: number) => `${(ms / durationMs) * 100}%`;
  const total = segments.reduce((a, s) => a + Math.max(0, s.outMs - s.inMs), 0);

  const msFromClientX = (clientX: number) => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    return (x / rect.width) * durationMs;
  };

  const onPointerDown = (
    e: React.PointerEvent,
    seg: Segment,
    mode: 'move' | 'in' | 'out'
  ) => {
    e.stopPropagation();
    setSelected(seg.id);
    drag.current = {
      id: seg.id,
      mode,
      startX: e.clientX,
      inMs: seg.inMs,
      outMs: seg.outMs,
    };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect) return;
    const deltaMs = ((e.clientX - d.startX) / rect.width) * durationMs;
    onChange(
      segments.map((s) => {
        if (s.id !== d.id) return s;
        if (d.mode === 'in') {
          return { ...s, inMs: Math.max(0, Math.min(d.inMs + deltaMs, s.outMs - MIN_LEN)) };
        }
        if (d.mode === 'out') {
          return {
            ...s,
            outMs: Math.min(durationMs, Math.max(d.outMs + deltaMs, s.inMs + MIN_LEN)),
          };
        }
        // move: shift both, clamped so the whole block stays in range
        const len = d.outMs - d.inMs;
        let inMs = d.inMs + deltaMs;
        inMs = Math.max(0, Math.min(inMs, durationMs - len));
        return { ...s, inMs, outMs: inMs + len };
      })
    );
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (drag.current) {
      onChange(sortSegs(segments));
      drag.current = null;
    }
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const addAt = (ms: number) => {
    const len = Math.min(2000, durationMs);
    let inMs = Math.max(0, ms - len / 2);
    inMs = Math.min(inMs, durationMs - len);
    const seg = { id: uid(), inMs, outMs: inMs + len };
    onChange(sortSegs([...segments, seg]));
    setSelected(seg.id);
  };

  const remove = (id: string) => {
    onChange(segments.filter((s) => s.id !== id));
    setSelected(null);
  };

  const sel = segments.find((s) => s.id === selected);

  return (
    <div className="flex flex-col gap-[10px]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-[6px] text-[11px] uppercase tracking-wide text-textColor/50">
          <IconScissors size={13} /> Cut · {segments.length} segment
          {segments.length === 1 ? '' : 's'} · {(total / 1000).toFixed(1)}s
        </div>
        <button
          onClick={() => addAt(durationMs / 2)}
          className="flex items-center gap-[4px] text-[11px] text-forth hover:underline"
        >
          <IconPlus size={13} /> Add
        </button>
      </div>

      {/* Timeline */}
      <div
        ref={barRef}
        onPointerDown={(e) => addAt(msFromClientX(e.clientX))}
        className="relative h-[42px] rounded-[8px] bg-newColColor overflow-hidden cursor-copy"
      >
        {segments.map((s) => {
          const isSel = s.id === selected;
          return (
            <div
              key={s.id}
              onPointerDown={(e) => onPointerDown(e, s, 'move')}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              className={`absolute top-0 bottom-0 cursor-grab ${
                isSel ? 'bg-forth/55 ring-1 ring-forth' : 'bg-forth/30'
              }`}
              style={{ left: pct(s.inMs), width: pct(s.outMs - s.inMs) }}
            >
              <div
                onPointerDown={(e) => onPointerDown(e, s, 'in')}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                className="absolute left-0 top-0 bottom-0 w-[8px] bg-forth cursor-ew-resize"
              />
              <div
                onPointerDown={(e) => onPointerDown(e, s, 'out')}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                className="absolute right-0 top-0 bottom-0 w-[8px] bg-forth cursor-ew-resize"
              />
            </div>
          );
        })}
      </div>
      <div className="text-[10px] text-textColor/40 -mt-[4px]">
        Click the bar to add a segment · drag edges to trim · drag a block to move
      </div>

      {/* Selected segment fine-tune */}
      {sel && (
        <div className="flex flex-col gap-[8px] p-[10px] rounded-[8px] bg-newColColor">
          <div className="flex items-center justify-between text-[11px] text-textColor/60">
            <span>In {(sel.inMs / 1000).toFixed(2)}s</span>
            <span>{((sel.outMs - sel.inMs) / 1000).toFixed(2)}s</span>
            <span>Out {(sel.outMs / 1000).toFixed(2)}s</span>
          </div>
          <input
            type="range"
            min={0}
            max={durationMs}
            step={50}
            value={sel.inMs}
            onChange={(e) =>
              onChange(
                segments.map((s) =>
                  s.id === sel.id
                    ? { ...s, inMs: Math.min(Number(e.target.value), s.outMs - MIN_LEN) }
                    : s
                )
              )
            }
            className="w-full accent-forth"
          />
          <input
            type="range"
            min={0}
            max={durationMs}
            step={50}
            value={sel.outMs}
            onChange={(e) =>
              onChange(
                segments.map((s) =>
                  s.id === sel.id
                    ? { ...s, outMs: Math.max(Number(e.target.value), s.inMs + MIN_LEN) }
                    : s
                )
              )
            }
            className="w-full accent-forth"
          />
          <button
            onClick={() => remove(sel.id)}
            className="flex items-center justify-center gap-[6px] py-[6px] rounded-[6px] text-[12px] text-red-400 hover:bg-red-500/10"
          >
            <IconTrash size={13} /> Delete segment
          </button>
        </div>
      )}
    </div>
  );
};
