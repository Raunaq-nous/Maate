import { Medicine, todaysBoxes } from './boxes';
import {
  expiryIn,
  goesOn,
  judge,
  listedStrengths,
  nextDue,
  Reading,
  readPack,
  strengthsIn,
  words,
} from './pack';

const at = (h: number, m = 0) => new Date(2026, 5, 10, h, m);
const med = (medicineName: string, extra: Partial<Medicine> = {}): Medicine => ({
  id: medicineName,
  medicineName,
  timesOfDay: ['08:00'],
  createdAt: new Date(2026, 5, 1).toISOString(),
  ...extra,
});
const print = (text: string, confidence = 90) =>
  text.split(/\s+/).map((t) => ({ text: t, confidence }));
const pack = (text: string, meds: Medicine[]): Reading[] => {
  const r = readPack(print(text), meds);
  return [r, r, r, r];
};
const check = (text: string, meds: Medicine[], now = at(8, 5), logs: any[] = []) =>
  judge(pack(text, meds), meds, todaysBoxes(meds, logs, now), now);

const metformin = med('Metformin 500mg');
const MET = 'GLYCIPHAGE 500 Metformin Hydrochloride Tablets IP 500 mg EXP. 08/2028';

describe('the pack in front of the camera', () => {
  it('is right when name and strength match and it is time', () => {
    expect(check(MET, [metformin])).toMatchObject({ kind: 'right', late: false });
    expect(check(MET, [metformin], at(11))).toMatchObject({ kind: 'right', late: true });
    // The list may hold the brand name instead
    expect(check('DOLO 650 Paracetamol Tablets IP 650 mg', [med('Dolo 650')]).kind).toBe('right');
  });

  it('stops at another strength, and never calls a name alone right', () => {
    expect(check(MET.replace(/500/g, '1000'), [metformin])).toMatchObject({
      kind: 'strength',
      listed: 500,
      read: [1000],
    });
    expect(check('Metformin Hydrochloride Tablets', [metformin]).kind).toBe('reading');
  });

  it('stops at a tablet with a second medicine in it', () => {
    expect(check('Metformin 500 mg Glimepiride 1 mg Tablets IP', [metformin]).kind).toBe('extra');
    expect(check('TELMA H Tablets Telmisartan', [med('Telma')]).kind).toBe('variant');
    expect(check('Metformin SR 500 mg tablets', [metformin]).kind).toBe('variant');
    expect(check('GLYCIPHAGE M Metformin 500 mg', [metformin]).kind).toBe('variant');
    // A torn word is no second medicine
    for (const torn of ['m ydrochloride', 'h m ydrochloride', 'Hydrochlori m B.No.'])
      expect(check(`Metformin ${torn} Tablets IP 500 mg`, [metformin]).kind).toBe('right');
    expect(check('Metformin XR 500 mg tablets', [med('Metformin SR 500')]).kind).toBe('right');
  });

  it('stops at an old pack, a second dose, and a dose that is not due', () => {
    expect(check(MET.replace('08/2028', '05/2026'), [metformin]).kind).toBe('expired');
    expect(check(MET.replace('08/2028', '06/2026'), [metformin]).kind).toBe('right');
    const taken = [
      { reminderId: metformin.id, response: 'TAKEN', scheduledAt: at(8).toISOString() },
    ];
    expect(check(MET, [metformin], at(9), taken).kind).toBe('taken');
    expect(check(MET, [metformin], at(5)).kind).toBe('early');
    expect(check(MET, [{ ...metformin, daysOfWeek: [5] }]).kind).toBe('notToday');
  });

  it('knows what is not on the list, and what it cannot read', () => {
    const v = check('AMLONG 5 Amlodipine Tablets IP 5 mg', [metformin]);
    expect(v.kind).toBe('unknown');
    expect(words(v)!.ok).toBe(false);
    expect(check('GA YOP wo', [metformin]).kind).toBe('reading');
    // What a slanted picture of the right pack really gave
    const scraps =
      'LYCipy,:10 etformip,:20 Hydro:72 Chlorige:71 Tablets:88 coateq:63 ablet:44 tains:32 etfor,:43 IPHAG:84 Oride:86';
    const seen = scraps.split(' ').map((x) => {
      const [text, c] = x.split(':');
      return { text: text!, confidence: Number(c) };
    });
    expect(readPack(seen, [metformin]).clear).toBe(false);
    // Also when most of it was sharp but the name was not
    const almost = [...print('Hydrochloride Tablets Each film coated'), ...print('etformip', 40)];
    expect(readPack(almost, [metformin]).clear).toBe(false);
    const faint = readPack(print(MET, 30), [metformin]);
    expect(faint.meds).toEqual([]);
  });

  it('wants two pictures to agree', () => {
    const [r] = pack(MET, [metformin]);
    expect(judge([r!], [metformin], [], at(8)).kind).toBe('reading');
  });

  it('tells two packs apart, and two strengths of one medicine', () => {
    const amlo = med('Amlodipine 5 mg');
    expect(check(`${MET} Amlodipine 5 mg`, [metformin, amlo]).kind).toBe('several');
    const big = med('Metformin 1000 mg');
    const v = check(MET, [big, metformin]);
    expect(v.kind === 'right' && v.dose.med.id).toBe(metformin.id);
  });

  it('forgives one wrong letter in a long name only', () => {
    expect(readPack(print('Metforrnin Metforrin'), [metformin]).meds).toEqual([metformin.id]);
    expect(readPack(print('Losar Lasix'), [med('Losec')]).meds).toEqual([]);
    expect(readPack(print('Prednisone'), [med('Prednisolone')]).meds).toEqual([]);
  });
});

describe('small print', () => {
  it('reads expiry dates and nothing else as one', () => {
    expect(expiryIn('B.No. GL2391 EXP. 08/2028')).toBe('2028-08');
    expect(expiryIn('Exp Date: AUG 27')).toBe('2027-08');
    expect(expiryIn('MFG 08/2024')).toBeNull();
    expect(expiryIn('EXP. 98/2028')).toBeNull();
  });

  it('puts strengths in one unit', () => {
    expect(strengthsIn('50 mcg, 0.05 mg, 1 g')).toEqual([0.05, 1000]);
    expect(listedStrengths(med('Dolo 650'))).toEqual([650]);
    expect(listedStrengths(med('Telma', { dosage: '40 mg' }))).toEqual([40]);
    expect(listedStrengths(med('Telma', { dosage: '1 tablet' }))).toEqual([]);
  });
});

describe('going on by itself', () => {
  it('needs a full match at the right time', () => {
    expect(goesOn(check(MET, [metformin]))).toBe(true);
    expect(goesOn(check(MET, [metformin], at(11)))).toBe(false);
    expect(goesOn(check(MET, [med('Metformin')]))).toBe(false);
    expect(goesOn(check(MET.replace('08/2028', '05/2026'), [metformin]))).toBe(false);
  });

  it('asks for the next dose that is due, and not for the evening one', () => {
    const meds = [med('A 5 mg'), med('B 5 mg', { timesOfDay: ['08:30', '20:00'] })];
    const taken = (id: string, notes?: string): any => ({
      reminderId: id,
      response: 'TAKEN',
      notes,
      scheduledAt: at(8).toISOString(),
    });
    const due = (logs: any[]) => nextDue(todaysBoxes(meds, logs, at(8, 5)), at(8, 5))?.med.id;
    expect(due([])).toBe('A 5 mg');
    expect(due([taken('A 5 mg')])).toBe('B 5 mg');
    expect(due([taken('A 5 mg'), taken('B 5 mg', 'Times taken: 08:30')])).toBeUndefined();
  });
});
