// Shared types for the Planner scratchpad. A plan is a non-destructive recipe
// over Immich assets: it stores ids and layout, never media bytes.

export type PlanFormat = '9:16' | '4:5' | '1:1';
export type PlanKind = 'story' | 'post' | 'reel';
export type Fit = 'cover' | 'contain';
export type Align = 'left' | 'center' | 'right';
export type Weight = 'normal' | 'bold';

export interface Overlay {
  id: string;
  text: string;
  xPct: number; // 0..100 of canvas width (left of the text box)
  yPct: number; // 0..100 of canvas height (top of the text box)
  sizePct: number; // font size as a % of canvas height
  fontKey: string;
  color: string;
  background?: string; // optional pill behind the text
  align?: Align;
  weight?: Weight;
  italic?: boolean;
  widthPct?: number; // text box width as a % of canvas width
}

export interface Trim {
  inMs: number;
  outMs: number;
}

// One keeper segment of a clip. A video frame can hold several (multi-cut).
export interface Segment {
  id: string;
  inMs: number;
  outMs: number;
}

export interface Frame {
  id: string;
  assetId: string;
  assetType: 'IMAGE' | 'VIDEO';
  durationMs: number; // for video, the clip's intrinsic length in ms
  fit: Fit;
  background: string;
  trim?: Trim; // legacy single-cut; read-only back-compat
  segments?: Segment[]; // multi-cut keeper segments
  albumName?: string;
  overlays: Overlay[];
}

// The effective keeper segments of a video frame, tolerant of older plans that
// only had a single `trim` (or nothing).
export function getSegments(frame: Frame): Segment[] {
  if (frame.segments && frame.segments.length) {
    return frame.segments;
  }
  if (frame.trim) {
    return [{ id: 'legacy', inMs: frame.trim.inMs, outMs: frame.trim.outMs }];
  }
  return [{ id: 'full', inMs: 0, outMs: frame.durationMs }];
}

// Total play length of a video frame = sum of its segments; images use their
// hold duration.
export function effectiveDurationMs(frame: Frame): number {
  if (frame.assetType !== 'VIDEO') {
    return frame.durationMs;
  }
  return getSegments(frame).reduce(
    (a, s) => a + Math.max(0, s.outMs - s.inMs),
    0
  );
}

export interface Song {
  audioId: string;
  title: string;
  artist?: string | null;
  durationMs?: number | null;
  previewUrl?: string | null;
  coverUrl?: string | null;
  link?: string | null;
  source: 'meta' | 'bank';
}

// Where a plan sits in the profile grid: which account, and a moment in time
// between the posts around it. Drag order saved by the older grid has no
// account, so it does not count as a place.
export interface Placement {
  feedChannel?: string;
  feedOrder?: number;
  inFeed?: boolean;
}

export interface PlanData extends Placement {
  schemaVersion: number;
  frames: Frame[];
  song?: Song;
  notes?: string;
}

export interface Plan {
  id?: string;
  name: string;
  format: PlanFormat;
  kind: PlanKind;
  data: PlanData;
}

export interface PlanSummary {
  id: string;
  name: string;
  format: PlanFormat;
  kind: PlanKind;
  updatedAt: string;
}

// A full plan row as returned by GET /planner/plans (findMany returns data too).
export interface PlanRow extends Plan {
  id: string;
  updatedAt?: string;
}

// The cover asset id for a plan = its first frame; null if the plan is empty.
export function planCover(plan: Plan): string | null {
  return plan.data.frames[0]?.assetId ?? null;
}

export interface ImmichAlbum {
  id: string;
  name: string;
  assetCount: number;
  thumbnailAssetId: string | null;
  isSuperset: boolean;
}

export interface ImmichAsset {
  id: string;
  type: 'IMAGE' | 'VIDEO';
  originalFileName: string;
  durationMs: number | null;
  ratio: number | null;
}

export interface Track {
  audioId: string;
  title: string;
  artist: string | null;
  durationMs: number | null;
  previewUrl: string | null;
  coverUrl: string | null;
  link: string | null;
  isTrending: boolean;
}

export const SCHEMA_VERSION = 1;

export const ASPECT: Record<PlanFormat, number> = {
  '9:16': 9 / 16,
  '4:5': 4 / 5,
  '1:1': 1,
};

export const DEFAULT_FRAME_MS = 4000;

export function emptyPlan(): Plan {
  return {
    name: 'Untitled plan',
    format: '9:16',
    kind: 'story',
    data: { schemaVersion: SCHEMA_VERSION, frames: [] },
  };
}
