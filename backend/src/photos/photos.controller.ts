import {
  BadRequestException,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnsupportedMediaTypeResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';

import { Roles } from '../auth/decorators/access.decorators.js';
import { Role } from '../common/enums/role.enum.js';
import { MasterIdParamDto } from '../masters/dto/master-id-param.dto.js';
import { PhotoResponseDto } from './dto/photo-response.dto.js';
import { PhotosService } from './photos.service.js';

const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

@ApiTags('Фотографии мастеров')
@Controller('masters')
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Post(':id/photo')
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Загрузить или заменить фото мастера' })
  @ApiParam({
    name: 'id',
    description: 'Идентификатор профиля мастера',
    schema: { type: 'integer', minimum: 1, example: 4 },
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['photo'],
      properties: { photo: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOkResponse({
    description: 'Фото загружено или заменено',
    type: PhotoResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Неверный id, форма или количество файлов',
  })
  @ApiUnauthorizedResponse({ description: 'Ошибка аутентификации' })
  @ApiForbiddenResponse({ description: 'Требуется роль администратора' })
  @ApiNotFoundResponse({ description: 'Профиль мастера не найден' })
  @ApiPayloadTooLargeResponse({ description: 'Размер файла превышает 5 МиБ' })
  @ApiUnsupportedMediaTypeResponse({
    description: 'Неподдерживаемый content-type или формат файла',
  })
  @ApiInternalServerErrorResponse({
    description: 'Ошибка сохранения файла или ссылки на фото',
  })
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: PHOTO_MAX_BYTES, files: 1 },
    }),
  )
  upload(
    @Param() { id }: MasterIdParamDto,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
  ): Promise<PhotoResponseDto> {
    if (Object.keys(query).length > 0)
      throw new BadRequestException('Query-параметры не поддерживаются');
    if (!request.is('multipart/form-data')) {
      throw new UnsupportedMediaTypeException('Требуется multipart/form-data');
    }
    if (!file)
      throw new BadRequestException('Нужно передать один файл в поле photo');
    return this.photos.replacePhoto(id, file.buffer);
  }

  @Delete(':id/photo')
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Удалить фото мастера' })
  @ApiParam({
    name: 'id',
    description: 'Идентификатор профиля мастера',
    schema: { type: 'integer', minimum: 1, example: 4 },
  })
  @ApiNoContentResponse({ description: 'Фото удалено или отсутствовало' })
  @ApiBadRequestResponse({
    description: 'Неверный id или переданы query-параметры',
  })
  @ApiUnauthorizedResponse({ description: 'Ошибка аутентификации' })
  @ApiForbiddenResponse({ description: 'Требуется роль администратора' })
  @ApiNotFoundResponse({ description: 'Профиль мастера не найден' })
  @ApiInternalServerErrorResponse({
    description: 'Ошибка обновления профиля мастера',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @Param() { id }: MasterIdParamDto,
    @Query() query: Record<string, unknown>,
  ): Promise<void> {
    if (Object.keys(query).length > 0)
      throw new BadRequestException('Query-параметры не поддерживаются');
    await this.photos.deletePhoto(id);
  }
}
