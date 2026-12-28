import { Injectable } from '@nestjs/common';
import { META_GRAPH_API_VERSION } from '@gitroom/nestjs-libraries/integrations/social/facebook.provider';
import { InstagramChannelService } from '@gitroom/nestjs-libraries/services/instagram.channel.service';

const PAGE_SIZE = 60;
const FIELDS = [
  'id',
  'media_type',
  'media_product_type',
  'media_url',
  'thumbnail_url',
  'permalink',
  'timestamp',
  'caption',
  'is_shared_to_feed',
  'children{media_type,media_url,thumbnail_url}',
].join(',');

export interface PublishedPost {
  id: string;
  kind: 'reel' | 'post';
  count: number;
  cover: string | null;
  publishedAt: string;
  permalink: string;
  caption: string;
}

export interface PublishedFeed {
  posts: PublishedPost[];
  hasMore: boolean;
}

// media_url is a video file for videos, so only a still can be the cover.
function coverOf(media: any): string | null {
  if (media?.thumbnail_url) {
    return media.thumbnail_url;
  }
  if (media?.media_type === 'CAROUSEL_ALBUM') {
    const first = media.children?.data?.[0];
    return first ? coverOf(first) : media.media_url ?? null;
  }
  return media?.media_type === 'VIDEO' ? null : media?.media_url ?? null;
}

export function toPublishedPosts(raw: any[]): PublishedPost[] {
  return (
    (raw || [])
      // Reels can be kept off the profile grid.
      .filter((m) => m.is_shared_to_feed !== false)
      .map((m) => ({
        id: String(m.id),
        kind: m.media_product_type === 'REELS' ? 'reel' : 'post',
        count: m.children?.data?.length || 1,
        cover: coverOf(m),
        publishedAt: new Date(m.timestamp).toISOString(),
        permalink: m.permalink,
        caption: m.caption ?? '',
      }))
  );
}

// Single responsibility: what is on an Instagram profile right now. Instagram
// is the source, not our own post records, so deleted posts disappear here too.
@Injectable()
export class InstagramFeedService {
  constructor(private _channels: InstagramChannelService) {}

  async latest(
    organizationId: string,
    channelId: string
  ): Promise<PublishedFeed> {
    const creds = await this._channels.credentials(organizationId, channelId);
    if (!creds) {
      throw new Error('Instagram channel is not connected');
    }
    const url = new URL(
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${creds.igUserId}/media`
    );
    url.searchParams.set('fields', FIELDS);
    url.searchParams.set('limit', String(PAGE_SIZE));
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${creds.pageToken}` },
      signal: AbortSignal.timeout(15000),
    });
    const body = (await res.json()) as any;
    if (!res.ok || body?.error) {
      throw new Error(body?.error?.message || 'Instagram did not answer');
    }
    return {
      posts: toPublishedPosts(body?.data),
      hasMore: !!body?.paging?.next,
    };
  }
}
