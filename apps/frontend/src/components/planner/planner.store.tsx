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
  emptyPlan,
  Frame,
  ImmichAsset,
  Overlay,
  Plan,
  PlanFormat,
  PlanKind,
  SCHEMA_VERSION,
  Song,
} from './planner.types';

const REEL_BEAT_MS = 2500;

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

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
      isVideo && clipMs ? [{ id: uid('s'), inMs: 0, outMs: clipMs }] : undefined,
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

// A fresh plan assembled from a selection. Reels go 9:16, carousels 4:5.
export function draftPlanFromAssets(
  assets: ImmichAsset[],
  kind: Extract<PlanKind, 'reel' | 'post'>
): Plan {
  return {
    name:
      kind === 'reel' ? 'Reel from selection' : 'Carousel from selection',
    format: kind === 'reel' ? '9:16' : '4:5',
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

interface State {
  plan: Plan;
  selectedFrameId?: string;
  selectedOverlayId?: string;
  dirty: boolean;
  saving: boolean;
}

type Action =
  | { type: 'LOAD'; plan: Plan }
  | { type: 'DRAFT'; plan: Plan }
  | { type: 'META'; patch: Partial<Pick<Plan, 'name' | 'format' | 'kind'>> }
  | { type: 'ADD_FRAMES'; frames: Frame[] }
  | { type: 'REMOVE_FRAME'; id: string }
  | { type: 'REORDER'; frames: Frame[] }
  | { type: 'UPDATE_FRAME'; id: string; patch: Partial<Frame> }
  | { type: 'DUPLICATE_FRAME'; id: string }
  | { type: 'SELECT_FRAME'; id?: string }
  | { type: 'ADD_OVERLAY'; frameId: string; overlay: Overlay }
  | {
      type: 'UPDATE_OVERLAY';
      frameId: string;
      overlayId: string;
      patch: Partial<Overlay>;
    }
  | { type: 'REMOVE_OVERLAY'; frameId: string; overlayId: string }
  | { type: 'SELECT_OVERLAY'; id?: string }
  | { type: 'SET_SONG'; song?: Song }
  | { type: 'SET_NOTES'; notes: string }
  | { type: 'SAVING'; saving: boolean }
  | { type: 'SAVED'; id: string };

function mapFrames(plan: Plan, fn: (f: Frame) => Frame): Plan {
  return {
    ...plan,
    data: { ...plan.data, frames: plan.data.frames.map(fn) },
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'LOAD':
      return {
        plan: action.plan,
        selectedFrameId: action.plan.data.frames[0]?.id,
        selectedOverlayId: undefined,
        dirty: false,
        saving: false,
      };
    // Like LOAD but for a freshly-built draft that has never been saved: mark
    // dirty so the debounced autosave persists it immediately.
    case 'DRAFT':
      return {
        plan: action.plan,
        selectedFrameId: action.plan.data.frames[0]?.id,
        selectedOverlayId: undefined,
        dirty: true,
        saving: false,
      };
    case 'META':
      return { ...state, plan: { ...state.plan, ...action.patch }, dirty: true };
    case 'ADD_FRAMES':
      return {
        ...state,
        plan: {
          ...state.plan,
          data: {
            ...state.plan.data,
            frames: [...state.plan.data.frames, ...action.frames],
          },
        },
        selectedFrameId:
          state.selectedFrameId || action.frames[0]?.id || undefined,
        dirty: true,
      };
    case 'REMOVE_FRAME': {
      const frames = state.plan.data.frames.filter((f) => f.id !== action.id);
      return {
        ...state,
        plan: { ...state.plan, data: { ...state.plan.data, frames } },
        selectedFrameId:
          state.selectedFrameId === action.id
            ? frames[0]?.id
            : state.selectedFrameId,
        dirty: true,
      };
    }
    case 'REORDER':
      return {
        ...state,
        plan: {
          ...state.plan,
          data: { ...state.plan.data, frames: action.frames },
        },
        dirty: true,
      };
    case 'UPDATE_FRAME':
      return {
        ...mapFramesState(state, (f) =>
          f.id === action.id ? { ...f, ...action.patch } : f
        ),
        dirty: true,
      };
    case 'DUPLICATE_FRAME': {
      const src = state.plan.data.frames.find((f) => f.id === action.id);
      if (!src) return state;
      const copy: Frame = {
        ...src,
        id: uid('f'),
        overlays: src.overlays.map((o) => ({ ...o, id: uid('o') })),
      };
      const idx = state.plan.data.frames.findIndex((f) => f.id === action.id);
      const frames = [...state.plan.data.frames];
      frames.splice(idx + 1, 0, copy);
      return {
        ...state,
        plan: { ...state.plan, data: { ...state.plan.data, frames } },
        selectedFrameId: copy.id,
        dirty: true,
      };
    }
    case 'SELECT_FRAME':
      return {
        ...state,
        selectedFrameId: action.id,
        selectedOverlayId: undefined,
      };
    case 'ADD_OVERLAY':
      return {
        ...mapFramesState(state, (f) =>
          f.id === action.frameId
            ? { ...f, overlays: [...f.overlays, action.overlay] }
            : f
        ),
        selectedOverlayId: action.overlay.id,
        dirty: true,
      };
    case 'UPDATE_OVERLAY':
      return {
        ...mapFramesState(state, (f) =>
          f.id === action.frameId
            ? {
                ...f,
                overlays: f.overlays.map((o) =>
                  o.id === action.overlayId ? { ...o, ...action.patch } : o
                ),
              }
            : f
        ),
        dirty: true,
      };
    case 'REMOVE_OVERLAY':
      return {
        ...mapFramesState(state, (f) =>
          f.id === action.frameId
            ? {
                ...f,
                overlays: f.overlays.filter((o) => o.id !== action.overlayId),
              }
            : f
        ),
        selectedOverlayId:
          state.selectedOverlayId === action.overlayId
            ? undefined
            : state.selectedOverlayId,
        dirty: true,
      };
    case 'SELECT_OVERLAY':
      return { ...state, selectedOverlayId: action.id };
    case 'SET_SONG':
      return {
        ...state,
        plan: { ...state.plan, data: { ...state.plan.data, song: action.song } },
        dirty: true,
      };
    case 'SET_NOTES':
      return {
        ...state,
        plan: {
          ...state.plan,
          data: { ...state.plan.data, notes: action.notes },
        },
        dirty: true,
      };
    case 'SAVING':
      return { ...state, saving: action.saving };
    case 'SAVED':
      return {
        ...state,
        plan: { ...state.plan, id: action.id },
        dirty: false,
        saving: false,
      };
    default:
      return state;
  }
}

function mapFramesState(state: State, fn: (f: Frame) => Frame): State {
  return { ...state, plan: mapFrames(state.plan, fn) };
}

interface PlannerContextValue {
  state: State;
  load: (plan: Plan) => void;
  setMeta: (patch: Partial<Pick<Plan, 'name' | 'format' | 'kind'>>) => void;
  addAssets: (assets: ImmichAsset[], albumName?: string) => void;
  draftFromAssets: (
    assets: ImmichAsset[],
    kind: Extract<PlanKind, 'reel' | 'post'>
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
  onSaved?: (summary: { id: string; name: string }) => void;
}

const PlannerContext = createContext<PlannerContextValue | null>(null);

export const PlannerProvider: React.FC<{
  children: React.ReactNode;
  onSaved?: (summary: { id: string; name: string }) => void;
}> = ({ children, onSaved }) => {
  const fetch = useFetch();
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    plan: emptyPlan(),
    dirty: false,
    saving: false,
  }));

  const saveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const planRef = useRef(state.plan);
  planRef.current = state.plan;

  // Debounced autosave whenever the plan changes. Scratchpad semantics: we
  // persist the recipe JSON, never any media.
  useEffect(() => {
    if (!state.dirty) {
      return;
    }
    if (saveRef.current) {
      clearTimeout(saveRef.current);
    }
    saveRef.current = setTimeout(async () => {
      const plan = planRef.current;
      dispatch({ type: 'SAVING', saving: true });
      try {
        const res = await fetch('/planner/plans', {
          method: 'POST',
          body: JSON.stringify(plan),
        });
        const saved = await res.json();
        if (saved?.id) {
          dispatch({ type: 'SAVED', id: saved.id });
          onSaved?.({ id: saved.id, name: saved.name });
        } else {
          dispatch({ type: 'SAVING', saving: false });
        }
      } catch {
        dispatch({ type: 'SAVING', saving: false });
      }
    }, 1200);
    return () => {
      if (saveRef.current) {
        clearTimeout(saveRef.current);
      }
    };
  }, [state.plan, state.dirty, fetch, onSaved]);

  const value = useMemo<PlannerContextValue>(
    () => ({
      state,
      load: (plan) => dispatch({ type: 'LOAD', plan }),
      setMeta: (patch) => dispatch({ type: 'META', patch }),
      addAssets: (assets, albumName) =>
        dispatch({
          type: 'ADD_FRAMES',
          frames: assets.map((a) => makeFrameFromAsset(a, albumName)),
        }),
      draftFromAssets: (assets, kind) =>
        dispatch({ type: 'DRAFT', plan: draftPlanFromAssets(assets, kind) }),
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
      onSaved,
    }),
    [state, fetch, onSaved]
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
