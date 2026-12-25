'use client';

import React, { FC, useCallback, useEffect, useRef, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { usePlanner } from './planner.store';
import { Track } from './planner.types';
import { SOUND_BANK } from './sound.bank';
import { SuggestedSongsList } from './suggested.songs.list';
import {
  IconExternal,
  IconMusic,
  IconPause,
  IconPlay,
  IconSearch,
  IconTrash,
} from './planner.icons';

function fmt(ms?: number | null) {
  if (!ms) return '';
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const SongPicker: FC = () => {
  const fetch = useFetch();
  const { state, setSong } = usePlanner();
  const song = state.plan.data.song;

  const [q, setQ] = useState('');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const run = useCallback(
    async (query: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/planner/audio${query ? `?q=${encodeURIComponent(query)}` : ''}`
        );
        if (res.status === 403) {
          setError('This workspace is not linked to the music catalogue.');
          setTracks([]);
          return;
        }
        setTracks(res.ok ? await res.json() : []);
      } catch {
        setError('Could not reach the music catalogue.');
      } finally {
        setLoading(false);
      }
    },
    [fetch]
  );

  // Load trending on mount.
  useEffect(() => {
    run('');
  }, [run]);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => run(q), 450);
    return () => clearTimeout(t);
  }, [q, run]);

  const play = (t: Track) => {
    if (!t.previewUrl) return;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (playingId === t.audioId) {
      setPlayingId(null);
      return;
    }
    const a = new Audio(t.previewUrl);
    audioRef.current = a;
    a.play().catch(() => undefined);
    a.onended = () => setPlayingId(null);
    setPlayingId(t.audioId);
  };

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  return (
    <div className="flex flex-col gap-[12px] p-[12px] h-full overflow-auto">
      {song && (
        <div className="flex items-center gap-[10px] p-[10px] rounded-[10px] bg-forth/15 border border-forth/40">
          {song.coverUrl ? (
            <img
              src={song.coverUrl}
              alt=""
              className="w-[40px] h-[40px] rounded-[6px] object-cover"
            />
          ) : (
            <div className="w-[40px] h-[40px] rounded-[6px] bg-forth/30 flex items-center justify-center text-white">
              <IconMusic size={18} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[13px] truncate">{song.title}</div>
            <div className="text-[11px] text-textColor/60 truncate">
              {song.artist || 'Selected for this plan'}
            </div>
          </div>
          <button
            onClick={() => setSong(undefined)}
            className="text-textColor/60 hover:text-textColor"
            title="Remove song"
          >
            <IconTrash size={15} />
          </button>
        </div>
      )}

      <SuggestedSongsList />

      <div className="text-[11px] text-textColor/50">
        Instagram&apos;s licensed library
      </div>
      <div className="flex flex-wrap gap-[6px]">
        {SOUND_BANK.map((c) => (
          <button
            key={c.title}
            onClick={() => setQ(c.query)}
            title={c.hint}
            className="text-[11px] px-[9px] py-[5px] rounded-full bg-newColColor hover:bg-forth/40 transition-colors"
          >
            {c.title}
          </button>
        ))}
      </div>

      <div className="relative">
        <span className="absolute left-[10px] top-1/2 -translate-y-1/2 text-textColor/50">
          <IconSearch size={15} />
        </span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search Instagram music…"
          className="w-full bg-newColColor rounded-[8px] pl-[32px] pr-[10px] py-[9px] text-[13px] outline-none"
        />
      </div>

      {error && <div className="text-[12px] text-textColor/60">{error}</div>}
      {loading && (
        <div className="text-[12px] text-textColor/50">Searching…</div>
      )}
      {!loading && !error && !q && (
        <div className="text-[11px] text-textColor/40 -mt-[4px]">
          Mostly stock music. Type to search it.
        </div>
      )}

      <div className="flex flex-col gap-[4px]">
        {tracks.map((t) => {
          const isSel = song?.audioId === t.audioId;
          return (
            <div
              key={t.audioId}
              className={`flex items-center gap-[10px] p-[8px] rounded-[8px] ${
                isSel ? 'bg-forth/15' : 'hover:bg-newColColor'
              }`}
            >
              <button
                onClick={() => play(t)}
                disabled={!t.previewUrl}
                className="w-[30px] h-[30px] rounded-full bg-newColColor flex items-center justify-center shrink-0 disabled:opacity-30"
                title={
                  t.previewUrl ? 'Preview' : 'No preview — open in Instagram'
                }
              >
                {playingId === t.audioId ? (
                  <IconPause size={14} />
                ) : (
                  <IconPlay size={14} />
                )}
              </button>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] truncate">{t.title}</div>
                <div className="text-[11px] text-textColor/55 truncate">
                  {t.artist || 'Unknown'}
                  {t.durationMs ? ` · ${fmt(t.durationMs)}` : ''}
                  {t.isTrending ? ' · trending' : ''}
                </div>
              </div>
              {t.link && (
                <a
                  href={t.link}
                  target="_blank"
                  rel="noreferrer"
                  className="text-textColor/50 hover:text-textColor"
                  title="Open in Instagram"
                >
                  <IconExternal size={14} />
                </a>
              )}
              <button
                onClick={() =>
                  setSong({
                    audioId: t.audioId,
                    title: t.title,
                    artist: t.artist,
                    durationMs: t.durationMs,
                    previewUrl: t.previewUrl,
                    coverUrl: t.coverUrl,
                    link: t.link,
                    source: 'meta',
                  })
                }
                className={`text-[12px] px-[10px] py-[5px] rounded-[6px] shrink-0 ${
                  isSel
                    ? 'bg-forth text-white'
                    : 'bg-newColColor hover:bg-forth/40'
                }`}
              >
                {isSel ? 'Chosen' : 'Use'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
