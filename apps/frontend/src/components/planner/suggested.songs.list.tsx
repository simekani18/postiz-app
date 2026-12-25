'use client';

import React, { FC, useEffect, useMemo, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { usePlanner } from './planner.store';
import {
  listenUrl,
  NO_SUGGESTIONS,
  songsForPlan,
  SuggestedSong,
  SuggestedSongs,
  toPlanSong,
} from './suggested.songs';
import { IconExternal } from './planner.icons';

const SongRow: FC<{
  song: SuggestedSong;
  chosen: boolean;
  onUse: () => void;
}> = ({ song, chosen, onUse }) => (
  <div
    className={`flex items-center gap-[10px] p-[8px] rounded-[8px] ${
      chosen ? 'bg-forth/15' : 'hover:bg-newColColor'
    }`}
  >
    <div className="min-w-0 flex-1">
      <div className="text-[13px] truncate">{song.title}</div>
      <div className="text-[11px] text-textColor/55 truncate">
        {song.artist}
      </div>
      <div className="text-[11px] text-textColor/40">{song.goodFor}</div>
    </div>
    <a
      href={listenUrl(song)}
      target="_blank"
      rel="noreferrer"
      className="text-textColor/50 hover:text-textColor"
      title="Listen on YouTube"
    >
      <IconExternal size={14} />
    </a>
    <button
      onClick={onUse}
      className={`text-[12px] px-[10px] py-[5px] rounded-[6px] shrink-0 ${
        chosen ? 'bg-forth text-white' : 'bg-newColColor hover:bg-forth/40'
      }`}
    >
      {chosen ? 'Chosen' : 'Use'}
    </button>
  </div>
);

// Hand-picked songs: the ones for this plan first, then the rest. Picking one
// notes it on the plan; the music itself is added in the Instagram app.
export const SuggestedSongsList: FC = () => {
  const fetch = useFetch();
  const { state, setSong } = usePlanner();
  const { plan } = state;
  const [suggested, setSuggested] = useState<SuggestedSongs>(NO_SUGGESTIONS);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/planner/songs/suggested');
        if (res.ok) {
          setSuggested(await res.json());
        }
      } catch {
        /* the list is a bonus; the search below still works */
      }
    })();
  }, [fetch]);

  const { picks, others } = useMemo(
    () => songsForPlan(suggested, plan.name),
    [suggested, plan.name]
  );

  if (!suggested.songs.length) {
    return null;
  }

  const row = (song: SuggestedSong) => {
    const next = toPlanSong(song);
    return (
      <SongRow
        key={song.id}
        song={song}
        chosen={plan.data.song?.audioId === next.audioId}
        onUse={() => setSong(next)}
      />
    );
  };

  return (
    <div className="flex flex-col gap-[4px]">
      {!!picks.length && (
        <>
          <div className="text-[11px] text-textColor/50">
            Suggested for this set
          </div>
          {picks.map(row)}
        </>
      )}
      {!!others.length && (
        <>
          <div className="text-[11px] text-textColor/50 pt-[4px]">
            {picks.length ? 'Other suggestions' : 'Suggested songs'}
          </div>
          {others.map(row)}
        </>
      )}
      <div className="text-[11px] text-textColor/40">
        Add these in the Instagram app when you post.
      </div>
    </div>
  );
};
