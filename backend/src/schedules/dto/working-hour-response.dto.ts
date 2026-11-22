import { ApiProperty } from '@nestjs/swagger';

export class WorkingHourResponseDto {
    @ApiProperty({
        type: 'integer',
        example: 31,
    })
    id!: number;

    @ApiProperty({
        type: 'integer',
        example: 4,
    })
    master_id!: number;

    @ApiProperty({
        type: 'integer',
        minimum: 1,
        maximum: 7,
        example: 1,
    })
    day_of_week!: number;

    @ApiProperty({
        example: '09:00:00',
    })
    start_time!: string;

    @ApiProperty({
        example: '13:00:00',
    })
    end_time!: string;
}