// ============================================
// MAATE WEB — Today
// The kitchen table: is anything still full?
// ============================================

'use client';

import { DoseList } from '@/components/kitchen/dose-list';
import { Emergency } from '@/components/kitchen/emergency';
import { FinePrint, Section, Spark } from '@/components/kitchen/kit';
import { TableScene } from '@/components/kitchen/table-scene';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDay } from '@/hooks/use-day';
import { useDaily } from '@/hooks/use-daily';
import apiClient from '@/lib/api';
import { BOXES } from '@/lib/boxes';
import { paperKind } from '@/lib/papers';
import { useAuthStore } from '@/store/use-auth-store';
import { addDays, format, isAfter, isBefore } from 'date-fns';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const glassesWord = (n: number) => `${n} ${n === 1 ? 'glass' : 'glasses'}`;

export default function DashboardHome() {
  const { user, profiles, selectedProfileId } = useAuthStore();
  const day = useDay();
  const [ready, setReady] = useState(false);
  const [stats, setStats] = useState<any>(null);
  const [papers, setPapers] = useState<any[] | null>(null);
  const [visits, setVisits] = useState<any[]>([]);
  const [emergency, setEmergency] = useState(false);

  const daily = useDaily();
  const water = daily.data?.water;
  const glassMl = water?.glassMl ?? 250;
  const goal = Math.max(1, Math.round((water?.goalMl ?? 2000) / glassMl));
  const drunk = water?.ml ?? 0;
  const glasses = Math.floor(drunk / glassMl);
  const add = (n: number) =>
    n > 0
      ? daily.send('post', '/daily/water', { ml: glassMl })
      : daily.send('delete', '/daily/water/last');
  const toOrder = daily.data?.supply.filter((s) => s.order) ?? [];

  useEffect(() => setReady(true), []);
  useEffect(() => {
    let on = true;
    Promise.allSettled([
      apiClient.get('/analytics/dashboard', { params: { period: '7D' } }),
      apiClient.get('/documents', { params: { limit: 3 } }),
      apiClient.get('/timeline', { params: { type: 'APPOINTMENT', limit: 20 } }),
    ]).then(([a, d, v]) => {
      if (!on) return;
      setStats(a.status === 'fulfilled' ? a.value.data?.data : null);
      setPapers(d.status === 'fulfilled' ? (d.value.data?.data ?? []).slice(0, 3) : []);
      const today = new Date();
      setVisits(
        v.status === 'fulfilled'
          ? (v.value.data?.data ?? []).filter((e: any) => {
              const at = new Date(e.occurredAt);
              return isAfter(at, today) && isBefore(at, addDays(today, 7));
            })
          : [],
      );
    });
    return () => {
      on = false;
    };
  }, [selectedProfileId]);

  const profile = profiles.find((p) => p.id === selectedProfileId);
  const self = !ready || !profile || profile.id === user?.id;
  const first = (self ? user?.fullName : profile?.fullName)?.split(' ')[0] ?? '';
  const waiting = !ready || day.loading;
  const late = day.boxes.filter((b) => b.state === 'late');
  const next = day.boxes.find((b) => b.state === 'later');
  const left = day.boxes.flatMap((b) => b.doses).filter((d) => !d.taken).length;
  const box = (i: number) => BOXES[i]!.name.toLowerCase();

  // The page is built long before it is opened, so the hour is only known in the browser
  const hello = !ready
    ? 'Hello'
    : day.now.getHours() < 12
      ? 'Good morning'
      : day.now.getHours() < 17
        ? 'Good afternoon'
        : 'Good evening';

  const title = waiting
    ? `${hello}${ready && first ? `, ${first}` : ''}.`
    : day.failed
      ? 'I cannot see the boxes.'
      : !day.meds.length
        ? 'The boxes are waiting.'
        : late.length > 1
          ? `${late.length} boxes are still full.`
          : late.length
            ? `The ${box(late[0]!.index)} box is still full.`
            : self
              ? 'You are doing fine.'
              : `${first} is doing fine.`;

  const text = waiting
    ? 'Looking at the boxes…'
    : day.failed
      ? 'The connection to your records did not work. Nothing is lost.'
      : !day.meds.length
        ? 'Add the first medicine and its time. It goes into the right box by itself.'
        : late.length
          ? `It is ${format(day.now, 'H:mm')} on ${format(day.now, 'EEEE')}. In it: ${[
              ...new Set(
                late.flatMap((b) => b.doses.filter((d) => !d.taken).map((d) => d.med.medicineName)),
              ),
            ].join(', ')}.`
          : next
            ? `${hello}${first && self ? `, ${first}` : ''}. The next one is ${box(next.index)}, at ${next.time}.`
            : 'That was the last one today. Good night.';

  return (
    <>
      <div className="scene">
        <TableScene
          boxes={day.boxes}
          water={Math.min(1, glasses / goal)}
          onBox={(b) => day.markBox(b, BOXES[b.index]!.name)}
          onGlass={() => add(1)}
          pillIndex={(id) => day.meds.findIndex((m) => m.id === id)}
        />
        <div className="say" aria-live="polite">
          <h1>{title}</h1>
          <p>{text}</p>
          {!waiting && (
            <div className="mt-6 flex flex-wrap gap-3">
              {day.failed ? (
                <Button onClick={day.refresh}>Try again</Button>
              ) : !day.meds.length ? (
                <Button asChild>
                  <Link href="/reminders?add=1">Add a medicine</Link>
                </Button>
              ) : late.length ? (
                <Button onClick={() => day.markBox(late[0]!, BOXES[late[0]!.index]!.name)}>
                  {self ? 'I took' : `${first} took`}{' '}
                  {late[0]!.doses.filter((d) => !d.taken).length > 1 ? 'them' : 'it'}
                </Button>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <div className="page !pt-12">
        {/* ─── Shortcuts ───────────────────────── */}
        <nav aria-label="Quick actions" className="flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/reports/upload">Upload Report</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/chat">Tell or ask Maate</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/daily">Food and sugar</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/reminders">Schedule</Link>
          </Button>
          <Button variant="destructive" onClick={() => setEmergency(true)}>
            Emergency
          </Button>
        </nav>
        <Emergency open={emergency} onOpenChange={setEmergency} />

        {toOrder.length > 0 && (
          <div className="sticky-note mt-8 flex flex-wrap items-center justify-between gap-4">
            <p className="flex-1 basis-72">
              {toOrder
                .map((s) =>
                  s.expired
                    ? `${s.name} is past its expiry date`
                    : s.daysLeft
                      ? `${s.name} lasts about ${s.daysLeft} more ${s.daysLeft === 1 ? 'day' : 'days'}`
                      : `${s.name} may have run out`,
                )
                .join('. ')}
              .
            </p>
            <Button asChild>
              <Link href="/daily#supply">Order</Link>
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-x-20 lg:grid-cols-[1.35fr_1fr]">
          <Section
            title="Daily Medications"
            aside={day.meds.length ? `${left} Remaining` : undefined}
          >
            <DoseList day={day} />
            <Link href="/reminders" className="link mt-5 inline-block">
              Manage Prescriptions
            </Link>
          </Section>

          <Section
            title="Hydration"
            aside={water && !water.ownGoal ? 'No goal set, so two litres' : undefined}
          >
            <p className="big" aria-live="polite">
              {drunk} <span className="h3 text-soft">ml</span>
            </p>
            <p className="small mt-2">
              {glasses} of {glassesWord(goal)}, {Math.round((drunk / (goal * glassMl)) * 100)}%. It starts
              again each morning.
            </p>
            <div
              className="mt-5 grid h-16 gap-1.5"
              style={{ gridTemplateColumns: `repeat(${Math.min(goal, 16)}, 1fr)` }}
              aria-hidden="true"
            >
              {Array.from({ length: Math.min(goal, 16) }, (_, i) => (
                <span
                  key={i}
                  className="rounded-b-xl rounded-t-md"
                  style={{
                    background:
                      i < (glasses / goal) * Math.min(goal, 16) ? '#7fc4d6' : 'rgb(var(--chip))',
                  }}
                />
              ))}
            </div>
            <div className="mt-5 flex gap-2">
              <Button onClick={() => add(1)} disabled={!water}>
                <Plus size={18} aria-hidden="true" />
                Add Glass
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="!min-h-[48px] !w-12"
                aria-label="Take one glass away"
                onClick={() => add(-1)}
                disabled={!drunk}
              >
                <Minus size={18} />
              </Button>
            </div>
          </Section>
        </div>

        {/* ─── How it is going ──────────────────── */}
        <Section title="How it is going" aside="The last seven days">
          <div className="grid gap-x-10 gap-y-8 border-t border-line pt-7 sm:grid-cols-3">
            <Number
              name="Outside the usual range"
              value={stats?.labs?.total ? stats.labs.abnormal : undefined}
              unit={`of ${stats?.labs?.total} tests`}
              note={
                !stats?.labs?.total
                  ? 'Appears after the first lab report'
                  : stats.labs.abnormal
                    ? `${stats.labs.names.slice(0, 3).join(', ')}${stats.labs.names.length > 3 ? ' and others' : ''}. From the newest report of each`
                    : 'From the newest report of each test'
              }
              loading={!stats && papers === null}
            />
            <Number
              name="Weekly Adherence"
              value={stats?.adherence?.total ? stats.adherence.rate : undefined}
              unit="%"
              note={
                stats?.adherence?.total
                  ? `${stats.adherence.taken} of ${stats.adherence.total} answered reminders were taken`
                  : 'Appears after the first reminder is answered'
              }
              loading={!stats && papers === null}
            />
            <Number
              name="Sleep"
              value={
                stats?.sleepTrends?.dailyChart?.length ? stats.sleepTrends.avgHours : undefined
              }
              unit="hrs"
              note={
                stats?.sleepTrends?.dailyChart?.length
                  ? 'A night, on average'
                  : 'No nights recorded. Apple Health is not connected'
              }
              loading={!stats && papers === null}
            />
          </div>
        </Section>

        <div className="grid grid-cols-1 gap-x-20 lg:grid-cols-[1.35fr_1fr]">
          <Section
            title="Recent Reports"
            aside={
              <Link href="/records" className="link">
                See All Reports
              </Link>
            }
          >
            {papers === null ? (
              <Skeleton className="h-40" />
            ) : papers.length ? (
              <div className="rows">
                {papers.map((d) => (
                  <Link key={d.id} href={`/reports/${d.id}`} className="row group">
                    <span className="min-w-0 flex-1">
                      <span className="h3 block">{d.title || 'Untitled paper'}</span>
                      <span className="small">
                        {[
                          paperKind(d.documentType),
                          d.providerName,
                          format(new Date(d.documentDate || d.createdAt), 'd MMMM yyyy'),
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </span>
                    <PaperState doc={d} />
                    <ArrowRight
                      size={20}
                      aria-hidden="true"
                      className="flex-none transition-transform group-hover:translate-x-1"
                    />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="border-y border-line py-8">
                <p className="h3">No papers yet</p>
                <p className="small mt-1">
                  Take a photo of a report or a prescription. Maate reads it, you check.
                </p>
              </div>
            )}
          </Section>

          <Section title="Upcoming Appointments">
            {visits.length ? (
              <div className="rows">
                {visits.map((v) => (
                  <div key={v.id} className="row">
                    <span>
                      <span className="h3 block">{v.title}</span>
                      <span className="small">
                        {format(new Date(v.occurredAt), 'EEEE d MMMM, H:mm')}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="border-t border-line pt-5">No appointments scheduled for this week.</p>
            )}
            <a
              className="link mt-5 inline-block"
              target="_blank"
              rel="noopener noreferrer"
              href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=Doctor%20visit"
            >
              Book Visit in Google Calendar
            </a>
          </Section>
        </div>

        <Section title="AI Insights" aside="From your own readings">
          {stats?.healthTrends?.length ? (
            <div className="rows">
              {stats.healthTrends.map((t: any) => (
                <div
                  key={t.parameter}
                  className="row flex-wrap justify-between gap-x-10 sm:flex-nowrap"
                >
                  <div className="flex-1">
                    <p className="h3">
                      {t.parameter} {t.measuredOn ? 'was' : 'is'} {t.value} {t.unit}
                    </p>
                    <p className="small mt-1">
                      {t.measuredOn && `On ${format(new Date(t.measuredOn), 'd MMMM yyyy')}. `}
                      {(t.sparkline ?? []).length < 2
                        ? 'The first one I have'
                        : t.trendDirection === 'STABLE'
                        ? 'The same as last time'
                        : `${t.trendDirection === 'UP' ? 'Up' : 'Down'} ${String(t.trend).replace(/^[+-]/, '')} since last time`}
                      {t.referenceRange ? `. Usual range ${t.referenceRange}` : ''}
                    </p>
                  </div>
                  {t.isAbnormal ? (
                    <span className="tag bad">Outside the range</span>
                  ) : (
                    <span className="tag good">In range</span>
                  )}
                  <div className="w-full sm:w-52">
                    <Spark
                      values={t.sparkline ?? []}
                      label={`${t.parameter}: ${(t.sparkline ?? []).join(', ')}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="border-t border-line pt-5">
              Nothing to compare yet. After two tests of the same thing, Maate can say what changed.
            </p>
          )}
          <FinePrint>
            Insights are based on your recent lab reports and activity data. Consult your doctor for
            medical advice.
          </FinePrint>
        </Section>
      </div>
    </>
  );
}

function Number({
  name,
  value,
  unit,
  note,
  loading,
}: {
  name: string;
  value?: number;
  unit: string;
  note: string;
  loading: boolean;
}) {
  return (
    <div>
      <h3 className="h3">{name}</h3>
      {loading ? (
        <Skeleton className="my-3 h-14 w-32" />
      ) : (
        <p className="big mt-2">
          {value ?? '–'}
          {value !== undefined && <span className="h3 ml-1.5 text-soft">{unit}</span>}
        </p>
      )}
      <p className="small mt-2">{note}</p>
    </div>
  );
}

function PaperState({ doc }: { doc: any }) {
  const tests = doc.ocrResult?.structuredData?.tests ?? [];
  const flags = tests.filter((t: any) => t.status && t.status !== 'NORMAL').length;
  if (doc.ocrStatus === 'FAILED') return <span className="tag bad">Could not read it</span>;
  if (doc.ocrStatus && doc.ocrStatus !== 'COMPLETED') return <span className="tag">Reading</span>;
  if (doc.aiSummaryStatus === 'WITHHELD') return <span className="tag ask">Needs Consent</span>;
  if (flags)
    return (
      <span className="tag bad">
        {flags} {flags === 1 ? 'Flag' : 'Flags'}
      </span>
    );
  return tests.some((t: any) => t.status) ? <span className="tag good">Normal</span> : null;
}
