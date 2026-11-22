import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsString, Matches, Min } from 'class-validator';

export class AvailabilityQueryDto {
  @ApiProperty({
    description: 'Идентификатор связи мастера с услугой',
    example: 19,
    minimum: 1,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  master_service_id!: number;

  @ApiProperty({
    description: 'Дата в часовом поясе салона (UTC+08:00)',
    example: '2027-03-15',
  })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date должна иметь формат YYYY-MM-DD',
  })
  date!: string;
}
