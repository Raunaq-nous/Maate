import { ScheduleModule } from '@nestjs/schedule';

import { pageFor } from '../notification/notification.processor';
import { timesTaken } from './doses';
import { MissedDoseService, OpenDoseJob } from './missed-dose.service';
import { ReminderModule } from './reminder.module';
import { ReminderProcessor } from './reminder.processor';
import { ReminderSchedulerService } from './reminder-scheduler.service';

const NOW = new Date('2026-12-25T03:00:00Z'); // 08:30 in India, a Friday
const job: OpenDoseJob = {
  userId: 'asha',
  time: '08:00',
  dueAt: '2026-12-25T02:30:00.000Z',
  dayStart: '2026-12-24T18:30:00.000Z',
  escalateAfter: 30,
  step: 'family',
};
const med = (id: string, extra = {}) => ({
  id,
  medicineName: id,
  timesOfDay: ['08:00', '20:00'],
  daysOfWeek: [],
  startDate: new Date('2026-01-01'),
  endDate: null,
  snoozeMinutes: 15,
  ...extra,
});
const log = (reminderId: string, extra = {}) => ({ reminderId, response: 'TAKEN', respondedAt: NOW, notes: null, ...extra });

const setup = (o: { meds?: any[]; logs?: any[]; member?: any; watchers?: string[]; devices?: any[]; mail?: boolean } = {}) => {
  const prisma: any = {
    medicineReminder: { findMany: jest.fn().mockResolvedValue(o.meds ?? [med('Metformin')]) },
    reminderLog: { findMany: jest.fn().mockResolvedValue(o.logs ?? []), updateMany: jest.fn() },
    user: {
      findUnique: jest.fn().mockResolvedValue({ fullName: 'Asha', isActive: true, email: 'w@example.com', devices: o.devices ?? [{ id: 'd' }] }),
    },
    familyMember: { findUnique: jest.fn().mockResolvedValue(o.member ?? null) },
    doseWatcher: { findMany: jest.fn().mockResolvedValue((o.watchers ?? ['ravi']).map((watcherId) => ({ watcherId }))) },
  };
  const push = { sendPushNotification: jest.fn().mockResolvedValue({}) };
  const mail = { ready: !!o.mail, sendMail: jest.fn() };
  const queue = { add: jest.fn() };
  const service = new MissedDoseService(prisma, push as any, mail as any, { get: () => 'https://maate.example' } as any, queue as any);
  return { service, prisma, push, mail, queue };
};

describe('A dose nobody marked', () => {
  beforeEach(() => jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] }));
  afterEach(() => jest.useRealTimers());

  it('tells the people they chose, without naming the medicine', async () => {
    const { service, push, prisma } = setup({ meds: [med('Metformin'), med('Amlodipine')], watchers: ['ravi', 'meera'] });
    expect(await service.check(job)).toEqual({ open: 2, told: 2 });
    expect(push.sendPushNotification.mock.calls.map((c) => c[0])).toEqual(['ravi', 'meera']);
    const said = JSON.stringify(push.sendPushNotification.mock.calls[0][1]);
    expect(said).toContain('2 medicines for 08:00');
    expect(said).not.toMatch(/Metformin|Amlodipine|patientId/);
    // Only somebody who said yes
    expect(prisma.doseWatcher.findMany.mock.calls[0][0].where).toMatchObject({ userId: 'asha', acceptedAt: { not: null } });
  });

  it('says nothing when it was marked, for that time of day only', async () => {
    const taken = setup({ logs: [log('Metformin', { notes: 'Times taken: 08:00. Pack checked with the camera: 08:00' })] });
    expect(await taken.service.check(job)).toEqual({ open: 0, told: 0 });
    expect(taken.push.sendPushNotification).not.toHaveBeenCalled();
    const evening = setup({ logs: [log('Metformin', { notes: 'Times taken: 08:00' })] });
    jest.setSystemTime(new Date('2026-12-25T15:00:00Z'));
    expect((await evening.service.check({ ...job, time: '20:00', dueAt: '2026-12-25T14:30:00Z' })).open).toBe(1);
  });

  it('tells the owner and the helpers of a family profile, by name', async () => {
    const { service, push } = setup({ member: { userId: 'owner', permissions: [{ userId: 'helper' }, { userId: 'owner' }] }, watchers: [] });
    expect((await service.check(job)).told).toBe(2);
    expect(push.sendPushNotification.mock.calls[1][1]).toMatchObject({ body: expect.stringContaining('Metformin'), data: { patientId: 'asha' } });
  });

  it('asks the person first, and leaves the family out of that', async () => {
    const { service, push } = setup();
    await service.check({ ...job, step: 'person' });
    expect(push.sendPushNotification.mock.calls.map((c) => c[0])).toEqual(['asha']);
  });

  it('waits for a snooze once', async () => {
    const logs = [log('Metformin', { response: 'SNOOZED', respondedAt: new Date(NOW.getTime() - 5 * 60_000) })];
    const { service, push, queue } = setup({ logs });
    await service.check(job);
    expect(push.sendPushNotification).not.toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalledWith('open-dose', expect.objectContaining({ waited: true }), expect.objectContaining({ delay: 11 * 60_000 }));
    expect((await service.check({ ...job, waited: true })).told).toBe(1);
  });

  it('skips old news, other weekdays and ended courses', async () => {
    expect((await setup().service.check({ ...job, dueAt: '2026-12-24T12:00:00Z' })).open).toBe(0);
    expect((await setup({ meds: [med('M', { daysOfWeek: [1] })] }).service.check(job)).open).toBe(0);
    expect((await setup({ meds: [med('M', { daysOfWeek: [5] })] }).service.check(job)).open).toBe(1);
    expect((await setup({ meds: [med('M', { endDate: new Date('2026-12-24') })] }).service.check(job)).open).toBe(0);
  });

  it('writes an email when they have no phone set up, with no medicine in it', async () => {
    const without = setup({ devices: [], mail: true });
    await without.service.check(job);
    expect(without.mail.sendMail).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(without.mail.sendMail.mock.calls[0])).not.toContain('Metformin');
    const withPhone = setup({ mail: true });
    await withPhone.service.check(job);
    expect(withPhone.mail.sendMail).not.toHaveBeenCalled();
  });

  it('looks once for everything due at the same time', async () => {
    jest.setSystemTime(new Date('2026-12-25T02:28:00Z')); // 07:58 in India
    const user = { timezone: 'Asia/Kolkata' };
    const row = (id: string) => ({ ...med(id), userId: 'asha', user, escalateAfter: 30, stockUnits: null, expiresOn: null });
    const queue = { add: jest.fn() };
    const none = { findMany: jest.fn().mockResolvedValue([]) };
    await new ReminderSchedulerService(
      { medicineReminder: { findMany: jest.fn().mockResolvedValue([row('a'), row('b')]) }, waterReminder: none, mealReminder: none } as any,
      queue as any,
    ).triggerScanNow();
    const looks = queue.add.mock.calls.filter((c) => c[0] === 'open-dose');
    expect(new Set(looks.map((c) => c[2].jobId)).size).toBe(2);
    expect(looks[1][1]).toEqual(job);
    expect(looks.slice(0, 2).map((c) => Math.round(c[2].delay / 60_000))).toEqual([17, 32]);
  });
});

