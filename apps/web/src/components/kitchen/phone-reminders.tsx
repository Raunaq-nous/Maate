// ============================================
// Maate Web — Reminders on this phone
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { pushState, PushState, turnOffPush, turnOnPush } from '@/lib/push';
import { useEffect, useState } from 'react';

const WORDS: Record<PushState, string> = {
  on: 'This phone reminds you, also when Maate is closed.',
  off: 'Get medicines, water and refills as a notification on this phone.',
  blocked: 'Notifications are blocked. Allow them for Maate in your phone settings.',
  install: 'On an iPhone, first add Maate to your Home Screen. Then open it from there.',
  unsupported: 'This browser cannot show reminders. Try Chrome.',
  'not-set-up': 'Phone reminders are not switched on for this server yet.',
};

export function PhoneReminders() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    pushState()
      .then(setState)
      .catch(() => setState('unsupported'));
  }, []);
  if (!state) return null;

  const change = async (to: () => Promise<PushState>) => {
    setBusy(true);
    setFailed(false);
    try {
      setState(await to());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t border-line pt-5" aria-live="polite">
      <p>{failed ? 'That did not work. Check your connection and try again.' : WORDS[state]}</p>
      {state === 'off' && (
        <Button className="mt-4" disabled={busy} onClick={() => change(turnOnPush)}>
          {busy ? 'One moment…' : 'Remind me on this phone'}
        </Button>
      )}
      {state === 'on' && (
        <Button
          className="mt-4"
          variant="outline"
          disabled={busy}
          onClick={() => change(turnOffPush)}
        >
          Turn off
        </Button>
      )}
    </div>
  );
}
