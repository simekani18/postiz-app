'use client';

import React, { FC, useEffect, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { usePlanner } from './planner.store';
import { FONTS } from './planner.fonts';
import { Align, Frame, getSegments, Segment } from './planner.types';
import { VideoCutEditor } from './video.cut.editor';
import { IconPlus, IconType, IconTrash, IconVideo } from './planner.icons';

// Renders the frame's keeper segments to real MP4(s) on the server. Lives here
// so the cut editor and its export sit together.
const RenderPanel: FC<{ frame: Frame }> = ({ frame }) => {
  const fetch = useFetch();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<
    { name: string; path: string }[] | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [looks, setLooks] = useState<{ id: string; label: string }[]>([]);
  const [look, setLook] = useState<string>('');

  // Load the look (3D LUT) catalogue once. Defaults to None so the render is
  // unchanged unless a look is chosen; the user swaps freely between them.
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch('/planner/looks');
        if (!res.ok) {
          return;
        }
        const data = await res.json();
        if (live && Array.isArray(data)) {
          setLooks(data);
        }
      } catch {
        // looks are optional; ignore
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (mode: 'separate' | 'join') => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/planner/render', {
        method: 'POST',
        body: JSON.stringify({
          assetId: frame.assetId,
          mode,
          name: frame.albumName || 'cut',
          look: look || undefined,
          segments: getSegments(frame).map((s) => ({
            id: s.id,
            inMs: Math.round(s.inMs),
            outMs: Math.round(s.outMs),
          })),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.message || 'Render failed');
        return;
      }
      const data = await res.json();
      setResult(data.clips || []);
    } catch {
      setError('Render failed');
    } finally {
      setBusy(false);
    }
  };

  const segs = getSegments(frame);
  const joinable = segs.length > 1;

  return (
    <div className="flex flex-col gap-[8px]">
      {looks.length > 0 && (
        <div className="flex items-center gap-[8px]">
          <span className="text-[11px] uppercase tracking-wide text-textColor/50">
            Look
          </span>
          <select
            value={look}
            onChange={(e) => setLook(e.target.value)}
            disabled={busy}
            className="flex-1 bg-newColColor rounded-[8px] p-[7px] text-[12px] outline-none disabled:opacity-50"
          >
            <option value="">None (raw)</option>
            {looks.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="flex gap-[8px]">
        <button
          disabled={busy}
          onClick={() => run('separate')}
          className="flex-1 flex items-center justify-center gap-[6px] py-[8px] rounded-[8px] bg-forth text-white text-[12px] disabled:opacity-50"
        >
          <IconVideo size={14} /> Render {segs.length > 1 ? `${segs.length} clips` : 'clip'}
        </button>
        {joinable && (
          <button
            disabled={busy}
            onClick={() => run('join')}
            className="flex-1 py-[8px] rounded-[8px] bg-newColColor text-[12px] disabled:opacity-50"
          >
            Render joined
          </button>
        )}
      </div>
      {busy && (
        <div className="text-[11px] text-textColor/60">
          Cutting on the server…
        </div>
      )}
      {error && <div className="text-[11px] text-red-400">{error}</div>}
      {result && (
        <div className="flex flex-col gap-[4px] p-[8px] rounded-[8px] bg-newColColor">
          <div className="text-[11px] text-textColor/70">
            Rendered to your Media library:
          </div>
          {result.map((c, i) => (
            <a
              key={i}
              href={c.path}
              target="_blank"
              rel="noreferrer"
              className="text-[12px] text-forth hover:underline truncate"
            >
              {c.name}
            </a>
          ))}
        </div>
      )}
    </div>
  );
};

const Row: FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="flex flex-col gap-[6px]">
    <div className="text-[11px] uppercase tracking-wide text-textColor/50">
      {label}
    </div>
    {children}
  </div>
);

const seg =
  'flex-1 py-[6px] text-[12px] rounded-[6px] transition-colors text-center';

export const FrameInspector: FC = () => {
  const {
    state,
    updateFrame,
    addOverlay,
    updateOverlay,
    removeOverlay,
    selectOverlay,
  } = usePlanner();
  const { plan, selectedFrameId, selectedOverlayId } = state;
  const frame = plan.data.frames.find((f) => f.id === selectedFrameId);

  if (!frame) {
    return (
      <div className="p-[16px] text-[13px] text-textColor/60">
        Select a frame to edit its crop, background, timing and text.
      </div>
    );
  }

  const overlay = frame.overlays.find((o) => o.id === selectedOverlayId);
  const isVideo = frame.assetType === 'VIDEO';

  return (
    <div className="flex flex-col gap-[18px] p-[14px] overflow-auto">
      <Row label="Fit">
        <div className="flex gap-[6px] bg-newColColor rounded-[8px] p-[3px]">
          {(['cover', 'contain'] as const).map((v) => (
            <button
              key={v}
              onClick={() => updateFrame(frame.id, { fit: v })}
              className={`${seg} ${
                frame.fit === v ? 'bg-forth text-white' : 'text-textColor/70'
              }`}
            >
              {v === 'cover' ? 'Fill (crop)' : 'Fit (letterbox)'}
            </button>
          ))}
        </div>
      </Row>

      <Row label="Background">
        <div className="flex items-center gap-[8px]">
          <input
            type="color"
            value={frame.background}
            onChange={(e) =>
              updateFrame(frame.id, { background: e.target.value })
            }
            className="w-[40px] h-[28px] rounded-[6px] bg-transparent border border-newColColor"
          />
          <div className="flex gap-[5px]">
            {['#000000', '#ffffff', '#111827', '#f5f1e8'].map((c) => (
              <button
                key={c}
                onClick={() => updateFrame(frame.id, { background: c })}
                className="w-[22px] h-[22px] rounded-[5px] border border-newColColor"
                style={{ background: c }}
              />
            ))}
          </div>
          <span className="text-[12px] text-textColor/60">
            {frame.background}
          </span>
        </div>
      </Row>

      {isVideo ? (
        <div className="flex flex-col gap-[12px]">
          <VideoCutEditor
            durationMs={frame.durationMs}
            segments={getSegments(frame)}
            onChange={(segments: Segment[]) =>
              updateFrame(frame.id, { segments })
            }
          />
          <RenderPanel frame={frame} />
        </div>
      ) : (
        <Row label={`Hold · ${(frame.durationMs / 1000).toFixed(1)}s`}>
          <input
            type="range"
            min={500}
            max={15000}
            step={250}
            value={frame.durationMs}
            onChange={(e) =>
              updateFrame(frame.id, { durationMs: Number(e.target.value) })
            }
            className="w-full accent-forth"
          />
        </Row>
      )}

      <div className="h-px bg-newColColor" />

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-[6px] text-[12px] text-textColor/70">
          <IconType size={15} /> Text layers
        </div>
        <button
          onClick={() => addOverlay(frame.id)}
          className="flex items-center gap-[4px] text-[12px] text-forth hover:underline"
        >
          <IconPlus size={14} /> Add
        </button>
      </div>

      {overlay ? (
        <div className="flex flex-col gap-[14px]">
          <textarea
            value={overlay.text}
            onChange={(e) =>
              updateOverlay(frame.id, overlay.id, { text: e.target.value })
            }
            rows={2}
            className="w-full bg-newColColor rounded-[8px] p-[8px] text-[13px] outline-none resize-none"
          />

          <Row label="Font">
            <select
              value={overlay.fontKey}
              onChange={(e) =>
                updateOverlay(frame.id, overlay.id, { fontKey: e.target.value })
              }
              className="w-full bg-newColColor rounded-[8px] p-[8px] text-[13px] outline-none"
            >
              {FONTS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </Row>

          <Row label={`Size · ${overlay.sizePct}%`}>
            <input
              type="range"
              min={2}
              max={20}
              step={0.5}
              value={overlay.sizePct}
              onChange={(e) =>
                updateOverlay(frame.id, overlay.id, {
                  sizePct: Number(e.target.value),
                })
              }
              className="w-full accent-forth"
            />
          </Row>

          <div className="flex items-center gap-[12px]">
            <div className="flex items-center gap-[6px]">
              <span className="text-[11px] text-textColor/50">Text</span>
              <input
                type="color"
                value={overlay.color}
                onChange={(e) =>
                  updateOverlay(frame.id, overlay.id, { color: e.target.value })
                }
                className="w-[34px] h-[26px] rounded-[6px] bg-transparent border border-newColColor"
              />
            </div>
            <div className="flex items-center gap-[6px]">
              <span className="text-[11px] text-textColor/50">Pill</span>
              <input
                type="color"
                value={overlay.background || '#000000'}
                onChange={(e) =>
                  updateOverlay(frame.id, overlay.id, {
                    background: e.target.value,
                  })
                }
                className="w-[34px] h-[26px] rounded-[6px] bg-transparent border border-newColColor"
              />
              <button
                onClick={() =>
                  updateOverlay(frame.id, overlay.id, { background: undefined })
                }
                className="text-[11px] text-textColor/60 hover:text-textColor"
              >
                none
              </button>
            </div>
          </div>

          <div className="flex gap-[8px]">
            <div className="flex gap-[4px] bg-newColColor rounded-[8px] p-[3px] flex-1">
              {(['left', 'center', 'right'] as Align[]).map((a) => (
                <button
                  key={a}
                  onClick={() =>
                    updateOverlay(frame.id, overlay.id, { align: a })
                  }
                  className={`${seg} ${
                    (overlay.align ?? 'left') === a
                      ? 'bg-forth text-white'
                      : 'text-textColor/70'
                  }`}
                >
                  {a[0].toUpperCase()}
                </button>
              ))}
            </div>
            <button
              onClick={() =>
                updateOverlay(frame.id, overlay.id, {
                  weight: overlay.weight === 'bold' ? 'normal' : 'bold',
                })
              }
              className={`w-[40px] rounded-[8px] text-[13px] font-bold ${
                overlay.weight === 'bold'
                  ? 'bg-forth text-white'
                  : 'bg-newColColor text-textColor/70'
              }`}
            >
              B
            </button>
            <button
              onClick={() =>
                updateOverlay(frame.id, overlay.id, { italic: !overlay.italic })
              }
              className={`w-[40px] rounded-[8px] text-[13px] italic ${
                overlay.italic
                  ? 'bg-forth text-white'
                  : 'bg-newColColor text-textColor/70'
              }`}
            >
              i
            </button>
          </div>

          <Row label={`Box width · ${overlay.widthPct ?? 80}%`}>
            <input
              type="range"
              min={20}
              max={100}
              step={1}
              value={overlay.widthPct ?? 80}
              onChange={(e) =>
                updateOverlay(frame.id, overlay.id, {
                  widthPct: Number(e.target.value),
                })
              }
              className="w-full accent-forth"
            />
          </Row>

          <button
            onClick={() => removeOverlay(frame.id, overlay.id)}
            className="flex items-center justify-center gap-[6px] py-[8px] rounded-[8px] bg-newColColor text-[12px] text-red-400 hover:bg-red-500/10"
          >
            <IconTrash size={14} /> Delete text layer
          </button>
        </div>
      ) : frame.overlays.length ? (
        <div className="flex flex-col gap-[5px]">
          {frame.overlays.map((o) => (
            <button
              key={o.id}
              onClick={() => selectOverlay(o.id)}
              className="text-left text-[12px] text-textColor/70 p-[6px] rounded-[6px] bg-newColColor truncate hover:bg-forth/30"
            >
              {o.text || '(empty)'}
            </button>
          ))}
          <div className="text-[11px] text-textColor/40">
            Tap a layer on the canvas to edit it.
          </div>
        </div>
      ) : (
        <div className="text-[12px] text-textColor/50">
          No text yet. Add a layer, then drag it on the canvas; double-click to
          type.
        </div>
      )}
    </div>
  );
};
