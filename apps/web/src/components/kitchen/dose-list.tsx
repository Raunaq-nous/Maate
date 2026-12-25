// ============================================
// Maate Web — Today's medicines, one row for each time
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { RowsSkeleton } from '@/components/ui/skeleton';
import type { useDay } from '@/hooks/use-day';
import { BOXES, isLate } from '@/lib/boxes';
import { mealWords } from '@/lib/papers';
import { cn } from '@/lib/utils';
import { Camera, Check, Trash2 } from 'lucide-react';
import Link from 'next/link';

type Day = ReturnType<typeof useDay>;

export function DoseList({ day, manage }: { day: Day; manage?: boolean }) {
  if (day.loading) return <RowsSkeleton label="Loading schedule" />;
  const rows = day.boxes.flatMap((b) => b.doses.map((d) => ({ ...d, box: b })));
  if (!rows.length)
    return (
      <div className="border-y border-line py-8">
        <p className="h3">No active reminders for today.</p>
        <p className="small mt-1">
          Add a medicine and its time, and it goes into the right box by itself.
        </p>
      </div>
    );
  const clock = day.now.getHours() * 60 + day.now.getMinutes();
  return (
    <>
      {rows.some((r) => !r.taken) && (
        <Button asChild variant="outline" className="mb-5">
          <Link href="/check">
            <Camera size={19} aria-hidden="true" />
            Check a medicine with the camera
          </Link>
        </Button>
      )}
      <ul className="rows">
        {rows.map(({ box, ...dose }) => {
          const { med, time, taken, snoozed, checked, seen } = dose;
          const late = isLate(dose, clock);
          return (
            <li key={med.id + time} className="row flex-wrap sm:flex-nowrap">
              <span
                className="h-11 w-3 flex-none rounded-full"
                style={{ background: BOXES[box.index]!.color }}
                aria-hidden="true"
              />
              <span className="w-14 flex-none">
                <span className="sr-only">{BOXES[box.index]!.name} box, </span>
                {time}
              </span>
              <span className="min-w-[50%] flex-1 sm:min-w-0">
                <span className={cn('h3 block', taken && 'text-soft')}>{med.medicineName}</span>
                <span className="small">
                  {[med.dosage, mealWords(med.mealRelation), med.instructions]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </span>
              {late && <span className="tag bad">Missed</span>}
              {taken && checked && (
                <span className="tag good">{seen ? 'Pack and hand seen' : 'Pack checked'}</span>
              )}
              {snoozed && !taken && <span className="tag">Snoozed</span>}
              <span className="flex flex-none gap-1.5">
                {!taken && !snoozed && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => day.snooze('medicine', med.id, med.medicineName)}
                  >
                    Snooze
                  </Button>
                )}
                <Button
                  size="sm"
                  variant={taken ? 'outline' : 'default'}
                  aria-pressed={taken}
                  aria-label={`${med.medicineName} at ${time}: ${taken ? 'taken, put it back' : 'mark taken'}`}
                  onClick={() => day.markMedicine(med, [time], !taken)}
                >
                  {taken ? (
                    <>
                      <Check size={17} aria-hidden="true" />
                      Taken
                    </>
                  ) : (
                    'Mark Taken'
                  )}
                </Button>
                {manage && (
                  <button
                    className="icon-btn text-soft hover:text-bad"
                    aria-label={`Delete ${med.medicineName}`}
                    onClick={() =>
                      confirm(`Remove ${med.medicineName} from every day?`) && day.remove(med.id)
                    }
                  >
                    <Trash2 size={19} />
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
