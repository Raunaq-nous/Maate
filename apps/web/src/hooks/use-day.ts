// ============================================
// Maate — One day of reminders
// Shared by Today and The week
// ============================================

'use client';

import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import {
  Box,
  Camera,
  findLog,
  markTimes,
  Medicine,
  ReminderLog,
  timesTaken,
  todaysBoxes,
} from '@/lib/boxes';
import { useAuthStore } from '@/store/use-auth-store';
import { useCallback, useEffect, useMemo, useState } from 'react';

export interface Meal {
  id: string;
  mealType: string;
  scheduledTime: string;
  dietaryNotes?: string | null;
}
export interface Water {
  id: string;
  dailyGoalMl: number;
  glassSizeMl: number;
  activeStart: string;
  activeEnd: string;
  isActive: boolean;
}
/** The path the API expects for each kind of reminder. */
export type ReminderKind = 'medicine' | 'water' | 'meal';

const message = (err: any) => err.response?.data?.message || err.message;

export function useDay() {
  const { toast } = useToast();
  const profile = useAuthStore((s) => s.selectedProfileId);
  const [meds, setMeds] = useState<Medicine[]>([]);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [water, setWater] = useState<Water | null>(null);
  const [logs, setLogs] = useState<ReminderLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await apiClient.get('/reminders/active');
      const d = res.data.data;
      setMeds(d.meds ?? []);
      setMeals(d.meals ?? []);
      setWater(d.water?.isActive ? d.water : null);
      setLogs(d.logs ?? []);
      setFailed(false);
    } catch (err: any) {
      setFailed(true);
      toast({
        title: 'Error fetching reminders',
        description: message(err),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    refresh();
  }, [refresh, profile]);

  const boxes = useMemo(() => todaysBoxes(meds, logs, now), [meds, logs, now]);

  const send = useCallback(
    async (
      kind: ReminderKind,
      id: string,
      body: { response: string; notes?: string },
      done: { title: string; description: string },
      problem: string,
    ) => {
      // Show it at once, put it back if the server says no
      setLogs((prev) => {
        const old = findLog(prev, id);
        const at = new Date().toISOString();
        const next = { scheduledAt: at, ...old, ...body, reminderId: id, respondedAt: at };
        return old ? prev.map((l) => (l === old ? next : l)) : [...prev, next];
      });
      try {
        await apiClient.post(`/reminders/${kind}/${id}/log`, body);
        if (done.title) toast(done);
        return true;
      } catch (err: any) {
        await refresh();
        toast({ title: problem, description: message(err), variant: 'destructive' });
        return false;
      }
    },
    [refresh, toast],
  );

  /** Tick or untick some of a medicine's times. */
  const markMedicine = useCallback(
    (med: Medicine, times: string[], taken: boolean, quiet = false, camera?: Camera) =>
      send(
        'medicine',
        med.id,
        markTimes(med, findLog(logs, med.id), times, taken, camera),
        quiet
          ? { title: '', description: '' }
          : {
              title: taken ? 'Taken' : 'Put back',
              description: taken
                ? `${med.medicineName} is marked as taken.`
                : `${med.medicineName} is marked as not taken.`,
            },
        'Could not save that',
      ),
    [logs, send],
  );

  /** Open or close a whole box: every medicine in it. */
  const markBox = useCallback(
    async (box: Box, name: string) => {
      const taken = box.state !== 'taken';
      const byMed = new Map<string, { med: Medicine; times: string[] }>();
      for (const d of box.doses.filter((x) => x.taken !== taken)) {
        const e = byMed.get(d.med.id) ?? { med: d.med, times: [] };
        e.times.push(d.time);
        byMed.set(d.med.id, e);
      }
      const all = await Promise.all(
        [...byMed.values()].map((e) => markMedicine(e.med, e.times, taken, true)),
      );
      if (all.every(Boolean)) {
        toast({
          title: taken ? `The ${name.toLowerCase()} box is empty` : `${name} is full again`,
          description: taken ? 'Marked as taken.' : 'Marked as not taken.',
        });
      }
    },
    [markMedicine, toast],
  );

  const markOther = useCallback(
    (kind: 'water' | 'meal', id: string, title: string, taken: boolean) =>
      send(
        kind,
        id,
        { response: taken ? 'TAKEN' : 'SKIPPED' },
        { title: taken ? 'Done' : 'Put back', description: `${title} is updated.` },
        'Could not save that',
      ),
    [send],
  );

  const snooze = useCallback(
    (kind: ReminderKind, id: string, title: string) =>
      send(
        kind,
        id,
        { response: 'SNOOZED' },
        { title: 'Snoozed', description: `${title} snoozed for 15 minutes.` },
        'Snooze failed',
      ),
    [send],
  );

  const remove = useCallback(
    async (id: string) => {
      try {
        await apiClient.delete(`/reminders/${id}`);
        toast({ title: 'Deleted', description: 'Reminder removed.' });
        refresh();
      } catch (err: any) {
        toast({ title: 'Delete failed', description: message(err), variant: 'destructive' });
      }
    },
    [refresh, toast],
  );

  const statusOf = useCallback((id: string) => findLog(logs, id)?.response ?? null, [logs]);
  const takenTimes = useCallback((med: Medicine) => timesTaken(med, findLog(logs, med.id)), [logs]);

  return {
    meds,
    meals,
    water,
    logs,
    boxes,
    now,
    loading,
    failed,
    refresh,
    markBox,
    markMedicine,
    markOther,
    snooze,
    remove,
    statusOf,
    takenTimes,
  };
}
