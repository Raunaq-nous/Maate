// ============================================
// Maate Web — Right now
// What the companion would say first: medicines, sugar, food, water, papers
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import apiClient from '@/lib/api';
import { useAuthStore } from '@/store/use-auth-store';
import { Volume2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

interface Line {
  kind: string;
  text: string;
  urgent?: boolean;
  action?: { label: string; href?: string; say?: string };
}

/** `said` changes after every message, so the list is never behind the conversation */
export function RightNow({
  said,
  onSay,
  onRead,
}: {
  said: unknown;
  onSay: (text: string) => void;
  onRead: (text: string) => void;
}) {
  const profile = useAuthStore((s) => s.selectedProfileId);
  const [lines, setLines] = useState<Line[] | null>(null);
  useEffect(() => {
    let on = true;
    apiClient
      .get('/daily/now')
      .then((r) => on && setLines(r.data.data))
      .catch(() => on && setLines(null));
    return () => {
      on = false;
    };
  }, [profile, said]);
  if (!lines) return null;

  return (
    <section aria-label="Right now" className="mb-8">
      <div className="flex items-center justify-between gap-4">
        <h2 className="h2">{lines.length ? 'Right now' : 'Everything is done for now'}</h2>
        {lines.length > 0 && (
          <button
            type="button"
            className="inline-flex min-h-[44px] items-center gap-2 text-soft hover:text-ink"
            onClick={() => onRead(lines.map((l) => l.text).join(' '))}
          >
            <Volume2 size={19} aria-hidden="true" />
            Read it to me
          </button>
        )}
      </div>
      <ul className="rows mt-3">
        {lines.map((l) => (
          <li key={l.kind + l.text} className="row !py-2.5">
            <span className="min-w-0 flex-1">
              {l.urgent && <span className="tag bad mr-2">Now</span>}
              {l.text}
            </span>
            {l.action &&
              (l.action.href ? (
                <Button asChild size="sm" variant={l.urgent ? 'default' : 'outline'}>
                  <Link href={l.action.href}>{l.action.label}</Link>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant={l.urgent ? 'default' : 'outline'}
                  onClick={() => onSay(l.action!.say!)}
                >
                  {l.action.label}
                </Button>
              ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
