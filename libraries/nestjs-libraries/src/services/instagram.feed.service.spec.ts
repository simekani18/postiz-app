import { describe, expect, it, vi } from 'vitest';

vi.mock(
  '@gitroom/nestjs-libraries/integrations/social/facebook.provider',
  () => ({ META_GRAPH_API_VERSION: 'v1' })
);
vi.mock('@gitroom/nestjs-libraries/services/instagram.channel.service', () => ({
  InstagramChannelService: class {},
}));
import { toPublishedPosts } from './instagram.feed.service';

const base = {
  id: 1,
  permalink: 'p',
  timestamp: '2026-07-03T21:49:19+0000',
};

describe('toPublishedPosts', () => {
  it('uses the still of a reel, never its video file', () => {
    const reel = { ...base, media_type: 'VIDEO', media_product_type: 'REELS' };
    const [a, b] = toPublishedPosts([
      { ...reel, media_url: 'v.mp4', thumbnail_url: 't.jpg' },
      { ...reel, media_url: 'v.mp4' },
    ]);
    expect(a).toMatchObject({ kind: 'reel', cover: 't.jpg', count: 1 });
    expect(b.cover).toBeNull();
  });
  it('covers a carousel with its first item', () => {
    const [post] = toPublishedPosts([
      {
        ...base,
        media_type: 'CAROUSEL_ALBUM',
        media_url: 'v.mp4',
        children: {
          data: [
            { media_type: 'VIDEO', media_url: 'v.mp4', thumbnail_url: 'c.jpg' },
            { media_type: 'IMAGE', media_url: 'd.jpg' },
          ],
        },
      },
    ]);
    expect(post).toMatchObject({ kind: 'post', cover: 'c.jpg', count: 2 });
    expect(post.publishedAt).toBe('2026-07-03T21:49:19.000Z');
  });
  it('leaves out reels that are not on the profile grid', () => {
    expect(
      toPublishedPosts([
        { ...base, media_type: 'VIDEO', is_shared_to_feed: false },
      ])
    ).toEqual([]);
  });
});
