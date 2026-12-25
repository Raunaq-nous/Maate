// ============================================
// Maate Web — The four boxes
// Which dose sits in which box, and what state each box is in.
// Plain rules only, so they can be tested.
// ============================================

export const BOXES = [
  { name: 'Morning', color: 'var(--box-0)' },
  { name: 'Midday', color: 'var(--box-1)' },
  { name: 'Evening', color: 'var(--box-2)' },
  { name: 'Night', color: 'var(--box-3)' },
] as const;

/** How much the camera saw: the pack only, or also the hand at the mouth */
export type Camera = 'pack' | 'hand';
export type BoxState = 'empty' | 'taken' | 'late' | 'later';
export type CellState = 'none' | 'taken' | 'missed' | 'later';

export interface Medicine {
  id: string;
  medicineName: string;
  dosage?: string | null;
  timesOfDay?: string[] | null;
  daysOfWeek?: number[] | null;
  mealRelation?: string | null;
  instructions?: string | null;
  createdAt?: string | null;
  endDate?: string | null;
  snoozeMinutes?: number | null;
}

export interface ReminderLog {
  id?: string;
  reminderId: string;
  scheduledAt: string;
  respondedAt?: string | null;
  response?: string | null;
  notes?: string | null;
}

export interface Dose {
  med: Medicine;
  time: string;
  taken: boolean;
  /** The camera saw the right pack */
  checked: boolean;
  /** And then a hand at the mouth */
  seen: boolean;
  snoozed: boolean;
  /** Its time had passed before the medicine was added, so nobody missed it. */
  before: boolean;
}

export interface Box {
  index: number;
  doses: Dose[];
  state: BoxState;
  time: string;
}

/** Minutes of grace before an unopened box counts as late. */
export const GRACE_MINUTES = 30;
const NOTE = /Times taken: ([\d:, ]+)/;
const PACK = /Pack checked with the camera: ([\d:, ]+)/;
const HAND = /Hand seen at the mouth: ([\d:, ]+)/;

const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function boxOf(time: string): number {
  const h = Math.floor(minutes(time) / 60);
  if (h < 4) return 3;
  if (h < 11) return 0;
  if (h < 16) return 1;
  if (h < 21) return 2;
  return 3;
}

/**
 * The API keeps one log per medicine per day. For a medicine taken several times a day
 * the times already taken are written in the log's note, so each box keeps its own state.
 */
export function timesTaken(med: Medicine, log?: ReminderLog | null): string[] {
  const times = med.timesOfDay ?? [];
  if (!log || log.response === 'SKIPPED') return [];
  const note = log.notes?.match(NOTE)?.[1];
  if (note) {
    const noted = note.split(',').map((t) => t.trim());
    return times.filter((t) => noted.includes(t));
  }
  return log.response === 'TAKEN' ? [...times] : [];
}

/** The times at which the camera saw the right pack before the dose was marked. */
export const timesChecked = (log?: ReminderLog | null) => timesNoted(PACK, log);
/** The times at which it also saw a hand go to the mouth. */
export const timesSeen = (log?: ReminderLog | null) => timesNoted(HAND, log);

