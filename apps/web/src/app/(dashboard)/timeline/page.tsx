// ============================================
// MAATE WEB — The story
// What a new doctor asks first
// ============================================

'use client';

import { EventRow } from '@/components/kitchen/event-row';
import { Choices, Empty, Page, Section, Spark } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { byYear, matches, StoryEvent } from '@/lib/events';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/use-auth-store';
import { format } from 'date-fns';
import { RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

const filters = [
  { id: 'ALL', label: 'All Events' },
  { id: 'DOCUMENT_UPLOADED', label: 'Documents' },
  { id: 'VITAL_RECORDED', label: 'Vitals' },
  { id: 'MEDICATION_STARTED', label: 'Medications' },
  { id: 'SYMPTOM_REPORTED', label: 'Symptoms' },
  { id: 'CONDITION_DIAGNOSED', label: 'Conditions' },
  { id: 'DOCTOR_VISIT', label: 'Doctor Notes' },
];

export default function TimelinePage() {
  const profile = useAuthStore((s) => s.selectedProfileId);
  const { toast } = useToast();
  const [events, setEvents] = useState<StoryEvent[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [trends, setTrends] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const params: Record<string, unknown> = { limit: 100 };
      if (filter !== 'ALL') params.type = filter;
      const [list, sum] = await Promise.all([
        apiClient.get('/timeline', { params }),
        apiClient.get('/timeline/summary'),
      ]);
      setEvents(list.data?.data || []);
      setSummary(sum.data?.data || null);
    } catch (err) {
      console.error('Failed to load timeline', err);
      toast({
        title: 'Error loading timeline',
        description: 'Could not retrieve medical timeline events.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [filter, toast]);

  useEffect(() => {
    load();
  }, [load, profile]);

  useEffect(() => {
    apiClient
      .get('/analytics/dashboard', { params: { period: '1Y' } })
      .then((r) =>
        setTrends(
          (r.data?.data?.healthTrends ?? []).filter((t: any) => (t.sparkline ?? []).length > 1),
        ),
      )
      .catch(() => setTrends([]));
  }, [profile]);

  const pin = async (id: string, isPinned: boolean) => {
    try {
      await apiClient.patch(`/timeline/${id}/pin`, { isPinned });
      setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, isPinned } : e)));
      toast({
        title: isPinned ? 'Event Pinned' : 'Event Unpinned',
        description: isPinned ? 'Event pinned to top of timeline.' : 'Event unpinned.',
      });
    } catch (err) {
      console.error('Failed to toggle pin', err);
      toast({ title: 'Could not pin that', variant: 'destructive' });
    }
  };

  const shown = events.filter((e) => matches(e, query));
  const pinned = shown.filter((e) => e.isPinned);
  const rest = shown.filter((e) => !e.isPinned);
  const first = events.length
    ? new Date(Math.min(...events.map((e) => +new Date(e.occurredAt)))).getFullYear()
    : null;
  const total = summary?.total;
  const title =
    filter === 'ALL' && first && total
      ? `${first === new Date().getFullYear() ? 'This year' : `${first} to today`}, in ${total} ${total === 1 ? 'line' : 'lines'}`
      : 'The story so far';

  return (
    <Page
      title={title}
      lede="What a new doctor asks first: documents, vitals, symptoms, doctor notes, and adherence, in the order they happened."
      actions={
        <Button variant="outline" onClick={load}>
          <RefreshCw size={18} className={cn(loading && 'animate-spin')} aria-hidden="true" />
          Refresh
        </Button>
      }
    >
      <dl className="mt-10 grid grid-cols-2 gap-x-10 gap-y-8 border-t border-line pt-7 lg:grid-cols-4">
        {[
          ['Total Records', summary?.total ?? '–', 'Logged across all medical categories'],
          ['Recent (30 Days)', summary?.recentEvents ?? '–', 'Active health events this month'],
          ['Attention Items', summary?.criticalFlags ?? 0, 'Critical or severe flagged events'],
        ].map(([k, v, note]) => (
          <div key={k}>
            <dt className="h3">{k}</dt>
            <dd className={cn('big mt-2', k === 'Attention Items' && Number(v) > 0 && 'text-bad')}>
              {v}
            </dd>
            <dd className="small mt-2">{note}</dd>
          </div>
        ))}
        <div>
          <dt className="h3">Last Updated</dt>
          <dd className="h2 mt-2 min-h-[1.5em]">
            {summary?.lastUpdate
              ? format(new Date(summary.lastUpdate), 'd MMM, H:mm')
              : 'No records'}
          </dd>
          <dd className="small mt-2">The newest line below</dd>
        </div>
      </dl>

      <div className="mt-12 flex flex-wrap items-center gap-4">
        <Choices
          label="Kind of event"
          options={filters}
          value={filter}
          onChange={setFilter}
          className="flex-1 basis-[420px]"
        />
        <div className="relative w-full sm:w-72">
          <Search
            size={19}
            className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-soft"
            aria-hidden="true"
          />
          <input
            type="search"
            className="field !pl-12"
            placeholder="Search timeline..."
            aria-label="Search timeline"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className={cn('grid grid-cols-1 gap-x-20', trends.length > 0 && 'lg:grid-cols-[2.2fr_1fr]')}>
        <div>
          {loading && !events.length ? (
            <div className="mt-8">
              <RowsSkeleton n={5} />
            </div>
          ) : !shown.length ? (
            <div className="mt-8">
              <Empty title="No Timeline Events Found">
                Health events, uploaded documents, recorded vitals, and reminder adherence will
                appear here chronologically.
              </Empty>
            </div>
          ) : (
            <>
              {pinned.length > 0 && (
                <Section title="Pinned" className="sticky-note !mt-10">
                  <ul className="rows">
                    {pinned.map((e) => (
                      <EventRow key={e.id} event={e} onPin={pin} />
                    ))}
                  </ul>
                </Section>
              )}
              {byYear(rest).map(([year, list]) => (
                <Section key={year} title={year}>
                  <ul className="rows">
                    {list.map((e) => (
                      <EventRow key={e.id} event={e} onPin={pin} />
                    ))}
                  </ul>
                </Section>
              ))}
            </>
          )}
        </div>
        {trends.length > 0 && (
          <Section title="Is it getting better?" aside="First to newest">
            <div className="rows">
              {trends.map((t) => (
                <div key={t.parameter} className="py-5">
                  <p className="h3">{t.parameter}</p>
                  <Spark
                    values={t.sparkline}
                    label={`${t.parameter}, last ${t.sparkline.length} readings: ${t.sparkline.join(', ')}`}
                  />
                  <p className="small">
                    From {t.sparkline[0]} to {t.value} {t.unit}
                  </p>
                </div>
              ))}
            </div>
          </Section>
        )}
      </div>
    </Page>
  );
}
