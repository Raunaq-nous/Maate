// ============================================
// Maate Web — PWAHandler
// Registration & Install Experience
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export function PWAHandler() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallBar, setShowInstallBar] = useState(false);

  useEffect(() => {
    // Register Service Worker
    if ('serviceWorker' in navigator) {
      const register = () =>
        navigator.serviceWorker
          .register('/sw.js')
          .catch((err) => console.warn('SW registration failed:', err));
      // On a quick page "load" is already over by now, and waiting for it means never
      if (document.readyState === 'complete') register();
      else window.addEventListener('load', register, { once: true });
    }

    // Handle Install Prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      // Show install prompt after 5 seconds of first session
      const hasSeenPrompt = localStorage.getItem('maate_install_prompt');
      if (!hasSeenPrompt) {
        setTimeout(() => setShowInstallBar(true), 5000);
      }
    });

    window.addEventListener('appinstalled', () => {
      setDeferredPrompt(null);
      setShowInstallBar(false);
      toast({
        title: 'App Installed!',
        description: 'Maate is now available on your home screen.',
      });
    });
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setShowInstallBar(false);
    }
    localStorage.setItem('maate_install_prompt', 'true');
  };

  if (!showInstallBar) return null;

  const later = () => {
    setShowInstallBar(false);
    localStorage.setItem('maate_install_prompt', 'true');
  };

  return (
    <div className="no-print fixed inset-x-4 bottom-28 z-50 mx-auto max-w-md rounded-[28px] bg-popover p-6 shadow-[0_18px_44px_var(--shade)] min-[1180px]:bottom-6 min-[1180px]:left-auto min-[1180px]:right-6">
      <button
        className="icon-btn !absolute right-3 top-3"
        onClick={() => setShowInstallBar(false)}
        aria-label="Close"
      >
        <X size={19} />
      </button>
      <p className="h2 pr-10">Install Maate App</p>
      <p className="mt-2 text-soft">
        Install for a faster, offline-ready experience and instant health alerts.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={handleInstall}>
          <Download size={19} aria-hidden="true" />
          Add to Home Screen
        </Button>
        <Button variant="ghost" onClick={later}>
          Later
        </Button>
      </div>
    </div>
  );
}
