import { ImmichAlbum, PlanKind } from './planner.types';

// Albums named "Story: ...", "Reel: ..." or "Post: ..." are sets the user has
// curated in Immich. The name alone says what the set is for.
const SET_NAME =
  /^\s*(story|stories|reels?|posts?|carousels?)\s*:\s*(.+?)\s*$/i;

export interface NamedSet {
  kind: PlanKind;
  title: string;
}

export function parseSetName(name: string): NamedSet | null {
  const match = SET_NAME.exec(name);
  if (!match) {
    return null;
  }
  const word = match[1].toLowerCase();
  const kind: PlanKind = word.startsWith('stor')
    ? 'story'
    : word.startsWith('reel')
    ? 'reel'
    : 'post';
  return { kind, title: match[2] };
}

export interface AlbumSection {
  label: string;
  albums: ImmichAlbum[];
}

// Curated sets first, by kind and then by name so each trip stays together.
// Everything else keeps the order it arrived in.
export function sectionAlbums(albums: ImmichAlbum[]): AlbumSection[] {
  const sets = albums
    .map((album) => ({ album, set: parseSetName(album.name) }))
    .filter((x): x is { album: ImmichAlbum; set: NamedSet } => !!x.set)
    .sort((a, b) => a.set.title.localeCompare(b.set.title));
  const ofKind = (kind: PlanKind) =>
    sets.filter((x) => x.set.kind === kind).map((x) => x.album);

  return [
    { label: 'Stories', albums: ofKind('story') },
    { label: 'Reels', albums: ofKind('reel') },
    { label: 'Posts', albums: ofKind('post') },
    {
      label: sets.length ? 'All albums' : '',
      albums: albums.filter((a) => !parseSetName(a.name)),
    },
  ].filter((section) => section.albums.length);
}
