import { readMessage } from './commands';
import { DailyService, kcalTarget } from './daily.service';
import { readMeal } from './food';
import { supply } from './supply';
import { isPushSubscription } from '../notification/web-push';
import { ReminderProcessor } from '../reminder/reminder.processor';
import { ReminderSchedulerService } from '../reminder/reminder-scheduler.service';

const kinds = (text: string) => readMessage(text)?.commands ?? null;

describe('What a chat message means', () => {
  it.each([
    ['my sugar is 142 fasting', { kind: 'sugar', value: 142, when: 'BEFORE_FOOD' }],
    ['Sugar after lunch 188', { kind: 'sugar', value: 188, when: 'AFTER_FOOD' }],
    ['fasting sugar 98 mg/dl', { kind: 'sugar', value: 98, when: 'BEFORE_FOOD' }],
    ['glucose 7.8 mmol/l', { kind: 'sugar', value: 140 }],
    ['BP 130/85', { kind: 'pressure', high: 130, low: 85 }],
    ['my blood pressure was 145 over 92 this morning', { kind: 'pressure', high: 145, low: 92 }],
    ['I weigh 72.5 kg', { kind: 'weight', kg: 72.5 }],
    ['drank 2 glasses of water', { kind: 'water', ml: 500 }],
    ['I had some water', { kind: 'water', ml: 250 }],
    ['half a litre of water', { kind: 'water', ml: 500 }],
    ['300 ml water', { kind: 'water', ml: 300 }],
    ['undo', { kind: 'undo' }],
    ['how much water have I had today?', { kind: 'today' }],
    ['How am I doing today?', { kind: 'today' }],
    ['how many calories are left', { kind: 'today' }],
    ['sugar was 150 yesterday', { kind: 'not_today' }],
  ])('%s', (text, expected) => expect(kinds(text)).toEqual([expected]));

  it('reads a whole meal, with a drink of water in it', () => {
    const read = readMessage('I had 2 rotis, a bowl of dal and 2 glasses of water for lunch')!;
    expect(read.left).toEqual([]);
    expect(read.commands).toEqual([
      { kind: 'water', ml: 500 },
      { kind: 'food', items: [expect.objectContaining({ name: 'roti', kcal: 220 }), expect.objectContaining({ name: 'dal', kcal: 150 })] },
    ]);
  });

  it('says what it could not save', () => {
    expect(readMessage('I ate 2 idlis and pasta')!.left).toEqual(['pasta']);
    expect(readMessage('sugar 140 feeling dizzy')!.left).toEqual(['feeling dizzy']);
  });

  it.each([
    'Is a sugar of 142 normal?',
    'what does sugar 250 mean',
    'should I drink water with metformin?',
    'how much water should I drink today?',
    'I did not take my metformin',
    "I didn't eat 2 rotis",
    'I forgot to drink water',
    'I had chest pain after 2 rotis',
    'I took metformin twice instead of once',
    'I had surgery',
    'I had fever',
    'explain my HbA1c 7.2',
    'remind me to drink 2 glasses of water',
    'what is my father taking for sugar',
  ])('leaves it to the assistant: %s', (text) => expect(readMessage(text)).toBeNull());

  it('does not take spoons of sugar for a reading', () => {
    expect(kinds('I had tea with 2 teaspoons sugar')).toEqual([
      { kind: 'food', items: [expect.objectContaining({ name: 'tea' }), expect.objectContaining({ name: 'sugar', kcal: 32 })] },
    ]);
  });

  it('does not take coconut water for water', () => {
    expect(kinds('I had a glass of coconut water')).toEqual([{ kind: 'food', items: [expect.objectContaining({ name: 'coconut water' })] }]);
  });
});

describe('Food', () => {
  it('counts grams and the person’s own calories', () => {
    expect(readMeal('300g rice').items[0]).toMatchObject({ kcal: 390, unit: 'g' });
    expect(readMeal('pizza 300 calories').items[0]).toMatchObject({ name: 'pizza', kcal: 300, estimated: false });
  });
  it('never guesses', () => expect(readMeal('fish fingers')).toEqual({ items: [], unknown: ['fish fingers'] }));
});

describe('Daily calories', () => {
  const user = { dateOfBirth: new Date('1966-01-01'), gender: 'FEMALE', heightCm: 160, weightKg: 65 };
  it('uses the doctor’s number first', () =>
    expect(kcalTarget({ dailyKcal: 1500, activity: 'SEDENTARY' }, null, undefined, '2026-12-25').target).toBe(1500));
  it('estimates for an adult', () =>
    // 10*65 + 6.25*160 - 5*60 - 161 = 1189, times 1.2 = 1427
    expect(kcalTarget(null, user, undefined, '2026-12-25')).toMatchObject({ target: 1450, source: 'ESTIMATE' }));
  it('says what is missing', () =>
    expect(kcalTarget(null, { ...user, heightCm: null }, undefined, '2026-12-25').missing).toEqual(['height']));
  it('gives no number for a child', () =>
    expect(kcalTarget(null, { ...user, dateOfBirth: new Date('2015-01-01') }, undefined, '2026-12-25').target).toBeNull());
});

