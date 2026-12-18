import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { Roles } from '../auth/decorators/access.decorators.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { OptionalAuth } from '../auth/decorators/access.decorators.js';
import { AvailabilityQueryDto } from './dto/availability-query.dto.js';
import { AvailabilityResponseDto } from './dto/availability-response.dto.js';
import { AvailabilityService } from './availability.service.js';
import { AppointmentResponseDto } from './dto/appointment-response.dto.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { ListAppointmentsQueryDto } from './dto/list-appointments-query.dto.js';
import { AppointmentIdParamDto } from './dto/appointment-id-param.dto.js';
import { SetAppointmentStatusDto } from './dto/set-appointment-status.dto.js';
import { AppointmentsService } from './appointments.service.js';

@ApiTags('Записи')
@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly appointments: AppointmentsService,
    private readonly availability: AvailabilityService,
  ) {}

  @Get('availability')
  @OptionalAuth()
  @ApiOperation({ summary: 'Получить свободное время мастера' })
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
  getAvailability(
    @Query() query: AvailabilityQueryDto,
  ): Promise<AvailabilityResponseDto> {
    return this.availability.findSlots(query);
  }

  @Get()
  @Roles(Role.CLIENT, Role.MASTER, Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Получить список записей' })
  @ApiOkResponse({
    description: 'Список записей получен',
    type: [AppointmentResponseDto],
  })
  @ApiBadRequestResponse({
    description: 'Неверные фильтры, границы времени или пагинация',
  })
  @ApiUnauthorizedResponse({ description: 'Ошибка аутентификации' })
  @ApiForbiddenResponse({
    description: 'Фильтры client_id и master_id доступны только администратору',
  })
  findAll(
    @Query() query: ListAppointmentsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<AppointmentResponseDto[]> {
    return this.appointments.findAll(query, user);
  }

  @Get(':id')
  @Roles(Role.CLIENT, Role.MASTER, Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Получить запись' })
  @ApiParam({
    name: 'id',
    description: 'Идентификатор записи',
    schema: { type: 'integer', minimum: 1, example: 51 },
  })
  @ApiOkResponse({
    description: 'Запись получена',
    type: AppointmentResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Неверный id или переданы query-параметры',
  })
  @ApiUnauthorizedResponse({ description: 'Ошибка аутентификации' })
  @ApiNotFoundResponse({
    description:
      'Запись отсутствует или находится вне области доступа пользователя',
  })
  getOne(
    @Param() { id }: AppointmentIdParamDto,
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, unknown>,
  ): Promise<AppointmentResponseDto> {
    if (Object.keys(query).length > 0)
      throw new BadRequestException('Query-параметры не поддерживаются');
    return this.appointments.findOne(id, user);
  }

  @Patch(':id/status')
  @Roles(Role.CLIENT, Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Отменить или завершить запись' })
  @ApiParam({
    name: 'id',
    description: 'Идентификатор записи',
    schema: { type: 'integer', minimum: 1, example: 51 },
  })
  @ApiBody({ type: SetAppointmentStatusDto })
  @ApiOkResponse({
    description:
      'Статус установлен или повторно запрошен текущий конечный статус',
    type: AppointmentResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Неверный id, JSON или переданы query-параметры',
  })
  @ApiUnauthorizedResponse({ description: 'Ошибка аутентификации' })
  @ApiForbiddenResponse({
    description:
      'Мастер не может менять статус; завершать запись может только администратор',
  })
  @ApiNotFoundResponse({
    description: 'Запись отсутствует или недоступна клиенту',
  })
  @ApiConflictResponse({
    description: 'Недопустимый переход или действие вне допустимого времени',
  })
  updateStatus(
    @Param() { id }: AppointmentIdParamDto,
    @Body() dto: SetAppointmentStatusDto,
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, unknown>,
  ): Promise<AppointmentResponseDto> {
    if (Object.keys(query).length > 0)
      throw new BadRequestException('Query-параметры не поддерживаются');
    return this.appointments.updateStatus(id, dto, user);
  }

  @Post()
  @Roles(Role.CLIENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Создать запись' })
  @ApiBody({ type: CreateAppointmentDto })
  @ApiCreatedResponse({
    description: 'Запись создана',
    type: AppointmentResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Неверное тело, формат start_time или время уже наступило',
  })
  @ApiUnauthorizedResponse({ description: 'Ошибка аутентификации' })
  @ApiForbiddenResponse({ description: 'Требуется роль клиента' })
  @ApiNotFoundResponse({ description: 'Связка мастера и услуги не найдена' })
  @ApiConflictResponse({
    description:
      'Комбинация недоступна, у клиента есть пересекающаяся запись, слот занят или не соответствует расписанию',
  })
  create(
    @Body() dto: CreateAppointmentDto,
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: Record<string, unknown>,
  ): Promise<AppointmentResponseDto> {
    if (Object.keys(query).length > 0)
      throw new BadRequestException('Query-параметры не поддерживаются');
    return this.appointments.create(dto, user);
  }
}
