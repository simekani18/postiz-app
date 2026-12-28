import { describe, expect, it } from 'vitest';
import { isStory, toCalendarPost } from './planner.feed.mapper';

const row = {
  id: 'a',
  integrationId: 'c',
  state: 'DRAFT',
  publishDate: new Date('2026-12-29T16:00:00Z'),
  content: '<p>a gap in the rocks</p>',
  image: JSON.stringify([{ path: '/1.jpg' }, { path: '/2.mp4' }]),
  settings: '{"post_type":"post"}',
};

describe('calendar posts in the feed', () => {
  it('reads the cover, count and plain caption', () => {
    expect(toCalendarPost(row)).toEqual({
      id: 'a',
      state: 'DRAFT',
      kind: 'post',
      count: 2,
      cover: '/1.jpg',
      coverIsVideo: false,
      publishDate: '2026-12-29T16:00:00.000Z',
      caption: 'a gap in the rocks',
    });
  });
  it('treats a single video as a reel', () => {
    const image = JSON.stringify([{ path: '/1.mp4' }]);
    expect(toCalendarPost({ ...row, image })).toMatchObject({
      kind: 'reel',
      coverIsVideo: true,
    });
  });
  it('survives a post without media or with broken data', () => {
    expect(toCalendarPost({ ...row, image: null }).cover).toBeNull();
    expect(toCalendarPost({ ...row, image: '{' }).count).toBe(0);
  });
  it('recognises stories', () => {
    expect(isStory({ settings: '{"post_type":"story"}' })).toBe(true);
    expect(isStory(row)).toBe(false);
    expect(isStory({ settings: null })).toBe(false);
  });
});
