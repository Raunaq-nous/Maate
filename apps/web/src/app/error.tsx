// ============================================
// Maate Web — Global Error Boundary
// HIPAA-ready · Graceful degradation · Sentry integrated
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';
import { RotateCcw } from 'lucide-react';
import { useEffect } from 'react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Standardized logging to console and Sentry
    logger.error('Global boundary caught exception', error, {
      digest: error.digest,
      url: window.location.href,
    });
  }, [error]);

  return (
    <div className="page">
      <h1 className="title">Something fell off the table</h1>
      <p className="lede">
        We encountered a technical error. Our clinical monitoring system has been notified and our
        team is investigating. Your records are safe.
      </p>
      {error.digest && <p className="small mt-3">REF: {error.digest}</p>}
      <div className="mt-8 flex flex-wrap gap-3">
        <Button onClick={() => reset()}>
          <RotateCcw size={18} aria-hidden="true" />
          Try again
        </Button>
        <Button variant="outline" onClick={() => (window.location.href = '/dashboard')}>
          Back to today
        </Button>
      </div>
      <p className="small mt-12">Secured by Maate Health Shield</p>
    </div>
  );
}
