// ============================================
// Maate Web — The schedule as a calendar file
// Opens in Apple Calendar, Google Calendar and Outlook
// ============================================

import type { Medicine } from './boxes';

interface MealLike {
  mealType: string;
  scheduledTime: string;
  dietaryNotes?: string | null;
}
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const clean = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
const pad = (n: number) => String(n).padStart(2, '0');

export function calendarFile(meds: Medicine[], meals: MealLike[], now: Date): string {
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const stamp = `${now.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const event = (uid: string, time: string, title: string, text: string, days?: number[] | null) => [
    'BEGIN:VEVENT',
    `UID:${uid}@maate`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${date}T${time.replace(':', '')}00`,
    'DURATION:PT10M',
    `RRULE:FREQ=${days?.length ? `WEEKLY;BYDAY=${days.map((d) => DAYS[d - 1]).join(',')}` : 'DAILY'}`,
    `SUMMARY:${clean(title)}`,
    ...(text ? [`DESCRIPTION:${clean(text)}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0M',
    `DESCRIPTION:${clean(title)}`,
    'END:VALARM',
    'END:VEVENT',
  ];
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Maate//Schedule//EN',
    ...meds.flatMap((m) =>
      (m.timesOfDay ?? []).flatMap((t) =>
        event(
          `${m.id}-${t.replace(':', '')}`,
          t,
          m.medicineName,
          [m.dosage, m.instructions].filter(Boolean).join(', '),
          m.daysOfWeek,
        ),
      ),
    ),
    ...meals.flatMap((m, i) =>
      event(
        `meal-${i}-${m.scheduledTime.replace(':', '')}`,
        m.scheduledTime,
        m.mealType.charAt(0) + m.mealType.slice(1).toLowerCase(),
        m.dietaryNotes ?? '',
      ),
    ),
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
