// ============================================
// Reminder Processor — Delivery Engine
// BullMQ Consumer for Notification Dispatch
// ============================================

import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { PrismaService } from '../../common/database/database.module';
import { NotificationModule } from '../notification/notification.module';
import { DailyService } from '../daily/daily.service';
import { NotificationService } from '../notification/notification.service';
import { timesTaken } from './doses';
import { MissedDoseService, OpenDoseJob } from './missed-dose.service';
import { ReminderType } from '@maate/database';

@Processor('reminders')
export class ReminderProcessor {
  private readonly logger = new Logger(ReminderProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly daily: DailyService,
    private readonly missed: MissedDoseService,
  ) {}

  @Process('open-dose')
  handleOpenDose(job: Job<OpenDoseJob>) {
    return this.missed.check(job.data);
  }

  @Process('send-notification')
  async handleReminder(job: Job<any>) {
    const { reminderId, userId, type, title } = job.data;
    let { body } = job.data;
    
    this.logger.log(`Processing ${type} reminder for user ${userId}`);

    try {
      if (type === ReminderType.WATER) {
        // Only ask when they are behind for this time of day
        const nudge = await this.daily.waterNudge(userId);
        if (!nudge) return { skipped: true };
        body = nudge;
      }
      if (type === 'REFILL') {
        // Not a dose, so it stays out of the log that counts doses
        await this.notificationService.sendPushNotification(userId, { title, body, data: { type, reminderId } });
        return { sent: true };
      }

      // 1. Create a log entry in PENDING state
      // A medicine has one log for the whole day. A second one would hide the doses already taken.
      const today =
        type === ReminderType.MEDICINE
          ? await this.prisma.reminderLog.findFirst({
              where: { userId, reminderId, reminderType: type, scheduledAt: { gte: await this.daily.dayStart(userId) } },
              orderBy: { respondedAt: { sort: 'desc', nulls: 'last' } },
            })
          : null;
      if (job.data.time) {
        const med = await this.prisma.medicineReminder.findUnique({ where: { id: reminderId } });
        // Stopped since it was planned, or taken early
        if (!med?.isActive || med.deletedAt || (today && timesTaken(med, [today]).includes(job.data.time)))
          return { skipped: true };
      }
      const log =
        today ??
        (await this.prisma.reminderLog.create({
          data: {
            userId,
            reminderId,
            reminderType: type as ReminderType,
            scheduledAt: new Date(),
            deliveredAt: new Date(),
          },
        }));

      // 2. Send Push Notification via NotificationService
      // This will handle FCM/APNS and internal Notification table logging
      await this.notificationService.sendPushNotification(userId, {
        title,
        body,
        data: {
          type,
          reminderId,
          logId: log.id,
          patientId: userId,
          click_action: 'REMINDER_OPEN',
        },
      });

      // 3. Update log to mark as delivered
      await this.prisma.reminderLog.update({
        where: { id: log.id },
        data: { deliveredAt: new Date() },
      });

      this.logger.log(`Reminder delivered: ${log.id}`);
      return { logId: log.id };

    } catch (err) {
      this.logger.error(`Failed to deliver reminder: ${reminderId}`, err);
      // BullMQ will handle retries based on the backoff policy defined in the scheduler
      throw err;
    }
  }
}
