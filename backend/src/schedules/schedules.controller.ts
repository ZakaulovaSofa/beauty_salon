
import {
    BadRequestException,
    Body,
    Controller,
    Get,
    Param,
    Put,
    Query,
    UnauthorizedException,
} from '@nestjs/common';

import {
    ApiBadRequestResponse,
    ApiBearerAuth,
    ApiBody,
    ApiForbiddenResponse,
    ApiNotFoundResponse,
    ApiOkResponse,
    ApiOperation,
    ApiParam,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/access.decorators.js';
import { Role } from '../common/enums/role.enum.js';

import { MasterIdParamDto } from '../masters/dto/master-id-param.dto.js';

import { SchedulesService } from './schedules.service.js';
import { ReplaceWorkingHoursDto } from './dto/replace-working-hours.dto.js';
import { WorkingHourResponseDto } from './dto/working-hour-response.dto.js';
@ApiTags('Мастера')
@ApiBearerAuth()
@Controller('masters')
export class SchedulesController {
    constructor(
        private readonly schedulesService: SchedulesService,
    ) {}

    @Get(':id/working-hours')
    @ApiOperation({
        summary: 'Получить рабочие интервалы мастера',
    })
    @ApiParam({
        name: 'id',
        description: 'Идентификатор профиля мастера',
        schema: {
            type: 'integer',
            minimum: 1,
            example: 4,
        },
    })
    @ApiOkResponse({
        description: 'Рабочие интервалы получены',
        type: [WorkingHourResponseDto],
    })
    @ApiBadRequestResponse({
        description: 'Неверный id или переданы параметры запроса',
    })
    @ApiUnauthorizedResponse({
        description: 'Ошибка аутентификации',
    })
    @ApiForbiddenResponse({
        description: 'Роль не имеет доступа к рабочим часам',
    })
    @ApiNotFoundResponse({
        description: 'Профиль отсутствует или находится вне области доступа мастера',
    })
    async findForMaster(
        @Param() { id }: MasterIdParamDto,
        @Query() query: Record<string, unknown>,
        @CurrentUser() user?: AuthenticatedUser,
    ): Promise<WorkingHourResponseDto[]> {
        if (Object.keys(query).length > 0) {
            throw new BadRequestException(
                'Query parameters are not supported',
            );
        }

        if (!user) {
            throw new UnauthorizedException(
                'Authentication is required',
            );
        }

        return this.schedulesService.findForMaster(id, user);
    }

    @Put(':id/working-hours')
    @Roles(Role.ADMIN)
    @ApiOperation({
        summary: 'Полностью заменить недельное расписание мастера',
    })
    @ApiParam({
        name: 'id',
        description: 'Идентификатор профиля мастера',
        schema: {
            type: 'integer',
            minimum: 1,
            example: 4,
        },
    })
    @ApiBody({
        type: ReplaceWorkingHoursDto,
    })
    @ApiOkResponse({
        description: 'Расписание сохранено',
        type: [WorkingHourResponseDto],
    })
    @ApiBadRequestResponse({
        description: 'Неверный id, поля или пересекающиеся интервалы',
    })
    @ApiUnauthorizedResponse({
        description: 'Ошибка аутентификации',
    })
    @ApiForbiddenResponse({
        description: 'Требуется роль администратора',
    })
    @ApiNotFoundResponse({
        description: 'Мастер не найден',
    })
    replaceForMaster(
        @Param() { id }: MasterIdParamDto,
        @Body() dto: ReplaceWorkingHoursDto,
        @Query() query: Record<string, unknown>,
    ): Promise<WorkingHourResponseDto[]> {
        if (Object.keys(query).length > 0) {
            throw new BadRequestException(
                'Query parameters are not supported',
            );
        }

        return this.schedulesService.replaceForMaster(id, dto);
    }
}
