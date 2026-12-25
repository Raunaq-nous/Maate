// ============================================
// Maate — Today's food, water, sugar and supply
// Kept on the server, so chat, Today and Daily always agree
// ============================================

'use client';

import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { useAuthStore } from '@/store/use-auth-store';
import { useCallback, useEffect, useState } from 'react';

export interface Daily {
  date: string;
  plan: {
    tracks: string[];
    activity: string;
    dailyKcal: number | null;
    sugarBeforeMax: number | null;
    sugarAfterMax: number | null;
    dietNotes: string | null;
  };
  food: {
    items: {
      id: string;
      name: string;
      quantity: number;
      unit: string;
      kcal: number;
      estimated: boolean;
    }[];
    kcal: number;
    target: number | null;
    source: 'OWN' | 'ESTIMATE' | null;
    missing: string[];
  };
  water: { ml: number; goalMl: number; glassMl: number; ownGoal: boolean };
  sugar: {
    id: string;
    value: number;
    status: string;
    when: string | null;
    at: string;
    today: boolean;
  }[];
  supply: {
    id: string;
    name: string;
    dosage: string | null;
    stockUnits: number | null;
    unitsPerDose: number;
    expiresOn: string | null;
    daysLeft: number | null;
    expired: boolean;
    order: boolean;
  }[];
}

export function useDaily() {
  const { toast } = useToast();
  const profile = useAuthStore((s) => s.selectedProfileId);
  const [data, setData] = useState<Daily | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await apiClient.get('/daily');
      setData(res.data.data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    setData(null);
    refresh();
  }, [refresh, profile]);

  /** Send something, then show the new day. Gives back the answer, or null when it failed. */
  const send = useCallback(
    async (method: 'post' | 'put' | 'delete', path: string, body?: object) => {
      try {
        const res = await apiClient.request({ method, url: path, data: body });
        await refresh();
        return res.data;
      } catch (err: any) {
        const m = err.response?.data?.message;
        toast({
          title: 'Not saved',
          description: (Array.isArray(m) ? m[0] : m) || 'The connection did not work. Try again.',
          variant: 'destructive',
        });
        return null;
      }
    },
    [refresh, toast],
  );

  return { data, failed, refresh, send };
}
