// ============================================
// OTP Service — Generate & Verify OTPs
// Uses Redis for storage with TTL
// ============================================

import { Inject, Injectable } from '@nestjs/common';
import { randomInt } from 'crypto';
import type Redis from 'ioredis';
import { REDIS_CLIENT } from '../../../common/redis/redis.module';

@Injectable()
export class OtpService {
  private readonly OTP_TTL = 300; // 5 minutes
  private readonly OTP_PREFIX = 'otp:';
  private readonly TRIES_PREFIX = 'otp-tries:';
  private readonly MAX_TRIES = 5;

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async generate(identifier: string): Promise<string> {
    const otp = randomInt(100000, 1000000).toString();
    await this.redis.set(`${this.OTP_PREFIX}${identifier}`, otp, 'EX', this.OTP_TTL);
    await this.redis.del(`${this.TRIES_PREFIX}${identifier}`);
    return otp;
  }

  async verify(identifier: string, otp: string): Promise<boolean> {
    const stored = await this.redis.get(`${this.OTP_PREFIX}${identifier}`);
    if (!stored) return false;
    // A code also signs you in, so five wrong guesses end it, from however many addresses
    const tries = await this.redis.incr(`${this.TRIES_PREFIX}${identifier}`);
    await this.redis.expire(`${this.TRIES_PREFIX}${identifier}`, this.OTP_TTL);
    if (tries > this.MAX_TRIES) {
      await this.redis.del(`${this.OTP_PREFIX}${identifier}`);
      return false;
    }
    if (stored === otp) {
      await this.redis.del(`${this.OTP_PREFIX}${identifier}`);
      return true;
    }
    return false;
  }

  async getOtpForDev(identifier: string): Promise<string | null> {
    return this.redis.get(`${this.OTP_PREFIX}${identifier}`);
  }
}

