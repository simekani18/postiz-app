import { BadRequestException, Injectable } from '@nestjs/common';
import { spawn } from 'child_process';
import { createWriteStream, promises as fsp } from 'fs';
import { Readable } from 'stream';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomBytes } from 'crypto';
import { ImmichService } from '@gitroom/nestjs-libraries/services/immich.service';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';

export interface RenderSegment {
  inMs: number;
  outMs: number;
}

export interface RenderedClip {
  id: string;
  name: string;
  path: string;
  durationMs: number;
}

// Hard caps so a request can never spawn an unbounded render.
const MAX_SEGMENTS = 24;
const MAX_SEGMENT_MS = 300_000; // 5 min
const MAX_TOTAL_MS = 600_000; // 10 min
const FFMPEG_TIMEOUT_MS = 240_000;

// Single responsibility: turn a set of in/out segments of one Immich video into
// real MP4 file(s) on disk (self-hosted ffmpeg), registered in the Postiz media
// library. It never writes back to Immich. Source is the Immich playback mp4
// (already h264), re-encoded per cut for frame accuracy and social compat.
@Injectable()
export class RenderService {
  constructor(
    private _immichService: ImmichService,
    private _mediaService: MediaService
  ) {}

  private rand() {
    return randomBytes(12).toString('hex');
  }

  private validate(segments: RenderSegment[]) {
    if (!Array.isArray(segments) || !segments.length) {
      throw new BadRequestException('No segments to render');
    }
    if (segments.length > MAX_SEGMENTS) {
      throw new BadRequestException(`Too many segments (max ${MAX_SEGMENTS})`);
    }
    let total = 0;
    for (const s of segments) {
      const len = s.outMs - s.inMs;
      if (!(s.inMs >= 0) || !(len > 0)) {
        throw new BadRequestException('A segment has an invalid range');
      }
      if (len > MAX_SEGMENT_MS) {
        throw new BadRequestException('A segment is too long');
      }
      total += len;
    }
    if (total > MAX_TOTAL_MS) {
      throw new BadRequestException('Total cut length is too long');
    }
  }

  // Streams the Immich playback mp4 to a temp file so ffmpeg can seek it.
  private async fetchSource(assetId: string): Promise<string> {
    const upstream = await this._immichService.fetchAssetMedia(
      assetId,
      'video'
    );
    if (!upstream.ok || !upstream.body) {
      throw new BadRequestException('Could not read the source video');
    }
    const src = join(tmpdir(), `plan-src-${this.rand()}.mp4`);
    await new Promise<void>((resolve, reject) => {
      const ws = createWriteStream(src);
      Readable.fromWeb(upstream.body as any)
        .pipe(ws)
        .on('finish', () => resolve())
        .on('error', reject);
    });
    return src;
  }

  private runFfmpeg(args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args]);
      let stderr = '';
      const timer = setTimeout(() => {
        proc.kill('SIGKILL');
        reject(new Error('ffmpeg timed out'));
      }, FFMPEG_TIMEOUT_MS);
      proc.stderr.on('data', (d) => {
        stderr += d.toString();
      });
      proc.on('error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
      proc.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-400)}`));
        }
      });
    });
  }

  // Cuts one segment, re-encoding for frame accuracy and a uniform codec so
  // joined output can concat with -c copy.
  private async cutSegment(src: string, seg: RenderSegment, out: string) {
    const inSec = (seg.inMs / 1000).toFixed(3);
    const durSec = ((seg.outMs - seg.inMs) / 1000).toFixed(3);
    await this.runFfmpeg([
      '-i', src,
      '-ss', inSec,
      '-t', durSec,
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '20',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-movflags', '+faststart',
      out,
    ]);
  }

  // Builds the public uploads path the same way an ordinary upload does, so the
  // rendered file is served and listed exactly like any media item.
  private async placeInUploads(fromPath: string): Promise<{
    publicPath: string;
    fileName: string;
  }> {
    const dir = process.env.UPLOAD_DIRECTORY || '/uploads';
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const sub = `/${y}/${m}/${d}`;
    await fsp.mkdir(`${dir}${sub}`, { recursive: true });
    const fileName = `${this.rand()}.mp4`;
    await fsp.rename(fromPath, `${dir}${sub}/${fileName}`).catch(async () => {
      // rename across devices can fail; fall back to copy
      await fsp.copyFile(fromPath, `${dir}${sub}/${fileName}`);
      await fsp.unlink(fromPath).catch(() => undefined);
    });
    const base = (process.env.MAIN_URL || '').replace(/\/$/, '');
    return { publicPath: `${base}/uploads${sub}/${fileName}`, fileName };
  }

  private async register(
    organizationId: string,
    tempOut: string,
    label: string,
    durationMs: number
  ): Promise<RenderedClip> {
    const { publicPath, fileName } = await this.placeInUploads(tempOut);
    const media = await this._mediaService.saveFile(
      organizationId,
      fileName,
      publicPath,
      label
    );
    return { id: media.id, name: label, path: publicPath, durationMs };
  }

  async renderCuts(
    organizationId: string,
    assetId: string,
    segments: RenderSegment[],
    mode: 'separate' | 'join',
    baseName: string
  ): Promise<RenderedClip[]> {
    this.validate(segments);
    const safeName = (baseName || 'cut').replace(/[^\w\- ]+/g, '').trim() || 'cut';
    const src = await this.fetchSource(assetId);
    const temps: string[] = [];
    try {
      const pieces: string[] = [];
      for (let i = 0; i < segments.length; i++) {
        const out = join(tmpdir(), `plan-seg-${this.rand()}.mp4`);
        temps.push(out);
        await this.cutSegment(src, segments[i], out);
        pieces.push(out);
      }

      if (mode === 'join') {
        const listFile = join(tmpdir(), `plan-list-${this.rand()}.txt`);
        temps.push(listFile);
        await fsp.writeFile(
          listFile,
          pieces.map((p) => `file '${p}'`).join('\n')
        );
        const joined = join(tmpdir(), `plan-join-${this.rand()}.mp4`);
        await this.runFfmpeg([
          '-f', 'concat',
          '-safe', '0',
          '-i', listFile,
          '-c', 'copy',
          '-movflags', '+faststart',
          joined,
        ]);
        const totalMs = segments.reduce((a, s) => a + (s.outMs - s.inMs), 0);
        return [
          await this.register(organizationId, joined, `${safeName} (joined)`, totalMs),
        ];
      }

      const out: RenderedClip[] = [];
      for (let i = 0; i < pieces.length; i++) {
        const seg = segments[i];
        out.push(
          await this.register(
            organizationId,
            pieces[i],
            `${safeName} ${i + 1}`,
            seg.outMs - seg.inMs
          )
        );
        temps.splice(temps.indexOf(pieces[i]), 1); // registered (moved) already
      }
      return out;
    } finally {
      await fsp.unlink(src).catch(() => undefined);
      for (const t of temps) {
        await fsp.unlink(t).catch(() => undefined);
      }
    }
  }
}
