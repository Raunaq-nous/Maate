// ============================================
// Maate Web — One paper
// What it says, in plain words, next to the paper itself
// ============================================

'use client';

import { Empty, FinePrint, Page, Section, Spark } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { paperKind, sentence } from '@/lib/papers';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Download, Search, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

/** Shown only at /reports/demo, and always labelled as an example. */
const EXAMPLE = {
  doc: {
    title: 'Full Health Screen',
    documentType: 'LAB_REPORT',
    providerName: 'Maate Clinical Diagnostics',
    ocrStatus: 'COMPLETED',
    aiSummaryStatus: 'COMPLETED',
    createdAt: '2026-05-09T10:00:00Z',
    ocrResult: {
      confidenceScore: 0.92,
      structuredData: {
        tests: [
          {
            parameter: 'Hemoglobin',
            value: '13.2',
            unit: 'g/dL',
            reference_range: '12.0 - 15.5',
            status: 'NORMAL',
            note: 'Oxygen carrier in blood. Your levels are stable.',
          },
          {
            parameter: 'Vitamin D (Total)',
            value: '18.5',
            unit: 'ng/mL',
            reference_range: '30.0 - 100.0',
            status: 'LOW',
            note: 'Low levels can cause fatigue. Sun exposure or supplements advised.',
          },
          {
            parameter: 'HbA1c',
            value: '7.4',
            unit: '%',
            reference_range: '4.0 - 5.6',
            status: 'HIGH',
            note: 'Average 3-month blood sugar. Elevated; indicates diabetes.',
          },
        ],
      },
    },
  },
  summary: {
    summaryText:
      'This report indicates a significant improvement in your iron metabolism. However, your glucose levels (HbA1c) remain above the target range, suggesting a need for tighter dietary control or medication adjustment.',
    keyFindings: [
      'Vitamin D deficiency (18.5 ng/mL) remains the primary concern.',
      'HbA1c is at 7.4%, which is stable but above target.',
      'Hemoglobin has recovered to 13.2 g/dL.',
    ],
    recommendations: [
      'Consult Dr. Sharma for Vitamin D supplementation.',
      'Increase leafy green intake to sustain hemoglobin.',
      'Reduce refined sugar to manage HbA1c trend.',
    ],
  },
  trends: [
    { name: 'Hemoglobin', unit: 'g/dL', values: [11.2, 11.8, 12.5, 13.2] },
    { name: 'HbA1c', unit: '%', values: [7.2, 7.5, 7.3, 7.4] },
  ],
};

interface Trend {
  name: string;
  unit: string;
  values: number[];
}

const testName = (t: any) => t.parameter || t.test_name || t.name || 'Test Parameter';
const testRange = (t: any) => t.reference_range || t.referenceRange || '';
const list = (x: any): any[] => (Array.isArray(x) ? x : x ? [x] : []);
const finding = (f: any) =>
  typeof f === 'string'
    ? f
    : `${f.parameter}: ${f.value} ${f.unit || ''}${f.note || f.status ? `, ${f.note || f.status}` : ''}`;

