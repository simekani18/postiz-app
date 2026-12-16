import { Injectable } from '@nestjs/common';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { META_GRAPH_API_VERSION } from '@gitroom/nestjs-libraries/integrations/social/facebook.provider';

export interface PlannerTrack {
  audioId: string;
  title: string;
  artist: string | null;
  durationMs: number | null;
  previewUrl: string | null;
  coverUrl: string | null;
  link: string | null;
  isTrending: boolean;
}

// Single responsibility: the Instagram/Meta music catalogue. It borrows the
// org's already-stored Instagram page token (never asks for a new one, never
// returns the token) and normalizes ig_audio results for the planner.
@Injectable()
export class MetaAudioService {
  constructor(private _integrationService: IntegrationService) {}

  private async getPageToken(organizationId: string) {
    const list = await this._integrationService.getIntegrationsList(
      organizationId
    );
    const ig = (list || []).find(
      (i: any) => i.providerIdentifier === 'instagram' && !i.deletedAt
    );
    if (!ig) {
      return null;
    }
    const full = await this._integrationService.getIntegrationById(
      organizationId,
      ig.id
    );
    if (!full?.token) {
      return null;
    }
    // Instagram tokens are stored as "<pageToken>___<userToken>".
    const [pageToken] = full.token.split('___');
    return { pageToken, igUserId: full.internalId };
  }

  private normalize(raw: any[]): PlannerTrack[] {
    return (raw || []).map((x) => ({
      audioId: String(x.audio_id),
      title: x.title ?? '',
      artist: x.display_artist ?? x.ig_username ?? null,
      durationMs: x.duration_in_ms ? Number(x.duration_in_ms) : null,
      // Search results carry a temporary, directly-playable mp4 (download_url);
      // trending results do not, so previewUrl is null there.
      previewUrl: x.download_url || null,
      coverUrl: x.cover_artwork_thumbnail_uri || x.cover_artwork_thumbnail_url || null,
      link: x.on_platform_audio_preview_link || null,
      isTrending: !x.download_url,
    }));
  }

  // No query -> Meta's trending list (IG links only, no playable preview).
  // A query -> up to ~10 licensed tracks, each with a playable preview.
  async search(organizationId: string, q?: string): Promise<PlannerTrack[]> {
    const creds = await this.getPageToken(organizationId);
    if (!creds) {
      return [];
    }
    const url = new URL(
      `https://graph.facebook.com/${META_GRAPH_API_VERSION}/ig_audio`
    );
    url.searchParams.set('audio_type', 'music');
    url.searchParams.set('user_id', creds.igUserId);
    url.searchParams.set('access_token', creds.pageToken);
    if (q && q.trim()) {
      url.searchParams.set('search_query', q.trim());
    }
    const res = await fetch(url.toString());
    const body = (await res.json()) as any;
    if (body?.error) {
      throw new Error(body.error.message || 'Meta audio search failed');
    }
    return this.normalize(body?.audio || []);
  }
}
