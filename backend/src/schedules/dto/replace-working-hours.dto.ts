import { ApiProperty } from '@nestjs/swagger';
import {
    IsArray,
    IsDefined,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

import { WorkingHourIntervalDto } from './working-hour-interval.dto.js';

export class ReplaceWorkingHoursDto {
    @ApiProperty({
        type: [WorkingHourIntervalDto],
        example: [
            {
                day_of_week: 1,
                start_time: '09:00:00',
                end_time: '13:00:00',
            },
            {
                day_of_week: 1,
                start_time: '14:00:00',
                end_time: '18:00:00',
            },
        ],
        description: 'Полный набор рабочих интервалов мастера',
    })
    @IsDefined()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => WorkingHourIntervalDto)
    intervals!: WorkingHourIntervalDto[];
}