// ============================================
// Maate — Glasses of water today
// Counted on this device, starts again each morning
// ============================================

'use client';

import { useAuthStore } from '@/store/use-auth-store';
import { useCallback, useEffect, useState } from 'react';

export function useWater(goal: number) {
  const profile = useAuthStore((s) => s.selectedProfileId);
  const key = `maate-water:${profile ?? 'me'}:${new Date().toDateString()}`;
  const [glasses, setGlasses] = useState(0);

  useEffect(() => {
    setGlasses(Number(localStorage.getItem(key)) || 0);
  }, [key]);

  const add = useCallback(
    (n: number) =>
      setGlasses((g) => {
        const next = Math.max(0, Math.min(goal, g + n));
        localStorage.setItem(key, String(next));
        return next;
      }),
    [goal, key],
  );
  return { glasses, add };
}
