// Builds same-origin URLs to the Planner's Immich proxy. The browser sends the
// auth cookie automatically (same origin, non-httpOnly), so <img>/<video> tags
// authenticate without extra headers. No media is cached locally.

export function assetThumb(
  backendUrl: string,
  assetId: string,
  size: 'thumbnail' | 'preview' = 'preview'
) {
  return `${backendUrl}/planner/immich/asset/${assetId}/thumbnail?size=${size}`;
}

export function assetVideo(backendUrl: string, assetId: string) {
  return `${backendUrl}/planner/immich/asset/${assetId}/video`;
}
