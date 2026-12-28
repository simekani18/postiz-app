'use client';

import React, { FC, ReactNode } from 'react';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { FeedTile } from './feed.model';
import { assetThumb } from './media.url';
import { IconCopy, IconPlay } from './planner.icons';

const SHADOW = 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]';

const dayLabel = (at: number) =>
  new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function label(tile: FeedTile): string | null {
  switch (tile.source) {
    case 'draft':
      return `${dayLabel(tile.at)} · ${
        tile.at < Date.now() ? 'date passed' : 'draft'
      }`;
    case 'scheduled':
      return `${dayLabel(tile.at)} · scheduled`;
    case 'plan':
      return 'plan';
    default:
      return null;
  }
}

const Cover: FC<{ tile: FeedTile }> = ({ tile }) => {
  const { backendUrl } = useVariables();
  if (!tile.cover) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-newColColor text-[11px] text-textColor/40">
        no cover
      </div>
    );
  }
  if (tile.coverIsVideo) {
    return (
      <video
        src={`${tile.cover}#t=0.1`}
        muted
        playsInline
        preload="metadata"
        className="w-full h-full object-cover"
      />
    );
  }
  return (
    <img
      src={
        tile.source === 'plan'
          ? assetThumb(backendUrl, tile.cover, 'preview')
          : tile.cover
      }
      alt={tile.title}
      loading="lazy"
      draggable={false}
      className="w-full h-full object-cover"
    />
  );
};

// One 3:4 cell of the profile grid.
export const FeedTileView: FC<{
  tile: FeedTile;
  onOpen: () => void;
  dimmed?: boolean;
  highlighted?: boolean;
  drag?: Pick<
    React.HTMLAttributes<HTMLDivElement>,
    'draggable' | 'onDragStart' | 'onDragEnd' | 'onDragOver' | 'onDrop'
  >;
  action?: ReactNode;
}> = ({ tile, onOpen, dimmed, highlighted, drag, action }) => {
  const text = label(tile);
  return (
    <div
      {...drag}
      data-tile={tile.id}
      data-source={tile.source}
      title={tile.title}
      onClick={onOpen}
      className={`group relative aspect-[3/4] overflow-hidden bg-black cursor-pointer ${
        dimmed ? 'opacity-40' : ''
      } ${highlighted ? 'outline outline-[3px] outline-forth z-10' : ''}`}
    >
      <Cover tile={tile} />
      {(tile.kind === 'reel' || tile.count > 1) && (
        <span className={`absolute top-[6px] right-[6px] text-white ${SHADOW}`}>
          {tile.kind === 'reel' ? (
            <IconPlay size={16} />
          ) : (
            <IconCopy size={15} />
          )}
        </span>
      )}
      {text && (
        <span
          className={`absolute bottom-[6px] left-[6px] px-[6px] py-[2px] rounded-[4px] text-[10px] text-white ${
            tile.source === 'scheduled' ? 'bg-forth' : 'bg-black/65'
          }`}
        >
          {text}
        </span>
      )}
      {action && (
        <span className="absolute top-[6px] left-[6px] opacity-0 group-hover:opacity-100 focus-within:opacity-100">
          {action}
        </span>
      )}
    </div>
  );
};
