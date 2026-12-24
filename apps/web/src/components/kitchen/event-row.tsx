// ============================================
// Maate Web — One line of the story
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { eventLabel, eventMeta, eventReading, eventSource, StoryEvent } from '@/lib/events';
import { sentence } from '@/lib/papers';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { ChevronDown, FileText, Pin } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';

export function EventRow({
  event: e,
  onPin,
}: {
  event: StoryEvent;
  onPin: (id: string, pinned: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const at = new Date(e.occurredAt);
  const source = eventSource(e);
  const reading = eventReading(e);
  const medicine = eventMeta(e).medicineName;
  const serious = e.severity === 'CRITICAL' || e.severity === 'SEVERE';

  return (
    <li>
      <div className="row !items-start !gap-x-4">
        <button
          className="grid min-w-0 flex-1 gap-x-6 gap-y-1 text-left sm:grid-cols-[92px_1fr_auto]"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen(!open)}
        >
          <span className="small pt-1">
            <time dateTime={e.occurredAt}>{format(at, 'd MMM')}</time>
          </span>
          <span className="min-w-0">
            <span className="h3 block">{e.title}</span>
            <span className="small">
              {[eventLabel(e.eventType), source, reading && `Reading: ${reading}`]
                .filter(Boolean)
                .join(', ')}
            </span>
          </span>
          {e.severity && e.severity !== 'MILD' && (
            <span className={cn('tag self-start justify-self-start', serious && 'bad')}>
              {sentence(e.severity)}
            </span>
          )}
        </button>
        <span className="flex flex-none">
          <button
            className="icon-btn"
            aria-pressed={e.isPinned}
            aria-label={e.isPinned ? `Unpin ${e.title}` : `Pin ${e.title}`}
            title={e.isPinned ? 'Unpin event' : 'Pin event'}
            onClick={() => onPin(e.id, !e.isPinned)}
          >
            <Pin size={19} className={cn(e.isPinned && 'fill-primary text-primary')} />
          </button>
          <button
            className="icon-btn"
            aria-label={open ? 'Show less' : 'Show more'}
            tabIndex={-1}
            onClick={() => setOpen(!open)}
          >
            <ChevronDown size={20} className={cn('transition-transform', open && 'rotate-180')} />
          </button>
        </span>
      </div>
      {open && (
        <div id={panel} className="pb-7 sm:pl-[116px]">
          <p className="max-w-[44em]">{e.description || 'Nothing more was written down.'}</p>
          <p className="small mt-2">
            {format(at, 'EEEE d MMMM yyyy, H:mm')}
            {medicine && `. Medicine: ${medicine}`}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {e.document && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/reports/${e.document.id}`}>
                  <FileText size={17} aria-hidden="true" />
                  {e.document.title || 'Attached Document'}
                </Link>
              </Button>
            )}
            <Button asChild variant="ghost" size="sm">
              <Link href="/family/permissions?share=1">Share with Doctor</Link>
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
