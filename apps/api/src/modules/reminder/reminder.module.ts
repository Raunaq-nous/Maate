// ============================================
// Reminder Module — Distributed Scheduling
// ============================================

import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ScheduleModule } from '@nestjs/schedule';
import { ReminderController } from './reminder.controller';
import { ReminderSchedulerService } from './reminder-scheduler.service';
import { ReminderProcessor } from './reminder.processor';
import { MissedDoseService } from './missed-dose.service';
import { DailyModule } from '../daily/daily.module';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [
    // Without it no @Cron runs, and no reminder is ever sent
    ScheduleModule.forRoot(),
    BullModule.registerQueue({
      name: 'reminders',
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
      },
    }),
    NotificationModule,
    DailyModule,
  ],
  controllers: [ReminderController],
  providers: [ReminderSchedulerService, ReminderProcessor, MissedDoseService],
  exports: [ReminderSchedulerService],
})
export class ReminderModule {}
