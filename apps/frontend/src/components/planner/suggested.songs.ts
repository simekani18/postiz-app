import { Song } from './planner.types';

export interface SuggestedSong {
  id: string;
  title: string;
  artist: string;
  goodFor: string;
}

// Picks for one set, best first. `match` is a piece of the plan's name.
export interface SongPicks {
  match: string;
  picks: string[];
}

export interface SuggestedSongs {
  songs: SuggestedSong[];
  sets: SongPicks[];
}

export const NO_SUGGESTIONS: SuggestedSongs = { songs: [], sets: [] };

// Splits the suggestions into the picks for this plan and all the others.
export function songsForPlan(
  { songs, sets }: SuggestedSongs,
  planName: string
): { picks: SuggestedSong[]; others: SuggestedSong[] } {
  const name = planName.toLowerCase();
  const set = sets.find((s) => name.includes(s.match.toLowerCase()));
  const picks = (set?.picks ?? [])
    .map((id) => songs.find((song) => song.id === id))
    .filter((song): song is SuggestedSong => !!song);
  return { picks, others: songs.filter((song) => !picks.includes(song)) };
}

export function toPlanSong(song: SuggestedSong): Song {
  return {
    audioId: `bank:${song.id}`,
    title: song.title,
    artist: song.artist,
    source: 'bank',
  };
}

export function listenUrl(song: SuggestedSong): string {
  const query = encodeURIComponent(`${song.artist} ${song.title}`);
  return `https://www.youtube.com/results?search_query=${query}`;
}
