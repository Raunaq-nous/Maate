// ============================================
// Doses — which doses of a day are taken
// One log per medicine and day. The times taken stand in its note.
// ============================================

const TIMES = /Times taken: ([\d:, ]+)/;

export interface DayLog {
  reminderId: string;
  response: string | null;
  respondedAt?: Date | null;
  notes: string | null;
}

export function timesTaken(med: { id: string; timesOfDay: string[] }, logs: DayLog[]): string[] {
  const taken = new Set<string>();
  for (const log of logs) {
    if (log.reminderId !== med.id || !log.response || log.response === 'SKIPPED') continue;
    const noted = log.notes?.match(TIMES)?.[1]?.split(',').map((t) => t.trim());
    for (const t of noted ?? (log.response === 'TAKEN' ? med.timesOfDay : [])) taken.add(t);
  }
  return med.timesOfDay.filter((t) => taken.has(t));
}

/** When the last snooze of this medicine is over */
export function snoozedUntil(med: { id: string; snoozeMinutes: number }, logs: DayLog[]): number {
  return Math.max(
    0,
    ...logs
      .filter((l) => l.reminderId === med.id && l.response === 'SNOOZED' && l.respondedAt)
      .map((l) => l.respondedAt!.getTime() + med.snoozeMinutes * 60_000),
  );
}

/** `isoDay` is 1 for Monday to 7 for Sunday, `date` is yyyy-MM-dd. Both are the person's own. */
export function runsOn(
  med: { daysOfWeek: number[]; startDate: Date; endDate: Date | null },
  isoDay: number,
  date: string,
): boolean {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  if (med.daysOfWeek.length && !med.daysOfWeek.includes(isoDay)) return false;
  return day(med.startDate) <= date && (!med.endDate || day(med.endDate) >= date);
}

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
