'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { usePlanner } from './planner.store';
import { Placement, PlanRow } from './planner.types';
import { AccountFeed, layoutFeed, swapDates } from './feed.model';

const CHANNEL_KEY = 'planner-feed-channel';

// Loads one Instagram account's grid and saves changes made to it. Calendar
// posts only ever change date; plans only remember where they sit.
export function useAccountFeed(plans: PlanRow[]) {
  const fetch = useFetch();
  const { state, setPlacement } = usePlanner();
  const loadedPlanId = state.plan.id;
  const [feed, setFeed] = useState<AccountFeed | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [moved, setMoved] = useState<Record<string, Placement>>({});

  const load = useCallback(
    async (channelId?: string | null) => {
      setError('');
      try {
        const get = (id?: string | null) =>
          fetch(
            `/planner/feed${id ? `?channel=${encodeURIComponent(id)}` : ''}`
          );
        let res = await get(channelId);
        // The remembered account may have been disconnected since.
        if (res.status === 404 && channelId) {
          res = await get();
        }
        if (!res.ok) {
          throw new Error(String(res.status));
        }
        setFeed(await res.json());
      } catch {
        setError('Could not load your account. Try again in a moment.');
      }
    },
    [fetch]
  );

  useEffect(() => {
    load(window.localStorage.getItem(CHANNEL_KEY));
  }, [load]);

  const chooseChannel = useCallback(
    (id: string) => {
      window.localStorage.setItem(CHANNEL_KEY, id);
      setFeed(null);
      load(id);
    },
    [load]
  );

  // "update" only changes the date. It never queues or publishes a post.
  const saveDate = useCallback(
    async (id: string, date: string) => {
      const res = await fetch(`/posts/${id}/date`, {
        method: 'PUT',
        body: JSON.stringify({ date, action: 'update' }),
      });
      if (!res.ok) {
        throw new Error(String(res.status));
      }
    },
    [fetch]
  );

  const swap = useCallback(
    async (a: string, b: string) => {
      if (!feed || busy) {
        return;
      }
      const before = feed.upcoming;
      const after = swapDates(before, a, b);
      const dateOf = (list: typeof before, id: string) =>
        list.find((p) => p.id === id)!.publishDate;
      setError('');
      setBusy(true);
      setFeed({ ...feed, upcoming: after });
      try {
        await saveDate(a, dateOf(after, a));
        try {
          await saveDate(b, dateOf(after, b));
        } catch (err) {
          await saveDate(a, dateOf(before, a));
          throw err;
        }
      } catch {
        // Show what the calendar really holds now, not what we hoped for.
        await load(feed.channelId);
        setError('Could not swap those dates.');
      } finally {
        setBusy(false);
      }
    },
    [feed, busy, saveDate, load]
  );

  const place = useCallback(
    async (planId: string, placement: Placement) => {
      setError('');
      setMoved((m) => ({ ...m, [planId]: placement }));
      // The plan open in the editor has one writer: the editor's own autosave.
      if (planId === loadedPlanId) {
        setPlacement(placement);
        return;
      }
      try {
        // Start from the saved plan so an older copy never overwrites it.
        const res = await fetch(`/planner/plans/${planId}`);
        if (!res.ok) {
          throw new Error(String(res.status));
        }
        const { id, name, format, kind, data } = await res.json();
        const saved = await fetch('/planner/plans', {
          method: 'POST',
          body: JSON.stringify({
            id,
            name,
            format,
            kind,
            data: { ...data, ...placement },
          }),
        });
        if (!saved.ok) {
          throw new Error(String(saved.status));
        }
      } catch {
        setMoved(({ [planId]: _, ...rest }) => rest);
        setError('Could not save that position.');
      }
    },
    [fetch, loadedPlanId, setPlacement]
  );

  const layout = useMemo(
    () => (feed ? layoutFeed(feed, plans, moved) : null),
    [feed, plans, moved]
  );

  return { feed, layout, error, busy, chooseChannel, swap, place };
}
