import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { ConsentModule } from '../consent/consent.module';

import { VoiceController } from './voice.controller';
import { VoiceService } from './voice.service';

@Module({
  imports: [HttpModule, ConsentModule, JwtModule.register({})],
  controllers: [VoiceController],
  providers: [VoiceService],
})
export class VoiceModule {}
