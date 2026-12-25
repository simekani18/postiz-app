import { Injectable, Logger } from '@nestjs/common';
import { promises as fsp } from 'fs';

export interface SuggestedSong {
  id: string;
  title: string;
  artist: string;
  goodFor: string;
}

export interface SuggestedSongs {
  songs: SuggestedSong[];
  // Song ids for one set, best first. `match` is a piece of the plan's name.
  sets: { match: string; picks: string[] }[];
}

const isText = (value: unknown): value is string => typeof value === 'string';

// Single responsibility: read the hand-kept song suggestions from a file on
// the host. A missing or broken file means no suggestions, never an error.
@Injectable()
export class SuggestedSongsService {
  private readonly logger = new Logger(SuggestedSongsService.name);

  private get file() {
    return process.env.PLANNER_SONGS_FILE || '/config/suggested-songs.json';
  }

  async list(): Promise<SuggestedSongs> {
    try {
      const raw = JSON.parse(await fsp.readFile(this.file, 'utf8'));
      const songs = (raw?.songs ?? []).filter(
        (s: any) =>
          isText(s?.id) &&
          isText(s?.title) &&
          isText(s?.artist) &&
          isText(s?.goodFor)
      );
      const sets = (raw?.sets ?? []).filter(
        (s: any) => isText(s?.match) && s.match && Array.isArray(s?.picks)
      );
      return { songs, sets };
    } catch (err: any) {
      if (err?.code !== 'ENOENT') {
        this.logger.warn(`Suggested songs not readable: ${err?.message}`);
      }
      return { songs: [], sets: [] };
    }
  }
}
