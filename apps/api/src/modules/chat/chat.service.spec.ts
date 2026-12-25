import { ChatService } from './chat.service';

describe('ChatService', () => {
  const setup = (owner = 'me') => {
    const prisma: any = {
      chatSession: { upsert: jest.fn().mockResolvedValue({ id: 's1', userId: owner }) },
      chatMessage: { create: jest.fn().mockResolvedValue({ id: 'm1' }), findMany: jest.fn().mockResolvedValue([]) },
    };
    const consent: any = { hasConsent: jest.fn().mockResolvedValue(false) };
    const daily: any = {
      glassMl: jest.fn().mockResolvedValue(250),
      carryOut: jest.fn().mockResolvedValue({ content: 'Saved: sugar 142 mg/dL.', metadata: { undo: [] } }),
    };
    const http: any = { post: jest.fn() };
    const service = new ChatService(prisma, { get: () => 'http://ai' } as any, http, consent, daily);
    return { service, prisma, consent, daily, http };
  };

  it('writes a reading down without AI and without the AI consent', async () => {
    const { service, consent, http } = setup();
    const res = await service.sendMessage('me', { sessionId: 's1', message: 'sugar 142 fasting' });
    expect(res.answer).toContain('142');
    expect(http.post).not.toHaveBeenCalled();
    expect(consent.hasConsent).not.toHaveBeenCalled();
  });

  it('asks for consent before a real question goes to the AI', async () => {
    const { service, http } = setup();
    await expect(service.sendMessage('me', { message: 'explain my HbA1c' })).rejects.toThrow(/consent/i);
    expect(http.post).not.toHaveBeenCalled();
  });

  it('answers an emergency at once, also without consent', async () => {
    const { service, daily } = setup();
    const res = await service.sendMessage('me', { message: 'I have chest pain and had 2 rotis' });
    expect(res).toMatchObject({ isEmergency: true });
    expect(res.answer).toContain('112');
    expect(daily.carryOut).not.toHaveBeenCalled();
  });

  it.each(['sugar 142', 'explain my HbA1c', 'chest pain'])('never writes into somebody else’s conversation: %s', async (message) => {
    const { service, prisma, consent, http } = setup('somebody-else');
    consent.hasConsent.mockResolvedValue(true);
    await expect(service.sendMessage('me', { sessionId: 's1', message })).rejects.toThrow('not found');
    expect(prisma.chatMessage.create).not.toHaveBeenCalled();
    expect(http.post).not.toHaveBeenCalled();
  });
});
