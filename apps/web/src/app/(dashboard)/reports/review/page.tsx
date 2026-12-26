// ============================================
// Maate Web — Check what was read
// The paper says one thing, the machine read another: a person decides
// ============================================

'use client';

import { Empty, Page, Section } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { BOXES, boxOf } from '@/lib/boxes';
import { mealFrom, timesFrom } from '@/lib/timing';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Plus, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

interface Row {
  id: string;
  name: string;
  originalName: string;
  dosage: string;
  timing: string;
  times: string[];
  meal: string;
  confidence: number | null;
  checked: boolean;
}

const FREQUENCY = ['', 'ONCE_DAILY', 'TWICE_DAILY', 'THRICE_DAILY', 'FOUR_TIMES'];
const SURE = 0.8;

/** After this, a prescription may well have changed. */
const OLD_DAYS = 90;
const isOld = (doc: any) =>
  !!doc?.documentDate && Date.now() - +new Date(doc.documentDate) > OLD_DAYS * 86_400_000;

const row = (m: any, i: number, old = false): Row => {
  const timing = [m.frequency || m.timing, m.instructions].filter(Boolean).join(', ');
  const confidence = typeof m.confidence === 'number' ? m.confidence : null;
  return {
    id: `r${i}`,
    name: m.name || '',
    originalName: m.originalName || m.name || '',
    dosage: m.dosage || '',
    timing,
    times: timesFrom(timing),
    meal: mealFrom(timing),
    confidence,
    checked: !old && (confidence === null || confidence >= SURE),
  };
};

const EXAMPLE = [
  {
    name: 'Metformin',
    originalName: 'Metform-500',
    dosage: '500mg',
    timing: 'Twice daily after meals',
    confidence: 0.95,
  },
  {
    name: 'Atorvastatin',
    originalName: 'Atorvas 20',
    dosage: '20mg',
    timing: 'Once daily at night',
    confidence: 0.72,
  },
  {
    name: 'Lisinopril',
    originalName: 'Lisin 10mg',
    dosage: '10mg',
    timing: 'Once daily morning',
    confidence: 0.88,
  },
];

