// ============================================
// Maate Web — OfflineIndicator
// Real-time connectivity feedback
// ============================================

'use client';

import { cn } from '@/lib/utils';
import { Wifi, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

export function OfflineIndicator() {
  const [isOffline, setIsOffline] = useState(false);
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      setShowReconnected(true);
      setTimeout(() => setShowReconnected(false), 3000);
    };
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check
    if (!navigator.onLine) setIsOffline(true);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOffline && !showReconnected) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-5 z-[100] flex justify-center px-4"
    >
      <p
        className={cn(
          'flex items-center gap-3 rounded-full px-6 py-3 shadow-[0_18px_44px_var(--shade)]',
          isOffline ? 'bg-note text-ink' : 'bg-primary text-primary-foreground',
        )}
      >
        {isOffline ? (
          <>
            <WifiOff size={19} aria-hidden="true" />
            You are offline. Offline mode is on.
          </>
        ) : (
          <>
            <Wifi size={19} aria-hidden="true" />
            Back online. Syncing data...
          </>
        )}
      </p>
    </div>
  );
}
