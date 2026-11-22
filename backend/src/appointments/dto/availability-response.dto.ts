import { ApiProperty } from '@nestjs/swagger';

export class AvailabilitySlotDto {
  @ApiProperty({ example: '2027-03-15T10:00:00+08:00' })
  start_time!: string;

  @ApiProperty({ example: '2027-03-15T11:00:00+08:00' })
  end_time!: string;
}

export class AvailabilityResponseDto {
  @ApiProperty({ example: 19 })
  master_service_id!: number;

  @ApiProperty({ example: '2027-03-15' })
  date!: string;

  @ApiProperty({ type: [AvailabilitySlotDto] })
  slots!: AvailabilitySlotDto[];
}