export default function OCRReviewPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [docId, setDocId] = useState<string | null>(null);
  const [doc, setDoc] = useState<any>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [have, setHave] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('doc');
    setDocId(id);
    if (!id) {
      setDoc({ title: 'Lab_Report_May_2026.pdf' });
      setRows(EXAMPLE.map((m, i) => row(m, i)));
      setLoading(false);
      return;
    }
    Promise.allSettled([
      apiClient.get(`/documents/${id}`),
      apiClient.get('/reminders/active'),
    ]).then(([d, r]) => {
      if (d.status === 'fulfilled') {
        const found = d.value.data?.data;
        setDoc(found);
        setRows(
          (found?.ocrResult?.structuredData?.medications ?? []).map((m: any, i: number) =>
            row(m, i, isOld(found)),
          ),
        );
      }
      if (r.status === 'fulfilled')
        setHave(
          (r.value.data?.data?.meds ?? []).map((m: any) => m.medicineName.trim().toLowerCase()),
        );
      setLoading(false);
    });
  }, []);

  const example = !docId;
  const old = isOld(doc);
  const update = (id: string, updates: Partial<Row>) =>
    setRows((prev) => prev.map((m) => (m.id === id ? { ...m, ...updates } : m)));
  const unsure = rows.filter((r) => !r.checked).length;
  const incomplete = (r: Row) => !r.name.trim() || !r.times.length || r.times.some((t) => !t);

  const approve = async () => {
    setTried(true);
    if (rows.some(incomplete) || unsure) {
      toast({
        title: 'Not yet',
        description: unsure
          ? old
            ? 'Say for each one if you still take it, or remove it.'
            : 'Look at the ones marked in yellow first.'
          : 'Every medicine needs a name and a time.',
        variant: 'destructive',
      });
      return;
    }
    setSaving(true);
    const results = await Promise.allSettled(
      rows.map((r) => {
        const timesOfDay = [...new Set(r.times)].sort();
        return apiClient.post('/reminders', {
          medicineName: r.name.trim(),
          dosage: r.dosage,
          frequency: FREQUENCY[timesOfDay.length] ?? 'CUSTOM',
          timesOfDay,
          mealRelation: r.meal,
          instructions: '',
        });
      }),
    );
    setSaving(false);
    const left = rows.filter((_, i) => results[i]!.status === 'rejected');
    if (left.length) {
      setRows(left);
      toast({
        title: `${left.length} of ${rows.length} could not be saved`,
        description: 'The ones still on this page are not in the boxes yet. Try them again.',
        variant: 'destructive',
      });
      return;
    }
    toast({ title: 'They are in the boxes', description: 'Your schedule is updated.' });
    router.push('/reminders');
  };

  const back = docId
    ? { href: `/reports/${docId}`, label: 'Back to the paper' }
    : { href: '/records', label: 'Papers' };

  return (
    <Page
      title={
        loading
          ? 'Reading…'
          : old && rows.length
            ? 'Do you still take these?'
            : unsure
              ? `I am not sure about ${unsure === 1 ? 'one of these' : `${unsure} of these`}`
              : 'Is this right?'
      }
      lede="Verify the medicines extracted from your report. Nothing goes into a box before you say so."
      back={back}
    >
      {example && !loading && (
        <p className="sticky-note mt-8 inline-block">
          This is an example. Open a prescription in{' '}
          <Link href="/records" className="link">
            Papers
          </Link>{' '}
          to check a real one.
        </p>
      )}
      {old && !loading && rows.length > 0 && (
        <p className="sticky-note mt-8 max-w-[44em]">
          This paper is from {format(new Date(doc.documentDate), 'd MMMM yyyy')}. Doctors change
          medicines, and an old list can be dangerous to follow. Remove everything you no longer
          take. Not sure? Ask the doctor first.
        </p>
      )}
      {loading ? (
        <RowsSkeleton n={3} />
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[1fr_340px]">
          <div>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="h2">Detected Medications ({rows.length})</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setRows([
                    ...rows,
                    {
                      id: `new${Date.now()}`,
                      name: '',
                      originalName: '',
                      dosage: '',
                      timing: '',
                      times: ['08:00'],
                      meal: 'ANY',
                      confidence: null,
                      checked: true,
                    },
                  ])
                }
              >
                <Plus size={18} aria-hidden="true" />
                Add Missing
              </Button>
            </div>

            {rows.length ? (
              <ul className="rows">
                {rows.map((r) => (
                  <li
                    key={r.id}
                    className={cn(
                      'py-7',
                      !r.checked && 'my-3 rounded-[22px] !border-0 bg-note px-6',
                    )}
                  >
                    <div className="grid gap-4 sm:grid-cols-[1.5fr_1fr]">
                      <Field
                        label="Medicine"
                        value={r.name}
                        error={tried && !r.name.trim() ? 'Name is required' : undefined}
                        onChange={(e) => update(r.id, { name: e.target.value })}
                      />
                      <Field
                        label="Dosage"
                        value={r.dosage}
                        onChange={(e) => update(r.id, { dosage: e.target.value })}
                      />
                    </div>
                    <div className="mt-4 grid items-end gap-4 sm:grid-cols-[1.5fr_1fr]">
                      <fieldset>
                        <legend className="label">
                          Timing
                          {r.times.length > 0 &&
                            `: ${[...new Set(r.times.filter(Boolean).map((t) => BOXES[boxOf(t)]!.name.toLowerCase()))].join(' and ')} box`}
                        </legend>
                        <div className="flex flex-wrap gap-2">
                          {r.times.map((t, i) => (
                            <span key={i} className="flex items-center">
                              <input
                                type="time"
                                aria-label={`Time ${i + 1}`}
                                className="field !w-[170px]"
                                value={t}
                                onChange={(e) =>
                                  update(r.id, {
                                    times: r.times.map((x, j) => (j === i ? e.target.value : x)),
                                  })
                                }
                              />
                              <button
                                type="button"
                                className="icon-btn"
                                aria-label={`Remove ${t}`}
                                onClick={() =>
                                  update(r.id, { times: r.times.filter((_, j) => j !== i) })
                                }
                              >
                                <X size={17} />
                              </button>
                            </span>
                          ))}
                          {r.times.length < 4 && (
                            <Button
                              variant="ghost"
                              onClick={() =>
                                update(r.id, {
                                  times: [
                                    ...r.times,
                                    ['08:00', '14:00', '20:00', '22:00'].find(
                                      (t) => !r.times.includes(t),
                                    )!,
                                  ],
                                })
                              }
                            >
                              <Plus size={18} aria-hidden="true" />
                              {r.times.length ? 'Another time' : 'Choose a time'}
                            </Button>
                          )}
                        </div>
                      </fieldset>
                      <Select
                        label="Meal Relation"
                        value={r.meal}
                        onChange={(e) => update(r.id, { meal: e.target.value })}
                      >
                        <option value="ANY">Any Time</option>
                        <option value="BEFORE_MEAL">Before Meal</option>
                        <option value="AFTER_MEAL">After Meal</option>
                        <option value="WITH_MEAL">With Meal</option>
                        <option value="EMPTY_STOMACH">Empty Stomach</option>
                      </Select>
                    </div>
                    {tried && !r.times.length && (
                      <p className="small mt-2 !text-bad">Choose a time for this one.</p>
                    )}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="small max-w-[34em]">
                        {r.originalName && (
                          <>
                            Original: “{r.originalName}
                            {r.timing && `, ${r.timing}`}”.{' '}
                          </>
                        )}
                        {r.confidence !== null && `${Math.round(r.confidence * 100)}% Confidence. `}
                        {!r.checked &&
                          !old &&
                          'AI was unsure about this extraction. Please verify dosages carefully. '}
                        {have.includes(r.name.trim().toLowerCase()) && (
                          <strong className="font-medium text-bad">
                            You already have {r.name} in your boxes. Adding it makes a second
                            reminder.
                          </strong>
                        )}
                      </p>
                      <span className="flex gap-1.5">
                        {!r.checked && (
                          <Button size="sm" onClick={() => update(r.id, { checked: true })}>
                            {old ? 'I still take this' : 'It is right now'}
                          </Button>
                        )}
                        <button
                          className="icon-btn hover:text-bad"
                          aria-label={`Remove ${r.name || 'this medicine'}`}
                          onClick={() => setRows(rows.filter((x) => x.id !== r.id))}
                        >
                          <Trash2 size={19} />
                        </button>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No medicines on this paper">
                {doc
                  ? 'If there should be one, add it yourself.'
                  : 'I cannot find that paper. Go back and open it again.'}
              </Empty>
            )}

            <div className="mt-8 flex flex-wrap gap-3">
              <Button onClick={approve} disabled={saving || !rows.length || example}>
                {saving ? 'Saving to Health Vault...' : 'Approve & Update Schedule'}
              </Button>
              <Button asChild variant="ghost">
                <Link href={back.href}>Cancel & Discard</Link>
              </Button>
            </div>
          </div>

          <aside>
            <div className="sheet tilt">
              <p className="small">Source Document</p>
              <p className="h2 mt-1 break-words">{doc?.title || 'Untitled paper'}</p>
              <div className="mt-4 space-y-2 italic">
                {rows
                  .filter((r) => r.originalName)
                  .map((r) => (
                    <p key={r.id} className={cn(!r.checked && 'bg-note px-1')}>
                      {[r.originalName, r.timing].filter(Boolean).join(', ')}
                    </p>
                  ))}
              </div>
              {doc?.fileUrl && (
                <a
                  className="link mt-5 inline-block"
                  href={doc.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View Original
                </a>
              )}
            </div>
            <Section title="Automatic Scheduling" className="!mt-12">
              <p>
                Approved medicines will be added to your daily schedule and medication adherence
                tracker automatically.
              </p>
            </Section>
          </aside>
        </div>
      )}
    </Page>
  );
}
