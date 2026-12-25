import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

// One hour. Generous on purpose: refusing a plan loses the user's edits.
const MAX_FRAME_MS = 60 * 60 * 1000;

// A single text layer placed on a frame. Position is stored as a percentage of
// the canvas so it survives any preview size.
export class OverlayDto {
  @IsString()
  @IsDefined()
  id: string;

  @IsString()
  text: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  xPct: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  yPct: number;

  @IsNumber()
  @Min(1)
  @Max(40)
  sizePct: number;

  @IsString()
  fontKey: string;

  @IsString()
  color: string;

  @IsOptional()
  @IsString()
  background?: string;

  @IsOptional()
  @IsIn(['left', 'center', 'right'])
  align?: 'left' | 'center' | 'right';

  @IsOptional()
  @IsIn(['normal', 'bold'])
  weight?: 'normal' | 'bold';

  @IsOptional()
  @IsBoolean()
  italic?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(10)
  @Max(100)
  widthPct?: number;
}

// The in/out trim points for a video frame, in milliseconds.
export class TrimDto {
  @IsNumber()
  @Min(0)
  inMs: number;

  @IsNumber()
  @Min(0)
  outMs: number;
}

// One keeper segment of a clip. A video frame can hold several (multi-cut).
export class SegmentDto {
  @IsString()
  @IsDefined()
  id: string;

  @IsNumber()
  @Min(0)
  inMs: number;

  @IsNumber()
  @Min(0)
  outMs: number;
}

export class FrameDto {
  @IsString()
  @IsDefined()
  id: string;

  @IsString()
  @IsDefined()
  assetId: string;

  @IsIn(['IMAGE', 'VIDEO'])
  assetType: 'IMAGE' | 'VIDEO';

  // For a video this is the whole clip's length, so it has to allow long clips.
  @IsNumber()
  @Min(300)
  @Max(MAX_FRAME_MS)
  durationMs: number;

  @IsIn(['cover', 'contain'])
  fit: 'cover' | 'contain';

  @IsString()
  background: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => TrimDto)
  trim?: TrimDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SegmentDto)
  segments?: SegmentDto[];

  @IsOptional()
  @IsString()
  albumName?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OverlayDto)
  overlays: OverlayDto[];
}

export class SongDto {
  @IsString()
  @IsDefined()
  audioId: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  artist?: string;

  @IsOptional()
  @IsNumber()
  durationMs?: number;

  @IsOptional()
  @IsString()
  previewUrl?: string;

  @IsOptional()
  @IsString()
  coverUrl?: string;

  @IsOptional()
  @IsString()
  link?: string;

  @IsIn(['meta', 'bank'])
  source: 'meta' | 'bank';
}

// The canvas document. schemaVersion lets us migrate stored plans later.
export class PlanDataDto {
  @IsNumber()
  schemaVersion: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FrameDto)
  frames: FrameDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => SongDto)
  song?: SongDto;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpsertStoryPlanDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @IsDefined()
  name: string;

  @IsIn(['9:16', '4:5', '1:1'])
  format: '9:16' | '4:5' | '1:1';

  @IsIn(['story', 'post', 'reel'])
  kind: 'story' | 'post' | 'reel';

  @ValidateNested()
  @Type(() => PlanDataDto)
  @IsDefined()
  data: PlanDataDto;
}

export class AudioSearchDto {
  @IsOptional()
  @IsString()
  q?: string;
}

export class RenderCutsDto {
  @IsString()
  @IsDefined()
  assetId: string;

  @IsIn(['separate', 'join'])
  mode: 'separate' | 'join';

  @IsOptional()
  @IsString()
  name?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SegmentDto)
  @IsDefined()
  segments: SegmentDto[];

  // Optional look (3D LUT) id - a .cube filename from the looks catalogue. The
  // renderer validates it against the catalogue dir; omit for no grade.
  @IsOptional()
  @IsString()
  look?: string;
}
