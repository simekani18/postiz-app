'use client';

import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { makeFrameFromAsset, usePlanner } from './planner.store';
import { ImmichAlbum, ImmichAsset, PlanKind } from './planner.types';
import { parseSetName, sectionAlbums } from './set.naming';
import { usePreview } from './fullscreen.preview';
import { assetThumb } from './media.url';
import {
  IconChevronLeft,
  IconImage,
  IconPlay,
  IconPlus,
  IconVideo,
} from './planner.icons';

const KIND_LABEL: Record<PlanKind, string> = {
  story: 'story',
  reel: 'reel',
  post: 'carousel',
};

// Left/right panel that browses Immich albums (curated sets first) and adds
// chosen assets to the plan as frames. Read-only against Immich.
export const ImmichBrowser: FC = () => {
  const fetch = useFetch();
  const { backendUrl } = useVariables();
  const { addAssets, draftFromAssets } = usePlanner();
  const { pointAt } = usePreview();

  const [albums, setAlbums] = useState<ImmichAlbum[]>([]);
  const [album, setAlbum] = useState<ImmichAlbum | null>(null);
  const [assets, setAssets] = useState<ImmichAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/planner/immich/albums');
        if (res.status === 403) {
          setError('This workspace is not linked to the photo library.');
          return;
        }
        if (!res.ok) {
          setError('Could not reach Immich.');
          return;
        }
        setAlbums(await res.json());
      } catch {
        setError('Could not reach Immich.');
      } finally {
        setLoading(false);
      }
    })();
  }, [fetch]);

  const openAlbum = useCallback(
    async (a: ImmichAlbum) => {
      setAlbum(a);
      setAssets([]);
      setPicked({});
      setLoading(true);
      try {
        const res = await fetch(`/planner/immich/albums/${a.id}/assets`);
        const found: ImmichAsset[] = res.ok ? await res.json() : [];
        // Immich lists newest first; a curated set reads from its beginning.
        setAssets(parseSetName(a.name) ? found.reverse() : found);
      } finally {
        setLoading(false);
      }
    },
    [fetch]
  );

  const sections = useMemo(() => sectionAlbums(albums), [albums]);
  const set = album ? parseSetName(album.name) : null;

  // Album items as frames, so the full-screen preview can step through them.
  const previewFrames = useMemo(
    () => assets.map((a) => ({ ...makeFrameFromAsset(a), id: a.id })),
    [assets]
  );

  // Leaving the album also takes its photos off the space bar.
  useEffect(() => () => pointAt(null), [album, pointAt]);

  const toggle = (id: string) => setPicked((p) => ({ ...p, [id]: !p[id] }));

  const chosenAssets = () => assets.filter((a) => picked[a.id]);

  const addPicked = () => {
    const chosen = chosenAssets();
    if (chosen.length) {
      addAssets(chosen, album?.name);
      setPicked({});
    }
  };

  // Build a brand-new draft straight from the current selection. Reels pre-cut
  // each video to a short beat; carousels hold stills. The draft loads into the
  // canvas and autosaves, so it shows up in the plan list and feed grid.
  const draftFrom = (kind: 'reel' | 'post') => {
    const chosen = chosenAssets();
    if (chosen.length) {
      draftFromAssets(chosen, kind);
      setPicked({});
    }
  };

  // A curated set already is the selection, so it drafts whole unless some of
  // its photos were picked.
  const draftSet = () => {
    const chosen = pickedCount ? chosenAssets() : assets;
    if (set && chosen.length) {
      draftFromAssets(chosen, set.kind, set.title);
      setPicked({});
    }
  };

  const pickedCount = Object.values(picked).filter(Boolean).length;

  if (error) {
    return (
      <div className="p-[16px] text-[13px] text-textColor/70 leading-relaxed">
        {error}
      </div>
    );
  }

  if (!album) {
    return (
      <div className="flex flex-col gap-[8px] p-[12px] overflow-auto">
        {loading && (
          <div className="text-[13px] text-textColor/60">Loading albums…</div>
        )}
        {sections.map((section) => (
          <React.Fragment key={section.label}>
            {section.label && (
              <div className="text-[11px] text-textColor/50 pt-[4px]">
                {section.label}
              </div>
            )}
            {section.albums.map((a) => (
              <button
                key={a.id}
                onClick={() => openAlbum(a)}
                className="flex items-center gap-[10px] p-[8px] rounded-[8px] bg-newColColor hover:bg-forth/40 text-left transition-colors"
              >
                {a.thumbnailAssetId ? (
                  <img
                    src={assetThumb(
                      backendUrl,
                      a.thumbnailAssetId,
                      'thumbnail'
                    )}
                    alt=""
                    className="w-[44px] h-[44px] rounded-[6px] object-cover shrink-0"
                  />
                ) : (
                  <div className="w-[44px] h-[44px] rounded-[6px] bg-forth/40 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-[13px] truncate">{a.name}</div>
                  <div className="text-[11px] text-textColor/50">
                    {a.assetCount} items{a.isSuperset ? ' · superset' : ''}
                  </div>
                </div>
              </button>
            ))}
          </React.Fragment>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-[8px] p-[10px] border-b border-newColColor">
        <button
          onClick={() => setAlbum(null)}
          className="flex items-center gap-[4px] text-[12px] text-textColor/70 hover:text-textColor"
        >
          <IconChevronLeft size={14} /> Albums
        </button>
        <div className="text-[13px] truncate flex-1">{album.name}</div>
      </div>
      <div className="flex-1 overflow-auto p-[8px]">
        {loading ? (
          <div className="text-[13px] text-textColor/60 p-[8px]">Loading…</div>
        ) : (
          <div className="grid grid-cols-3 gap-[6px]">
            {assets.map((a) => (
              <button
                key={a.id}
                onClick={() => toggle(a.id)}
                onMouseEnter={() => pointAt({ id: a.id, album: previewFrames })}
                onFocus={() => pointAt({ id: a.id, album: previewFrames })}
                className={`relative aspect-square rounded-[6px] overflow-hidden border-2 transition-colors ${
                  picked[a.id] ? 'border-forth' : 'border-transparent'
                }`}
              >
                <img
                  src={assetThumb(backendUrl, a.id, 'thumbnail')}
                  alt={a.originalFileName}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                {a.type === 'VIDEO' && (
                  <span className="absolute bottom-[4px] right-[4px] text-white drop-shadow">
                    <IconVideo size={14} />
                  </span>
                )}
                {picked[a.id] && (
                  <span className="absolute inset-0 bg-forth/20" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="p-[10px] border-t border-newColColor flex flex-col gap-[6px]">
        {set ? (
          <button
            disabled={!assets.length}
            onClick={draftSet}
            className="w-full flex items-center justify-center gap-[5px] py-[9px] rounded-[8px] bg-forth text-white text-[12px] disabled:opacity-40"
          >
            <IconPlay size={14} />
            Make this {KIND_LABEL[set.kind]} ({pickedCount || assets.length})
          </button>
        ) : (
          <div className="flex gap-[6px]">
            <button
              disabled={!pickedCount}
              onClick={() => draftFrom('reel')}
              title="Draft a reel from the selected clips/photos"
              className="flex-1 flex items-center justify-center gap-[5px] py-[9px] rounded-[8px] bg-forth text-white text-[12px] disabled:opacity-40"
            >
              <IconPlay size={14} />
              Draft reel
            </button>
            <button
              disabled={!pickedCount}
              onClick={() => draftFrom('post')}
              title="Draft a carousel from the selected photos"
              className="flex-1 flex items-center justify-center gap-[5px] py-[9px] rounded-[8px] bg-forth text-white text-[12px] disabled:opacity-40"
            >
              <IconImage size={14} />
              Draft carousel
            </button>
          </div>
        )}
        <button
          disabled={!pickedCount}
          onClick={addPicked}
          className="w-full flex items-center justify-center gap-[6px] py-[8px] rounded-[8px] bg-newColColor hover:bg-forth/40 text-[12px] disabled:opacity-40"
        >
          <IconPlus size={15} />
          Add {pickedCount || ''} to current plan
        </button>
      </div>
    </div>
  );
};
