import { Injectable } from '@nestjs/common';

export interface PlannerAlbum {
  id: string;
  name: string;
  assetCount: number;
  thumbnailAssetId: string | null;
  isSuperset: boolean;
}

export interface PlannerAsset {
  id: string;
  type: 'IMAGE' | 'VIDEO';
  originalFileName: string;
  durationMs: number | null;
  ratio: number | null;
}

// Converts Immich's "HH:MM:SS.ffffff" duration string into milliseconds.
function parseDurationMs(
  duration?: string | number | null
): number | null {
  if (duration == null) {
    return null;
  }
  // Immich v3 returns video duration as integer milliseconds.
  if (typeof duration === 'number') {
    return Number.isFinite(duration) ? Math.round(duration) : null;
  }
  if (typeof duration !== 'string') {
    return null;
  }
  const [h, m, s] = duration.split(':');
  const seconds = Number(h) * 3600 + Number(m) * 60 + parseFloat(s);
  return Number.isFinite(seconds) ? Math.round(seconds * 1000) : null;
}

// Single responsibility: talk to the self-hosted Immich instance. It never
// touches the Postiz database and holds no org logic beyond exposing which org
// is allowed (the controller enforces it). All config comes from env so no
// secret is compiled in.
@Injectable()
export class ImmichService {
  private readonly baseUrl =
    process.env.IMMICH_URL || 'http://192.168.3.41:2283/api';
  private readonly apiKey = process.env.IMMICH_API_KEY || '';
  private readonly ownerOrg = process.env.IMMICH_OWNER_ORG || '';

  isConfigured() {
    return !!this.apiKey;
  }

  // Empty ownerOrg means "no lock configured" -> deny everyone, so a
  // misconfigured deploy never leaks the library.
  isOwnerOrg(organizationId: string) {
    return !!this.ownerOrg && organizationId === this.ownerOrg;
  }

  private headers() {
    return { 'x-api-key': this.apiKey, 'Content-Type': 'application/json' };
  }

  async listAlbums(): Promise<PlannerAlbum[]> {
    const res = await fetch(`${this.baseUrl}/albums`, {
      headers: this.headers(),
    });
    if (!res.ok) {
      throw new Error(`Immich albums ${res.status}`);
    }
    const albums = (await res.json()) as any[];
    return albums
      .map((a) => ({
        id: a.id,
        name: a.albumName,
        assetCount: a.assetCount ?? 0,
        thumbnailAssetId: a.albumThumbnailAssetId ?? null,
        isSuperset: typeof a.albumName === 'string' && a.albumName.includes('⊕'),
      }))
      .sort((x, y) => {
        // Supersets first, then alphabetical, so the Zanzibar sets lead.
        if (x.isSuperset !== y.isSuperset) {
          return x.isSuperset ? -1 : 1;
        }
        return x.name.localeCompare(y.name);
      });
  }

  // Immich v3 does not return assets on GET /albums/{id}; metadata search does.
  // Paginates until the album is exhausted (page size 250).
  async listAlbumAssets(albumId: string): Promise<PlannerAsset[]> {
    const out: PlannerAsset[] = [];
    let page = 1;
    // Hard stop so a bad response can never loop forever.
    for (let guard = 0; guard < 40; guard++) {
      const res = await fetch(`${this.baseUrl}/search/metadata`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ albumIds: [albumId], size: 250, page }),
      });
      if (!res.ok) {
        throw new Error(`Immich metadata ${res.status}`);
      }
      const body = (await res.json()) as any;
      const items: any[] = body?.assets?.items ?? [];
      for (const it of items) {
        const w = it?.exifInfo?.exifImageWidth;
        const h = it?.exifInfo?.exifImageHeight;
        out.push({
          id: it.id,
          type: it.type === 'VIDEO' ? 'VIDEO' : 'IMAGE',
          originalFileName: it.originalFileName ?? '',
          durationMs: parseDurationMs(it.duration),
          ratio: w && h ? Number((w / h).toFixed(4)) : null,
        });
      }
      const next = body?.assets?.nextPage;
      if (!next) {
        break;
      }
      page = Number(next);
    }
    return out;
  }

  // Returns the raw upstream response so the controller can stream it with the
  // right status and Range headers. Only whitelisted asset sub-paths are
  // allowed, so the id cannot be used to reach other Immich routes.
  async fetchAssetMedia(
    assetId: string,
    kind: 'thumbnail' | 'preview' | 'video',
    rangeHeader?: string
  ): Promise<Response> {
    const safeId = String(assetId).replace(/[^a-zA-Z0-9-]/g, '');
    const url =
      kind === 'video'
        ? `${this.baseUrl}/assets/${safeId}/video/playback`
        : `${this.baseUrl}/assets/${safeId}/thumbnail?size=${kind}`;
    const headers: Record<string, string> = { 'x-api-key': this.apiKey };
    if (rangeHeader) {
      headers['Range'] = rangeHeader;
    }
    return fetch(url, { headers });
  }
}
