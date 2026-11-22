import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDefined,
  IsInt,
  IsISO8601,
  IsString,
  Matches,
  Min,
} from 'class-validator';

export class CreateAppointmentDto {
  @ApiProperty({
    example: 19,
    minimum: 1,
    description: 'Идентификатор связи мастера с услугой',
  })
  @IsDefined()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  master_service_id!: number;

  @ApiProperty({
    example: '2027-03-15T10:00:00+08:00',
    description: 'Дата и время начала с явным часовым смещением',
  })
  @IsDefined()
  @IsString()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/i, {
    message: 'start_time должен содержать часовое смещение',
  })
  start_time!: string;
}
