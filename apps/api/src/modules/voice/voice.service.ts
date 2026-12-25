// ============================================
// Voice Service — a person's own voice
// The recording goes to our own voice server and is dropped there.
// We keep an encrypted voice print, and only its owner can hear it.
// ============================================

import { HttpService } from '@nestjs/axios';
import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import FormData from 'form-data';
import { firstValueFrom } from 'rxjs';

import { PrismaService } from '../../common/database/database.module';
import { seal, unseal } from '../../common/security/seal';
import { ConsentService } from '../consent/consent.service';
import { ConsentPurpose } from '../consent/dto/consent.dto';

import { Language, newStatement } from './statement';

interface Ticket {
  sub: string;
  scope: 'voice_statement';
  language: Language;
  text: string;
  words: string[];
}

const purpose = ConsentPurpose.VOICE_COPY;

@Injectable()
export class VoiceService {
  private readonly logger = new Logger(VoiceService.name);
  private readonly url: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly http: HttpService,
    private readonly jwt: JwtService,
    private readonly consent: ConsentService,
    private readonly config: ConfigService,
  ) {
    this.url = this.config.get<string>('VOICE_SERVICE_URL') || '';
  }

  /** `available` is false when this server has no voice service, and the app then hides the feature */
  async status(userId: string) {
    const print = await this.prisma.voicePrint.findUnique({
      where: { userId },
      select: { createdAt: true },
    });
    const allowed = !!print && (await this.consent.hasConsent(userId, purpose));
    return { available: !!this.url, hasVoice: allowed, madeAt: allowed ? print.createdAt : null };
  }

  async statement(userId: string, language: Language) {
    const lines = newStatement(language);
    const ticket: Ticket = { sub: userId, scope: 'voice_statement', language, ...lines };
    return { text: lines.text, ticket: await this.jwt.signAsync(ticket, { secret: this.secret(), expiresIn: '10m' }) };
  }

  async learn(
    userId: string,
    ticket: string,
    sound: { buffer: Buffer; mimetype: string },
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const lines = await this.jwt.verifyAsync<Ticket>(ticket, { secret: this.secret() }).catch(() => null);
    if (lines?.scope !== 'voice_statement' || lines.sub !== userId)
      throw new BadRequestException('Those lines are too old. Here are new ones. Please read them.');

    const form = new FormData();
    form.append('file', sound.buffer, { filename: 'voice', contentType: sound.mimetype });
    form.append('statement', lines.text);
    form.append('words', lines.words.join(','));
    form.append('language', lines.language);
    const made = await this.ask<{ engine: string; profile: string }>('learn', form, form.getHeaders());

    const print = { engine: made.engine, sealed: seal('voice-print', userId, made.profile), createdAt: new Date() };
    await this.consent.grantConsent(userId, { purpose }, meta);
    await this.prisma.voicePrint.upsert({ where: { userId }, create: { userId, ...print }, update: print });
    return this.status(userId);
  }

  async say(userId: string, text: string): Promise<Buffer> {
    if (!(await this.consent.hasConsent(userId, purpose)))
      throw new ForbiddenException('You have not allowed Maate to use your voice.');
    const print = await this.prisma.voicePrint.findUnique({ where: { userId } });
    if (!print) throw new NotFoundException('You have not made your voice yet.');
    const profile = unseal('voice-print', userId, print.sealed);
    return Buffer.from(await this.ask<ArrayBuffer>('say', { text, engine: print.engine, profile }));
  }

  /** The print goes for good, and the permission with it */
  async forget(userId: string, meta: { ipAddress?: string; userAgent?: string }) {
    await this.prisma.voicePrint.deleteMany({ where: { userId } });
    await this.consent.revokeConsent(userId, { purpose }, meta);
    return this.status(userId);
  }

  private secret() {
    return this.config.getOrThrow<string>('JWT_SECRET');
  }

  private async ask<T>(what: 'learn' | 'say', body: unknown, headers = {}): Promise<T> {
    if (!this.url) throw new NotFoundException('Your own voice is not available on this server.');
    try {
      const res = await firstValueFrom(
        this.http.post<T>(`${this.url}/api/v1/voice/${what}`, body, {
          headers,
          timeout: 60_000,
          responseType: what === 'say' ? 'arraybuffer' : 'json',
        }),
      );
      return res.data;
    } catch (e: any) {
      const status = e?.response?.status;
      // A plain sentence for the person: too short, too quiet, wrong lines
      const detail = e?.response?.data?.detail;
      if (what === 'learn' && status === 422 && typeof detail === 'string')
        throw new UnprocessableEntityException(detail);
      if (status === 409) throw new HttpException('Your voice needs to be recorded again.', 409);
      // Never the body: it holds health details or a voice print
      this.logger.error(`Voice service failed: ${what} ${status ?? e?.code ?? 'unknown'}`);
      throw new BadGatewayException('Your voice is not working right now. Please try again later.');
    }
  }
}
