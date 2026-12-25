import { OtpService } from './otp.service';

describe('OtpService', () => {
  const store = new Map<string, any>();
  const redis: any = {
    get: async (k: string) => store.get(k) ?? null,
    set: async (k: string, v: string) => void store.set(k, v),
    del: async (k: string) => void store.delete(k),
    incr: async (k: string) => (store.set(k, (store.get(k) ?? 0) + 1), store.get(k)),
    expire: async () => 1,
  };
  const otp = new OtpService(redis);
  beforeEach(() => store.clear());

  it('accepts the right code once', async () => {
    const code = await otp.generate('a@b.c');
    expect(code).toMatch(/^\d{6}$/);
    expect(await otp.verify('a@b.c', code)).toBe(true);
    expect(await otp.verify('a@b.c', code)).toBe(false);
  });

  it('ends the code after five wrong guesses, and a new code starts afresh', async () => {
    const code = await otp.generate('a@b.c');
    for (let i = 0; i < 5; i++) expect(await otp.verify('a@b.c', '000000')).toBe(false);
    expect(await otp.verify('a@b.c', code)).toBe(false);
    expect(await otp.verify('a@b.c', await otp.generate('a@b.c'))).toBe(true);
  });
});
