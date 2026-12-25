// ============================================
// Family Module — Collaborative Health Care
// ============================================

import { Module, Global } from '@nestjs/common';
import { FamilyController } from './family.controller';
import { WatchersService } from './watchers.service';
import { FamilyService } from './family.service';

@Global()
@Module({
  controllers: [FamilyController],
  providers: [FamilyService, WatchersService],
  exports: [FamilyService],
})
export class FamilyModule {}
