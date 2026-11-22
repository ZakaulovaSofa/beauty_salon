import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { OptionalAuth } from '../auth/decorators/access.decorators.js';
import { AvailabilityQueryDto } from './dto/availability-query.dto.js';
import { AvailabilityResponseDto } from './dto/availability-response.dto.js';
import { AvailabilityService } from './availability.service.js';

@ApiTags('Записи')
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly availability: AvailabilityService) {}

  @Get('availability')
  @OptionalAuth()
  @ApiOperation({
    summary: 'Получить свободное время мастера',
    description:
      'Публичный маршрут. Если передан Bearer-токен, сервер проверяет его действительность.',
  })
  @ApiQuery({
    name: 'master_service_id',
    required: true,
    type: Number,
    example: 19,
  })
  @ApiQuery({
    name: 'date',
    required: true,
    type: String,
    example: '2027-03-15',
    description: 'Дата в часовом поясе UTC+08:00',
  })
  @ApiOkResponse({
    description: 'Свободные слоты рассчитаны',
    type: AvailabilityResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Отсутствует или неверно задан обязательный параметр',
  })
  @ApiUnauthorizedResponse({ description: 'Передан недействительный токен' })
  @ApiNotFoundResponse({
    description: 'Связка отсутствует или недоступна для бронирования',
  })
  findAvailability(
    @Query() query: AvailabilityQueryDto,
  ): Promise<AvailabilityResponseDto> {
    return this.availability.findSlots(query);
  }
}
