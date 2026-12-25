'use client';

import React, { FC } from 'react';
import { ReactSortable } from 'react-sortablejs';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { usePlanner } from './planner.store';
import { Frame } from './planner.types';
import { assetThumb } from './media.url';
import { usePreview } from './fullscreen.preview';
import { IconCopy, IconTrash, IconVideo } from './planner.icons';

// Sortable horizontal strip of frames. Drag to reorder; click to select.
export const FrameStrip: FC = () => {
  const { backendUrl } = useVariables();
  const { state, reorder, selectFrame, removeFrame, duplicateFrame } =
    usePlanner();
  const { pointAt } = usePreview();
  const { plan, selectedFrameId } = state;

  if (!plan.data.frames.length) {
    return null;
  }

  return (
    <ReactSortable<Frame>
      // The library tags the items it is given, so hand it copies.
      list={plan.data.frames.map((f) => ({ ...f }))}
      setList={reorder}
      animation={180}
      className="flex gap-[8px] overflow-x-auto p-[8px] bg-newBgColorInner rounded-[10px]"
    >
      {plan.data.frames.map((f, i) => (
        <div
          key={f.id}
          onClick={() => selectFrame(f.id)}
          onMouseEnter={() => pointAt({ id: f.id })}
          onMouseLeave={() => pointAt(null)}
          className={`group relative shrink-0 w-[68px] h-[120px] rounded-[8px] overflow-hidden cursor-pointer border-2 ${
            f.id === selectedFrameId ? 'border-forth' : 'border-transparent'
          }`}
        >
          <img
            src={assetThumb(backendUrl, f.assetId, 'thumbnail')}
            alt=""
            className="w-full h-full object-cover"
            style={{ objectFit: f.fit }}
          />
          <span className="absolute top-[3px] left-[4px] text-[10px] text-white bg-black/50 rounded px-[4px]">
            {i + 1}
          </span>
          {f.assetType === 'VIDEO' && (
            <span className="absolute top-[3px] right-[4px] text-white drop-shadow">
              <IconVideo size={12} />
            </span>
          )}
          <div className="absolute bottom-0 inset-x-0 flex justify-between items-center p-[3px] bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={(e) => {
                e.stopPropagation();
                duplicateFrame(f.id);
              }}
              className="text-white/90 hover:text-white"
              title="Duplicate"
            >
              <IconCopy size={13} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                removeFrame(f.id);
              }}
              className="text-white/90 hover:text-white"
              title="Remove from plan"
            >
              <IconTrash size={13} />
            </button>
          </div>
        </div>
      ))}
    </ReactSortable>
  );
};
