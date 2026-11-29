import { ApiProperty } from '@nestjs/swagger';

export class PhotoResponseDto {
  @ApiProperty({ example: 4 })
  master_id!: number;

  @ApiProperty({
    example: '/media/masters/4/34a1a8af29a5489580d2a305154a6f21.webp',
    maxLength: 2048,
  })
  photo_url!: string;
}
