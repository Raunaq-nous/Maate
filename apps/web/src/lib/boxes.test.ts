import {
  boxOf,
  markTimes,
  Medicine,
  ReminderLog,
  runsOn,
  timesChecked,
  timesSeen,
  timesTaken,
  todaysBoxes,
  weekGrid,
} from './boxes';

const at = (h: number, m = 0, day = 10) => new Date(2026, 5, day, h, m);
const med = (id: string, times: string[], extra: Partial<Medicine> = {}): Medicine => ({
  id,
  medicineName: id,
  timesOfDay: times,
  createdAt: at(9, 0, 1).toISOString(),
  ...extra,
});
const log = (reminderId: string, extra: Partial<ReminderLog> = {}, day = 10): ReminderLog => ({
  reminderId,
  scheduledAt: at(8, 0, day).toISOString(),
  response: 'TAKEN',
  ...extra,
});

describe('the four boxes', () => {
  it('puts every hour of the day in a box', () => {
    expect(['08:00', '14:00', '19:00', '22:00', '01:30'].map(boxOf)).toEqual([0, 1, 2, 3, 3]);
    expect(['10:59', '11:00', '15:59', '16:00', '20:59', '21:00'].map(boxOf)).toEqual([
      0, 1, 1, 2, 2, 3,
    ]);
  });

  it('calls a box late only after half an hour', () => {
    const meds = [med('a', ['14:00'])];
    expect(todaysBoxes(meds, [], at(14, 29))[1]!.state).toBe('later');
    expect(todaysBoxes(meds, [], at(14, 30))[1]!.state).toBe('late');
    expect(todaysBoxes(meds, [log('a')], at(18))[1]!.state).toBe('taken');
    expect(todaysBoxes(meds, [], at(18))[0]!.state).toBe('empty');
  });

  it('keeps a snoozed box quiet until the snooze runs out', () => {
    const meds = [med('a', ['14:00'], { snoozeMinutes: 15 })];
    const snooze = log('a', { response: 'SNOOZED', respondedAt: at(14, 40).toISOString() });
    expect(todaysBoxes(meds, [snooze], at(14, 50))[1]!.state).toBe('later');
    expect(todaysBoxes(meds, [snooze], at(14, 56))[1]!.state).toBe('late');
  });

  it('is full until every medicine in it is taken', () => {
    const meds = [med('a', ['08:00']), med('b', ['08:00'])];
    expect(todaysBoxes(meds, [log('a')], at(9))[0]!.state).toBe('late');
    expect(todaysBoxes(meds, [log('a'), log('b')], at(9))[0]!.state).toBe('taken');
  });
});

describe('a medicine taken several times a day', () => {
  const m = med('m', ['08:00', '14:00', '20:00']);

  it('remembers each time on its own', () => {
    const first = markTimes(m, null, ['08:00'], true);
    expect(first).toEqual({ response: 'TAKEN', notes: 'Times taken: 08:00' });
    const second = markTimes(m, log('m', first), ['14:00'], true);
    expect(second.notes).toBe('Times taken: 08:00, 14:00');
    expect(timesTaken(m, log('m', second))).toEqual(['08:00', '14:00']);
  });

  it('can be undone one time at a time, down to none', () => {
    const l = log('m', { notes: 'Times taken: 08:00, 14:00' });
    expect(markTimes(m, l, ['14:00'], false).notes).toBe('Times taken: 08:00');
    expect(markTimes(m, log('m', { notes: 'Times taken: 08:00' }), ['08:00'], false)).toEqual({
      response: 'SKIPPED',
      notes: '',
    });
  });

  it('counts a plain "taken" from another device as all of it', () => {
    expect(timesTaken(m, log('m'))).toEqual(['08:00', '14:00', '20:00']);
  });

  it('remembers which pack the camera checked, for that time only', () => {
    const one = markTimes(m, null, ['08:00'], true, 'pack');
    expect(one.notes).toBe('Times taken: 08:00. Pack checked with the camera: 08:00');
    const two = markTimes(m, log('m', one), ['14:00'], true);
    expect(timesTaken(m, log('m', two))).toEqual(['08:00', '14:00']);
    expect(timesChecked(log('m', two))).toEqual(['08:00']);
    const back = markTimes(m, log('m', two), ['08:00'], false);
    expect(timesChecked(log('m', back))).toEqual([]);
    const single = med('s', ['08:00']);
    const s = log('s', markTimes(single, null, ['08:00'], true, 'hand'));
    expect(timesSeen(s)).toEqual(['08:00']);
    expect(timesSeen(log('m', two))).toEqual([]);
    expect([timesTaken(single, s), timesChecked(s)]).toEqual([['08:00'], ['08:00']]);
  });

  it('keeps earlier times when the next one is snoozed or missed', () => {
    const notes = 'Times taken: 08:00';
    expect(timesTaken(m, log('m', { response: 'SNOOZED', notes }))).toEqual(['08:00']);
    expect(timesTaken(m, log('m', { response: 'MISSED', notes }))).toEqual(['08:00']);
    expect(timesTaken(m, log('m', { response: 'SKIPPED', notes }))).toEqual([]);
  });
});

describe('the week', () => {
  it('finds the hard box, and does not blame a box that is not due yet', () => {
    const meds = [med('a', ['08:00']), med('b', ['14:00'])];
    const logs = [4, 5, 6, 7, 8, 9, 10].map((d) => log('a', {}, d));
    logs.push(...[4, 6, 7, 9].map((d) => log('b', {}, d)));
    const w = weekGrid(meds, logs, at(12));
    expect(w.cells[1]).toEqual(['taken', 'missed', 'taken', 'taken', 'missed', 'taken', 'later']);
    expect(w.worst).toBe(1);
    expect(w.missed).toEqual([0, 2, 0, 0]);
    expect(w.full).toBe(4);
    expect(w.percent).toBe(85);
  });

  it('leaves days before the medicine began empty', () => {
    const w = weekGrid([med('a', ['08:00'], { createdAt: at(12, 0, 9).toISOString() })], [], at(7));
    expect(w.cells[0]!.slice(0, 5)).toEqual(Array(5).fill('none'));
    expect(w.cells[0]![6]).toBe('later');
  });

  it('does not call a dose missed when the medicine was added after its time', () => {
    const added = med('a', ['08:00', '20:00'], { createdAt: at(12, 0, 17).toISOString() });
    const today = todaysBoxes([added], [], at(18, 0, 17));
    expect([today[0]!.state, today[2]!.state]).toEqual(['later', 'later']);
    const nextDay = weekGrid([added], [], at(12, 0, 18));
    expect(nextDay.cells[0]!.slice(5)).toEqual(['none', 'missed']);
    expect(nextDay.cells[2]!.slice(5)).toEqual(['missed', 'later']);
  });

  it('has no score when nothing was due', () => {
    const w = weekGrid([], [], at(12));
    expect(w.percent).toBeNull();
    expect(w.worst).toBe(-1);
  });

  it('respects days of the week and an end date', () => {
    // 10 June 2026 is a Wednesday (3)
    expect(runsOn(med('a', ['08:00'], { daysOfWeek: [3] }), at(9))).toBe(true);
    expect(runsOn(med('a', ['08:00'], { daysOfWeek: [1, 7] }), at(9))).toBe(false);
    expect(runsOn(med('a', ['08:00'], { endDate: '2026-06-09' }), at(9))).toBe(false);
    expect(runsOn(med('a', ['08:00'], { endDate: '2026-06-10' }), at(9))).toBe(true);
  });
});
