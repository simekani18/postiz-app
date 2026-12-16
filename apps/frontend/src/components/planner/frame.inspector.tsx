'use client';

import React, { FC } from 'react';
import { usePlanner } from './planner.store';
import { FONTS } from './planner.fonts';
import { Align } from './planner.types';
import { IconPlus, IconScissors, IconTrash, IconType } from './planner.icons';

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
  const effectiveMs = frame.trim
    ? frame.trim.outMs - frame.trim.inMs
    : frame.durationMs;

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
        <Row label={`Trim · ${(effectiveMs / 1000).toFixed(1)}s`}>
          <div className="flex flex-col gap-[8px]">
            <div className="flex items-center gap-[8px] text-[11px] text-textColor/60">
              <IconScissors size={14} />
              <span>In {((frame.trim?.inMs ?? 0) / 1000).toFixed(1)}s</span>
              <span className="ml-auto">
                Out {((frame.trim?.outMs ?? frame.durationMs) / 1000).toFixed(1)}s
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={frame.durationMs}
              step={100}
              value={frame.trim?.inMs ?? 0}
              onChange={(e) => {
                const inMs = Math.min(
                  Number(e.target.value),
                  (frame.trim?.outMs ?? frame.durationMs) - 200
                );
                updateFrame(frame.id, {
                  trim: {
                    inMs,
                    outMs: frame.trim?.outMs ?? frame.durationMs,
                  },
                });
              }}
              className="w-full accent-forth"
            />
            <input
              type="range"
              min={0}
              max={frame.durationMs}
              step={100}
              value={frame.trim?.outMs ?? frame.durationMs}
              onChange={(e) => {
                const outMs = Math.max(
                  Number(e.target.value),
                  (frame.trim?.inMs ?? 0) + 200
                );
                updateFrame(frame.id, {
                  trim: { inMs: frame.trim?.inMs ?? 0, outMs },
                });
              }}
              className="w-full accent-forth"
            />
          </div>
        </Row>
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
