import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Readable } from 'stream';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { PlannerService } from '@gitroom/nestjs-libraries/database/prisma/planner/planner.service';
import { ImmichService } from '@gitroom/nestjs-libraries/services/immich.service';
import { MetaAudioService } from '@gitroom/nestjs-libraries/services/meta.audio.service';
import { RenderService } from '@gitroom/nestjs-libraries/services/render.service';
import { SuggestedSongsService } from '@gitroom/nestjs-libraries/services/suggested.songs.service';
import { PlannerFeedService } from '@gitroom/nestjs-libraries/database/prisma/planner/planner.feed.service';
import {
  RenderCutsDto,
  UpsertStoryPlanDto,
} from '@gitroom/nestjs-libraries/dtos/planner/planner.dto';

// The Planner is a plan/preview scratchpad. Immich and audio routes are locked
// to the one organization that owns the photo library and channels; plan CRUD
// is per-org and open to any signed-in org (it only touches that org's rows).
@ApiTags('Planner')
@Controller('/planner')
export class PlannerController {
  constructor(
    private _plannerService: PlannerService,
    private _immichService: ImmichService,
    private _metaAudioService: MetaAudioService,
    private _renderService: RenderService,
    private _suggestedSongsService: SuggestedSongsService,
    private _plannerFeedService: PlannerFeedService
  ) {}

  private assertImmichOwner(org: Organization) {
    if (!this._immichService.isConfigured()) {
      throw new ServiceUnavailableException('Immich is not configured');
    }
    if (!this._immichService.isOwnerOrg(org.id)) {
      throw new ForbiddenException('Not allowed for this organization');
    }
  }

  // ---- Plan CRUD (per-org) ----

  @Get('/plans')
  getPlans(@GetOrgFromRequest() org: Organization) {
    return this._plannerService.getPlans(org.id);
  }

  @Get('/plans/:id')
  getPlan(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._plannerService.getPlan(org.id, id);
  }

  @Post('/plans')
  upsertPlan(
    @GetOrgFromRequest() org: Organization,
    @Body() body: UpsertStoryPlanDto
  ) {
    return this._plannerService.upsertPlan(org.id, body);
  }

  @Delete('/plans/:id')
  deletePlan(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._plannerService.deletePlan(org.id, id);
  }

  // ---- Profile grid (per-org) ----
  // What is on the Instagram profile now plus what the calendar will add.
  @Get('/feed')
  feed(@GetOrgFromRequest() org: Organization, @Query('channel') id?: string) {
    return this._plannerFeedService.getFeed(org.id, id);
  }

  // ---- Immich (owner org only) ----

  @Get('/immich/albums')
  async albums(@GetOrgFromRequest() org: Organization) {
    this.assertImmichOwner(org);
    return this._immichService.listAlbums();
  }

  @Get('/immich/albums/:id/assets')
  async albumAssets(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    this.assertImmichOwner(org);
    return this._immichService.listAlbumAssets(id);
  }

  @Get('/immich/asset/:id/thumbnail')
  async thumbnail(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Query('size') size: string,
    @Res() res: Response
  ) {
    this.assertImmichOwner(org);
    const kind = size === 'preview' ? 'preview' : 'thumbnail';
    const upstream = await this._immichService.fetchAssetMedia(id, kind);
    res.status(upstream.status);
    res.setHeader(
      'Content-Type',
      upstream.headers.get('content-type') || 'image/jpeg'
    );
    res.setHeader('Cache-Control', 'private, max-age=86400');
    if (!upstream.body) {
      res.end();
      return;
    }
    Readable.fromWeb(upstream.body as any).pipe(res);
  }

  @Get('/immich/asset/:id/video')
  async video(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response
  ) {
    this.assertImmichOwner(org);
    const upstream = await this._immichService.fetchAssetMedia(
      id,
      'video',
      req.headers.range as string | undefined
    );
    res.status(upstream.status);
    for (const h of [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
    ]) {
      const v = upstream.headers.get(h);
      if (v) {
        res.setHeader(h, v);
      }
    }
    res.setHeader('Cache-Control', 'private, max-age=3600');
    if (!upstream.body) {
      res.end();
      return;
    }
    Readable.fromWeb(upstream.body as any).pipe(res);
  }

  // ---- Music catalogue (owner org only) ----

  @Get('/audio')
  async audio(
    @GetOrgFromRequest() org: Organization,
    @Query('q') q?: string
  ) {
    this.assertImmichOwner(org);
    return this._metaAudioService.search(org.id, q);
  }

  // Hand-picked songs per set. Edit the JSON file on the host and the Planner
  // shows the new list on the next open, no rebuild needed.
  @Get('/songs/suggested')
  async suggestedSongs(@GetOrgFromRequest() org: Organization) {
    this.assertImmichOwner(org);
    return this._suggestedSongsService.list();
  }

  // ---- Looks catalogue (owner org only) ----
  // Lists the 3D-LUT looks available to the renderer. Drop a .cube in the
  // bind-mounted LUT dir on the host and it appears here automatically.
  @Get('/looks')
  async looks(@GetOrgFromRequest() org: Organization) {
    this.assertImmichOwner(org);
    return this._renderService.listLooks();
  }

  // ---- Render cuts (owner org only) ----
  // Cuts the chosen segments of one Immich video into real MP4(s) via ffmpeg
  // on the server and files them in the Postiz media library. Plan-only data is
  // never mutated here and Immich is never written to.
  @Post('/render')
  async render(
    @GetOrgFromRequest() org: Organization,
    @Body() body: RenderCutsDto
  ) {
    this.assertImmichOwner(org);
    const clips = await this._renderService.renderCuts(
      org.id,
      body.assetId,
      body.segments,
      body.mode,
      body.name || 'cut',
      body.look
    );
    return { mode: body.mode, clips };
  }
}
