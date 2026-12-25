// ============================================
// Missed Dose — first the person, then the family
// Runs a while after a dose was due. Says nothing if it was marked in the meantime.
// ============================================

import { InjectQueue } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bull';

import { PrismaService } from '../../common/database/database.module';
import { MailService } from '../notification/mail.service';
import { NotificationService } from '../notification/notification.service';

import { runsOn, snoozedUntil, timesTaken } from './doses';

export interface OpenDoseJob {
  userId: string;
  /** "08:00", on the person's own clock */
  time: string;
  /** The moment the dose was due */
  dueAt: string;
  /** Midnight before it, on the person's own clock */
  dayStart: string;
  escalateAfter: number;
  step: 'person' | 'family';
  waited?: boolean;
}

const HOUR = 3_600_000;
/** After a long break of the server, old news helps nobody */
const TOO_LATE = 6 * HOUR;

@Injectable()
export class MissedDoseService {
  private readonly logger = new Logger(MissedDoseService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    @InjectQueue('reminders') private readonly queue: Queue,
  ) {}

  async check(job: OpenDoseJob): Promise<{ open: number; told: number }> {
    const none = { open: 0, told: 0 };
    if (Date.now() - Date.parse(job.dueAt) > TOO_LATE) return none;
    const dayStart = new Date(job.dayStart);
    const [meds, logs] = await Promise.all([
      this.prisma.medicineReminder.findMany({
        where: {
          userId: job.userId,
          isActive: true,
          deletedAt: null,
          timesOfDay: { has: job.time },
          escalateAfter: job.escalateAfter,
          // Added after its time, so nobody missed it
          createdAt: { lte: new Date(job.dueAt) },
        },
      }),
      this.prisma.reminderLog.findMany({
        where: {
          userId: job.userId,
          reminderType: 'MEDICINE',
          scheduledAt: { gte: dayStart, lt: new Date(dayStart.getTime() + 24 * HOUR) },
        },
      }),
    ]);
    // Noon there is the same date in UTC
    const noon = new Date(dayStart.getTime() + 12 * HOUR);
    const isoDay = noon.getUTCDay() || 7;
    const date = noon.toISOString().slice(0, 10);
    const open = meds.filter(
      (m) =>
        runsOn(m, isoDay, date) && !timesTaken(m, logs).includes(job.time),
    );
    if (!open.length) return none;

    // They asked for a few more minutes. That is respected once.
    const until = Math.max(...open.map((m) => snoozedUntil(m, logs)));
    if (until > Date.now() && !job.waited) {
      await this.queue.add('open-dose', { ...job, waited: true }, { delay: until - Date.now() + 60_000, attempts: 3, removeOnComplete: true });
      return none;
    }

    const names = open.map((m) => m.medicineName).join(', ');
    if (job.step === 'person') {
      await this.notifications.sendPushNotification(job.userId, {
        title: 'Still open',
        body: `${names} for ${job.time} is not marked as taken yet.`,
        type: 'REMINDER',
        data: { type: 'DOSE_OPEN', patientId: job.userId },
      });
      return { open: open.length, told: 1 };
    }
    const told = await this.tellFamily(job, names, open.length);
    if (told)
      await this.prisma.reminderLog.updateMany({
        where: { userId: job.userId, reminderId: { in: open.map((m) => m.id) }, scheduledAt: { gte: dayStart } },
        data: { escalated: true },
      });
    return { open: open.length, told };
  }

  private async tellFamily(job: OpenDoseJob, names: string, count: number): Promise<number> {
    const [person, member, watchers] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: job.userId }, select: { fullName: true, isActive: true } }),
      this.prisma.familyMember.findUnique({
        where: { id: job.userId },
        select: { userId: true, permissions: { select: { userId: true } } },
      }),
      this.prisma.doseWatcher.findMany({
        where: { userId: job.userId, acceptedAt: { not: null } },
        select: { watcherId: true },
      }),
    ]);
    if (!person?.isActive) return 0;

    // A family profile: the owner and the helpers, who can see the medicines anyway.
    // Somebody with their own account: the people they chose, who hear that a dose is open and not which one.
    const people = member ? [member.userId, ...member.permissions.map((p) => p.userId)] : watchers.map((w) => w.watcherId);
    const what = member ? `${names} for ${job.time}` : `${count === 1 ? 'A medicine' : `${count} medicines`} for ${job.time}`;
    const title = `${person.fullName} may have missed a dose`;
    const body = `${what} ${count === 1 ? 'is' : 'are'} not marked as taken. It may also be taken and not marked, so give them a call.`;

    let told = 0;
    for (const id of new Set(people)) {
      try {
        await this.notifications.sendPushNotification(id, {
          title,
          body,
          type: 'ESCALATION',
          data: { type: 'DOSE_MISSED', ...(member && { patientId: job.userId }) },
        });
        told++;
        await this.mailIfNoPhone(id, title);
      } catch (e: any) {
        this.logger.error(`Could not tell a family member about an open dose: ${e?.message}`);
      }
    }
    return told;
  }

  /** Mail is less private than the app, so it carries no medicine */
  private async mailIfNoPhone(userId: string, title: string) {
    if (!this.mail.ready) return;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, isActive: true, devices: { where: { isActive: true }, select: { id: true }, take: 1 } },
    });
    if (!user?.email || !user.isActive || user.devices.length) return;
    const web = this.config.get<string>('WEB_URL') || this.config.get<string>('CORS_ORIGINS', '').split(',')[0];
    await this.mail.sendMail(
      user.email,
      title,
      `${title}. It may also be taken and not marked, so give them a call.\n\nOpen Maate: ${web}/family\n\nTo get this on your phone, turn on reminders under The week.`,
    );
  }
}
