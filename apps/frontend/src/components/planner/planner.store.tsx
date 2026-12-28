'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import {
  DEFAULT_FRAME_MS,
  Frame,
  ImmichAsset,
  Overlay,
  Placement,
  Plan,
  PlanKind,
  SCHEMA_VERSION,
  Song,
} from './planner.types';
import {
  initialPlannerState,
  plannerReducer,
  PlannerState,
  uid,
} from './planner.reducer';

const REEL_BEAT_MS = 2500;
const AUTOSAVE_MS = 1200;

export function makeFrameFromAsset(
  asset: ImmichAsset,
  albumName?: string
): Frame {
  const isVideo = asset.type === 'VIDEO';
  const clipMs = isVideo && asset.durationMs ? asset.durationMs : 0;
  return {
    id: uid('f'),
    assetId: asset.id,
    assetType: asset.type,
    durationMs: isVideo && clipMs ? clipMs : DEFAULT_FRAME_MS,
    fit: 'cover',
    background: '#000000',
    albumName,
    // A fresh video starts with one keeper segment spanning the whole clip.
    segments:
      isVideo && clipMs
        ? [{ id: uid('s'), inMs: 0, outMs: clipMs }]
        : undefined,
    overlays: [],
  };
}

export function makeSegment(inMs: number, outMs: number) {
  return { id: uid('s'), inMs, outMs };
}

// Build frames for a brand-new draft from a user-chosen selection of assets.
// For reels every video is pre-cut to a short opening beat so the draft reads
// tight on first preview; carousels keep each asset as a still.
export function draftFramesFromAssets(
  assets: ImmichAsset[],
  kind: PlanKind
): Frame[] {
  return assets.map((a) => {
    const f = makeFrameFromAsset(a);
    if (kind === 'reel' && f.assetType === 'VIDEO' && f.durationMs) {
      const beat = Math.min(REEL_BEAT_MS, f.durationMs);
      f.segments = [{ id: uid('s'), inMs: 0, outMs: beat }];
    }
    return f;
  });
}

const DRAFT_NAMES: Record<PlanKind, string> = {
  story: 'Story from selection',
  reel: 'Reel from selection',
  post: 'Carousel from selection',
};

// A fresh plan assembled from a selection. Stories and reels go 9:16,
// carousels 4:5.
export function draftPlanFromAssets(
  assets: ImmichAsset[],
  kind: PlanKind,
  name?: string
): Plan {
  return {
    name: name || DRAFT_NAMES[kind],
    format: kind === 'post' ? '4:5' : '9:16',
    kind,
    data: {
      schemaVersion: SCHEMA_VERSION,
      frames: draftFramesFromAssets(assets, kind),
      inFeed: true,
    },
  };
}

export function makeOverlay(): Overlay {
  return {
    id: uid('o'),
    text: 'Double-click to edit',
    xPct: 12,
    yPct: 44,
    sizePct: 7,
    fontKey: 'sans',
    color: '#ffffff',
    align: 'left',
    weight: 'bold',
    widthPct: 76,
  };
}

interface PlannerContextValue {
  state: PlannerState;
  // Pending edits are saved first, unless they belong to a deleted plan.
  load: (plan: Plan, options?: { discardEdits?: boolean }) => void;
  setMeta: (patch: Partial<Pick<Plan, 'name' | 'format' | 'kind'>>) => void;
  addAssets: (assets: ImmichAsset[], albumName?: string) => void;
  draftFromAssets: (
    assets: ImmichAsset[],
    kind: PlanKind,
    name?: string
  ) => void;
  removeFrame: (id: string) => void;
  reorder: (frames: Frame[]) => void;
  updateFrame: (id: string, patch: Partial<Frame>) => void;
  duplicateFrame: (id: string) => void;
  selectFrame: (id?: string) => void;
  addOverlay: (frameId: string) => void;
  updateOverlay: (
    frameId: string,
    overlayId: string,
    patch: Partial<Overlay>
  ) => void;
  removeOverlay: (frameId: string, overlayId: string) => void;
  selectOverlay: (id?: string) => void;
  setSong: (song?: Song) => void;
  setNotes: (notes: string) => void;
  // Where the open plan sits in the feed grid.
  setPlacement: (placement: Placement) => void;
  onSaved?: (summary: { id: string; name: string }) => void;
}

const PlannerContext = createContext<PlannerContextValue | null>(null);

