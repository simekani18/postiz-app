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

export interface Frame {
  id: string;
  assetId: string;
  assetType: 'IMAGE' | 'VIDEO';
  durationMs: number;
  fit: Fit;
  background: string;
  trim?: Trim;
  albumName?: string;
  overlays: Overlay[];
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

export interface PlanData {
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