export default function ReportSummaryPage() {
  const params = useParams();
  const id = params?.id as string;
  const example = id === '1' || id === 'demo';
  const { toast } = useToast();
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  const [doc, setDoc] = useState<any>(example ? EXAMPLE.doc : null);
  const [summary, setSummary] = useState<any>(example ? EXAMPLE.summary : null);
  const [trends, setTrends] = useState<Trend[]>(example ? EXAMPLE.trends : []);
  const [loading, setLoading] = useState(!example);
  const [query, setQuery] = useState('');
  const [grantingConsent, setGrantingConsent] = useState(false);

  const load = useCallback(async () => {
    const [docRes, sumRes] = await Promise.allSettled([
      apiClient.get(`/documents/${id}`),
      apiClient.get(`/documents/${id}/summary`),
    ]);
    const d = docRes.status === 'fulfilled' ? docRes.value.data?.data : null;
    setDoc(d ?? null);
    setSummary(
      (sumRes.status === 'fulfilled' ? sumRes.value.data?.data : null) ?? d?.aiSummary ?? null,
    );
    setLoading(false);

    const names = [
      ...new Set<string>(list(d?.ocrResult?.structuredData?.tests).map(testName)),
    ].slice(0, 6);
    const found = await Promise.allSettled(
      names.map((parameterName) =>
        apiClient.get('/analytics/trends', { params: { parameterName } }),
      ),
    );
    setTrends(
      found.flatMap((r, i) => {
        const points: any[] =
          r.status === 'fulfilled' ? (r.value.data?.data?.dataPoints ?? []) : [];
        const values = points.map((p) => parseFloat(p.value)).filter(Number.isFinite);
        return values.length > 1
          ? [{ name: names[i]!, unit: points[points.length - 1]?.unit || '', values }]
          : [];
      }),
    );
  }, [id]);

  useEffect(() => {
    if (id && !example) load();
  }, [id, example, load]);

  const handleGrantConsentAndReprocess = async () => {
    try {
      setGrantingConsent(true);
      await apiClient.post('/consents', { purpose: 'AI_SUMMARIZATION' });
      await apiClient.post('/documents/reprocess-withheld');
      await load();
    } catch (err: any) {
      console.error('Failed to grant consent and reprocess:', err);
      toast({
        title: 'Could not start the summary',
        description: err.response?.data?.message || err.message,
        variant: 'destructive',
      });
    } finally {
      setGrantingConsent(false);
    }
  };

  const remove = async () => {
    if (!confirm('Remove this paper? The scan and everything read from it are deleted for good.'))
      return;
    try {
      setRemoving(true);
      await apiClient.delete(`/documents/${id}`);
      toast({
        title: 'Paper removed',
        description: 'Reminders you made from it stay. You can stop those in The week.',
      });
      router.push('/records');
    } catch (err: any) {
      toast({
        title: 'Could not remove it',
        description: err.response?.data?.message || 'Please try again.',
        variant: 'destructive',
      });
      setRemoving(false);
    }
  };

  const back = { href: '/records', label: 'Papers' };
  if (loading)
    return (
      <Page title="Opening the paper…" back={back}>
        <RowsSkeleton n={4} />
      </Page>
    );
  if (!doc)
    return (
      <Page title="I cannot find that paper" back={back}>
        <div className="mt-10">
          <Empty
            title="It may belong to somebody else"
            action={
              <Button
                onClick={() => {
                  setLoading(true);
                  load();
                }}
              >
                Try again
              </Button>
            }
          >
            Look at whose name is at the top of the page. Each person has their own papers.
          </Empty>
        </div>
      </Page>
    );

  const tests = list(doc.ocrResult?.structuredData?.tests);
  const meds = list(doc.ocrResult?.structuredData?.medications);
  const shown = tests.filter((t) => testName(t).toLowerCase().includes(query.toLowerCase()));
  const confidence = doc.ocrResult?.confidenceScore;
  const date = new Date(doc.documentDate || doc.createdAt);
  const reading = !['COMPLETED', 'FAILED'].includes(doc.ocrStatus) && !tests.length && !meds.length;
  const unclear: number[] = list(doc.ocrResult?.structuredData?.metadata?.unclear_pages);
  const withheld = doc.aiSummaryStatus === 'WITHHELD';
  // Without an AI key the service answers with a placeholder. Say what the paper itself says instead.
  const text = summary?.isMock ? null : summary?.laypersonSummary || summary?.summaryText;
  const off = tests.filter((t) => ['HIGH', 'LOW'].includes(String(t.status).toUpperCase()));
  const plain = !tests.length
    ? null
    : off.length
      ? `${off.length} of ${tests.length} values are outside the range on the paper: ${off
          .slice(0, 6)
          .map((t) => `${testName(t)} ${String(t.status).toLowerCase()}`)
          .join(', ')}${off.length > 6 ? ' and more' : ''}.`
      : `I read ${tests.length} ${tests.length === 1 ? 'value' : 'values'} here. None is marked outside the range on the paper.`;

  return (
    <Page
      title={doc.title || 'Untitled paper'}
      back={back}
      lede={[
        paperKind(doc.documentType),
        doc.providerName,
        format(date, 'd MMMM yyyy'),
        example ? '' : `Ref #${id.slice(0, 8)}`,
      ]
        .filter(Boolean)
        .join(', ')}
      actions={
        <>
          <Button asChild>
            <Link href="/family/permissions?share=1">
              <Share2 size={18} aria-hidden="true" />
              Share
            </Link>
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Download size={18} aria-hidden="true" />
            PDF
          </Button>
          {!example && (
            <Button variant="destructive" onClick={remove} disabled={removing}>
              {removing ? 'Removing...' : 'Remove'}
            </Button>
          )}
        </>
      }
    >
      {example && (
        <p className="sticky-note mt-8 inline-block">
          This is an example, not your report. Yours look like this after you add one.
        </p>
      )}

      {withheld && (
        <div className="sticky-note no-print mt-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <div className="flex-1 basis-80">
            <h2 className="h3">AI Summary Withheld (Consent Required)</h2>
            <p className="mt-1 max-w-[46em]">
              In compliance with the Digital Personal Data Protection (DPDP) Act, AI clinical
              analysis is paused until you grant explicit consent for AI summarization.
            </p>
          </div>
          <Button onClick={handleGrantConsentAndReprocess} disabled={grantingConsent}>
            {grantingConsent ? 'Processing...' : 'Grant Consent & Summarize'}
          </Button>
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[1.75fr_1fr]">
        <div className="min-w-0">
          {/* ─── In plain words ───────────────────── */}
          {text ? (
            <section aria-label="AI Clinical Summary">
              <p className="max-w-[24em] text-[clamp(24px,2.5vw,36px)] leading-[1.18] tracking-[-0.05em]">
                {text}
              </p>
              <div className="mt-9 grid gap-x-12 gap-y-8 sm:grid-cols-2">
                {[
                  ['Key Observations', list(summary.keyFindings).map(finding)],
                  ['Next Steps', list(summary.recommendations).map(String)],
                ].map(([name, items]) =>
                  items!.length ? (
                    <div key={name as string}>
                      <h2 className="h3 mb-3">{name}</h2>
                      <ul className="rows">
                        {(items as string[]).map((x, i) => (
                          <li key={i} className="py-3.5">
                            {x}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null,
                )}
              </div>
              <FinePrint>
                This AI summary is for informational purposes. Always consult with a qualified
                physician for clinical diagnosis. No doctor has checked it.
              </FinePrint>
            </section>
          ) : (
            !withheld && (
              <p className="h2 max-w-[22em]">
                {doc.ocrStatus === 'FAILED'
                  ? 'I could not read this one. A flatter, brighter photo usually helps.'
                  : reading
                    ? 'Still reading. This takes about a minute.'
                    : plain ||
                      'There is no summary for this paper yet.'}
              </p>
            )
          )}
          {!text && !withheld && (reading || !plain) && (
            <div className="mt-6">
              {doc.ocrStatus === 'FAILED' ? (
                <Button asChild>
                  <Link href="/reports/upload">Take another photo</Link>
                </Button>
              ) : (
                <Button variant="outline" onClick={load}>
                  Look again
                </Button>
              )}
            </div>
          )}

          {/* ─── Every value ──────────────────────── */}
          {tests.length > 0 && (
            <Section
              title="Detailed Bio-Markers"
              aside={
                <label className="no-print relative block">
                  <Search
                    size={17}
                    className="absolute left-4 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    className="field !min-h-[44px] !w-56 !py-2 !pl-11 !text-base"
                    placeholder="Filter markers..."
                    aria-label="Filter markers"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
              }
            >
              <ul className="rows">
                {shown.map((t, i) => (
                  <Marker key={i} test={t} />
                ))}
                {!shown.length && <li className="py-6">No marker with that name.</li>}
              </ul>
            </Section>
          )}

          {unclear.length > 0 && (
            <Section
              title={`I could not read ${unclear.length === 1 ? `page ${unclear[0]}` : `pages ${unclear.join(', ')}`} well`}
            >
              <p className="max-w-[34em]">
                It is probably handwriting. The page is saved, but I do not know what it says. If
                there are medicines on it that you take now, add them yourself.
              </p>
              <Button asChild className="no-print mt-6">
                <Link href={`/reports/review?doc=${id}`}>Add them by hand</Link>
              </Button>
            </Section>
          )}

          {!unclear.length && doc.documentType === 'PRESCRIPTION' && doc.ocrStatus === 'COMPLETED' && !meds.length && (
            <Section title="I could not read the medicines">
              <p className="max-w-[34em]">
                This often happens with handwriting. The photo is saved. Copy the medicines from the
                paper yourself, and ask the pharmacist if a word is not clear.
              </p>
              <Button asChild className="no-print mt-6">
                <Link href={`/reports/review?doc=${id}`}>Add them by hand</Link>
              </Button>
            </Section>
          )}

          {meds.length > 0 && (
            <Section title="Detected Medications" aside={`${meds.length} on this paper`}>
              <ul className="rows">
                {meds.map((m, i) => (
                  <li key={i} className="row">
                    <span>
                      <span className="h3 block">{m.name}</span>
                      <span className="small">
                        {[m.dosage, m.frequency || m.timing].filter(Boolean).join(', ')}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <Button asChild className="no-print mt-6">
                <Link href={`/reports/review?doc=${id}`}>Check them and add to the boxes</Link>
              </Button>
            </Section>
          )}
        </div>

        {/* ─── The paper, and before it ──────────── */}
        <aside className="space-y-12">
          <div className="sheet tilt">
            <p className="small">{format(date, 'd MMMM yyyy')}</p>
            <h2 className="h2 mt-1">Original Source</h2>
            <div className="mt-4 space-y-2 italic">
              {(tests.length ? tests : meds).slice(0, 5).map((t, i) => (
                <p key={i} className={cn(isOff(t) && 'bg-note px-1')}>
                  {tests.length
                    ? `${testName(t)}: ${t.value} ${t.unit || ''}`
                    : `${t.name}, ${t.dosage || ''}`}
                </p>
              ))}
            </div>
            <p className="small mt-5">
              {doc.ocrStatus === 'COMPLETED'
                ? `Read by machine${doc.ocrResult?.createdAt ? ` on ${format(new Date(doc.ocrResult.createdAt), 'd MMMM yyyy')}` : ''}.${confidence ? ` Confidence: ${Math.round(confidence * 100)}%.` : ''} Check it against the paper.`
                : 'Not read yet.'}
            </p>
            {doc.fileUrl && (
              <a
                className="link mt-4 inline-block"
                href={doc.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View Scanned Image
              </a>
            )}
          </div>

          {trends.length > 0 && (
            <div>
              <h2 className="h2">Longitudinal Trends</h2>
              <div className="rows mt-4">
                {trends.map((t) => (
                  <div key={t.name} className="py-5">
                    <p className="h3">{t.name}</p>
                    <Spark values={t.values} label={`${t.name}: ${t.values.join(', ')}`} />
                    <p className="small">
                      From {t.values[0]} to {t.values[t.values.length - 1]} {t.unit}
                    </p>
                  </div>
                ))}
              </div>
              <Link href="/timeline" className="link mt-4 inline-block">
                Full Trend View
              </Link>
            </div>
          )}
        </aside>
      </div>
    </Page>
  );
}

const isOff = (t: any) => !!t.status && t.status.toUpperCase() !== 'NORMAL';

function Marker({ test: t }: { test: any }) {
  const status = (t.status || '').toUpperCase();
  const range = testRange(t);
  const nums = String(range)
    .match(/\d+(?:\.\d+)?/g)
    ?.map(Number);
  const value = parseFloat(t.value);
  const day = t.date ? format(new Date(t.date), 'd MMM yyyy') : '';
  // The bar has the usual range in its middle half
  const at =
    nums?.length === 2 && nums[1]! > nums[0]! && Number.isFinite(value)
      ? Math.max(3, Math.min(97, 25 + ((value - nums[0]!) / (nums[1]! - nums[0]!)) * 50))
      : null;
  return (
    <li className="grid items-center gap-x-10 gap-y-4 py-6 sm:grid-cols-[1.1fr_1fr]">
      <div>
        <p className="flex flex-wrap items-center gap-3">
          <span className="h3">{testName(t)}</span>
          {status && (
            <span className={cn('tag', isOff(t) ? 'bad' : 'good')}>{sentence(status)}</span>
          )}
        </p>
        <p
          className={cn(
            'mt-1 text-[34px] leading-tight tracking-[-0.055em]',
            isOff(t) && 'text-bad',
          )}
        >
          {t.value} <span className="text-[18px] tracking-normal text-soft">{t.unit}</span>
        </p>
        {day && <p className="small mt-1">{day}</p>}
        {t.note && <p className="small mt-1">{t.note}</p>}
      </div>
      <div>
        {at !== null && (
          <div className="relative h-4 rounded-full bg-chip" aria-hidden="true">
            <span
              className="absolute inset-y-0 left-1/4 w-1/2 rounded-full"
              style={{ background: 'var(--box-2)' }}
            />
            <span
              className="absolute -top-1 h-6 w-2 -translate-x-1/2 rounded-full bg-ink"
              style={{ left: `${at}%` }}
            />
          </div>
        )}
        <p className="small mt-2.5">
          {range ? `Reference Range ${range} ${t.unit || ''}` : 'No range on the paper'}
        </p>
      </div>
    </li>
  );
}
