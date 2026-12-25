import { Module } from '@nestjs/common';

import { HealthModule } from '../health/health.module';

import { DailyController } from './daily.controller';
import { DailyService } from './daily.service';

@Module({ imports: [HealthModule], controllers: [DailyController], providers: [DailyService], exports: [DailyService] })
export class DailyModule {}
