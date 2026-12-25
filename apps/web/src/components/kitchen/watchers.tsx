// ============================================
// Maate Web — Who hears about a missed dose
// You ask, they say yes, and either of you can stop it
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import apiClient from '@/lib/api';
import { useAuthStore } from '@/store/use-auth-store';
import { useEffect, useState } from 'react';

interface Person {
  id: string;
  name: string;
  email?: string;
  accepted: boolean;
}
interface Lists {
  mine: Person[];
  others: Person[];
}

function useWatchers() {
  const [lists, setLists] = useState<Lists | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (what: () => Promise<any>) => {
    setBusy(true);
    setProblem('');
    try {
      setLists((await what()).data.data);
      return true;
    } catch (e: any) {
      const said = e.response?.data?.message;
      setProblem(typeof said === 'string' ? said : 'That did not work. Try again.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    run(() => apiClient.get('/family/watchers'));
  }, []);
  return { lists, problem, busy, run };
}

/** On The week: people I chose */
export function MyWatchers() {
  const { lists, problem, busy, run } = useWatchers();
  const [email, setEmail] = useState('');
  const { user, selectedProfileId } = useAuthStore();
  if (selectedProfileId && user && selectedProfileId !== user.id)
    return (
      <p className="border-t border-line pt-5">
        If a dose is not marked after 30 minutes, whoever manages this profile and its helpers are
        told.
      </p>
    );

  return (
    <div className="border-t border-line pt-5">
      <p>
        If a dose is not marked after 15 minutes, I remind you again. After 30 minutes I tell the
        people here. They hear the time, not the medicine.
      </p>
      <ul className="rows mt-4">
        {lists?.mine.map((p) => (
          <li key={p.id} className="row">
            <span className="min-w-0 flex-1">
              <span className="block truncate">{p.name}</span>
              <span className="small">
                {p.accepted ? 'Hears about missed doses' : 'Has not said yes yet'}
              </span>
            </span>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              aria-label={`Remove ${p.name}`}
              onClick={() => run(() => apiClient.delete(`/family/watchers/${p.id}`))}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="mt-5 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => apiClient.post('/family/watchers', { email }))) setEmail('');
        }}
      >
        <Field
          label="Their email in Maate"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Button type="submit" variant="outline" disabled={busy || !email}>
          Ask them
        </Button>
      </form>
      {problem && (
        <p className="mt-3" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}

/** On Family: people who chose me */
export function WatchedByMe() {
  const { lists, problem, busy, run } = useWatchers();
  if (!lists?.others.length) return null;
  return (
    <div className="mt-10 max-w-[640px]">
      <h2 className="h2 mb-3">You look out for them</h2>
      <ul className="rows">
        {lists.others.map((p) => (
          <li key={p.id} className="row flex-wrap">
            <span className="min-w-0 flex-1 basis-60">
              <span className="h3 block">{p.name}</span>
              <span className="small block">
                {p.accepted
                  ? 'You are told when a medicine is not marked as taken.'
                  : `${p.email} asks you to be told when a medicine is not taken.`}
              </span>
            </span>
            {!p.accepted && (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => run(() => apiClient.post(`/family/watchers/${p.id}/accept`))}
              >
                Yes, tell me
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => run(() => apiClient.delete(`/family/watchers/${p.id}`))}
            >
              {p.accepted ? 'Stop' : 'No'}
            </Button>
          </li>
        ))}
      </ul>
      {problem && (
        <p className="mt-3" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
