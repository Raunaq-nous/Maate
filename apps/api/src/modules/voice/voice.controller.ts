// ============================================
// Voice Controller — make, hear and delete your own voice
// A voice belongs to the person who signed in, never to the family profile they are looking at
// ============================================

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Equals, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Request } from 'express';

import { OwnAccount, CurrentUser } from '../../common/auth/jwt-auth.guard';

import { Language } from './statement';
import { VoiceService } from './voice.service';

class StatementDto {
  @IsIn(['en', 'hi'])
  @IsOptional()
  language?: Language;
}

class LearnDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(3000)
  ticket!: string;

  @Equals('yes', { message: 'Tick the box first: it must be your own voice, and you must allow the copy.' })
  agree!: string;
}

class SayDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(600)
  text!: string;
}

interface SignedIn {
  sub: string;
  actingCaregiverId?: string;
}

const me = (user: SignedIn) => user.actingCaregiverId ?? user.sub;
const from = (req: Request) => ({ ipAddress: req.ip, userAgent: req.headers['user-agent']?.slice(0, 500) });

@OwnAccount()
@ApiTags('voice')
@ApiBearerAuth()
@Controller({ path: 'voice', version: '1' })
export class VoiceController {
  constructor(private readonly voice: VoiceService) {}

  @Get()
  async status(@CurrentUser() user: SignedIn) {
    return { data: await this.voice.status(me(user)) };
  }

  @Get('statement')
  async statement(@CurrentUser() user: SignedIn, @Query() query: StatementDto) {
    return { data: await this.voice.statement(me(user), query.language ?? 'en') };
  }

  @Post()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024, files: 1 } }))
  async learn(
    @CurrentUser() user: SignedIn,
    @Body() dto: LearnDto,
    @UploadedFile() file: { buffer: Buffer; mimetype: string } | undefined,
    @Req() req: Request,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('There is no recording. Please record it again.');
    return { data: await this.voice.learn(me(user), dto.ticket, file, from(req)) };
  }

  @Post('say')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  async say(@CurrentUser() user: SignedIn, @Body() dto: SayDto) {
    return new StreamableFile(await this.voice.say(me(user), dto.text), { type: 'audio/wav' });
  }

  @Delete()
  async forget(@CurrentUser() user: SignedIn, @Req() req: Request) {
    return { data: await this.voice.forget(me(user), from(req)) };
  }
}
