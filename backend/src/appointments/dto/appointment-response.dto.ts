import { ApiProperty } from '@nestjs/swagger';
import { AppointmentStatus } from '../../common/enums/appointment-status.enum.js';

export class AppointmentPersonDto {
  @ApiProperty({ example: 12 })
  id!: number;

  @ApiProperty({ example: 'Анна' })
  first_name!: string;

  @ApiProperty({ example: 'Иванова' })
  last_name!: string;
}

export class AppointmentMasterDto {
  @ApiProperty({ example: 4 })
  id!: number;

  @ApiProperty({ example: 'Мария' })
  first_name!: string;

  @ApiProperty({ example: 'Петрова' })
  last_name!: string;
}

export class AppointmentServiceDto {
  @ApiProperty({ example: 7 })
  id!: number;

  @ApiProperty({ example: 'Женская стрижка' })
  name!: string;
}

export class AppointmentResponseDto {
  @ApiProperty({ example: 51 })
  id!: number;

  @ApiProperty({ example: 12 })
  client_id!: number;

  @ApiProperty({ example: 19 })
  master_service_id!: number;

  @ApiProperty({ example: '2027-03-15T10:00:00+08:00' })
  start_time!: string;

  @ApiProperty({ example: '2027-03-15T11:00:00+08:00' })
  end_time!: string;

  @ApiProperty({ example: 1500, minimum: 0 })
  price!: number;

  @ApiProperty({ enum: AppointmentStatus, example: AppointmentStatus.PLANNED })
  status!: AppointmentStatus;

  @ApiProperty({ type: AppointmentPersonDto })
  client!: AppointmentPersonDto;

  @ApiProperty({ type: AppointmentMasterDto })
  master!: AppointmentMasterDto;

  @ApiProperty({ type: AppointmentServiceDto })
  service!: AppointmentServiceDto;
}
