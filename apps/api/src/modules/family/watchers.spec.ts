import { WatchersService } from './watchers.service';

const setup = (other: any = { id: 'ravi' }, count = 0) => {
  const prisma: any = {
    user: { findFirst: jest.fn().mockResolvedValue(other), findUnique: jest.fn().mockResolvedValue({ fullName: 'Asha' }) },
    doseWatcher: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(count),
      create: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      deleteMany: jest.fn(),
    },
  };
  const push = { sendPushNotification: jest.fn() };
  return { service: new WatchersService(prisma, push as any), prisma, push };
};

describe('Somebody to look out for me', () => {
  it('asks, and does not decide for them', async () => {
    const { service, prisma, push } = setup();
    await service.ask('asha', 'ravi@example.com');
    expect(prisma.doseWatcher.create).toHaveBeenCalledWith({ data: { userId: 'asha', watcherId: 'ravi' } });
    expect(push.sendPushNotification).toHaveBeenCalledWith('ravi', expect.objectContaining({ data: { type: 'WATCH_ASKED' } }));
  });

  it('refuses strangers to Maate, yourself, and a sixth person', async () => {
    await expect(setup(null).service.ask('asha', 'x@example.com')).rejects.toThrow('sign up first');
    await expect(setup({ id: 'asha' }).service.ask('asha', 'me@example.com')).rejects.toThrow('your own');
    await expect(setup({ id: 'ravi' }, 5).service.ask('asha', 'r@example.com')).rejects.toThrow('at most');
  });

  it('lets only the one who was asked say yes, and only the two of them stop it', async () => {
    const { service, prisma, push } = setup();
    await service.accept('asha', 'w1');
    expect(prisma.doseWatcher.updateMany.mock.calls[0][0].where).toEqual({ id: 'w1', watcherId: 'asha', acceptedAt: null });
    expect(push.sendPushNotification).not.toHaveBeenCalled();
    await service.stop('asha', 'w1');
    expect(prisma.doseWatcher.deleteMany).toHaveBeenCalledWith({ where: { id: 'w1', OR: [{ userId: 'asha' }, { watcherId: 'asha' }] } });
  });

  it('shows no name before they said yes', async () => {
    const { service, prisma } = setup();
    prisma.doseWatcher.findMany.mockResolvedValueOnce([{ id: 'w', acceptedAt: null, watcher: { fullName: 'Ravi K', email: 'r@example.com' } }]);
    expect((await service.list('asha')).mine).toEqual([{ id: 'w', name: 'r@example.com', accepted: false }]);
  });
});