describe('Supply', () => {
  const med = { stockUnits: 20, stockCountedOn: new Date('2026-12-20'), unitsPerDose: 1, timesOfDay: ['08:00', '20:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7] };
  it('counts down from the day of counting', () => expect(supply(med, '2026-12-25').daysLeft).toBe(5));
  it('knows nothing without a count', () => expect(supply({ ...med, stockUnits: null }, '2026-12-25').daysLeft).toBeNull());
  it('sees an expired pack', () => expect(supply({ ...med, expiresOn: new Date('2026-12-24') }, '2026-12-25').expired).toBe(true));
});

describe('Browser push address', () => {
  const sub = (endpoint: string) => JSON.stringify({ endpoint, keys: { p256dh: 'x', auth: 'y' } });
  it('allows only the browsers’ own services', () => {
    expect(isPushSubscription(sub('https://fcm.googleapis.com/fcm/send/abc'))).toBe(true);
    expect(isPushSubscription(sub('https://web.push.apple.com/abc'))).toBe(true);
    expect(isPushSubscription(sub('http://169.254.169.254/latest'))).toBe(false);
    expect(isPushSubscription(sub('https://fcm.googleapis.com.evil.com/x'))).toBe(false);
  });
});

describe('Reminders that think first', () => {
  afterEach(() => jest.useRealTimers());
  const at = (utc: string) => jest.useFakeTimers({ now: new Date(utc), doNotFake: ['nextTick', 'setImmediate'] });

  const service = (had: number | null) =>
    new DailyService(
      {
        user: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
        waterReminder: {
          findUnique: jest.fn().mockResolvedValue({ dailyGoalMl: 2000, activeStart: '08:00', activeEnd: '20:00' }),
        },
        waterLog: { aggregate: jest.fn().mockResolvedValue({ _sum: { ml: had } }) },
      } as any,
      {} as any,
    );

  it('asks for water only when they are behind', async () => {
    at('2026-12-25T08:30:00Z'); // 14:00 in India, half the day, so 1000 ml
    expect(await service(null).waterNudge('u')).toContain('No water');
    expect(await service(500).waterNudge('u')).toContain('500 of 2000');
    expect(await service(1250).waterNudge('u')).toBeNull();
  });

  it('counts the day from midnight in India, not in London', async () => {
    at('2026-12-25T20:00:00Z'); // 01:30 on the 26th in India
    const s = service(0);
    await s.waterNudge('u');
    const where = (s as any).prisma.waterLog.aggregate.mock.calls[0][0].where;
    expect(where.loggedAt.gte.toISOString()).toBe('2026-12-25T18:30:00.000Z');
  });

  it('says once in the morning that a medicine runs out', async () => {
    const queue = { add: jest.fn() };
    const med = {
      startDate: new Date('2026-01-01'),
      id: 'm', userId: 'u', medicineName: 'Metformin', timesOfDay: ['08:00'], daysOfWeek: [], unitsPerDose: 1,
      stockUnits: 3, stockCountedOn: new Date('2026-12-25'), user: { timezone: 'Asia/Kolkata' },
    };
    const none = { findMany: jest.fn().mockResolvedValue([]) };
    const run = (m: object) =>
      new ReminderSchedulerService(
        { medicineReminder: { findMany: jest.fn().mockResolvedValue([m]) }, waterReminder: none, mealReminder: none } as any,
        queue as any,
      ).triggerScanNow();
    at('2026-12-25T04:28:00Z'); // 09:58 in India
    await run(med);
    expect(queue.add.mock.calls[0][1]).toMatchObject({ type: 'REFILL', body: 'Metformin lasts about 3 more days.' });
    queue.add.mockClear();
    await run({ ...med, stockUnits: 30 });
    at('2026-12-25T08:00:00Z');
    await run(med);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('sends nothing when there is no need, and keeps refills out of the dose log', async () => {
    const prisma = { reminderLog: { create: jest.fn() } };
    const push = { sendPushNotification: jest.fn() };
    const p = new ReminderProcessor(prisma as any, push as any, { waterNudge: jest.fn().mockResolvedValue(null) } as any, {} as any);
    await p.handleReminder({ data: { type: 'WATER', userId: 'u' } } as any);
    expect(push.sendPushNotification).not.toHaveBeenCalled();
    await p.handleReminder({ data: { type: 'REFILL', userId: 'u', title: 't', body: 'b' } } as any);
    expect(push.sendPushNotification).toHaveBeenCalledTimes(1);
    expect(prisma.reminderLog.create).not.toHaveBeenCalled();
  });
});
