// ============================================
// Maate Web — Maate on your phone
// Open to everyone: this is the link you send to somebody
// ============================================

'use client';

import { Brand, FinePrint } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

type Phone = 'android' | 'iphone' | 'other';

export default function GetAppPage() {
  const [phone, setPhone] = useState<Phone | null>(null);
  const [here, setHere] = useState('');
  useEffect(() => {
    const ua = navigator.userAgent;
    // An iPad says it is a Mac, but no Mac has a touch screen
    const iPad = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    setPhone(/Android/.test(ua) ? 'android' : /iPhone|iPad/.test(ua) || iPad ? 'iphone' : 'other');
    setHere(window.location.origin);
  }, []);

  return (
    <>
      <div className="px-[clamp(18px,3.4vw,50px)] pt-6">
        <Brand href="/" />
      </div>
      <main className="page !max-w-[720px]">
        <h1 className="title">Maate on your phone</h1>
        {phone === 'android' && (
          <ol className="mt-8 list-decimal space-y-8 pl-6">
            <li>
              <p className="h3">Download it and open the file</p>
              <Button asChild className="mt-4">
                <a href="/maate.apk" download="maate.apk">
                  <Download size={19} aria-hidden="true" />
                  Download Maate
                </a>
              </Button>
              <p className="mt-3">
                The phone asks if Chrome may install apps, because Maate is not in the Play Store.
                Tap Settings, allow it, and go back.
              </p>
            </li>
            <li>
              <p className="h3">Then come back here</p>
              <Button asChild className="mt-4">
                <a href={`maate://open?at=${encodeURIComponent(here)}`}>Open Maate</a>
              </Button>
              <p className="mt-3">
                It shows this address: <b className="break-all">{here.replace('https://', '')}</b>.
                Tap Open Maate once more. After that, use the icon on your phone.
              </p>
            </li>
          </ol>
        )}
        {phone === 'iphone' && (
          <ol className="mt-8 list-decimal space-y-4 pl-6">
            <li>Open this page in Safari.</li>
            <li>Tap the Share button, then “Add to Home Screen”.</li>
            <li>Open Maate from the new icon. Only then can it send you reminders.</li>
          </ol>
        )}
        {phone === 'other' && (
          <p className="lede">
            Open this address on the phone: <b className="break-all">{here}/get-app</b>
          </p>
        )}
        <p className="mt-10">
          <Link href="/login" className="link">
            Use it in the browser instead
          </Link>
        </p>
        <FinePrint>
          Reminders need one more tap: The week, then “Remind me on this phone”.
        </FinePrint>
      </main>
    </>
  );
}
