// ============================================
// Maate Web — Global Root Error Boundary
// Handles errors in the root layout (HTML, Body)
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';
import './globals.css';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <main className="page">
          <h1 className="title">Maate could not start</h1>
          <p className="lede">
            A core system component failed to initialize. We are automatically logging this incident
            for our engineering team.
          </p>
          <Button className="mt-8" onClick={() => reset()}>
            Restart Maate
          </Button>
          <p className="small mt-12">Maate Health Platform, Production Environment</p>
        </main>
      </body>
    </html>
  );
}
