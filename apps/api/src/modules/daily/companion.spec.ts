import { readMessage } from './commands';
import { Day, Lab, labAnswer, whatNow } from './companion';
import { DailyService } from './daily.service';

const day: Day = {
  clock: 14 * 60,
  doses: [],
  hasMedicines: true,
  tracks: ['food', 'water', 'sugar'],
  kcal: 900,
  target: 1500,
  meals: 2,
  dietNotes: 'Less salt, no sweets',
  water: { ml: 1500, dueMl: 1000, goalMl: 2000 },
  sugar: [{ value: 130, status: 'NORMAL' }],
  order: [],
  labs: [],
};
const dose = (name: string, time: string, extra = {}) => ({ name, time, taken: false, snoozed: false, ...extra });
const lab = (name: string, value: number, date: string, isAbnormal = false): Lab => ({ name, value, date, isAbnormal, unit: '%', referenceRange: '4 - 5.6' });

describe('What the companion says first', () => {
  it('puts a missed dose on top, then the rest of the day', () => {
    const lines = whatNow({
      ...day,
      doses: [dose('Metformin', '08:00'), dose('Aspirin', '08:00', { taken: true }), dose('Amlodipine', '14:10'), dose('Atorva', '21:00')],
      sugar: [],
      water: { ml: 250, dueMl: 1000, goalMl: 2000 },
      order: [{ name: 'Metformin', daysLeft: 2, expired: false }],
      labs: [lab('HbA1c', 7.1, '2026-06-10', true), lab('TSH', 2, '2026-06-10')],
    });
    expect(lines.map((l) => l.kind)).toEqual(['dose', 'dose', 'sugar', 'food', 'water', 'supply', 'papers', 'next']);
    expect(lines[0]).toMatchObject({ urgent: true, text: 'Metformin (08:00) is still open.' });
    expect(lines[1]!.text).toBe('Time for Amlodipine.');
    expect(lines.find((l) => l.kind === 'food')!.text).toBe('About 600 kcal left of 1500. Your diet plan says: Less salt, no sweets.');
    expect(lines.find((l) => l.kind === 'papers')!.text).toContain('HbA1c 7.1');
    expect(lines.find((l) => l.kind === 'papers')!.text).not.toContain('TSH');
    expect(lines.at(-1)!.text).toBe('Next: Atorva at 21:00.');
  });

  it('is quiet when all is done, and leaves out what they do not track', () => {
    expect(whatNow({ ...day, tracks: ['sugar'] })).toEqual([]);
    expect(whatNow({ ...day, tracks: [], sugar: [], hasMedicines: false }).map((l) => l.kind)).toEqual(['start']);
    expect(whatNow({ ...day, tracks: [], doses: [dose('A', '08:00', { snoozed: true })] })).toEqual([]);
  });

  it('comes back to a low sugar', () => {
    expect(whatNow({ ...day, sugar: [{ value: 62, status: 'LOW' }] })[0]).toMatchObject({ kind: 'sugar', urgent: true });
  });
});

describe('Answers from the papers', () => {
  const papers = [lab('HbA1c', 8.4, '2022-03-05', true), lab('HbA1c', 7.1, '2026-06-10', true), lab('Vitamin D', 30, '2026-06-10')];
  it('gives the newest value and the one before', () => {
    expect(labAnswer('hba1c', papers)).toBe(
      'HbA1c: 7.1 %, from 2026-06-10. Before that 8.4, from 2022-03-05. Usual range on the paper: 4 - 5.6. That is outside the usual range, so talk about it with your doctor.',
    );
    expect(labAnswer('vitamin d', papers)).toContain('30');
    expect(labAnswer('blood group', papers)).toBeNull();
  });

  it.each([
    ['What should I do now?', 'next'],
    ["what's next", 'next'],
    ['What are my medicines today?', 'medicines'],
    ['show my medicines', 'medicines'],
    ['what is my diet plan', 'plan'],
    ['is this the right medicine?', 'camera'],
    ['check my medicine', 'camera'],
    ['What is my HbA1c?', 'lab'],
  ])('understands: %s', (text, kind) => expect(readMessage(text)!.commands[0]).toMatchObject({ kind }));

  it.each(['What medicines should I stop?', 'explain my HbA1c', 'what can I have for dinner?', 'why is my hba1c high', 'should I take metformin now', 'what should I do if I miss a dose?'])(
    'leaves it to the assistant: %s',
    (text) => expect(readMessage(text)).toBeNull(),
  );
});

describe('A date just after midnight', () => {
  afterEach(() => jest.useRealTimers());
  it('is the person’s own day and not the day in London', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-25T20:00:00Z'), doNotFake: ['nextTick', 'setImmediate'] }); // 01:30 on the 26th in India
    const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) } };
    const day = new DailyService(prisma, {} as any, {} as any);
    expect((await day.noon('u')).toISOString().slice(0, 10)).toBe('2026-12-26');
  });
});
