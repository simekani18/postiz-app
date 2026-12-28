import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PlannerFeedRepository } from '@gitroom/nestjs-libraries/database/prisma/planner/planner.feed.repository';
import {
  CalendarPost,
  isStory,
  toCalendarPost,
} from '@gitroom/nestjs-libraries/database/prisma/planner/planner.feed.mapper';
import {
  InstagramChannel,
  InstagramChannelService,
} from '@gitroom/nestjs-libraries/services/instagram.channel.service';
import {
  InstagramFeedService,
  PublishedFeed,
} from '@gitroom/nestjs-libraries/services/instagram.feed.service';

export interface AccountFeed {
  channels: InstagramChannel[];
  channelId: string | null;
  upcoming: CalendarPost[];
  // null when Instagram could not be reached; the calendar still shows.
  published: PublishedFeed | null;
}

// Puts one Instagram profile together: what is on it now and what the calendar
// will add. Stories never appear on a profile grid, so they are left out.
@Injectable()
export class PlannerFeedService {
  private readonly logger = new Logger(PlannerFeedService.name);

  constructor(
    private _channels: InstagramChannelService,
    private _instagramFeed: InstagramFeedService,
    private _feedRepository: PlannerFeedRepository
  ) {}

  async getFeed(
    organizationId: string,
    channelId?: string
  ): Promise<AccountFeed> {
    const channels = await this._channels.list(organizationId);
    if (!channels.length) {
      return { channels, channelId: null, upcoming: [], published: null };
    }
    if (channelId && !channels.some((c) => c.id === channelId)) {
      throw new NotFoundException('Channel not found');
    }
    const rows = (
      await this._feedRepository.getUpcoming(
        organizationId,
        channels.map((c) => c.id)
      )
    ).filter((row) => !isStory(row));

    // Without a choice, open the account with the most posts still to come.
    const now = new Date();
    const toCome = (id: string) =>
      rows.filter((r) => r.integrationId === id && r.publishDate > now).length;
    const chosen =
      channelId ||
      [...channels].sort((a, b) => toCome(b.id) - toCome(a.id))[0].id;

    return {
      channels,
      channelId: chosen,
      upcoming: rows
        .filter((r) => r.integrationId === chosen)
        .map(toCalendarPost),
      published: await this.published(organizationId, chosen),
    };
  }

  private async published(organizationId: string, channelId: string) {
    try {
      return await this._instagramFeed.latest(organizationId, channelId);
    } catch (err: any) {
      this.logger.warn(`Instagram feed not available: ${err?.message}`);
      return null;
    }
  }
}
