import { describe, expect, it } from 'vitest';
import {
  initialPlannerState,
  plannerReducer,
  PlannerState,
} from './planner.reducer';
import { Frame, Plan } from './planner.types';

const frame = (id: string): Frame => ({
  id,
  assetId: `asset-${id}`,
  assetType: 'IMAGE',
  durationMs: 4000,
  fit: 'cover',
  background: '#000000',
  overlays: [],
});
const plan = (id: string | undefined, ...frames: string[]): Plan => ({
  id,
  name: `plan ${id}`,
  format: '9:16',
  kind: 'story',
  data: { schemaVersion: 1, frames: frames.map(frame) },
});
const open = (p: Plan, from: PlannerState = initialPlannerState()) =>
  plannerReducer(from, { type: 'LOAD', plan: p });

describe('plannerReducer saving', () => {
  it('ignores a slow save of the previous plan after another one is opened', () => {
    const a = plannerReducer(open(plan('a', '1')), {
      type: 'META',
      patch: { name: 'edited' },
    });
    const b = open(plan('b', '2'), a);
    const after = plannerReducer(b, {
      type: 'SAVED',
      id: 'a',
      session: a.session,
      saved: a.plan,
    });
    expect(after.plan.id).toBe('b');
    expect(after).toBe(b);
  });

  it('gives a new plan its id and marks it saved', () => {
    const fresh = plannerReducer(initialPlannerState(), {
      type: 'ADD_FRAMES',
      frames: [frame('1')],
    });
    const after = plannerReducer(fresh, {
      type: 'SAVED',
      id: 'new',
      session: fresh.session,
      saved: fresh.plan,
    });
    expect(after.plan.id).toBe('new');
    expect(after.dirty).toBe(false);
  });

  it('keeps edits made while a save was running', () => {
    const first = plannerReducer(open(plan('a', '1')), {
      type: 'META',
      patch: { name: 'one' },
    });
    const second = plannerReducer(first, {
      type: 'META',
      patch: { name: 'two' },
    });
    const after = plannerReducer(second, {
      type: 'SAVED',
      id: 'a',
      session: first.session,
      saved: first.plan,
    });
    expect(after.plan.name).toBe('two');
    expect(after.dirty).toBe(true);
  });

  it('flags a refused save and clears the flag on the next edit', () => {
    const edited = plannerReducer(open(plan('a', '1')), {
      type: 'META',
      patch: { name: 'x' },
    });
    const failed = plannerReducer(edited, {
      type: 'SAVE_FAILED',
      session: edited.session,
    });
    expect(failed.saveFailed).toBe(true);
    expect(failed.dirty).toBe(true);
    expect(
      plannerReducer(failed, { type: 'META', patch: { name: 'y' } }).saveFailed
    ).toBe(false);
  });
});

describe('plannerReducer REORDER', () => {
  it('does nothing when the order is the same, so opening a plan does not save it', () => {
    const s = open(plan('a', '1', '2'));
    const tagged = s.plan.data.frames.map((f) => ({
      ...f,
      chosen: false,
      selected: false,
    }));
    expect(plannerReducer(s, { type: 'REORDER', frames: tagged })).toBe(s);
  });

  it('stores a new order without the drag library tags', () => {
    const s = open(plan('a', '1', '2'));
    const [one, two] = s.plan.data.frames.map((f) => ({ ...f, chosen: false }));
    const after = plannerReducer(s, { type: 'REORDER', frames: [two, one] });
    expect(after.plan.data.frames.map((f) => f.id)).toEqual(['2', '1']);
    expect(after.plan.data.frames[0]).not.toHaveProperty('chosen');
    expect(after.dirty).toBe(true);
  });
});

describe('plannerReducer SET_PLACEMENT', () => {
  it('moves the open plan in the grid without touching its frames', () => {
    const s = open(plan('a', '1', '2'));
    const after = plannerReducer(s, {
      type: 'SET_PLACEMENT',
      placement: { feedOrder: 5, inFeed: true, feedChannel: 'me' },
    });
    expect(after.plan.data.frames).toBe(s.plan.data.frames);
    expect(after.plan.data).toMatchObject({ feedOrder: 5, feedChannel: 'me' });
    expect(after.dirty).toBe(true);
  });
});
