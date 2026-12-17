'use client';

import React, { FC, useEffect, useMemo, useState } from 'react';
import { ReactSortable } from 'react-sortablejs';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { isInFeed, PlanData, PlanKind, PlanRow } from './planner.types';
import { assetThumb } from './media.url';
import { IconCopy, IconEye, IconEyeOff, IconPlay } from './planner.icons';

// One tile in the feed grid. Carries the plan's full data so a reorder/toggle
// can be persisted without re-fetching the row.
interface FeedItem {
  id: string;
  name: string;
  kind: PlanKind;
  format: string;
  cover: string | null;
  count: number;
  inFeed: boolean;
  order: number;
  data: PlanData;
}

function toItems(plans: PlanRow[]): FeedItem[] {
  return plans.map((p, i) => ({
    id: p.id,
    name: p.name,
    kind: p.kind,
    format: p.format,
    cover: p.data?.frames?.[0]?.assetId ?? null,
    count: p.data?.frames?.length ?? 0,
    inFeed: isInFeed(p),
    order: p.data?.feedOrder ?? i,
    data: p.data,
  }));
}

// Draggable Instagram-style feed planner. A 3-column grid of every draft's
// cover; drag to arrange the posting sequence, toggle which drafts are in the
// feed. Preview only — nothing is posted. Order + visibility live in plan.data.
export const FeedGrid: FC<{
  plans: PlanRow[];
  openPlan: (id: string) => void;
}> = ({ plans, openPlan }) => {
  const fetch = useFetch();
  const { backendUrl } = useVariables();
  const [items, setItems] = useState<FeedItem[]>(() => toItems(plans));

  // Re-derive when the set of plans (or their saved order/visibility) changes.
  const sig = plans
    .map((p) => `${p.id}:${p.data?.feedOrder ?? ''}:${p.data?.inFeed ?? ''}`)
    .join('|');
  useEffect(() => {
    setItems(toItems(plans));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const persist = (item: FeedItem, patch: Partial<PlanData>) => {
    fetch('/planner/plans', {
      method: 'POST',
      body: JSON.stringify({
        id: item.id,
        name: item.name,
        format: item.format,
        kind: item.kind,
        data: { ...item.data, ...patch },
      }),
    }).catch(() => {
      /* best-effort; the grid is a planning view */
    });
  };

  const inFeed = useMemo(
    () => items.filter((i) => i.inFeed).sort((a, b) => a.order - b.order),
    [items]
  );
  const hidden = useMemo(() => items.filter((i) => !i.inFeed), [items]);

  const handleReorder = (next: FeedItem[]) => {
    // react-sortablejs tags items; strip to our shape and renumber.
    const reordered = next.map((n, idx) => ({ ...n, order: idx }));
    const byId = new Map(reordered.map((n) => [n.id, n]));
    setItems((cur) =>
      cur.map((it) => {
        const upd = byId.get(it.id);
        return upd ? { ...it, order: upd.order } : it;
      })
    );
    reordered.forEach((n) => {
      const prev = items.find((i) => i.id === n.id);
      if (prev && prev.order !== n.order) {
        persist(n, { feedOrder: n.order, inFeed: true });
      }
    });
  };

  const setVisible = (item: FeedItem, visible: boolean) => {
    setItems((cur) =>
      cur.map((it) => (it.id === item.id ? { ...it, inFeed: visible } : it))
    );
    persist(item, { inFeed: visible });
  };

  const Badge: FC<{ item: FeedItem }> = ({ item }) => {
    if (item.kind === 'reel') {
      return (
        <span className="absolute top-[6px] right-[6px] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          <IconPlay size={16} />
        </span>
      );
    }
    if (item.kind === 'post' && item.count > 1) {
      return (
        <span className="absolute top-[6px] right-[6px] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          <IconCopy size={15} />
        </span>
      );
    }
    return null;
  };

  const Cover: FC<{ item: FeedItem }> = ({ item }) =>
    item.cover ? (
      <img
        src={assetThumb(backendUrl, item.cover, 'preview')}
        alt={item.name}
        loading="lazy"
        className="w-full h-full object-cover"
      />
    ) : (
      <div className="w-full h-full flex items-center justify-center bg-newColColor text-[11px] text-textColor/40">
        empty
      </div>
    );

  if (!plans.length) {
    return (
      <div className="h-[calc(100vh-150px)] min-h-[560px] flex items-center justify-center text-[13px] text-textColor/50">
        No drafts yet — create one to see your feed.
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-150px)] min-h-[560px] overflow-auto">
      <div className="mx-auto max-w-[480px]">
        <div className="flex items-baseline justify-between mb-[10px] px-[2px]">
          <div className="text-[13px] text-textColor/70">
            {inFeed.length} in feed
            {hidden.length ? ` · ${hidden.length} hidden` : ''}
          </div>
          <div className="text-[11px] text-textColor/40">
            Drag to arrange · click a tile to open
          </div>
        </div>

        <ReactSortable<FeedItem>
          list={inFeed}
          setList={handleReorder}
          animation={180}
          className="grid grid-cols-3 gap-[2px]"
        >
          {inFeed.map((item) => (
            <div
              key={item.id}
              className="group relative aspect-[3/4] overflow-hidden cursor-pointer bg-black"
              onClick={() => openPlan(item.id)}
            >
              <Cover item={item} />
              <Badge item={item} />
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setVisible(item, false);
                }}
                title="Remove from feed"
                className="absolute top-[6px] left-[6px] text-white/90 opacity-0 group-hover:opacity-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
              >
                <IconEye size={15} />
              </button>
              <div className="absolute bottom-0 inset-x-0 p-[6px] bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="text-[11px] text-white truncate">
                  {item.name}
                </div>
                <div className="text-[10px] text-white/60 capitalize">
                  {item.kind} · {item.count}
                </div>
              </div>
            </div>
          ))}
        </ReactSortable>

        {!!hidden.length && (
          <div className="mt-[16px]">
            <div className="text-[12px] text-textColor/50 mb-[6px] px-[2px]">
              Hidden from feed
            </div>
            <div className="grid grid-cols-3 gap-[2px]">
              {hidden.map((item) => (
                <div
                  key={item.id}
                  className="group relative aspect-[3/4] overflow-hidden cursor-pointer bg-black opacity-45 hover:opacity-80 transition-opacity"
                  onClick={() => openPlan(item.id)}
                >
                  <Cover item={item} />
                  <Badge item={item} />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setVisible(item, true);
                    }}
                    title="Add back to feed"
                    className="absolute top-[6px] left-[6px] text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
                  >
                    <IconEyeOff size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
