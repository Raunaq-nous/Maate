// ============================================
// Reminder Scheduler — Job Generation Engine
// Window-based scheduling for millions of users
// ============================================

import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { PrismaService } from '../../common/database/database.module';
import { REFILL_DAYS, supply } from '../daily/supply';
import { runsOn } from './doses';
import { ReminderType } from '@maate/database';
import { addDays, addMinutes, startOfMinute, endOfMinute, format, getISODay } from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';

@Injectable()
export class ReminderSchedulerService {
  private readonly logger = new Logger(ReminderSchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('reminders') private readonly reminderQueue: Queue,
  ) {}

  /**
   * Runs every minute to schedule reminders for the next 5-minute window.
   * This windowing approach handles millions of users by offloading 
   * actual execution to the distributed BullMQ workers.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async scheduleUpcomingReminders() {
    const startTime = startOfMinute(addMinutes(new Date(), 1));
    const endTime = endOfMinute(addMinutes(new Date(), 5));

    this.logger.log(`Scanning for reminders between ${startTime.toISOString()} and ${endTime.toISOString()}`);

    // 1. Process Medicine Reminders
    await this.scheduleMedicineReminders(startTime, endTime);
    
    // 2. Process Water Reminders
    await this.scheduleWaterReminders(startTime, endTime);
    
    // 3. Process Meal Reminders
    await this.scheduleMealReminders(startTime, endTime);
  }

  /**
   * Public trigger for manual invocation (used in testing and immediate sync)
   */
  async triggerScanNow() {
    await this.scheduleUpcomingReminders();
  }

