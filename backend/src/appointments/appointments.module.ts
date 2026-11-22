import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';

import { AppointmentsController } from './appointments.controller.js';
import { AppointmentsService } from './appointments.service.js';
import { AvailabilityService } from './availability.service.js';
import { Appointment } from './models/appointment.model.js';
import { Master } from '../masters/models/master.model.js';
import { MasterService } from '../masters/models/master-service.model.js';
import { Service } from '../services/models/service.model.js';
import { User } from '../users/models/user.model.js';
import { MasterWorkingHours } from '../schedules/models/master-working-hours.model.js';

@Module({
  imports: [
    SequelizeModule.forFeature([
      Appointment,
      Master,
      MasterService,
      Service,
      User,
      MasterWorkingHours,
    ]),
  ],
  controllers: [AppointmentsController],
  providers: [AppointmentsService, AvailabilityService],
})
export class AppointmentsModule {}
