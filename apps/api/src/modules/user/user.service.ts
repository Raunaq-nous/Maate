import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/database/database.module';
import { Prisma } from '@maate/database';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    const { passwordHash: _, ...profile } = user;
    return { data: profile };
  }

  async update(id: string, dto: UpdateUserDto) {
    const { dateOfBirth, ...rest } = dto;
    const data = {
      ...rest,
      ...(dateOfBirth !== undefined && { dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null }),
    } as Prisma.UserUpdateInput;
    const user = await this.prisma.user.update({ where: { id }, data }).catch((err) => {
      if (err?.code === 'P2002') throw new ConflictException('Another account already uses this phone number');
      throw err;
    });
    const { passwordHash: _, ...profile } = user;
    return { data: profile };
  }
}
