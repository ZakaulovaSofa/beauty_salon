import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { fileTypeFromBuffer } from 'file-type';
import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { Sequelize } from 'sequelize-typescript';

import { Master } from '../masters/models/master.model.js';
import { PhotoResponseDto } from './dto/photo-response.dto.js';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 25_000_000;
const ALLOWED_IMAGES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const MEDIA_ROOT = resolve(process.cwd(), 'media');
const MASTER_PHOTO_ROOT = join(MEDIA_ROOT, 'masters');
const MANAGED_PHOTO_PATH =
  /^\/media\/masters\/(\d+)\/([a-f0-9]{32}\.(?:jpg|png|webp))$/;

@Injectable()
export class PhotosService {
  private readonly logger = new Logger(PhotosService.name);

  constructor(
    @InjectConnection() private readonly sequelize: Sequelize,
    @InjectModel(Master) private readonly masters: typeof Master,
  ) {}

  async replacePhoto(
    masterId: number,
    buffer: Buffer,
  ): Promise<PhotoResponseDto> {
    const extension = await this.validateImage(buffer);
    const saved = await this.saveNewPhoto(masterId, extension, buffer);
    let previousPhotoUrl: string | null = null;

    try {
      await this.sequelize.transaction(async (transaction) => {
        const master = await this.masters.findByPk(masterId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!master) throw new NotFoundException('Профиль мастера не найден');

        previousPhotoUrl = master.photoUrl;
        const photoUrl = this.publicPhotoUrl(saved.publicPath);
        if (photoUrl.length > 2048) {
          throw new InternalServerErrorException(
            'URL фотографии превышает допустимую длину',
          );
        }
        await master.update(
          { photoUrl },
          { fields: ['photoUrl'], transaction },
        );
      });
    } catch (error) {
      await this.removeIfUnreferenced(saved.publicPath, masterId);
      if (error instanceof HttpException) throw error;
      this.logger.error('Не удалось обновить ссылку на фото мастера', error);
      throw new InternalServerErrorException(
        'Не удалось сохранить фотографию мастера',
      );
    }

    if (previousPhotoUrl)
      await this.removeIfUnreferenced(previousPhotoUrl, masterId);
    return {
      master_id: masterId,
      photo_url: this.publicPhotoUrl(saved.publicPath),
    };
  }

  async deletePhoto(masterId: number): Promise<void> {
    let previousPhotoUrl: string | null = null;
    try {
      await this.sequelize.transaction(async (transaction) => {
        const master = await this.masters.findByPk(masterId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!master) throw new NotFoundException('Профиль мастера не найден');

        previousPhotoUrl = master.photoUrl;
        if (previousPhotoUrl) {
          await master.update(
            { photoUrl: null },
            { fields: ['photoUrl'], transaction },
          );
        }
      });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error('Не удалось удалить ссылку на фото мастера', error);
      throw new InternalServerErrorException(
        'Не удалось обновить профиль мастера',
      );
    }

    if (previousPhotoUrl)
      await this.removeIfUnreferenced(previousPhotoUrl, masterId);
  }

  private async validateImage(buffer: Buffer): Promise<string> {
    if (!buffer.length)
      throw new UnsupportedMediaTypeException(
        'Файл не является поддерживаемым изображением',
      );
    if (buffer.length > MAX_IMAGE_BYTES)
      throw new PayloadTooLargeException('Размер фотографии превышает 5 МиБ');

    const detected = await fileTypeFromBuffer(buffer);
    const extension = detected ? ALLOWED_IMAGES.get(detected.mime) : undefined;
    if (!extension)
      throw new UnsupportedMediaTypeException(
        'Поддерживаются только JPEG, PNG и WebP',
      );

    try {
      await sharp(buffer, {
        failOn: 'error',
        limitInputPixels: MAX_IMAGE_PIXELS,
      }).stats();
    } catch {
      throw new UnsupportedMediaTypeException(
        'Файл повреждён или не декодируется как изображение',
      );
    }
    return extension;
  }

  private async saveNewPhoto(
    masterId: number,
    extension: string,
    buffer: Buffer,
  ): Promise<{ publicPath: string }> {
    const directory = join(MASTER_PHOTO_ROOT, String(masterId));
    try {
      await mkdir(directory, { recursive: true });
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const fileName = `${randomBytes(16).toString('hex')}.${extension}`;
        const publicPath = `/media/masters/${masterId}/${fileName}`;
        try {
          await writeFile(join(directory, fileName), buffer, {
            flag: 'wx',
            mode: 0o644,
          });
          return { publicPath };
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
            await unlink(join(directory, fileName)).catch(() => undefined);
            throw error;
          }
        }
      }
      throw new Error('Could not allocate a unique photo name');
    } catch (error) {
      this.logger.error('Не удалось сохранить файл фотографии', error);
      throw new InternalServerErrorException(
        'Не удалось сохранить файл фотографии',
      );
    }
  }

  private publicPhotoUrl(publicPath: string): string {
    const baseUrl = process.env.PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
    if (!baseUrl) return publicPath;
    try {
      const parsed = new URL(baseUrl);
      if (
        parsed.protocol !== 'https:' ||
        parsed.pathname !== '/' ||
        parsed.search ||
        parsed.hash
      ) {
        throw new Error('PUBLIC_BASE_URL must be an HTTPS origin');
      }
      return `${baseUrl}${publicPath}`;
    } catch {
      throw new InternalServerErrorException(
        'PUBLIC_BASE_URL должен быть HTTPS-адресом сайта',
      );
    }
  }

  private async removeIfUnreferenced(
    photoUrl: string,
    masterId: number,
  ): Promise<void> {
    let pathname: string;
    try {
      pathname = new URL(photoUrl, 'http://local').pathname;
    } catch {
      return;
    }
    const match = MANAGED_PHOTO_PATH.exec(pathname);
    if (!match || Number(match[1]) !== masterId) return;
    const absolutePath = join(MASTER_PHOTO_ROOT, String(masterId), match[2]);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const referenced = await this.masters.findOne({
          where: { photoUrl },
          attributes: ['id'],
        });
        if (referenced) return;
        await unlink(absolutePath).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
        return;
      } catch (error) {
        if (attempt < 2)
          await new Promise((resolveDelay) =>
            setTimeout(resolveDelay, 100 * (attempt + 1)),
          );
        else
          this.logger.error(
            `Не удалось очистить старый файл ${pathname}`,
            error,
          );
      }
    }
  }
}
