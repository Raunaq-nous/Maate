// ============================================
// Maate Web — Terms and privacy
// Open to everyone, also before signing up
// ============================================

import { Brand } from '@/components/kitchen/kit';
import React from 'react';

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="px-[clamp(18px,3.4vw,50px)] pt-6">
        <Brand href="/" />
      </div>
      <main className="page !max-w-[900px] space-y-4 [&_h2]:!mt-12 [&_li]:py-3">
        {children}
        <h2 className="h2">Questions and complaints</h2>
        <p>
          {CONTACT ? (
            <>
              Write to{' '}
              <a className="link" href={`mailto:${CONTACT}`}>
                {CONTACT}
              </a>
              .
            </>
          ) : (
            'Write to the person who invited you to Maate.'
          )}{' '}
          If the answer about your data does not help, you can complain to the Data Protection Board
          of India.
        </p>
        <p className="small !mt-12">Last changed on 25 December 2026.</p>
      </main>
    </>
  );
}
