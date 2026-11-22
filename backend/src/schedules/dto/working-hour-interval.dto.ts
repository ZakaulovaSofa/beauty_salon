import { ApiProperty } from '@nestjs/swagger';
import {
    IsDefined,
    IsInt,
    IsString,
    Matches,
    Max,
    Min,
} from 'class-validator';

export class WorkingHourIntervalDto {
    @ApiProperty({
        type: 'integer',
        minimum: 1,
        maximum: 7,
        example: 1,
        description: 'День недели: 1 — понедельник, 7 — воскресенье',
    })
    @IsDefined()
    @IsInt()
    @Min(1)
    @Max(7)
    day_of_week!: number;

    @ApiProperty({
        example: '09:00:00',
        description: 'Время начала интервала в формате HH:mm:ss',
    })
    @IsDefined()
    @IsString()
    @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/)
    start_time!: string;

    @ApiProperty({
        example: '13:00:00',
        description: 'Время окончания интервала в формате HH:mm:ss',
    })
    @IsDefined()
    @IsString()
    @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/)
    end_time!: string;
}