  private async scheduleMedicineReminders(start: Date, end: Date) {
    const activeReminders = await this.prisma.medicineReminder.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        // A day wider than needed. The person's own date decides below.
        startDate: { lte: addDays(end, 1) },
        OR: [{ endDate: null }, { endDate: { gte: addDays(start, -1) } }],
      },
      include: { user: true },
    });

    for (const reminder of activeReminders) {
      const userTime = toZonedTime(new Date(), reminder.user.timezone || 'Asia/Kolkata');
      const currentIsoDay = getISODay(userTime); // 1 = Monday, ..., 7 = Sunday

      if (!runsOn(reminder, currentIsoDay, format(userTime, 'yyyy-MM-dd'))) continue;

      // Once a day, at ten in the morning, while there is still time to order
      if (this.isTimeInWindow('10:00', userTime, 5)) {
        const { daysLeft, expired } = supply(reminder, format(userTime, 'yyyy-MM-dd'));
        if (expired || (daysLeft !== null && daysLeft <= REFILL_DAYS)) {
          await this.enqueueReminder({
            reminderId: reminder.id,
            userId: reminder.userId,
            type: 'REFILL',
            title: expired ? 'Past its expiry date' : 'Time to order',
            body: expired
              ? `${reminder.medicineName} is past the date on the pack. Please get a new one.`
              : daysLeft! < 1
                ? `${reminder.medicineName} may have run out. Order it today.`
                : `${reminder.medicineName} lasts about ${daysLeft} more ${daysLeft === 1 ? 'day' : 'days'}.`,
            delay: this.calculateDelayMs('10:00', userTime),
            scheduledDateKey: format(userTime, 'yyyyMMdd'),
          });
        }
      }

      for (const scheduledTime of reminder.timesOfDay) {
        // If scheduledTime is within our 5-min window in user's timezone
        if (this.isTimeInWindow(scheduledTime, userTime, 5)) {
          const delay = this.calculateDelayMs(scheduledTime, userTime);
          const scheduledDateKey = format(this.getScheduledDate(scheduledTime, userTime), 'yyyyMMddHHmm');
          
          await this.enqueueReminder({
            reminderId: reminder.id,
            userId: reminder.userId,
            type: ReminderType.MEDICINE,
            title: 'Medicine Reminder 💊',
            body: `Time to take ${reminder.medicineName}${reminder.dosage ? ` (${reminder.dosage})` : ''}`,
            delay,
            scheduledDateKey,
            time: scheduledTime,
          });
          await this.watchDose(reminder, scheduledTime, delay, userTime);
        }
      }
    }
  }

  /**
   * Look again after the dose: first ask the person, then tell the family.
   * One look for everything due at that time, so four tablets do not make four alerts.
   */
  private async watchDose(
    reminder: { userId: string; escalateAfter: number; user: { timezone: string } },
    time: string,
    delay: number,
    userTime: Date,
  ) {
    const after = reminder.escalateAfter || 30;
    const date = format(userTime, 'yyyy-MM-dd');
    const zone = reminder.user.timezone || 'Asia/Kolkata';
    const job = {
      userId: reminder.userId,
      time,
      dueAt: fromZonedTime(`${date}T${time}:00`, zone).toISOString(),
      dayStart: fromZonedTime(`${date}T00:00:00`, zone).toISOString(),
      escalateAfter: reminder.escalateAfter,
    };
    for (const [step, minutes] of [['person', Math.floor(after / 2)], ['family', after]] as const) {
      await this.reminderQueue.add('open-dose', { ...job, step }, {
        jobId: `OPEN_${step}_${reminder.userId}_${date}_${time.replace(':', '')}_${after}`,
        delay: delay + minutes * 60_000,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        // Kept for a while: the next scan must not add the same look again
        removeOnComplete: { age: 86_400 },
      });
    }
  }

  private async scheduleWaterReminders(start: Date, end: Date) {
    const activeWaterReminders = await this.prisma.waterReminder.findMany({
      where: { isActive: true },
      include: { user: true },
    });

    for (const reminder of activeWaterReminders) {
      const userTime = toZonedTime(new Date(), reminder.user.timezone || 'Asia/Kolkata');
      const interval = reminder.intervalMinutes || 90;
      
      const [startH, startM] = (reminder.activeStart || '07:00').split(':').map(Number);
      const [endH, endM] = (reminder.activeEnd || '21:00').split(':').map(Number);
      const startTotal = (startH || 0) * 60 + (startM || 0);
      const endTotal = (endH || 0) * 60 + (endM || 0);

      for (let m = startTotal; m <= endTotal; m += interval) {
        const hh = String(Math.floor(m / 60)).padStart(2, '0');
        const mm = String(m % 60).padStart(2, '0');
        const scheduledTime = `${hh}:${mm}`;

        if (this.isTimeInWindow(scheduledTime, userTime, 5)) {
          const delay = this.calculateDelayMs(scheduledTime, userTime);
          const scheduledDateKey = format(this.getScheduledDate(scheduledTime, userTime), 'yyyyMMddHHmm');

          await this.enqueueReminder({
            reminderId: reminder.id,
            userId: reminder.userId,
            type: ReminderType.WATER,
            title: 'Hydration Reminder 💧',
            body: `Time for a glass of water (${reminder.glassSizeMl || 250}ml). Stay hydrated!`,
            delay,
            scheduledDateKey,
          });
        }
      }
    }
  }

  private async scheduleMealReminders(start: Date, end: Date) {
    const activeMeals = await this.prisma.mealReminder.findMany({
      where: { isActive: true },
      include: { user: true },
    });

    for (const meal of activeMeals) {
      const userTime = toZonedTime(new Date(), meal.user.timezone || 'Asia/Kolkata');
      if (this.isTimeInWindow(meal.scheduledTime, userTime, 5)) {
        const delay = this.calculateDelayMs(meal.scheduledTime, userTime);
        const scheduledDateKey = format(this.getScheduledDate(meal.scheduledTime, userTime), 'yyyyMMddHHmm');

        await this.enqueueReminder({
          reminderId: meal.id,
          userId: meal.userId,
          type: ReminderType.MEAL,
          title: 'Meal Reminder 🍽️',
          body: `It's time for ${meal.mealType.toLowerCase()}. Stay healthy!`,
          delay,
          scheduledDateKey,
        });
      }
    }
  }

  private async enqueueReminder(jobData: any) {
    const dateKey = jobData.scheduledDateKey || format(new Date(), 'yyyyMMddHHmm');
    const jobId = `${jobData.type}_${jobData.reminderId}_${dateKey}`;
    
    await this.reminderQueue.add('send-notification', jobData, {
      jobId,
      delay: jobData.delay,
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      // Kept for a day: the scan sees the same reminder again in its own minute and must not send it twice
      removeOnComplete: { age: 86_400 },
    });
    
    this.logger.debug(`Enqueued ${jobData.type} reminder (jobId=${jobId}) for user ${jobData.userId} with ${jobData.delay}ms delay`);
  }

  private isTimeInWindow(scheduledTime: string, now: Date, windowMinutes: number): boolean {
    const [sHour, sMin] = (scheduledTime || '00:00').split(':').map(Number);
    if (sHour === undefined || sMin === undefined || isNaN(sHour) || isNaN(sMin)) return false;
    
    const sTotal = sHour * 60 + sMin;
    const nTotal = now.getHours() * 60 + now.getMinutes();
    
    // Check if scheduled time is between now and now + window
    return sTotal >= nTotal && sTotal < nTotal + windowMinutes;
  }

  private calculateDelayMs(scheduledTime: string, now: Date): number {
    const scheduledDate = this.getScheduledDate(scheduledTime, now);
    const diff = scheduledDate.getTime() - now.getTime();
    return Math.max(0, diff);
  }

  private getScheduledDate(scheduledTime: string, now: Date): Date {
    const [sHour, sMin] = (scheduledTime || '00:00').split(':').map(Number);
    const scheduledDate = new Date(now);
    scheduledDate.setHours(sHour || 0, sMin || 0, 0, 0);
    return scheduledDate;
  }
}