function timesNoted(what: RegExp, log?: ReminderLog | null): string[] {
  if (log?.response !== 'TAKEN') return [];
  return (log.notes?.match(what)?.[1] ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

/** What to send to the API when some of a medicine's times are ticked or unticked. */
export function markTimes(
  med: Medicine,
  log: ReminderLog | null | undefined,
  times: string[],
  taken: boolean,
  camera?: Camera,
): { response: 'TAKEN' | 'SKIPPED'; notes?: string } {
  const all = med.timesOfDay ?? [];
  const before = timesTaken(med, log);
  const after = all.filter((t) => (times.includes(t) ? taken : before.includes(t)));
  if (!after.length && all.length) return { response: 'SKIPPED', notes: '' };
  const noted = (old: string[], now: boolean) =>
    after.filter((t) => (old.includes(t) && before.includes(t)) || (now && times.includes(t)));
  const checked = noted(timesChecked(log), !!camera);
  const seen = noted(timesSeen(log), camera === 'hand');
  const notes = [
    all.length > 1 && `Times taken: ${after.join(', ')}`,
    checked.length && `Pack checked with the camera: ${checked.join(', ')}`,
    seen.length && `Hand seen at the mouth: ${seen.join(', ')}`,
  ].filter(Boolean);
  return { response: 'TAKEN', ...(notes.length && { notes: notes.join('. ') }) };
}

export function findLog(logs: ReminderLog[], reminderId: string) {
  return logs.find((l) => l.reminderId === reminderId) ?? null;
}

export function todaysBoxes(meds: Medicine[], logs: ReminderLog[], now: Date): Box[] {
  const clock = now.getHours() * 60 + now.getMinutes();
  const boxes: Box[] = BOXES.map((_, index) => ({ index, doses: [], state: 'empty', time: '' }));

  for (const med of meds.filter((m) => runsOn(m, now))) {
    const log = findLog(logs, med.id);
    const done = timesTaken(med, log);
    const until =
      log?.response === 'SNOOZED' && log.respondedAt
        ? new Date(log.respondedAt).getTime() + (med.snoozeMinutes ?? 15) * 60_000
        : 0;
    for (const time of med.timesOfDay ?? []) {
      boxes[boxOf(time)]!.doses.push({
        med,
        time,
        taken: done.includes(time),
        checked: timesChecked(log).includes(time),
        seen: timesSeen(log).includes(time),
        snoozed: until > now.getTime(),
        before: startedAfter(med, time, now),
      });
    }
  }

  for (const box of boxes) {
    if (!box.doses.length) continue;
    box.doses.sort((a, b) => minutes(a.time) - minutes(b.time));
    box.time = box.doses[0]!.time;
    const open = box.doses.filter((d) => !d.taken);
    if (!open.length) box.state = 'taken';
    else box.state = open.some((d) => isLate(d, clock)) ? 'late' : 'later';
  }
  return boxes;
}

function startedAfter(med: Medicine, time: string, day: Date): boolean {
  const added = med.createdAt ? new Date(med.createdAt) : null;
  return (
    !!added &&
    dayKey(added) === dayKey(day) &&
    added.getHours() * 60 + added.getMinutes() > minutes(time)
  );
}

export const isLate = (d: Dose, clock: number) =>
  !d.taken && !d.snoozed && !d.before && clock >= minutes(d.time) + GRACE_MINUTES;

/** Was this medicine meant to be taken on this day? */
export function runsOn(med: Medicine, day: Date): boolean {
  const end = new Date(day);
  end.setHours(23, 59, 59, 999);
  if (med.createdAt && new Date(med.createdAt) > end) return false;
  if (med.endDate && new Date(`${med.endDate.slice(0, 10)}T23:59:59`) < day) return false;
  if (med.daysOfWeek?.length && !med.daysOfWeek.includes(day.getDay() || 7)) return false;
  return true;
}

export interface Week {
  days: Date[];
  /** cells[box][day] */
  cells: CellState[][];
  worst: number;
  missed: number[];
  full: number;
  percent: number | null;
}

/** The last seven days, today last. */
export function weekGrid(meds: Medicine[], logs: ReminderLog[], now: Date): Week {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - i));
    return d;
  });
  const cells: CellState[][] = BOXES.map(() => []);

  for (const day of days) {
    const key = dayKey(day);
    const today = key === dayKey(now);
    const dayLogs = logs.filter((l) => dayKey(new Date(l.scheduledAt)) === key);
    const boxes = todaysBoxes(meds, dayLogs, today ? now : endOf(day));
    boxes.forEach((b, i) =>
      cells[i]!.push(
        b.state === 'empty'
          ? 'none'
          : b.state === 'taken'
            ? 'taken'
            : b.state === 'later'
              ? today
                ? 'later'
                : 'none'
              : 'missed',
      ),
    );
  }

  const missed = cells.map((row) => row.filter((c) => c === 'missed').length);
  const flat = cells.flat().filter((c) => c === 'taken' || c === 'missed');
  const most = Math.max(...missed);
  return {
    days,
    cells,
    missed,
    worst: most > 0 ? missed.indexOf(most) : -1,
    full: days.filter((_, d) => {
      const col = cells.map((row) => row[d]).filter((c) => c !== 'none');
      return col.length > 0 && col.every((c) => c === 'taken');
    }).length,
    percent: flat.length
      ? Math.round((flat.filter((c) => c === 'taken').length / flat.length) * 100)
      : null,
  };
}

function endOf(day: Date) {
  const d = new Date(day);
  d.setHours(23, 59, 59, 999);
  return d;
}
