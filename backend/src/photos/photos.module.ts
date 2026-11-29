import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';

import { Master } from '../masters/models/master.model.js';
import { PhotosController } from './photos.controller.js';
import { PhotosService } from './photos.service.js';

@Module({
  imports: [SequelizeModule.forFeature([Master])],
  controllers: [PhotosController],
  providers: [PhotosService],
})
export class PhotosModule {}
