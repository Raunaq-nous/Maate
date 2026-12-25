// ============================================
// Notification Controller — Token & History
// ============================================

import { Controller, Post, Get, Body, Delete, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { OwnAccount, CurrentUser } from '../../common/auth/jwt-auth.guard';
import { NotificationService } from './notification.service';
import { PrismaService } from '../../common/database/database.module';
import { IsNotEmpty, IsString, IsOptional } from 'class-validator';

class RegisterDeviceDto {
  @IsString() @IsNotEmpty() pushToken!: string;
  @IsString() @IsNotEmpty() deviceType!: string;
  @IsString() @IsOptional() deviceName?: string;
}

@ApiTags('notifications')
@ApiBearerAuth()
@Controller({ path: 'notifications', version: '1' })
export class NotificationController {
  constructor(
    private readonly notificationService: NotificationService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('register-device')
  @OwnAccount()
  @ApiOperation({ summary: 'Register a device push token' })
  async registerDevice(
    @CurrentUser() user: any,
    @Body() dto: RegisterDeviceDto,
  ) {
    // The phone belongs to whoever holds it, also while they look at a family profile
    return this.notificationService.registerDevice(user.actingCaregiverId ?? user.sub, dto);
  }

  @Get('web-key')
  @ApiOperation({ summary: 'Public key a browser needs to receive reminders' })
  webKey() {
    return { key: process.env['VAPID_PUBLIC_KEY'] || null };
  }

  @Delete('unregister-device/:token')
  @ApiOperation({ summary: 'Unregister a device push token' })
  async unregisterDevice(@Param('token') token: string) {
    return this.notificationService.unregisterDevice(token);
  }

  @Get('history')
  @ApiOperation({ summary: 'Get notification history' })
  async getHistory(@CurrentUser('sub') userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  async markAllRead(@CurrentUser('sub') userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date(), status: 'READ' },
    });
  }

  @Post(':id/read')
  @ApiOperation({ summary: 'Mark notification as read' })
  async markAsRead(
    @CurrentUser('sub') userId: string,
    @Param('id') id: string,
  ) {
    return this.prisma.notification.updateMany({
      where: { id, userId },
      data: { readAt: new Date(), status: 'READ' },
    });
  }
}
