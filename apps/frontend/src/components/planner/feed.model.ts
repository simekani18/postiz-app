import { Placement, PlanKind, PlanRow } from './planner.types';

// Shapes returned by GET /planner/feed.
export interface CalendarPost {
  id: string;
  state: 'DRAFT' | 'QUEUE';
  kind: 'reel' | 'post';
  count: number;
  cover: string | null;
  coverIsVideo: boolean;
  publishDate: string;
  caption: string;
}

export interface PublishedPost {
  id: string;
  kind: 'reel' | 'post';
  count: number;
  cover: string | null;
  publishedAt: string;
  permalink: string;
  caption: string;
}

export interface AccountFeed {
  channels: { id: string; name: string; handle: string | null }[];
  channelId: string | null;
  upcoming: CalendarPost[];
  published: { posts: PublishedPost[]; hasMore: boolean } | null;
}

export type TileSource = 'draft' | 'scheduled' | 'plan' | 'published';

export interface FeedTile {
  id: string;
  source: TileSource;
  kind: PlanKind;
  count: number;
  title: string;
  at: number; // position in time; the grid runs newest first
  cover: string | null; // image url, or a library asset id for plans
  coverIsVideo: boolean;
  permalink?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const newestFirst = (a: FeedTile, b: FeedTile) =>
  b.at - a.at || a.id.localeCompare(b.id);

function planTile(plan: PlanRow, placement: Placement): FeedTile {
  return {
    id: plan.id,
    source: 'plan',
    kind: plan.kind,
    count: plan.data?.frames?.length ?? 0,
    title: plan.name,
    at: placement.feedOrder ?? 0,
    cover: plan.data?.frames?.[0]?.assetId ?? null,
    coverIsVideo: false,
  };
}

export interface FeedLayout {
  upcoming: FeedTile[]; // calendar posts and placed plans, newest first
  published: FeedTile[];
  tray: FeedTile[]; // plans that are not in the grid
}

export function layoutFeed(
  feed: Pick<AccountFeed, 'channelId' | 'upcoming' | 'published'>,
  plans: PlanRow[],
  moved: Record<string, Placement> = {}
): FeedLayout {
  // Stories never show on a profile grid.
  const planTiles = plans
    .filter((p) => p.kind !== 'story')
    .map((p) => {
      const placement = moved[p.id] ?? p.data ?? {};
      return {
        tile: planTile(p, placement),
        placed:
          placement.inFeed !== false &&
          !!placement.feedOrder &&
          placement.feedChannel === feed.channelId,
      };
    });

  const calendar = feed.upcoming.map(
    (p): FeedTile => ({
      id: p.id,
      source: p.state === 'QUEUE' ? 'scheduled' : 'draft',
      kind: p.kind,
      count: p.count,
      title: p.caption,
      at: Date.parse(p.publishDate),
      cover: p.cover,
      coverIsVideo: p.coverIsVideo,
    })
  );

  return {
    upcoming: [
      ...calendar,
      ...planTiles.filter((p) => p.placed).map((p) => p.tile),
    ].sort(newestFirst),
    published: (feed.published?.posts ?? [])
      .map(
        (p): FeedTile => ({
          id: p.id,
          source: 'published',
          kind: p.kind,
          count: p.count,
          title: p.caption,
          at: Date.parse(p.publishedAt),
          cover: p.cover,
          coverIsVideo: false,
          permalink: p.permalink,
        })
      )
      .sort(newestFirst),
    tray: planTiles.filter((p) => !p.placed).map((p) => p.tile),
  };
}

export type DropAction = 'swap' | 'place' | null;

// Two drafts trade dates. A plan takes the spot it is dropped on. Scheduled and
// published posts never move.
export function dropAction(dragged: FeedTile, target: FeedTile): DropAction {
  if (dragged.id === target.id || target.source === 'published') {
    return null;
  }
  if (dragged.source === 'plan') {
    return 'place';
  }
  return dragged.source === 'draft' && target.source === 'draft'
    ? 'swap'
    : null;
}

export const canDrag = (tile: FeedTile) =>
  tile.source === 'plan' || tile.source === 'draft';

// The moment that puts a plan where `targetId` is now, pushing that tile on by
// one. Without a target the plan goes to the top of the grid.
export function placeAt(
  upcoming: FeedTile[],
  planId: string,
  targetId?: string,
  now: number = Date.now()
): number {
  const before = upcoming.findIndex((t) => t.id === planId);
  const aimed = upcoming.findIndex((t) => t.id === targetId);
  const others = upcoming.filter((t) => t.id !== planId);
  if (!others.length) {
    return now;
  }
  // Moving a plan down the grid: it lands after the tile it was dropped on.
  const after = before >= 0 && before < aimed ? 1 : 0;
  const index =
    aimed < 0 ? 0 : others.findIndex((t) => t.id === targetId) + after;
  const newer = others[index - 1];
  const older = others[index];
  if (!newer) {
    return older.at + DAY_MS;
  }
  return older ? (newer.at + older.at) / 2 : newer.at - 1000;
}

export function swapDates(
  posts: CalendarPost[],
  a: string,
  b: string
): CalendarPost[] {
  const date = (id: string) => posts.find((p) => p.id === id)?.publishDate;
  const [dateA, dateB] = [date(a), date(b)];
  if (!dateA || !dateB) {
    return posts;
  }
  return posts.map((p) =>
    p.id === a
      ? { ...p, publishDate: dateB }
      : p.id === b
      ? { ...p, publishDate: dateA }
      : p
  );
}
