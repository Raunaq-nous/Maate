import { JwtService } from '@nestjs/jwt';
import { of, throwError } from 'rxjs';

import { seal, unseal } from '../../common/security/seal';

import { newStatement } from './statement';
import { VoiceController } from './voice.controller';
import { VoiceService } from './voice.service';

const sound = { buffer: Buffer.from('sound'), mimetype: 'audio/webm' };

function setup(url = 'http://voice') {
  let row: any = null;
  let allowed = false;
  const prisma = {
    voicePrint: {
      findUnique: jest.fn(async ({ where }) => (row?.userId === where.userId ? row : null)),
      upsert: jest.fn(async ({ create }) => (row = create)),
      deleteMany: jest.fn(async () => (row = null)),
    },
  };
  const consent = {
    hasConsent: jest.fn(async () => allowed),
    grantConsent: jest.fn(async () => (allowed = true)),
    revokeConsent: jest.fn(async () => (allowed = false)),
  };
  const http = { post: jest.fn((..._: any[]) => of({ data: { engine: 'light', profile: 'cHJpbnQ=' } as any })) };
  const config = { get: () => url, getOrThrow: () => 'secret' };
  const service = new VoiceService(prisma as any, http as any, new JwtService({}), consent as any, config as any);
  return { service, prisma, consent, http, row: () => row };
}

describe('seal', () => {
  it('opens only for its owner and its use', () => {
    const sealed = seal('voice-print', 'anita', 'secret');
    expect(sealed).not.toContain('secret');
    expect(unseal('voice-print', 'anita', sealed)).toBe('secret');
    expect(() => unseal('voice-print', 'ravi', sealed)).toThrow();
    expect(() => unseal('other', 'anita', sealed)).toThrow();
  });
});

describe('newStatement', () => {
  it.each(['en', 'hi'] as const)('has three different words in the %s lines', (language) => {
    const { text, words } = newStatement(language);
    expect(new Set(words).size).toBe(3);
    words.forEach((w) => expect(text).toContain(w));
  });
});

describe('VoiceService', () => {
  it('makes a voice, keeps it sealed, and asks for permission in the same step', async () => {
    const { service, consent, row } = setup();
    const { ticket } = await service.statement('anita', 'en');
    const after = await service.learn('anita', ticket, sound, {});
    expect(after).toMatchObject({ available: true, hasVoice: true });
    expect(row().sealed).not.toContain('cHJpbnQ=');
    expect(consent.grantConsent).toHaveBeenCalledWith('anita', { purpose: 'VOICE_COPY' }, {});
  });

  it('refuses lines that were given to somebody else, and made-up lines', async () => {
    const { service, http } = setup();
    const { ticket } = await service.statement('ravi', 'en');
    await expect(service.learn('anita', ticket, sound, {})).rejects.toThrow('too old');
    await expect(service.learn('anita', 'nonsense', sound, {})).rejects.toThrow('too old');
    expect(http.post).not.toHaveBeenCalled();
  });

  it('passes on what was wrong with the recording, and saves nothing', async () => {
    const { service, http, consent, row } = setup();
    http.post.mockReturnValue(throwError(() => ({ response: { status: 422, data: { detail: 'That was too short.' } } })));
    const { ticket } = await service.statement('anita', 'en');
    await expect(service.learn('anita', ticket, sound, {})).rejects.toThrow('That was too short.');
    expect(row()).toBeNull();
    expect(consent.grantConsent).not.toHaveBeenCalled();
  });

  it('speaks only with permission, and only in the voice of the person asking', async () => {
    const { service, http, consent } = setup();
    const { ticket } = await service.statement('anita', 'en');
    await service.learn('anita', ticket, sound, {});
    http.post.mockReturnValue(of({ data: Buffer.from('RIFF') }));
    await expect(service.say('anita', 'Hello.')).resolves.toEqual(Buffer.from('RIFF'));
    expect(http.post.mock.lastCall![1]).toEqual({ text: 'Hello.', engine: 'light', profile: 'cHJpbnQ=' });
    await expect(service.say('ravi', 'Hello.')).rejects.toThrow('not made your voice');
    await consent.revokeConsent();
    await expect(service.say('anita', 'Hello.')).rejects.toThrow('not allowed');
    expect(await service.status('anita')).toMatchObject({ hasVoice: false });
  });

  it('forgets', async () => {
    const { service, row } = setup();
    const { ticket } = await service.statement('anita', 'en');
    await service.learn('anita', ticket, sound, {});
    expect(await service.forget('anita', {})).toMatchObject({ hasVoice: false, madeAt: null });
    expect(row()).toBeNull();
  });

  it('is not offered when the server has no voice service', async () => {
    expect(await setup('').service.status('anita')).toMatchObject({ available: false });
  });
});

describe('VoiceController', () => {
  it('uses the signed-in person, not the family profile they are looking at', async () => {
    const voice = { status: jest.fn() };
    await new VoiceController(voice as any).status({ sub: 'father', actingCaregiverId: 'anita' });
    expect(voice.status).toHaveBeenCalledWith('anita');
  });
});
