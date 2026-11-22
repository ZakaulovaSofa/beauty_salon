import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsISO8601,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { AppointmentStatus } from '../../common/enums/appointment-status.enum.js';

function ToQueryInteger() {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
  );
}
const OFFSET_SUFFIX = /(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/i;

export class ListAppointmentsQueryDto {
  @ApiPropertyOptional({ enum: AppointmentStatus })
  @IsOptional()
  @IsEnum(AppointmentStatus)
  status?: AppointmentStatus;

  @ApiPropertyOptional({
    example: '2027-03-15T00:00:00+08:00',
    description: 'Включительная нижняя граница start_time',
  })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(OFFSET_SUFFIX)
  from?: string;

  @ApiPropertyOptional({
    example: '2027-03-16T00:00:00+08:00',
    description: 'Исключительная верхняя граница start_time',
  })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(OFFSET_SUFFIX)
  to?: string;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @IsOptional()
  @ToQueryInteger()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ type: 'integer', minimum: 0, default: 0 })
  @IsOptional()
  @ToQueryInteger()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  offset?: number;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    description: 'Только администратор: id клиента',
  })
  @IsOptional()
  @ToQueryInteger()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  client_id?: number;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    description: 'Только администратор: id профиля мастера',
  })
  @IsOptional()
  @ToQueryInteger()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  master_id?: number;
}
