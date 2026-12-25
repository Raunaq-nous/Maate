// ============================================
// Watchers — "tell somebody if I miss a dose"
// For a person with their own account. They ask, the other one says yes, and either can stop it.
// ============================================

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../common/database/database.module';
import { NotificationService } from '../notification/notification.service';

const MOST = 5;

@Injectable()
export class WatchersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  async list(userId: string) {
    const [mine, others] = await Promise.all([
      this.prisma.doseWatcher.findMany({
        where: { userId },
        include: { watcher: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.doseWatcher.findMany({
        where: { watcherId: userId },
        include: { user: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return {
      // Until they say yes, only what the person typed in. The name is theirs to give.
      mine: mine.map((w) => ({
        id: w.id,
        name: w.acceptedAt ? w.watcher.fullName : w.watcher.email,
        accepted: !!w.acceptedAt,
      })),
      others: others.map((w) => ({
        id: w.id,
        name: w.user.fullName,
        email: w.user.email,
        accepted: !!w.acceptedAt,
      })),
    };
  }

  async ask(userId: string, email: string) {
    const other = await this.prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: 'insensitive' }, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (!other) throw new NotFoundException('Nobody uses Maate with this email yet. Ask them to sign up first.');
    if (other.id === userId) throw new BadRequestException('That is your own email. Choose somebody else.');
    const key = { userId_watcherId: { userId, watcherId: other.id } };
    if (!(await this.prisma.doseWatcher.findUnique({ where: key }))) {
      if ((await this.prisma.doseWatcher.count({ where: { userId } })) >= MOST)
        throw new BadRequestException(`You can choose ${MOST} people at most.`);
      await this.prisma.doseWatcher.create({ data: { userId, watcherId: other.id } });
      const me = await this.prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } });
      await this.notifications.sendPushNotification(other.id, {
        title: 'Will you look out for them?',
        body: `${me?.fullName} would like you to know when a medicine is not taken. Say yes or no under Family.`,
        type: 'INFO',
        data: { type: 'WATCH_ASKED' },
      });
    }
    return this.list(userId);
  }

  async accept(watcherId: string, id: string) {
    const { count } = await this.prisma.doseWatcher.updateMany({
      where: { id, watcherId, acceptedAt: null },
      data: { acceptedAt: new Date() },
    });
    if (count) {
      const w = await this.prisma.doseWatcher.findUnique({
        where: { id },
        select: { userId: true, watcher: { select: { fullName: true } } },
      });
      if (w)
        await this.notifications.sendPushNotification(w.userId, {
          title: 'Somebody is looking out for you',
          body: `${w.watcher.fullName} will be told when a medicine is not marked as taken.`,
          type: 'INFO',
        });
    }
    return this.list(watcherId);
  }

  async stop(userId: string, id: string) {
    await this.prisma.doseWatcher.deleteMany({ where: { id, OR: [{ userId }, { watcherId: userId }] } });
    return this.list(userId);
  }
}
