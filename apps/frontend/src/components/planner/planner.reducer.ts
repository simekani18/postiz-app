import {
  emptyPlan,
  Frame,
  Overlay,
  Plan,
  Song,
  Placement,
} from './planner.types';

// Pure state changes for the Planner: no fetching, no React.

export function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface PlannerState {
  plan: Plan;
  selectedFrameId?: string;
  selectedOverlayId?: string;
  dirty: boolean;
  saving: boolean;
  // The last save was refused. Autosave waits for the next edit to retry.
  saveFailed: boolean;
  // Changes every time another plan is opened, so a slow save of the previous
  // plan can be told apart from a save of the one on screen.
  session: number;
}

export function initialPlannerState(): PlannerState {
  return {
    plan: emptyPlan(),
    dirty: false,
    saving: false,
    saveFailed: false,
    session: 0,
  };
}

export type PlannerAction =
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
  | { type: 'SET_PLACEMENT'; placement: Placement }
  | { type: 'SAVING'; saving: boolean }
  | { type: 'SAVE_FAILED'; session: number }
  | { type: 'SAVED'; id: string; session: number; saved: Plan };

function mapFrames(plan: Plan, fn: (f: Frame) => Frame): Plan {
  return {
    ...plan,
    data: { ...plan.data, frames: plan.data.frames.map(fn) },
  };
}

export function plannerReducer(
  state: PlannerState,
  action: PlannerAction
): PlannerState {
  switch (action.type) {
    case 'LOAD':
      return {
        plan: action.plan,
        selectedFrameId: action.plan.data.frames[0]?.id,
        selectedOverlayId: undefined,
        dirty: false,
        saving: false,
        saveFailed: false,
        session: state.session + 1,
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
        saveFailed: false,
        session: state.session + 1,
      };
    case 'META':
      return {
        ...state,
        plan: { ...state.plan, ...action.patch },
        dirty: true,
        saveFailed: false,
      };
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
        saveFailed: false,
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
        saveFailed: false,
      };
    }
    case 'REORDER': {
      // The drag library reports the list once when it first appears, and tags
      // the items. Keep our own frame objects and ignore reports that change
      // nothing, otherwise just opening a plan would re-save it.
      const current = state.plan.data.frames;
      const byId = new Map(current.map((f) => [f.id, f]));
      const frames = action.frames.map((f) => byId.get(f.id) ?? f);
      if (
        frames.length === current.length &&
        frames.every((f, i) => f.id === current[i].id)
      ) {
        return state;
      }
      return {
        ...state,
        plan: { ...state.plan, data: { ...state.plan.data, frames } },
        dirty: true,
        saveFailed: false,
      };
    }
    case 'UPDATE_FRAME':
      return {
        ...mapFramesState(state, (f) =>
          f.id === action.id ? { ...f, ...action.patch } : f
        ),
        dirty: true,
        saveFailed: false,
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
        saveFailed: false,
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
        saveFailed: false,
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
        saveFailed: false,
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
        saveFailed: false,
      };
    case 'SELECT_OVERLAY':
      return { ...state, selectedOverlayId: action.id };
    case 'SET_SONG':
      return {
        ...state,
        plan: {
          ...state.plan,
          data: { ...state.plan.data, song: action.song },
        },
        dirty: true,
        saveFailed: false,
      };
    case 'SET_NOTES':
      return {
        ...state,
        plan: {
          ...state.plan,
          data: { ...state.plan.data, notes: action.notes },
        },
        dirty: true,
        saveFailed: false,
      };
    case 'SET_PLACEMENT':
      return {
        ...state,
        plan: {
          ...state.plan,
          data: { ...state.plan.data, ...action.placement },
        },
        dirty: true,
        saveFailed: false,
      };
    case 'SAVING':
      return { ...state, saving: action.saving, saveFailed: false };
    case 'SAVE_FAILED':
      return action.session === state.session
        ? { ...state, saving: false, saveFailed: true }
        : state;
    case 'SAVED':
      // A save that finishes after another plan was opened must not touch it.
      if (action.session !== state.session) {
        return state;
      }
      return {
        ...state,
        plan: state.plan.id ? state.plan : { ...state.plan, id: action.id },
        // Edits made while the save was running still need saving.
        dirty: state.plan !== action.saved,
        saving: false,
        saveFailed: false,
      };
    default:
      return state;
  }
}

function mapFramesState(
  state: PlannerState,
  fn: (f: Frame) => Frame
): PlannerState {
  return { ...state, plan: mapFrames(state.plan, fn) };
}
