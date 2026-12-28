'use client';

import React, { FC, useCallback, useEffect, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { PlannerProvider, usePlanner } from './planner.store';
import {
  emptyPlan,
  Plan,
  PlanFormat,
  PlanKind,
  PlanRow,
  SCHEMA_VERSION,
} from './planner.types';
import { CanvasPreview } from './canvas.preview';
import { FrameStrip } from './frame.strip';
import { ImmichBrowser } from './immich.browser';
import { FrameInspector } from './frame.inspector';
import { SongPicker } from './song.picker';
import { FeedGrid } from './feed.grid';
import { PreviewProvider, usePreview } from './fullscreen.preview';
import {
  IconGrid,
  IconImage,
  IconLayout,
  IconMusic,
  IconPlus,
  IconTrash,
  IconType,
} from './planner.icons';

const FORMATS: PlanFormat[] = ['9:16', '4:5', '1:1'];
const KINDS: PlanKind[] = ['story', 'post', 'reel'];
type Tab = 'media' | 'edit' | 'music';
type View = 'editor' | 'feed';

const Workspace: FC<{
  plans: PlanRow[];
  reload: () => void;
  openPlan: (id: string) => void;
}> = ({ plans, reload, openPlan }) => {
  const fetch = useFetch();
  const { state, load, setMeta } = usePlanner();
  const { pointAt } = usePreview();
  const { plan, saving, dirty, saveFailed } = state;
  const [tab, setTab] = useState<Tab>('media');

  const deletePlan = useCallback(
    async (id: string) => {
      await fetch(`/planner/plans/${id}`, { method: 'DELETE' });
      if (plan.id === id) {
        load(emptyPlan(), { discardEdits: true });
      }
      reload();
    },
    [fetch, load, plan.id, reload]
  );

  const status = saveFailed
    ? 'Could not save'
    : saving
    ? 'Saving…'
    : dirty
    ? 'Unsaved changes'
    : 'Saved';

  return (
    <div className="flex gap-[14px] h-[calc(100vh-150px)] min-h-[560px]">
      {/* Left: plans */}
      <div className="w-[210px] shrink-0 flex flex-col bg-newBgColorInner rounded-[12px] overflow-hidden">
        <button
          onClick={() => load(emptyPlan())}
          className="flex items-center gap-[6px] justify-center m-[10px] py-[9px] rounded-[8px] bg-forth text-white text-[13px]"
        >
          <IconPlus size={16} /> New plan
        </button>
        <div className="flex-1 overflow-auto px-[8px] pb-[8px] flex flex-col gap-[4px]">
          {plans.map((p) => (
            <div
              key={p.id}
              className={`group flex items-center gap-[6px] p-[8px] rounded-[8px] cursor-pointer ${
                plan.id === p.id ? 'bg-forth/20' : 'hover:bg-newColColor'
              }`}
              onClick={() => openPlan(p.id)}
            >
              <div className="min-w-0 flex-1">
                <div className="text-[13px] truncate">{p.name}</div>
                <div className="text-[11px] text-textColor/50">
                  {p.format} · {p.kind}
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deletePlan(p.id);
                }}
                className="opacity-0 group-hover:opacity-100 text-textColor/50 hover:text-red-400"
              >
                <IconTrash size={14} />
              </button>
            </div>
          ))}
          {!plans.length && (
            <div className="text-[12px] text-textColor/40 p-[8px]">
              No plans yet.
            </div>
          )}
        </div>
      </div>

      {/* Center: canvas */}
      <div
        className="flex-1 flex flex-col bg-newBgColorInner rounded-[12px] p-[14px] min-w-0"
        onMouseEnter={() => pointAt(null)}
      >
        <div className="flex items-center gap-[10px] mb-[12px]">
          <input
            value={plan.name}
            onChange={(e) => setMeta({ name: e.target.value })}
            className="bg-transparent text-[15px] font-medium outline-none border-b border-transparent focus:border-newColColor flex-1 min-w-0"
          />
          <div className="flex gap-[4px] bg-newColColor rounded-[8px] p-[3px]">
            {KINDS.map((k) => (
              <button
                key={k}
                onClick={() => setMeta({ kind: k })}
                className={`px-[10px] py-[5px] rounded-[6px] text-[12px] capitalize ${
                  plan.kind === k ? 'bg-forth text-white' : 'text-textColor/70'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="flex gap-[4px] bg-newColColor rounded-[8px] p-[3px]">
            {FORMATS.map((f) => (
              <button
                key={f}
                onClick={() => setMeta({ format: f })}
                className={`px-[10px] py-[5px] rounded-[6px] text-[12px] ${
                  plan.format === f
                    ? 'bg-forth text-white'
                    : 'text-textColor/70'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-textColor/50 w-[110px] text-right">
            {status}
          </span>
        </div>

        <div className="flex-1 overflow-auto flex items-start justify-center pt-[4px]">
          <CanvasPreview />
        </div>

        <div className="mt-[10px]">
          <FrameStrip />
        </div>
      </div>

      {/* Right: tools */}
      <div className="w-[300px] shrink-0 flex flex-col bg-newBgColorInner rounded-[12px] overflow-hidden">
        <div className="flex border-b border-newColColor">
          {(
            [
              ['media', 'Media', <IconImage key="m" size={15} />],
              ['edit', 'Edit', <IconLayout key="e" size={15} />],
              ['music', 'Music', <IconMusic key="s" size={15} />],
            ] as [Tab, string, React.ReactNode][]
          ).map(([key, label, icon]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex-1 flex items-center justify-center gap-[6px] py-[11px] text-[12px] ${
                tab === key
                  ? 'text-textColor border-b-2 border-forth'
                  : 'text-textColor/55'
              }`}
            >
              {icon} {label}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-hidden">
          {tab === 'media' && <ImmichBrowser />}
          {tab === 'edit' && <FrameInspector />}
          {tab === 'music' && <SongPicker />}
        </div>
      </div>
    </div>
  );
};

const PlannerInner: FC<{
  plans: PlanRow[];
  reload: () => void;
}> = ({ plans, reload }) => {
  const fetch = useFetch();
  const { load } = usePlanner();
  const [view, setView] = useState<View>('editor');

  const openPlan = useCallback(
    async (id: string) => {
      const res = await fetch(`/planner/plans/${id}`);
      if (!res.ok) return;
      const row = await res.json();
      const loaded: Plan = {
        id: row.id,
        name: row.name,
        format: row.format,
        kind: row.kind,
        data: {
          schemaVersion: row.data?.schemaVersion ?? SCHEMA_VERSION,
          frames: row.data?.frames ?? [],
          song: row.data?.song,
          notes: row.data?.notes,
          feedChannel: row.data?.feedChannel,
          feedOrder: row.data?.feedOrder,
          inFeed: row.data?.inFeed,
        },
      };
      load(loaded);
    },
    [fetch, load]
  );

  return (
    <div className="p-[12px]">
      <div className="flex items-center gap-[10px] mb-[12px]">
        <IconType size={18} />
        <h1 className="text-[17px] font-medium">Planner</h1>
        <span className="text-[12px] text-textColor/50 flex-1 min-w-0 truncate">
          Plan posts &amp; stories from your photo library — preview only,
          nothing is posted. Space bar for full screen.
        </span>
        <div className="flex gap-[4px] bg-newColColor rounded-[8px] p-[3px] shrink-0">
          {(
            [
              ['editor', 'Editor', <IconLayout key="e" size={14} />],
              ['feed', 'Feed', <IconGrid key="f" size={14} />],
            ] as [View, string, React.ReactNode][]
          ).map(([key, label, icon]) => (
            <button
              key={key}
              onClick={() => setView(key)}
              className={`flex items-center gap-[5px] px-[12px] py-[5px] rounded-[6px] text-[12px] ${
                view === key ? 'bg-forth text-white' : 'text-textColor/70'
              }`}
            >
              {icon} {label}
            </button>
          ))}
        </div>
      </div>

      {view === 'editor' ? (
        <PreviewProvider>
          <Workspace plans={plans} reload={reload} openPlan={openPlan} />
        </PreviewProvider>
      ) : (
        <FeedGrid
          plans={plans}
          openPlan={(id) => {
            setView('editor');
            openPlan(id);
          }}
        />
      )}
    </div>
  );
};

export const PlannerComponent: FC = () => {
  const fetch = useFetch();
  const [plans, setPlans] = useState<PlanRow[]>([]);

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/planner/plans');
      if (res.ok) {
        setPlans(await res.json());
      }
    } catch {
      /* ignore */
    }
  }, [fetch]);

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <PlannerProvider onSaved={reload}>
      <PlannerInner plans={plans} reload={reload} />
    </PlannerProvider>
  );
};
