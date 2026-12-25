// ============================================
// MAATE WEB — The way in
// The table on one side, one question on the other
// ============================================

import { Brand } from '@/components/kitchen/kit';
import { TableScene } from '@/components/kitchen/table-scene';
import React from 'react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="scene !sticky top-0 !h-screen max-lg:!hidden">
        <TableScene decorative tall />
        <div className="relative z-[2] max-w-[660px] px-[clamp(18px,3.4vw,50px)] pt-6">
          <Brand href="/" />
          <p className="mt-[5vh] text-[clamp(40px,4.4vw,66px)] leading-[0.98] tracking-[-0.065em]">
            Your clinical history, reimagined.
          </p>
          <p className="mt-4 max-w-[27em] text-[18px]">
            Secure, AI-powered health management for patients and families. All your reports,
            trends, and reminders in one place.
          </p>
        </div>
      </div>

      <div className="flex flex-col px-6 pb-10 pt-6 md:px-14">
        <div className="lg:hidden">
          <Brand href="/" />
        </div>
        <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col justify-center py-10">
          {children}
        </main>
        <p className="small mx-auto w-full max-w-[480px]">
          © 2026 Maate Health. Not a hospital, and not for emergencies: call 112.
        </p>
      </div>
    </div>
  );
}
