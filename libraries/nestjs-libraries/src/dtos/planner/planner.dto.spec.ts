import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpsertStoryPlanDto } from './planner.dto';

const planWithClip = (durationMs: number) =>
  plainToInstance(UpsertStoryPlanDto, {
    name: 'salaam cave',
    format: '9:16',
    kind: 'story',
    data: {
      schemaVersion: 1,
      frames: [
        {
          id: 'f',
          assetId: 'a',
          assetType: 'VIDEO',
          durationMs,
          fit: 'cover',
          background: '#000000',
          overlays: [],
          segments: [{ id: 's', inMs: 37000, outMs: 43000 }],
        },
      ],
    },
  });

describe('UpsertStoryPlanDto', () => {
  it('accepts a clip longer than a minute', async () => {
    expect(await validate(planWithClip(72445))).toEqual([]);
  });
  it('still refuses nonsense lengths', async () => {
    expect(await validate(planWithClip(10))).not.toEqual([]);
  });
});
