// ============================================
// Family Controller — Caregiver & Member APIs
// ============================================

import { AccessLevel, RelationshipType , Gender } from '@maate/database';
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseUUIDPipe,
  Delete,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsDateString,
} from 'class-validator';
import type { Request } from 'express';

import { OwnAccount, CurrentUser } from '../../common/auth/jwt-auth.guard';

import { FamilyService } from './family.service';
import { WatchersService } from './watchers.service';

class CreateMemberDto {
  @IsString()
  @IsNotEmpty()
  fullName!: string;

  @IsEnum(RelationshipType)
  relationship!: RelationshipType;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;
}

class ShareAccessDto {
  @IsEmail()
  @IsNotEmpty()
  granteeEmail!: string;

  @IsEnum(AccessLevel)
  level!: AccessLevel;
}

class AskWatcherDto {
  @IsEmail()
  email!: string;
}

@OwnAccount()
@ApiTags('family')
@ApiBearerAuth()
@Controller({ path: 'family', version: '1' })
export class FamilyController {
  constructor(
    private readonly familyService: FamilyService,
    private readonly watchers: WatchersService,
  ) {}

  @Get('watchers')
  @ApiOperation({ summary: 'Who is told about a missed dose, and whose doses you look out for' })
  async listWatchers(@CurrentUser('sub') userId: string) {
    return { data: await this.watchers.list(userId) };
  }

  @Post('watchers')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Ask somebody to look out for your doses' })
  async askWatcher(@CurrentUser('sub') userId: string, @Body() dto: AskWatcherDto) {
    return { data: await this.watchers.ask(userId, dto.email) };
  }

  @Post('watchers/:id/accept')
  @ApiOperation({ summary: 'Say yes to looking out for somebody' })
  async acceptWatching(@CurrentUser('sub') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.watchers.accept(userId, id) };
  }

  @Delete('watchers/:id')
  @ApiOperation({ summary: 'Stop it, from either side' })
  async stopWatching(@CurrentUser('sub') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.watchers.stop(userId, id) };
  }

  @Post('members')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Add a new family member profile' })
  async addMember(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateMemberDto,
    @Req() req: Request,
  ) {
    const data = await this.familyService.addMember(userId, dto, req);
    return { success: true, data };
  }

  @Get('profiles')
  @ApiOperation({ summary: 'List all profiles you manage or have access to' })
  async getProfiles(@CurrentUser('sub') userId: string) {
    const data = await this.familyService.getAuthorizedProfiles(userId);
    return { data };
  }

  @Delete('members/:id')
  @ApiOperation({ summary: 'Delete a managed family member profile' })
  async deleteMember(
    @CurrentUser('sub') userId: string,
    @Param('id') memberId: string,
    @Req() req: Request,
  ) {
    return this.familyService.deleteMember(userId, memberId, req);
  }

  @Post('members/:id/share')
  @ApiOperation({ summary: 'Share access with a caregiver' })
  async shareAccess(
    @CurrentUser('sub') userId: string,
    @Param('id') memberId: string,
    @Body() dto: ShareAccessDto,
    @Req() req: Request,
  ) {
    const data = await this.familyService.shareAccess(
      userId,
      memberId,
      dto.granteeEmail,
      dto.level,
      req,
    );
    return { success: true, data };
  }

  @Get('members/:id/caregivers')
  @ApiOperation({ summary: 'List all caregivers with access to this profile' })
  async getCaregivers(
    @CurrentUser('sub') userId: string,
    @Param('id') memberId: string,
  ) {
    const data = await this.familyService.getCaregivers(userId, memberId);
    return { data };
  }

  @Delete('members/:id/caregivers/:granteeId')
  @ApiOperation({ summary: 'Revoke a caregiver access from this profile' })
  async revokeCaregiverAccess(
    @CurrentUser('sub') userId: string,
    @Param('id') memberId: string,
    @Param('granteeId') granteeId: string,
    @Req() req: Request,
  ) {
    return this.familyService.revokeAccess(userId, memberId, granteeId, req);
  }

  @Get('members/:id/permissions')
  @ApiOperation({ summary: 'Check current permissions for a member' })
  async getPermissions(
    @CurrentUser('sub') userId: string,
    @Param('id') memberId: string,
  ) {
    const isOwner = await this.familyService.checkPermission(
      userId,
      memberId,
      AccessLevel.FULL,
    );
    return { isOwner, memberId };
  }
}
