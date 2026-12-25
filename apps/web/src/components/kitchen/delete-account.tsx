// ============================================
// Maate Web — Leaving
// Deletes the signed-in account, never the family profile that happens to be open
// ============================================

'use client';

import { Section } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import apiClient from '@/lib/api';
import { useAuthStore } from '@/store/use-auth-store';
import Link from 'next/link';
import { useState } from 'react';

const PHRASE = 'DELETE MY ACCOUNT';

export function DeleteAccount() {
  const { user, logout } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [phrase, setPhrase] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiClient.post('/compliance/erasure', { confirmation: PHRASE, password });
      logout();
      window.location.href = '/login';
    } catch (err: any) {
      const m = err.response?.data?.message;
      setError((Array.isArray(m) ? m[0] : m) || 'That did not work. Please try again.');
      setBusy(false);
    }
  };

  return (
    <Section title="Delete my account" className="max-w-[1000px]">
      <div className="border-t border-line pt-6">
        <p className="max-w-[44em]">
          This deletes the account of {user?.email}: every paper, reading, reminder and
          conversation, your voice, and the family profiles you made. It cannot be undone. To keep a
          copy, use Export Vault in{' '}
          <Link href="/records" className="link">
            Papers
          </Link>{' '}
          first.
        </p>
        {!open ? (
          <Button variant="destructive" className="mt-6" onClick={() => setOpen(true)}>
            Delete my account
          </Button>
        ) : (
          <form onSubmit={remove} className="mt-6 max-w-md space-y-5">
            <Field
              label="Your password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={error}
            />
            <Field
              label={`Type ${PHRASE}`}
              autoComplete="off"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
            />
            <div className="flex flex-wrap gap-3">
              <Button
                type="submit"
                variant="destructive"
                disabled={busy || !password || phrase.trim().toUpperCase() !== PHRASE}
              >
                {busy ? 'Deleting...' : 'Delete everything'}
              </Button>
              <Button variant="ghost" type="button" onClick={() => setOpen(false)} disabled={busy}>
                Keep my account
              </Button>
            </div>
          </form>
        )}
      </div>
    </Section>
  );
}
