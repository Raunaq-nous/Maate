// ============================================
// Daily Controller — today's food, water, sugar and plan
// ============================================

import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import { CurrentUser } from '../../common/auth/jwt-auth.guard';

import { DailyService } from './daily.service';
import { readMeal } from './food';

class AddFoodDto {
  /** "2 rotis, dal" or "pizza 300 calories" */
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  text!: string;
}

class AddWaterDto {
  @IsInt()
  @Min(20)
  @Max(3000)
  ml!: number;
}

class AddSugarDto {
  @IsInt()
  @Min(20)
  @Max(700)
  value!: number;

  @IsIn(['BEFORE_FOOD', 'AFTER_FOOD'])
  @IsOptional()
  when?: 'BEFORE_FOOD' | 'AFTER_FOOD';
}

class PlanDto {
  @IsArray()
  @IsIn(['food', 'water', 'sugar'], { each: true })
  @IsOptional()
  tracks?: string[];

  @IsIn(['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE'])
  @IsOptional()
  activity?: string;

  @IsInt()
  @Min(800)
  @Max(5000)
  @IsOptional()
  dailyKcal?: number | null;

  @IsInt()
  @Min(80)
  @Max(300)
  @IsOptional()
  sugarBeforeMax?: number | null;

  @IsInt()
  @Min(100)
  @Max(400)
  @IsOptional()
  sugarAfterMax?: number | null;

  @IsString()
  @MaxLength(2000)
  @IsOptional()
  dietNotes?: string | null;
}

@ApiTags('daily')
@ApiBearerAuth()
@Controller({ path: 'daily', version: '1' })
export class DailyController {
  constructor(private readonly daily: DailyService) {}

  @Get()
  async today(@CurrentUser('sub') userId: string) {
    return { data: await this.daily.today(userId) };
  }

  /** What matters right now, for the companion */
  @Get('now')
  async now(@CurrentUser('sub') userId: string) {
    return { data: await this.daily.now(userId) };
  }

  @Post('food')
  async addFood(@CurrentUser('sub') userId: string, @Body() dto: AddFoodDto) {
    const { items, unknown } = readMeal(dto.text);
    if (!items.length)
      throw new BadRequestException(`I do not know “${unknown.join('”, “')}”. Add the calories, like “${unknown[0] ?? 'pizza'} 300 calories”.`);
    return { data: await this.daily.addFood(userId, items), unknown };
  }

  @Delete('food/:id')
  removeFood(@CurrentUser('sub') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.daily.removeFood(userId, id);
  }

  @Post('water')
  async addWater(@CurrentUser('sub') userId: string, @Body() dto: AddWaterDto) {
    return { data: await this.daily.addWater(userId, dto.ml) };
  }

  @Delete('water/last')
  removeLastWater(@CurrentUser('sub') userId: string) {
    return this.daily.removeLastWater(userId);
  }

  @Post('sugar')
  async addSugar(@CurrentUser('sub') userId: string, @Body() dto: AddSugarDto) {
    return { data: await this.daily.addSugar(userId, dto.value, dto.when) };
  }

  @Put('plan')
  async savePlan(@CurrentUser('sub') userId: string, @Body() dto: PlanDto) {
    return { data: await this.daily.savePlan(userId, dto) };
  }
}
