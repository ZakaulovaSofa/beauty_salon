import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { AppointmentStatus } from '../../common/enums/appointment-status.enum.js';

const ALLOWED_TARGET_STATUSES = [
  AppointmentStatus.CANCELLED,
  AppointmentStatus.COMPLETED,
];

export class SetAppointmentStatusDto {
  @ApiProperty({
    enum: ALLOWED_TARGET_STATUSES,
    example: AppointmentStatus.CANCELLED,
  })
  @IsIn(ALLOWED_TARGET_STATUSES)
  status!: AppointmentStatus.CANCELLED | AppointmentStatus.COMPLETED;
}
