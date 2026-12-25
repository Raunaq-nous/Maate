// ============================================
// Maate Web — Daily
// Food, sugar, water and what to order, for this one person
// ============================================

'use client';

import { Choices, Empty, FinePrint, Page, Section, Spark } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { Daily, useDaily } from '@/hooks/use-daily';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useState } from 'react';

type Send = ReturnType<typeof useDaily>['send'];

const TRACKS = [
  { id: 'food', label: 'Food and calories' },
  { id: 'sugar', label: 'Sugar' },
  { id: 'water', label: 'Water' },
];

export default function DailyPage() {
  const { data, failed, refresh, send } = useDaily();
  const on = (t: string) => !!data?.plan.tracks.includes(t);

  return (
    <Page
      title="Daily"
      lede="What went in, what was measured, and what runs out soon."
      actions={
        <Button asChild>
          <Link href="/chat">Tell Maate instead</Link>
        </Button>
      }
    >
      {!data ? (
        <div className="mt-10">
          {failed ? (
            <Empty title="I cannot see today" action={<Button onClick={refresh}>Try again</Button>}>
              The connection did not work. Nothing is lost.
            </Empty>
          ) : (
            <RowsSkeleton n={5} />
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-x-20 lg:grid-cols-2">
            {on('food') && <Food day={data} send={send} />}
            {on('sugar') && <Sugar day={data} send={send} />}
            {on('water') && <Water day={data} send={send} />}
          </div>
          <Supply day={data} send={send} />
          <Plan key={JSON.stringify(data.plan)} day={data} send={send} />
        </>
      )}
    </Page>
  );
}

function Food({ day, send }: { day: Daily; send: Send }) {
  const { toast } = useToast();
  const [text, setText] = useState('');
  const { food } = day;
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const res = await send('post', '/daily/food', { text });
    if (!res) return;
    setText('');
    if (res.unknown.length)
      toast({
        title: 'Some of it is not saved',
        description: `I do not know ${res.unknown.join(', ')}. Add the calories, like “${res.unknown[0]} 300 calories”.`,
      });
  };
  return (
    <Section title="Food">
      <p className="big">
        {food.kcal}{' '}
        <span className="h3 text-soft">{food.target ? `of ${food.target} kcal` : 'kcal'}</span>
      </p>
      <p className="small mt-2">
        {food.source === 'OWN' ? (
          'The daily number you entered.'
        ) : food.source === 'ESTIMATE' ? (
          'The daily number is an estimate for keeping the same weight. Enter your doctor’s number below if you have one.'
        ) : food.missing.length ? (
          <>
            For a daily number I need your {food.missing.join(', ')}.{' '}
            <Link href="/profile" className="link">
              Add it
            </Link>
          </>
        ) : (
          'Ask the doctor for a daily number, and enter it below.'
        )}
      </p>
      <form onSubmit={add} className="mt-5 flex items-end gap-2">
        <Field
          label="What did you eat?"
          value={text}
          maxLength={300}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. 2 rotis, a bowl of dal"
        />
        <Button type="submit" disabled={!text.trim()}>
          Add
        </Button>
      </form>
      {food.items.length > 0 && (
        <ul className="rows mt-6">
          {food.items.map((f) => (
            <li key={f.id} className="row">
              <span className="flex-1">
                <span className="h3 block">{f.name}</span>
                <span className="small">
                  {f.quantity} {f.unit}
                </span>
              </span>
              <span>
                {f.estimated && 'about '}
                {f.kcal} kcal
              </span>
              <button
                className="icon-btn text-soft hover:text-bad"
                aria-label={`Remove ${f.name}`}
                onClick={() => send('delete', `/daily/food/${f.id}`)}
              >
                <Trash2 size={19} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <FinePrint>Calories are rough, for home portions. Oil, ghee and size change them.</FinePrint>
    </Section>
  );
}

function Sugar({ day, send }: { day: Daily; send: Send }) {
  const [value, setValue] = useState('');
  const [when, setWhen] = useState<'BEFORE_FOOD' | 'AFTER_FOOD'>('BEFORE_FOOD');
  const [advice, setAdvice] = useState('');
  const latest = day.sugar[0];
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const res = await send('post', '/daily/sugar', { value: Number(value), when });
    if (!res) return;
    setValue('');
    setAdvice(res.data.advice ?? '');
  };
  return (
    <Section title="Sugar">
      <p className="big">
        {latest?.value ?? '–'} <span className="h3 text-soft">mg/dL</span>
      </p>
      <p className="small mt-2">
        {latest
          ? `${latest.when ? `${latest.when}, ` : ''}${format(new Date(latest.at), 'd MMMM, H:mm')}`
          : 'Nothing written down yet.'}
      </p>
      {advice && (
        <p role="alert" className="sticky-note mt-4">
          {advice}
        </p>
      )}
      <form onSubmit={save} className="mt-5 space-y-4">
        <Choices
          label="When"
          options={[
            { id: 'BEFORE_FOOD', label: 'Before food' },
            { id: 'AFTER_FOOD', label: 'After food' },
          ]}
          value={when}
          onChange={setWhen}
        />
        <div className="flex items-end gap-2">
          <Field
            label="Reading (mg/dL)"
            type="number"
            inputMode="numeric"
            min={20}
            max={700}
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="e.g. 130"
          />
          <Button type="submit" disabled={!value}>
            Save
          </Button>
        </div>
      </form>
      {day.sugar.length > 1 && (
        <div className="mt-6">
          <Spark
            values={[...day.sugar].reverse().map((s) => s.value)}
            label={`Last ${day.sugar.length} sugar readings, oldest first: ${[...day.sugar]
              .reverse()
              .map((s) => s.value)
              .join(', ')}`}
          />
          <ul className="rows mt-3">
            {day.sugar.slice(0, 5).map((s) => (
              <li key={s.id} className="row">
                <span className="flex-1">
                  <span className="h3 block">{s.value} mg/dL</span>
                  <span className="small">
                    {[s.when, format(new Date(s.at), 'd MMM, H:mm')].filter(Boolean).join(', ')}
                  </span>
                </span>
                {s.status !== 'NORMAL' && (
                  <span className="tag bad">{s.value < 70 ? 'Low' : 'High'}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

function Water({ day, send }: { day: Daily; send: Send }) {
  const { ml, goalMl, glassMl, ownGoal } = day.water;
  return (
    <Section title="Water">
      <p className="big">
        {ml} <span className="h3 text-soft">of {goalMl} ml</span>
      </p>
      <p className="small mt-2">
        {ownGoal ? (
          'Maate asks you to drink only when you are behind.'
        ) : (
          <>
            No goal set, so two litres.{' '}
            <Link href="/reminders?add=1" className="link">
              Set a goal to be reminded
            </Link>
          </>
        )}
      </p>
      <Button className="mt-5" onClick={() => send('post', '/daily/water', { ml: glassMl })}>
        <Plus size={18} aria-hidden="true" />
        One glass, {glassMl} ml
      </Button>
      <FinePrint>With heart or kidney trouble, ask the doctor how much water is right.</FinePrint>
    </Section>
  );
}

const shops = (name: string) => {
  const q = encodeURIComponent(name);
  return [
    { title: 'Tata 1mg', url: `https://www.1mg.com/search/all?name=${q}` },
    { title: 'PharmEasy', url: `https://pharmeasy.in/search/all?name=${q}` },
    { title: 'Apollo Pharmacy', url: `https://www.apollopharmacy.in/search-medicines/${q}` },
  ];
};

function Supply({ day, send }: { day: Daily; send: Send }) {
  return (
    <Section title="What runs out" id="supply" aside="Counts down from the day you counted">
      {day.supply.length ? (
        <ul className="rows">
          {day.supply.map((s) => (
            <SupplyRow key={`${s.id}${s.stockUnits}${s.expiresOn}`} med={s} send={send} />
          ))}
        </ul>
      ) : (
        <p className="border-t border-line pt-5">
          No medicines yet.{' '}
          <Link className="link" href="/reminders?add=1">
            Add the first one
          </Link>
        </p>
      )}
      <FinePrint>
        Maate opens the pharmacy’s page. You place the order there, and they may ask for the
        prescription.
      </FinePrint>
    </Section>
  );
}

function SupplyRow({ med, send }: { med: Daily['supply'][number]; send: Send }) {
  const [edit, setEdit] = useState(false);
  const [left, setLeft] = useState('');
  const [dose, setDose] = useState(String(med.unitsPerDose));
  const [expires, setExpires] = useState(med.expiresOn?.slice(0, 10) ?? '');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await send('put', `/reminders/medicine/${med.id}`, {
      ...(left && { stockUnits: Number(left) }),
      unitsPerDose: Number(dose),
      ...(expires && { expiresOn: expires }),
    });
    if (ok) setEdit(false);
  };
  return (
    <li className="py-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <span className="min-w-[50%] flex-1">
          <span className="h3 block">{med.name}</span>
          <span className={cn('small', med.order && 'text-bad')}>
            {med.expired
              ? 'Past its expiry date'
              : med.daysLeft === null
                ? 'Count the tablets once, and I tell you when to order'
                : med.daysLeft
                  ? `About ${med.daysLeft} ${med.daysLeft === 1 ? 'day' : 'days'} left`
                  : 'May have run out'}
          </span>
        </span>
        <Button size="sm" variant="ghost" aria-expanded={edit} onClick={() => setEdit(!edit)}>
          Count
        </Button>
        <span className="flex flex-wrap gap-2">
          {shops(med.name).map((s) => (
            <a
              key={s.title}
              className="choice inline-flex items-center"
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Find ${med.name} at ${s.title}`}
            >
              {s.title}
            </a>
          ))}
        </span>
      </div>
      {edit && (
        <form onSubmit={save} className="mt-4 grid items-end gap-4 sm:grid-cols-4">
          <Field
            label="Tablets left today"
            type="number"
            min={0}
            step="0.5"
            value={left}
            onChange={(e) => setLeft(e.target.value)}
          />
          <Field
            label="Tablets each time"
            type="number"
            min={0.25}
            step="0.25"
            required
            value={dose}
            onChange={(e) => setDose(e.target.value)}
          />
          <Field
            label="Expiry on the pack"
            type="date"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
          <Button type="submit">Save</Button>
        </form>
      )}
    </li>
  );
}

function Plan({ day, send }: { day: Daily; send: Send }) {
  const { toast } = useToast();
  const [plan, setPlan] = useState({
    tracks: day.plan.tracks,
    activity: day.plan.activity,
    dailyKcal: day.plan.dailyKcal?.toString() ?? '',
    sugarBeforeMax: day.plan.sugarBeforeMax?.toString() ?? '',
    sugarAfterMax: day.plan.sugarAfterMax?.toString() ?? '',
    dietNotes: day.plan.dietNotes ?? '',
  });
  const set = (k: keyof typeof plan, v: unknown) => setPlan((p) => ({ ...p, [k]: v }));
  const num = (v: string) => (v ? Number(v) : null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await send('put', '/daily/plan', {
      ...plan,
      dailyKcal: num(plan.dailyKcal),
      sugarBeforeMax: num(plan.sugarBeforeMax),
      sugarAfterMax: num(plan.sugarAfterMax),
      dietNotes: plan.dietNotes.trim() || null,
    });
    if (ok) toast({ title: 'Saved', description: 'The plan is updated.' });
  };
  return (
    <Section title="The plan" aside="Each person in the family has their own" className="max-w-[1000px]">
      <form onSubmit={save} className="space-y-6 border-t border-line pt-6">
        <fieldset>
          <legend className="label">What to keep track of</legend>
          <div className="flex flex-wrap gap-2">
            {TRACKS.map((t) => {
              const on = plan.tracks.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  className="choice"
                  aria-pressed={on}
                  onClick={() =>
                    set('tracks', on ? plan.tracks.filter((x) => x !== t.id) : [...plan.tracks, t.id])
                  }
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div>
          <label className="label" htmlFor="diet">
            Diet plan from the doctor or dietitian
          </label>
          <textarea
            id="diet"
            className="field min-h-[130px] py-4"
            maxLength={2000}
            value={plan.dietNotes}
            onChange={(e) => set('dietNotes', e.target.value)}
            placeholder="e.g. Less salt, no sweets, two rotis at dinner"
          />
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field
            label="Daily calories, if the doctor gave a number"
            type="number"
            min={800}
            max={5000}
            value={plan.dailyKcal}
            onChange={(e) => set('dailyKcal', e.target.value)}
          />
          <Select
            label="Moving about"
            value={plan.activity}
            onChange={(e) => set('activity', e.target.value)}
          >
            <option value="SEDENTARY">Mostly sitting</option>
            <option value="LIGHT">Light walks</option>
            <option value="MODERATE">Active most days</option>
            <option value="ACTIVE">Hard physical work</option>
          </Select>
          <Field
            label="Sugar limit before food (mg/dL)"
            type="number"
            min={80}
            max={300}
            value={plan.sugarBeforeMax}
            onChange={(e) => set('sugarBeforeMax', e.target.value)}
            hint="From the doctor. Without it, over 180 counts as high."
          />
          <Field
            label="Sugar limit after food (mg/dL)"
            type="number"
            min={100}
            max={400}
            value={plan.sugarAfterMax}
            onChange={(e) => set('sugarAfterMax', e.target.value)}
          />
        </div>
        <Button type="submit">Save the plan</Button>
      </form>
    </Section>
  );
}
