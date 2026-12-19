import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

// В MySQL LIKE символы %, _ и обратная косая черта имеют специальное значение.
export function containsPattern(text: string): string {
    return '%' + text.replace(/[\\%_]/g, '\\$&') + '%';
}

export class CatalogSearchDto {
    @ApiPropertyOptional({
        description: 'Поиск без учёта регистра по имени и фамилии мастера или названию услуги',
        maxLength: 255,
    })
    @IsOptional()
    @IsString()
    @MaxLength(255)
    search?: string;
}