export const PlannerProvider: React.FC<{
  children: React.ReactNode;
  onSaved?: (summary: { id: string; name: string }) => void;
}> = ({ children, onSaved }) => {
  const fetch = useFetch();
  const [state, dispatch] = useReducer(
    plannerReducer,
    undefined,
    initialPlannerState
  );

  const stateRef = useRef(state);
  stateRef.current = state;

  // Saves run one after another, so an older version can never land on top of
  // a newer one. Ids of brand-new plans are kept per session, so a second save
  // of the same new plan updates it instead of creating a copy.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const newIdsRef = useRef(new Map<number, string>());
  const lastQueuedRef = useRef<Plan | null>(null);

  const save = useCallback(
    (plan: Plan, session: number) => {
      lastQueuedRef.current = plan;
      queueRef.current = queueRef.current.then(async () => {
        const id = plan.id ?? newIdsRef.current.get(session);
        try {
          const res = await fetch('/planner/plans', {
            method: 'POST',
            body: JSON.stringify({ ...plan, id }),
          });
          const saved = res.ok ? await res.json() : null;
          if (!saved?.id) {
            dispatch({ type: 'SAVE_FAILED', session });
            return;
          }
          newIdsRef.current.set(session, saved.id);
          dispatch({ type: 'SAVED', id: saved.id, session, saved: plan });
          onSaved?.({ id: saved.id, name: saved.name });
        } catch {
          dispatch({ type: 'SAVE_FAILED', session });
        }
      });
    },
    [fetch, onSaved]
  );

  // Debounced autosave whenever the plan changes. Scratchpad semantics: we
  // persist the recipe JSON, never any media.
  useEffect(() => {
    if (!state.dirty || state.saving || state.saveFailed) {
      return;
    }
    const timer = setTimeout(() => {
      dispatch({ type: 'SAVING', saving: true });
      save(state.plan, state.session);
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [
    state.plan,
    state.session,
    state.dirty,
    state.saving,
    state.saveFailed,
    save,
  ]);

  // Save pending edits before another plan takes the screen.
  const saveBeforeLeaving = useCallback(() => {
    const { plan, session, dirty } = stateRef.current;
    if (dirty && plan !== lastQueuedRef.current) {
      save(plan, session);
    }
  }, [save]);

  const value = useMemo<PlannerContextValue>(
    () => ({
      state,
      load: (plan, options) => {
        if (!options?.discardEdits) {
          saveBeforeLeaving();
        }
        dispatch({ type: 'LOAD', plan });
      },
      setMeta: (patch) => dispatch({ type: 'META', patch }),
      addAssets: (assets, albumName) =>
        dispatch({
          type: 'ADD_FRAMES',
          frames: assets.map((a) => makeFrameFromAsset(a, albumName)),
        }),
      draftFromAssets: (assets, kind, name) => {
        saveBeforeLeaving();
        dispatch({
          type: 'DRAFT',
          plan: draftPlanFromAssets(assets, kind, name),
        });
      },
      removeFrame: (id) => dispatch({ type: 'REMOVE_FRAME', id }),
      reorder: (frames) => dispatch({ type: 'REORDER', frames }),
      updateFrame: (id, patch) => dispatch({ type: 'UPDATE_FRAME', id, patch }),
      duplicateFrame: (id) => dispatch({ type: 'DUPLICATE_FRAME', id }),
      selectFrame: (id) => dispatch({ type: 'SELECT_FRAME', id }),
      addOverlay: (frameId) =>
        dispatch({ type: 'ADD_OVERLAY', frameId, overlay: makeOverlay() }),
      updateOverlay: (frameId, overlayId, patch) =>
        dispatch({ type: 'UPDATE_OVERLAY', frameId, overlayId, patch }),
      removeOverlay: (frameId, overlayId) =>
        dispatch({ type: 'REMOVE_OVERLAY', frameId, overlayId }),
      selectOverlay: (id) => dispatch({ type: 'SELECT_OVERLAY', id }),
      setSong: (song) => dispatch({ type: 'SET_SONG', song }),
      setNotes: (notes) => dispatch({ type: 'SET_NOTES', notes }),
      setPlacement: (placement) =>
        dispatch({ type: 'SET_PLACEMENT', placement }),
      onSaved,
    }),
    [state, saveBeforeLeaving, onSaved]
  );

  return (
    <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>
  );
};

export function usePlanner(): PlannerContextValue {
  const ctx = useContext(PlannerContext);
  if (!ctx) {
    throw new Error('usePlanner must be used inside PlannerProvider');
  }
  return ctx;
}
