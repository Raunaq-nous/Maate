// ============================================
// Maate Web — The week
// Four boxes, seven days, and everything that goes in them
// ============================================

'use client';

import { AddReminder } from '@/components/kitchen/add-reminder';
import { DoseList } from '@/components/kitchen/dose-list';
import { Empty, Page, Section } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDay } from '@/hooks/use-day';
import apiClient from '@/lib/api';
import { BOXES, CellState, ReminderLog, weekGrid } from '@/lib/boxes';
import { calendarFile, download } from '@/lib/calendar';
import { sentence } from '@/lib/papers';
import { useAuthStore } from '@/store/use-auth-store';
import { format, startOfDay, subDays } from 'date-fns';
import { Bell, CalendarPlus, Check, Moon, Plus, Trash2 } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';

const words: Record<CellState, string> = {
  taken: 'taken',
  missed: 'missed',
  later: 'not due yet',
  none: 'nothing in it',
};

export default function RemindersPage() {
  const day = useDay();
  const profile = useAuthStore((s) => s.selectedProfileId);
  const [open, setOpen] = useState(false);
  const [past, setPast] = useState<ReminderLog[] | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('add')) setOpen(true);
  }, []);

  useEffect(() => {
    let on = true;
    // The API answers with at most a hundred at a time
    const load = async () => {
      const all: ReminderLog[] = [];
      const startDate = startOfDay(subDays(new Date(), 6)).toISOString();
      for (let offset = 0; offset < 1000; offset += 100) {
        const res = await apiClient.get('/reminders/history', {
          params: { startDate, reminderType: 'MEDICINE', limit: 100, offset },
        });
        const page: ReminderLog[] = res.data?.data ?? [];
        all.push(...page);
        if (page.length < 100) break;
      }
      return all;
    };
    load()
      .then((l) => on && setPast(l))
      .catch(() => on && setPast([]));
    return () => {
      on = false;
    };
  }, [profile]);

  const week = useMemo(() => {
    const today = new Date().toDateString();
    const before = (past ?? []).filter((l) => new Date(l.scheduledAt).toDateString() !== today);
    return weekGrid(day.meds, [...before, ...day.logs], day.now);
  }, [past, day.meds, day.logs, day.now]);

  const doses = day.boxes.flatMap((b) => b.doses);
  const others = [
    ...day.meals.map((m) => ({
      kind: 'meal' as const,
      id: m.id,
      title: `${sentence(m.mealType)} Reminder`,
      time: m.scheduledTime,
      note: m.dietaryNotes || 'Meal time',
    })),
    ...(day.water
      ? [
          {
            kind: 'water' as const,
            id: day.water.id,
            title: 'Hydration Goal',
            time: `${day.water.activeStart} to ${day.water.activeEnd}`,
            note: `${day.water.dailyGoalMl} ml, a glass is ${day.water.glassSizeMl} ml`,
          },
        ]
      : []),
  ];
  const total = doses.length + others.length;
  const done =
    doses.filter((d) => d.taken).length +
    others.filter((o) => day.statusOf(o.id) === 'TAKEN').length;

  const loading = day.loading || past === null;
  const anything = week.cells.flat().some((c) => c !== 'none');
  const worst = week.worst >= 0 ? BOXES[week.worst]!.name : '';
  const times = week.worst >= 0 ? week.missed[week.worst]! : 0;
  const title = loading
    ? 'The week'
    : !anything
      ? 'Your Schedule'
      : worst
        ? times === 1
          ? `The ${worst.toLowerCase()} box was missed once`
          : `The ${worst.toLowerCase()} box is the hard one`
        : 'Every box was emptied';

  return (
    <Page
      title={title}
      lede={
        worst
          ? 'Not to tell anybody off. To find out what gets in the way.'
          : 'Manage your medications, meals, and health goals.'
      }
      actions={
        <Button onClick={() => setOpen(true)}>
          <Plus size={19} aria-hidden="true" />
          Add Reminder
        </Button>
      }
    >
      <AddReminder open={open} onOpenChange={setOpen} onSaved={day.refresh} />

      {/* ─── Seven days ───────────────────────── */}
      <div className="mt-10 max-w-[960px]">
        {loading ? (
          <Skeleton className="h-80" />
        ) : anything ? (
          <>
            <div className="week" role="table" aria-label="The last seven days">
              <span role="row" className="contents">
                <span role="columnheader">
                  <span className="sr-only">Box</span>
                </span>
                {week.days.map((d, i) => (
                  <span key={i} role="columnheader" className="small text-center">
                    {i === 6 ? 'Today' : format(d, 'EEE')}
                  </span>
                ))}
              </span>
              {week.cells.map((row, b) => (
                <span key={b} role="row" className="contents">
                  <span role="rowheader" className="h3 max-sm:!text-[15px]">
                    {BOXES[b]!.name}
                  </span>
                  {row.map((c, d) => (
                    <span
                      key={d}
                      role="cell"
                      className={`cell ${c}`}
                      style={{ '--c': BOXES[b]!.color } as React.CSSProperties}
                      title={`${BOXES[b]!.name}, ${format(week.days[d]!, 'EEEE')}: ${words[c]}`}
                    >
                      <span className="sr-only">{words[c]}</span>
                    </span>
                  ))}
                </span>
              ))}
            </div>
            <p className="small mt-5">
              {week.full} of 7 days had every box empty.
              {week.percent !== null && ` ${week.percent}% of all of them.`} A red outline means it
              stayed full.
            </p>
          </>
        ) : (
          <Empty
            title="Nothing in the boxes yet"
            action={<Button onClick={() => setOpen(true)}>Add the first one</Button>}
          >
            Add a medicine with its time. After a day or two this page shows which box is the hard
            one.
          </Empty>
        )}
      </div>

      <div className="grid gap-x-20 lg:grid-cols-[1.7fr_1fr]">
        <div>
          {/* ─── Today ────────────────────────── */}
          <Section
            title="Today"
            aside={
              total
                ? `You've completed ${done} of ${total} tasks, ${Math.round((done / total) * 100)}%`
                : undefined
            }
          >
            <DoseList day={day} manage />
          </Section>

          {others.length > 0 && (
            <Section title="Meals and water">
              <ul className="rows">
                {others.map((o) => {
                  const status = day.statusOf(o.id);
                  const finished = status === 'TAKEN';
                  return (
                    <li key={o.id} className="row flex-wrap sm:flex-nowrap">
                      <span className="w-32 flex-none">{o.time}</span>
                      <span className="min-w-[50%] flex-1 sm:min-w-0">
                        <span className={`h3 block ${finished ? 'text-soft' : ''}`}>{o.title}</span>
                        <span className="small">{o.note}</span>
                      </span>
                      {status === 'SNOOZED' && <span className="tag">Snoozed</span>}
                      <span className="flex flex-none gap-1.5">
                        {!finished && status !== 'SNOOZED' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => day.snooze(o.kind, o.id, o.title)}
                          >
                            Snooze
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant={finished ? 'outline' : 'default'}
                          aria-pressed={finished}
                          onClick={() => day.markOther(o.kind, o.id, o.title, !finished)}
                        >
                          {finished && <Check size={17} aria-hidden="true" />}
                          Done
                        </Button>
                        {o.kind === 'meal' && (
                          <button
                            className="icon-btn text-soft hover:text-bad"
                            aria-label={`Delete ${o.title}`}
                            onClick={() => confirm(`Remove ${o.title}?`) && day.remove(o.id)}
                          >
                            <Trash2 size={19} />
                          </button>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
        </div>

        {/* ─── Beside it ────────────────────────── */}
        <div>
          <Section title="Smart Notifications" id="alerts">
            <dl className="rows">
              {[
                { Icon: Moon, name: 'Quiet Mode', text: 'No alerts between 10PM - 7AM' },
                { Icon: Bell, name: 'Critical Alerts', text: 'Breakthrough for medications' },
              ].map(({ Icon, name, text }) => (
                <Fragment key={name}>
                  <div className="row">
                    <Icon size={22} aria-hidden="true" className="flex-none" />
                    <div>
                      <dt className="h3">{name}</dt>
                      <dd className="small">{text}</dd>
                      <dd className="small mt-1">Not switched on yet</dd>
                    </div>
                  </div>
                </Fragment>
              ))}
            </dl>
          </Section>

          <Section title="Sync with Calendar">
            <p>
              Add your medication schedule to Apple Calendar or Google Calendar. You get a file with
              every time in it. Open it once.
            </p>
            <Button
              variant="outline"
              className="mt-5"
              disabled={!day.meds.length && !day.meals.length}
              onClick={() =>
                download(
                  'maate-schedule.ics',
                  calendarFile(day.meds, day.meals, new Date()),
                  'text/calendar',
                )
              }
            >
              <CalendarPlus size={19} aria-hidden="true" />
              Get the calendar file
            </Button>
          </Section>
        </div>
      </div>
    </Page>
  );
}
