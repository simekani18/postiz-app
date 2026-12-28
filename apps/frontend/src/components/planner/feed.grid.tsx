'use client';

import React, { FC, useState } from 'react';
import { PlanRow } from './planner.types';
import { canDrag, dropAction, FeedTile, placeAt } from './feed.model';
import { FeedTileView } from './feed.tile';
import { useAccountFeed } from './use.account.feed';
import { IconPlus, IconX } from './planner.icons';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const FRAME = 'h-[calc(100vh-150px)] min-h-[560px]';
const isoDay = (at: number) => new Date(at).toISOString().slice(0, 10);

const calendarUrl = (at: number) =>
  `/launches?display=week&startDate=${isoDay(at)}&endDate=${isoDay(
    at + WEEK_MS
  )}`;

const TileButton: FC<{
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ label, onClick, children }) => (
  <button
    title={label}
    aria-label={label}
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    className="flex items-center justify-center w-[24px] h-[24px] rounded-[6px] bg-black/65 text-white hover:bg-forth"
  >
    {children}
  </button>
);

// The Instagram profile as it will look: calendar posts and placed plans on
// top, what is on Instagram now below. Nothing here publishes anything.
export const FeedGrid: FC<{
  plans: PlanRow[];
  openPlan: (id: string) => void;
}> = ({ plans, openPlan }) => {
  const { feed, layout, error, busy, chooseChannel, swap, place } =
    useAccountFeed(plans);
  const [dragged, setDragged] = useState<FeedTile | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  if (!feed || !layout) {
    return (
      <div
        className={`${FRAME} flex items-center justify-center text-[13px] text-textColor/50`}
      >
        {error || 'Loading your account…'}
      </div>
    );
  }

  const { upcoming, published, tray } = layout;

  const placePlan = (planId: string, targetId?: string) =>
    place(planId, {
      feedOrder: placeAt(upcoming, planId, targetId),
      feedChannel: feed.channelId ?? undefined,
      inFeed: true,
    });
  const takeOut = (planId: string) => place(planId, { inFeed: false });

  const endDrag = () => {
    setDragged(null);
    setOverId(null);
  };

  const dropOn = (target: FeedTile) => {
    const action = dragged && dropAction(dragged, target);
    if (action === 'swap') {
      swap(dragged.id, target.id);
    } else if (action === 'place') {
      placePlan(dragged.id, target.id);
    }
    endDrag();
  };

  const open = (tile: FeedTile) => {
    if (tile.source === 'plan') {
      openPlan(tile.id);
      return;
    }
    // A new tab, so unsaved plan edits stay where they are.
    window.open(
      tile.permalink ?? calendarUrl(tile.at),
      '_blank',
      'noopener,noreferrer'
    );
  };

  const dragProps = (tile: FeedTile, droppable: boolean) => ({
    draggable: canDrag(tile) && !busy,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', tile.id);
      setDragged(tile);
    },
    onDragEnd: endDrag,
    ...(droppable && {
      onDragOver: (e: React.DragEvent) => {
        const allowed = !!dragged && !!dropAction(dragged, tile);
        if (allowed) {
          e.preventDefault();
        }
        setOverId(allowed ? tile.id : null);
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        dropOn(tile);
      },
    }),
  });

  return (
    <div className={`${FRAME} flex gap-[24px] justify-center`}>
      <div className="w-[480px] shrink-0 overflow-auto">
        <div className="flex items-center justify-between gap-[10px] mb-[10px] px-[2px]">
          {feed.channels.length > 1 ? (
            <select
              value={feed.channelId ?? ''}
              onChange={(e) => chooseChannel(e.target.value)}
              aria-label="Instagram account"
              className="bg-newColColor rounded-[6px] px-[8px] py-[5px] text-[13px]"
            >
              {feed.channels.map((c) => (
                <option key={c.id} value={c.id}>
                  @{c.handle || c.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="text-[13px]">
              {feed.channels[0]
                ? `@${feed.channels[0].handle || feed.channels[0].name}`
                : 'No Instagram account connected'}
            </div>
          )}
          <div className="text-[11px] text-textColor/50 text-right">
            {feed.upcoming.length} in calendar · {published.length}
            {feed.published?.hasMore ? ' latest' : ''} on Instagram
          </div>
        </div>
        {error && (
          <div role="alert" className="text-[12px] text-red-400 mb-[8px]">
            {error}
          </div>
        )}
        {!feed.published && !!feed.channels.length && (
          <div role="alert" className="text-[12px] text-red-400 mb-[8px]">
            Instagram did not answer, so your current posts are missing here.
          </div>
        )}

        <div className="grid grid-cols-3 gap-[2px] p-[3px]">
          {[...upcoming, ...published].map((tile) => (
            <FeedTileView
              key={`${tile.source}:${tile.id}`}
              tile={tile}
              onOpen={() => open(tile)}
              dimmed={dragged?.id === tile.id}
              highlighted={overId === tile.id}
              drag={dragProps(tile, true)}
              action={
                tile.source === 'plan' && (
                  <TileButton
                    label="Take out of the grid"
                    onClick={() => takeOut(tile.id)}
                  >
                    <IconX size={14} />
                  </TileButton>
                )
              }
            />
          ))}
        </div>
      </div>

      <div className="w-[240px] shrink-0 overflow-auto">
        <div className="text-[13px] mb-[4px]">Plans not in the grid</div>
        <div className="text-[11px] text-textColor/50 mb-[10px]">
          Drag one in to see how it looks. Drag a draft onto another draft to
          swap their dates.
        </div>
        <div className="grid grid-cols-2 gap-[2px] p-[3px]">
          {tray.map((tile) => (
            <FeedTileView
              key={tile.id}
              tile={tile}
              onOpen={() => open(tile)}
              dimmed={dragged?.id === tile.id}
              drag={dragProps(tile, false)}
              action={
                <TileButton
                  label="Put at the top of the grid"
                  onClick={() => placePlan(tile.id)}
                >
                  <IconPlus size={14} />
                </TileButton>
              }
            />
          ))}
        </div>
        {!tray.length && (
          <div className="text-[12px] text-textColor/40">
            All your reels and carousels are in the grid.
          </div>
        )}
      </div>
    </div>
  );
};
