// ============================================
// Maate Web — Papers
// Every report and prescription, and what is in them
// ============================================

'use client';

import { EventRow } from '@/components/kitchen/event-row';
import { Choices, Empty, Page, Section } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { download } from '@/lib/calendar';
import { byYear, eventGroup, matches, StoryEvent } from '@/lib/events';
import { paperKind } from '@/lib/papers';
import { useAuthStore } from '@/store/use-auth-store';
import { format } from 'date-fns';
import { Download, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

const filters = [
  { id: 'all', label: 'All' },
  { id: 'report', label: 'Report' },
  { id: 'medication', label: 'Medication' },
  { id: 'visit', label: 'Visit' },
];

export default function RecordsPage() {
  const profile = useAuthStore((s) => s.selectedProfileId);
  const { toast } = useToast();
  const [events, setEvents] = useState<StoryEvent[]>([]);
  const [papers, setPapers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [exporting, setExporting] = useState(false);
  const search = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [t, d] = await Promise.allSettled([
      apiClient.get('/timeline', { params: { limit: 100 } }),
      apiClient.get('/documents', { params: { limit: 50 } }),
    ]);
    setFailed(t.status === 'rejected' && d.status === 'rejected');
    setEvents(t.status === 'fulfilled' ? (t.value.data?.data ?? []) : []);
    setPapers(d.status === 'fulfilled' ? (d.value.data?.data ?? []) : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load, profile]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('find')) search.current?.focus();
  }, []);

  const pin = async (id: string, isPinned: boolean) => {
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, isPinned } : e)));
    try {
      await apiClient.patch(`/timeline/${id}/pin`, { isPinned });
    } catch {
      load();
    }
  };

  const exportVault = async () => {
    try {
      setExporting(true);
      const res = await apiClient.post('/compliance/export', { format: 'json' });
      download(
        `maate-export-${format(new Date(), 'yyyy-MM-dd')}.json`,
        JSON.stringify(res.data?.data ?? res.data, null, 2),
        'application/json',
      );
      toast({ title: 'Your vault is saved', description: 'One file with everything in it.' });
    } catch (err: any) {
      toast({
        title: 'Export failed',
        description: err.response?.data?.message || err.message,
        variant: 'destructive',
      });
    } finally {
      setExporting(false);
    }
  };

  const q = query.trim().toLowerCase();
  const shownPapers = papers.filter(
    (p) =>
      (filter === 'all' ||
        (filter === 'medication' && p.documentType === 'PRESCRIPTION') ||
        (filter === 'report' && p.documentType !== 'PRESCRIPTION')) &&
      (!q ||
        [p.title, p.providerName, p.doctorName, paperKind(p.documentType)].some((t) =>
          t?.toLowerCase().includes(q),
        )),
  );
  const shown = events.filter(
    (e) => (filter === 'all' || eventGroup(e.eventType) === filter) && matches(e, query),
  );
  const count = (g: string) => events.filter((e) => eventGroup(e.eventType) === g).length;
  const oldest = events.reduce((min, e) => (!min || e.occurredAt < min ? e.occurredAt : min), '');
  const n = papers.length;

  return (
    <Page
      title={
        loading
          ? 'Papers'
          : n
            ? `${n === 1 ? 'One paper' : `${n} papers`}, all in one place`
            : 'No papers yet'
      }
      lede="Your longitudinal clinical history, securely stored. Take a photo. It reads, you check."
      actions={
        <>
          <Button asChild>
            <Link href="/reports/upload">
              <Plus size={19} aria-hidden="true" />
              Add Record
            </Link>
          </Button>
          <Button variant="outline" onClick={exportVault} disabled={exporting}>
            <Download size={19} aria-hidden="true" />
            {exporting ? 'Exporting...' : 'Export Vault'}
          </Button>
        </>
      }
    >
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <div className="relative min-w-0 flex-1 basis-72">
          <Search
            size={21}
            className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 text-soft"
            aria-hidden="true"
          />
          <input
            ref={search}
            type="search"
            className="field !min-h-[62px] !rounded-[32px] !pl-14 !text-[20px]"
            placeholder="Search by report name, doctor, or diagnosis..."
            aria-label="Search reports, meds, doctors"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Choices label="Show" options={filters} value={filter} onChange={setFilter} />
      </div>

      {loading ? (
        <div className="mt-10">
          <RowsSkeleton n={5} label="Loading patient health timeline" />
        </div>
      ) : failed ? (
        <div className="mt-10">
          <Empty
            title="I could not open the drawer"
            action={<Button onClick={load}>Try again</Button>}
          >
            The connection to your records did not work. Nothing is lost.
          </Empty>
        </div>
      ) : (
        <>
          {shownPapers.length > 0 && (
            <ul className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {shownPapers.map((p, i) => (
                <PaperCard key={p.id} paper={p} turn={[-1.2, 0.8, -0.5][i % 3]!} />
              ))}
            </ul>
          )}

          <div className="grid grid-cols-1 gap-x-20 lg:grid-cols-[2.4fr_1fr]">
            <div>
              {shown.length || shownPapers.length ? (
                byYear(shown).map(([year, list]) => (
                  <Section key={year} title={year}>
                    <ul className="rows">
                      {list.map((e) => (
                        <EventRow key={e.id} event={e} onPin={pin} />
                      ))}
                    </ul>
                  </Section>
                ))
              ) : (
                <div className="mt-10">
                  <Empty title={q ? 'I cannot find that' : 'Nothing here yet'}>
                    {q
                      ? 'No records found matching your query.'
                      : 'Add a report or a prescription and it appears here, with the date on it.'}
                  </Empty>
                </div>
              )}
            </div>

            <div>
              {events.length > 0 && (
                <Section title="In the drawer">
                  <dl className="rows">
                    {[
                      ['Patient Since', oldest ? format(new Date(oldest), 'MMM yyyy') : '–'],
                      ['Reports', count('report')],
                      ['Visits', count('visit')],
                    ].map(([k, v]) => (
                      <div key={k} className="row justify-between">
                        <dt>{k}</dt>
                        <dd className="h2">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </Section>
              )}
              <Section title="Share Records">
                <p>
                  Generate a secure, time-limited link to share specific reports with your doctor.
                </p>
                <Link href="/family/permissions" className="link mt-4 inline-block">
                  Manage Access
                </Link>
              </Section>
            </div>
          </div>
        </>
      )}
    </Page>
  );
}

function PaperCard({ paper: p, turn }: { paper: any; turn: number }) {
  const tests: any[] = p.ocrResult?.structuredData?.tests ?? [];
  const meds: any[] = p.ocrResult?.structuredData?.medications ?? [];
  const lines = tests.length
    ? tests.map((t) => `${t.parameter || t.test_name || t.name}: ${t.value} ${t.unit || ''}`)
    : meds.map((m) => [m.name, m.dosage, m.frequency].filter(Boolean).join(', '));
  const state =
    p.ocrStatus === 'FAILED'
      ? 'I could not read this one'
      : p.ocrStatus && p.ocrStatus !== 'COMPLETED'
        ? 'Still reading'
        : p.aiSummaryStatus === 'WITHHELD'
          ? 'Summary needs your consent'
          : '';
  return (
    <li>
      <Link
        href={`/reports/${p.id}`}
        className="sheet flex min-h-[250px] flex-col transition-transform duration-300 hover:!rotate-0"
        style={{ transform: `rotate(${turn}deg)` }}
      >
        <span className="small">
          {format(new Date(p.documentDate || p.createdAt), 'd MMMM yyyy')}
        </span>
        <span className="h2 mt-1">{p.title || 'Untitled paper'}</span>
        <span className="mt-4 block flex-1 space-y-1.5 italic">
          {lines.slice(0, 3).map((l, i) => (
            <span key={i} className="block truncate">
              {l}
            </span>
          ))}
          {lines.length > 3 && (
            <span className="small not-italic">and {lines.length - 3} more</span>
          )}
        </span>
        {state && <span className="mt-4 self-start bg-note px-2 py-1">{state}</span>}
        <span className="small mt-3">
          {[paperKind(p.documentType), p.providerName].filter(Boolean).join(', ')}
        </span>
      </Link>
    </li>
  );
}
