// ============================================
// Maate Web — Small parts shared by every screen
// ============================================

'use client';

import { cn } from '@/lib/utils';
import { ArrowLeft, Info } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <rect x="1" y="5" width="28" height="20" rx="7" fill="#a8361a" />
      <rect x="4" y="8" width="10" height="14" rx="3.5" fill="#f8c94f" />
      <rect x="16" y="8" width="10" height="14" rx="3.5" fill="#fff6ea" />
      <circle cx="21" cy="15" r="2.6" fill="#f2935c" />
    </svg>
  );
}

export function Brand({ href = '/dashboard' }: { href?: string }) {
  return (
    <Link href={href} className="brand" aria-label="Maate Home">
      <Mark />
      Maate
    </Link>
  );
}

/** Every inner page opens the same way: the answer first, then one line on what the page is for. */
export function Page({
  title,
  lede,
  actions,
  back,
  children,
}: React.PropsWithChildren<{
  title: React.ReactNode;
  lede?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}>) {
  return (
    <div className="page">
      {back && (
        <Link
          href={back.href}
          className="no-print mb-5 inline-flex min-h-[44px] items-center gap-2 text-soft hover:text-ink"
        >
          <ArrowLeft size={18} aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div className="max-w-[820px]">
          <h1 className="title">{title}</h1>
          {lede && <p className="lede">{lede}</p>}
        </div>
        {actions && <div className="no-print flex flex-wrap gap-3">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Section({
  title,
  aside,
  className,
  children,
  id,
}: React.PropsWithChildren<{
  title: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
  id?: string;
}>) {
  return (
    <section className={cn('mt-14', className)} id={id}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="h2">{title}</h2>
        {aside && <div className="small">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

export function Empty({
  title,
  children,
  action,
}: React.PropsWithChildren<{ title: string; action?: React.ReactNode }>) {
  return (
    <div className="border-y border-line py-12">
      <p className="h2">{title}</p>
      {children && <p className="small mt-3 max-w-[34em]">{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly { id: T; label: React.ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-2', className)}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className="choice"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Initial({ name, className }: { name?: string | null; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid h-12 w-12 flex-none place-items-center rounded-full bg-chip text-[21px] text-ink',
        className,
      )}
    >
      {name?.trim()[0]?.toUpperCase() ?? 'M'}
    </span>
  );
}

export function FinePrint({ children }: React.PropsWithChildren) {
  return (
    <p className="small mt-6 flex max-w-[46em] items-start gap-2">
      <Info size={17} className="mt-0.5 flex-none" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** A small line of readings. Draws nothing for fewer than two. */
export function Spark({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const pts = values.map((v, i) => [
    8 + (i * 224) / (values.length - 1),
    10 + (1 - (v - min) / span) * 50,
  ]);
  return (
    <svg viewBox="0 0 240 70" className="w-full max-w-[240px]" role="img" aria-label={label}>
      <polyline
        points={pts.map((p) => p.join(',')).join(' ')}
        fill="none"
        stroke="rgb(var(--on))"
        strokeWidth="3.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {pts.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r="5"
          fill="rgb(var(--cream))"
          stroke="rgb(var(--on))"
          strokeWidth="3"
        />
      ))}
    </svg>
  );
}