describe('The evening reminder', () => {
  it('keeps the log of the morning, so the morning dose stays taken', async () => {
    const morning = { id: 'log', notes: 'Times taken: 08:00' };
    const prisma: any = { reminderLog: { findFirst: jest.fn().mockResolvedValue(morning), create: jest.fn(), update: jest.fn() } };
    const daily: any = { dayStart: jest.fn().mockResolvedValue(NOW) };
    const push: any = { sendPushNotification: jest.fn() };
    await new ReminderProcessor(prisma, push, daily, {} as any).handleReminder({ data: { type: 'MEDICINE', userId: 'u', reminderId: 'm' } } as any);
    expect(prisma.reminderLog.create).not.toHaveBeenCalled();
    expect(prisma.reminderLog.update).toHaveBeenCalledWith({ where: { id: 'log' }, data: { deliveredAt: expect.any(Date) } });
  });

  it('does not ask for a dose that was taken early, or a medicine that was stopped', async () => {
    const send = async (medicine: any, today: any) => {
      const prisma: any = {
        reminderLog: { findFirst: jest.fn().mockResolvedValue(today), create: jest.fn().mockResolvedValue({ id: 'l' }), update: jest.fn() },
        medicineReminder: { findUnique: jest.fn().mockResolvedValue(medicine) },
      };
      const push: any = { sendPushNotification: jest.fn() };
      const daily: any = { dayStart: jest.fn().mockResolvedValue(NOW) };
      await new ReminderProcessor(prisma, push, daily, {} as any).handleReminder({ data: { type: 'MEDICINE', userId: 'u', reminderId: 'm', time: '20:00' } } as any);
      return push.sendPushNotification.mock.calls.length;
    };
    const m = med('m', { isActive: true });
    expect(await send(m, log('m', { notes: 'Times taken: 08:00' }))).toBe(1);
    expect(await send(m, log('m', { notes: 'Times taken: 08:00, 20:00' }))).toBe(0);
    expect(await send({ ...m, isActive: false }, null)).toBe(0);
  });

  it('is really switched on: the clock runs in this module', () => {
    const imports: any[] = Reflect.getMetadata('imports', ReminderModule);
    expect(imports.some((i) => i?.module === ScheduleModule)).toBe(true);
  });

  it('reads old days that have two logs', () => {
    const m = { id: 'm', timesOfDay: ['08:00', '20:00'] };
    expect(timesTaken(m, [log('m', { response: null }), log('m', { notes: 'Times taken: 08:00' })])).toEqual(['08:00']);
    expect(timesTaken(m, [log('m', { response: 'SKIPPED', notes: '' })])).toEqual([]);
  });

  it('opens the camera, on the right person', () => {
    expect(pageFor({ type: 'MEDICINE', patientId: 'x' })).toBe('/check?for=x');
    expect(pageFor({ type: 'DOSE_MISSED' })).toBe('/family');
    expect(pageFor()).toBe('/dashboard');
  });
});
