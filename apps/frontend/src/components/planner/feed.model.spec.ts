import { describe, expect, it } from 'vitest';
import {
  CalendarPost,
  dropAction,
  FeedTile,
  layoutFeed,
  placeAt,
  swapDates,
} from './feed.model';
import { PlanRow } from './planner.types';

const cal = (id: string, day: string, state: 'DRAFT' | 'QUEUE' = 'DRAFT') =>
  ({
    id,
    state,
    kind: 'post',
    count: 3,
    cover: `/${id}.jpg`,
    coverIsVideo: false,
    publishDate: `${day}T16:00:00.000Z`,
    caption: id,
  } as CalendarPost);
const pub = (id: string, day: string) => ({
  id,
  kind: 'post' as const,
  count: 1,
  cover: null,
  permalink: 'p',
  publishedAt: `${day}T16:00:00.000Z`,
  caption: id,
});
const plan = (id: string, kind: 'story' | 'reel' | 'post', data = {}) =>
  ({
    id,
    name: id,
    kind,
    format: '9:16',
    data: { schemaVersion: 1, frames: [], ...data },
  } as PlanRow);

const feed = {
  channelId: 'me',
  upcoming: [
    cal('jan2', '2027-01-02'),
    cal('dec29', '2026-12-29'),
    cal('dec31', '2026-12-31'),
  ],
  published: {
    posts: [pub('old', '2025-01-01'), pub('july', '2026-07-03')],
    hasMore: false,
  },
};
const ids = (tiles: FeedTile[]) => tiles.map((t) => t.id);

describe('layoutFeed', () => {
  it('puts the calendar above Instagram, newest first, and plans aside', () => {
    const got = layoutFeed(feed, [plan('r', 'reel'), plan('s', 'story')]);
    expect(ids(got.upcoming)).toEqual(['jan2', 'dec31', 'dec29']);
    expect(ids(got.published)).toEqual(['july', 'old']);
    expect(ids(got.tray)).toEqual(['r']);
  });
  it('only shows plans placed on this account', () => {
    const at = Date.parse('2027-01-01T00:00:00Z');
    const got = layoutFeed(feed, [
      plan('older', 'reel', { feedOrder: 3 }),
      plan('out', 'reel', { feedOrder: at, inFeed: false, feedChannel: 'me' }),
      plan('in', 'reel', { feedOrder: at, feedChannel: 'me' }),
      plan('other', 'reel', { feedOrder: at, feedChannel: 'other account' }),
    ]);
    expect(ids(got.upcoming)).toEqual(['jan2', 'in', 'dec31', 'dec29']);
    expect(ids(got.tray)).toEqual(['older', 'out', 'other']);
  });
  it('still shows the calendar when Instagram did not answer', () => {
    const got = layoutFeed({ ...feed, published: null }, []);
    expect(got.upcoming).toHaveLength(3);
    expect(got.published).toEqual([]);
  });
});

describe('placeAt', () => {
  const place = (plans: PlanRow[], id: string, target?: string) => {
    const { upcoming } = layoutFeed(feed, plans);
    const feedOrder = placeAt(upcoming, id, target);
    return ids(
      layoutFeed(feed, plans, {
        [id]: { feedOrder, inFeed: true, feedChannel: 'me' },
      }).upcoming
    );
  };
  it('takes the spot it is dropped on', () => {
    expect(place([plan('r', 'reel')], 'r', 'dec31')).toEqual([
      'jan2',
      'r',
      'dec31',
      'dec29',
    ]);
    expect(place([plan('r', 'reel')], 'r', 'jan2')).toEqual([
      'r',
      'jan2',
      'dec31',
      'dec29',
    ]);
  });
  it('goes to the top without a target, also in an empty grid', () => {
    expect(place([plan('r', 'reel')], 'r')).toEqual([
      'r',
      'jan2',
      'dec31',
      'dec29',
    ]);
    expect(placeAt([], 'r', undefined, 5)).toBe(5);
  });
  it('can move down, also to the very end', () => {
    const top = plan('r', 'reel', {
      feedOrder: Date.parse('2027-01-05T00:00:00Z'),
      feedChannel: 'me',
    });
    expect(place([top], 'r', 'dec31')).toEqual(['jan2', 'dec31', 'r', 'dec29']);
    expect(place([top], 'r', 'dec29')).toEqual(['jan2', 'dec31', 'dec29', 'r']);
  });
});

describe('dropping', () => {
  const tile = (id: string, source: FeedTile['source']) =>
    ({ id, source } as FeedTile);
  it('only lets drafts trade dates with drafts', () => {
    expect(dropAction(tile('a', 'draft'), tile('b', 'draft'))).toBe('swap');
    expect(dropAction(tile('a', 'draft'), tile('b', 'scheduled'))).toBeNull();
    expect(dropAction(tile('a', 'draft'), tile('b', 'plan'))).toBeNull();
    expect(dropAction(tile('a', 'draft'), tile('a', 'draft'))).toBeNull();
  });
  it('never touches what is on Instagram', () => {
    expect(dropAction(tile('a', 'draft'), tile('b', 'published'))).toBeNull();
    expect(dropAction(tile('a', 'plan'), tile('b', 'published'))).toBeNull();
    expect(dropAction(tile('a', 'plan'), tile('b', 'scheduled'))).toBe('place');
  });
  it('swaps exactly two dates', () => {
    const got = swapDates(feed.upcoming, 'jan2', 'dec29');
    expect(got.map((p) => [p.id, p.publishDate.slice(0, 10)])).toEqual([
      ['jan2', '2026-12-29'],
      ['dec29', '2027-01-02'],
      ['dec31', '2026-12-31'],
    ]);
    expect(swapDates(feed.upcoming, 'jan2', 'gone')).toBe(feed.upcoming);
  });
});
