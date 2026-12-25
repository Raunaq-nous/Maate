// ============================================
// Maate Clinician Portal — What the doctor sees
// Read only, no account, closes by itself
// ============================================

'use client';

import { FinePrint, Mark, Section } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { eventLabel, eventReading, eventSource } from '@/lib/events';
import { mealWords, paperKind, sentence } from '@/lib/papers';
import { cn } from '@/lib/utils';
import axios from 'axios';
import { differenceInYears, format, parseISO } from 'date-fns';
import { Printer } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002/api/v1';
const words = (s?: string) => (s ? sentence(s).replace(/_/g, ' ') : '');

export default function DoctorPortalPage() {
  const params = useParams();
  const token = params?.token as string;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    const fetchSharedRecords = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await axios.get(`${API_BASE}/share/doctor/view/${token}`);
        setData(res.data?.data);
      } catch (err: any) {
        console.error('Failed to load doctor share', err);
        const msg =
          err.response?.data?.message ||
          'This medical share link is invalid, expired, or has been revoked by the patient.';
        setError(msg);
      } finally {
        setLoading(false);
      }
    };

    fetchSharedRecords();
  }, [token]);

  const top = (
    <header className="top">
      <span className="brand">
        <Mark />
        Maate
      </span>
      <span className="ml-3 text-soft">Clinician Portal</span>
      <span className="ml-auto text-right max-sm:hidden">
        Secure Read-Only Access
        {data?.shareInfo?.doctorName && `, ${data.shareInfo.doctorName}`}
      </span>
    </header>
  );

  if (loading)
    return (
      <>
        {top}
        <main className="page">
          <h1 className="title">Loading Patient Records...</h1>
          <p className="lede">Decrypting clinical records and verifying share token</p>
          <div className="mt-8">
            <RowsSkeleton n={4} />
          </div>
        </main>
      </>
    );

  if (error || !data)
    return (
      <>
        {top}
        <main className="page grid grid-cols-1 gap-x-20 gap-y-12 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <h1 className="title">This door is closed</h1>
            <p className="lede">Access Restricted. {error}</p>
            <div className="sticky-note mt-8 max-w-[40em]">
              <h2 className="h3">Why it is closed</h2>
              <p className="mt-1">
                Access to this health record is governed by patient consent. Share links expire
                automatically or can be revoked by the patient at any time.
              </p>
            </div>
          </div>
          <div className="door shut max-w-sm" aria-hidden="true">
            <div className="in" />
            <div className="leaf" />
          </div>
        </main>
      </>
    );

  const { patient, shareInfo, documents, vitals, medications, timeline } = data;
  const born = patient.dateOfBirth ? parseISO(patient.dateOfBirth) : null;

  return (
    <>
      {top}
      <main className="page">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="title">{patient.fullName}</h1>
            <p className="lede">
              {[
                born && `${differenceInYears(new Date(), born)} years`,
                patient.gender && `Gender: ${patient.gender.toLowerCase().replace(/_/g, ' ')}`,
                born && `DOB: ${format(born, 'd MMM yyyy')}`,
                patient.bloodGroup && `Blood Group: ${patient.bloodGroup}`,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
          </div>
          <Button variant="outline" className="no-print" onClick={() => window.print()}>
            <Printer size={18} aria-hidden="true" />
            Print
          </Button>
        </div>
        <p className="small mt-4">
          Access Expires: {format(parseISO(shareInfo.expiresAt), 'd MMM yyyy, H:mm')}. Resources
          Shared: {shareInfo.sharedResources?.map((r: string) => words(r)).join(', ')}
        </p>

        <div className="grid grid-cols-1 gap-x-20 lg:grid-cols-[1.7fr_1fr]">
          <div className="min-w-0">
            <Section
              title="Medical Documents & Diagnostic Reports"
              aside={`${documents?.length || 0} Records`}
            >
              {!documents?.length ? (
                <p className="border-t border-line pt-5">
                  No diagnostic documents shared in this consultation.
                </p>
              ) : (
                <div className="space-y-8">
                  {documents.map((d: any) => (
                    <Paper key={d.id} doc={d} />
                  ))}
                </div>
              )}
            </Section>

            {timeline?.length > 0 && (
              <Section title="Health Timeline">
                <ul className="rows">
                  {timeline.map((e: any) => (
                    <li key={e.id} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[120px_1fr]">
                      <span className="small pt-0.5">
                        {format(parseISO(e.occurredAt), 'd MMM yyyy')}
                      </span>
                      <span>
                        <span className="h3 block">{e.title}</span>
                        <span className="small">
                          {[eventLabel(e.eventType), eventSource(e), eventReading(e), e.description]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>

          <div>
            <Section title="Active Medications">
              {!medications?.length ? (
                <p className="border-t border-line pt-5">No active medication regimens shared.</p>
              ) : (
                <ul className="rows">
                  {medications.map((m: any) => (
                    <li key={m.id} className="py-4">
                      <p className="h3">
                        {m.medicineName}
                        {m.dosage && <span className="text-soft"> {m.dosage}</span>}
                      </p>
                      <p className="small">
                        {[
                          words(m.frequency),
                          mealWords(m.mealRelation),
                          !m.dosage && 'No dose given',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                        {m.timesOfDay?.length > 0 && `. Schedule: ${m.timesOfDay.join(', ')}`}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Recent Vital Signs">
              {!vitals?.length ? (
                <p className="border-t border-line pt-5">No vital signs recorded.</p>
              ) : (
                <ul className="rows">
                  {vitals.slice(0, 8).map((v: any) => (
                    <li key={v.id} className="row justify-between">
                      <span>
                        <span className="h3 block">{words(v.type)}</span>
                        <span className="small">
                          {format(parseISO(v.measuredAt), 'd MMM, H:mm')}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="h2 block">
                          {v.value}
                          {v.valueSecondary ? `/${v.valueSecondary}` : ''}{' '}
                          <span className="small">{v.unit}</span>
                        </span>
                        {v.status && <Status value={v.status} />}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </div>
        <FinePrint>
          Summaries were written by AI from the patient’s own papers. No doctor has checked them.
          Please read the original.
        </FinePrint>
      </main>
    </>
  );
}

function Status({ value }: { value?: string }) {
  if (!value) return <span className="small">Not marked</span>;
  return <span className={cn('tag', value === 'NORMAL' ? 'good' : 'bad')}>{words(value)}</span>;
}

function Paper({ doc: d }: { doc: any }) {
  const rec = d.aiSummary?.recommendations;
  const tests: any[] = d.ocrResult?.structuredData?.tests ?? [];
  const meds: any[] = d.ocrResult?.structuredData?.medications ?? [];
  return (
    <article className="sheet">
      <p className="small">
        {paperKind(d.documentType)}, Report Date: {format(parseISO(d.documentDate || d.createdAt), 'd MMMM yyyy')}
      </p>
      <h3 className="h2 mt-1">{d.title}</h3>
      {d.aiSummary && (
        <div className="mt-4">
          <p className="small">AI Clinical Synthesis</p>
          <p className="max-w-[46em]">{d.aiSummary.summaryText}</p>
          {rec && (
            <p className="small mt-2">
              Key Recommendations: {Array.isArray(rec) ? rec.join(' ') : JSON.stringify(rec)}
            </p>
          )}
        </div>
      )}
      {tests.length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left max-sm:text-[14px]">
            <thead className="small">
              <tr>
                {['Test / Biomarker', 'Value', 'Reference Range', 'Status'].map((h) => (
                  <th
                    key={h}
                    className="border-b border-line py-2 pr-4 font-normal max-sm:pr-2 max-sm:last:hidden"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tests.map((t, i) => (
                <tr key={i} className="border-b border-line">
                  <td className="py-3 pr-4 max-sm:pr-2">
                    {t.test_name || t.parameter || t.name}
                    <span className="mt-1 block sm:hidden">
                      <Status value={t.status} />
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3 pr-4 text-[20px] tracking-[-0.03em] max-sm:text-[16px]">
                    {t.value} {t.unit || ''}
                  </td>
                  <td className="py-3 pr-4 max-sm:pr-2 text-soft">
                    {t.reference_range || t.referenceRange || '–'}
                  </td>
                  <td className="py-3 max-sm:hidden">
                    <Status value={t.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {meds.length > 0 && (
        <ul className="rows mt-5">
          {meds.map((m, i) => (
            <li key={i} className="py-3">
              {[m.name, m.dosage, m.frequency].filter(Boolean).join(', ')}
            </li>
          ))}
        </ul>
      )}
      {d.fileUrl && (
        <a
          href={d.fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="link no-print mt-5 inline-block"
        >
          Open the original
        </a>
      )}
    </article>
  );
}
