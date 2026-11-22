import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { AppointmentStatus } from '../common/enums/appointment-status.enum.js';
import { Role } from '../common/enums/role.enum.js';
import { Status } from '../common/enums/status.enum.js';
import { Master } from '../masters/models/master.model.js';
import { MasterService } from '../masters/models/master-service.model.js';
import { MasterWorkingHours } from '../schedules/models/master-working-hours.model.js';
import { Service } from '../services/models/service.model.js';
import { User } from '../users/models/user.model.js';
import { Appointment } from './models/appointment.model.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { AppointmentResponseDto } from './dto/appointment-response.dto.js';

const SALON_OFFSET_MINUTES = 8 * 60;
const MINUTE_MS = 60_000;
const SLOT_STEP_MINUTES = 15;

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectConnection() private readonly sequelize: Sequelize,
    @InjectModel(Appointment) private readonly appointments: typeof Appointment,
    @InjectModel(Master) private readonly masters: typeof Master,
    @InjectModel(MasterService)
    private readonly masterServices: typeof MasterService,
    @InjectModel(Service) private readonly services: typeof Service,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(MasterWorkingHours)
    private readonly workingHours: typeof MasterWorkingHours,
  ) {}

  async create(
    dto: CreateAppointmentDto,
    authenticatedUser: AuthenticatedUser,
  ): Promise<AppointmentResponseDto> {
    const startTime = new Date(dto.start_time);
    if (!Number.isFinite(startTime.getTime()))
      throw new BadRequestException('Некорректный start_time');
    if (startTime.getTime() <= Date.now())
      throw new BadRequestException('Время начала должно быть в будущем');

    // Read the immutable relation once to discover the master row used for serialization.
    const relation = await this.masterServices.findByPk(dto.master_service_id);
    if (!relation)
      throw new NotFoundException('Связка мастера и услуги не найдена');

    return this.sequelize.transaction(async (transaction) => {
      // The master row is the common lock for bookings and schedule replacement,
      // including the case where the master has no appointments yet.
      const master = await this.masters.findByPk(relation.masterId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!master)
        throw new NotFoundException('Связка мастера и услуги не найдена');

      const client = await this.users.findByPk(authenticatedUser.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!client) throw new ForbiddenException('Требуется роль клиента');
      if (client.role !== Role.CLIENT)
        throw new ForbiddenException('Требуется роль клиента');

      const owner = await this.users.findByPk(master.userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const service = await this.services.findByPk(relation.serviceId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const link = await this.masterServices.findByPk(dto.master_service_id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!link)
        throw new NotFoundException('Связка мастера и услуги не найдена');
      if (
        link.masterId !== master.id ||
        link.serviceId !== relation.serviceId ||
        link.status !== Status.ACTIVE ||
        master.status !== Status.ACTIVE ||
        !owner ||
        owner.role !== Role.MASTER ||
        !service ||
        service.status !== Status.ACTIVE
      ) {
        throw new ConflictException(
          'Сочетание мастера и услуги недоступно для бронирования',
        );
      }

      const salonStart = this.toSalonDate(startTime);
      const dayOfWeek = this.dayOfWeek(salonStart);
      const intervals = await this.workingHours.findAll({
        where: { masterId: master.id, dayOfWeek },
        order: [['startTime', 'ASC']],
        transaction,
      });
      const startMinute =
        salonStart.getUTCHours() * 60 + salonStart.getUTCMinutes();
      const startSecond = salonStart.getUTCSeconds();
      const startMillisecond = salonStart.getUTCMilliseconds();
      const duration = service.durationMinutes;
      const endTime = new Date(startTime.getTime() + duration * MINUTE_MS);
      const fitsInterval = intervals.some((interval) => {
        const intervalStart = this.timeToSeconds(interval.startTime);
        const intervalEnd = this.timeToSeconds(interval.endTime);
        const startSeconds = startMinute * 60 + startSecond;
        return (
          startMillisecond === 0 &&
          startSeconds >= intervalStart &&
          startSeconds + duration * 60 <= intervalEnd &&
          (startSeconds - intervalStart) % (SLOT_STEP_MINUTES * 60) === 0
        );
      });
      if (!fitsInterval) {
        throw new ConflictException(
          'Время не входит в рабочий интервал или не соответствует шагу слотов',
        );
      }

      const bookings = await this.appointments.findAll({
        attributes: ['startTime', 'endTime'],
        where: {
          status: {
            [Op.in]: [AppointmentStatus.PLANNED, AppointmentStatus.COMPLETED],
          },
          startTime: { [Op.lt]: endTime },
          endTime: { [Op.gt]: startTime },
        },
        include: [
          {
            model: MasterService,
            attributes: [],
            where: { masterId: master.id },
            required: true,
          },
        ],
        transaction,
      });
      if (bookings.length > 0)
        throw new ConflictException('Выбранный интервал уже занят');

      const appointment = await this.appointments.create(
        {
          clientId: client.id,
          masterServiceId: link.id,
          startTime,
          endTime,
          price: service.price,
          status: AppointmentStatus.PLANNED,
        },
        { transaction },
      );

      return {
        id: appointment.id,
        client_id: client.id,
        master_service_id: link.id,
        start_time: this.toSalonIso(startTime),
        end_time: this.toSalonIso(endTime),
        price: service.price,
        status: AppointmentStatus.PLANNED,
        client: {
          id: client.id,
          first_name: client.firstName,
          last_name: client.lastName,
        },
        master: {
          id: master.id,
          first_name: owner.firstName,
          last_name: owner.lastName,
        },
        service: { id: service.id, name: service.name },
      };
    });
  }

  private toSalonDate(date: Date): Date {
    return new Date(date.getTime() + SALON_OFFSET_MINUTES * MINUTE_MS);
  }

  private dayOfWeek(salonDate: Date): number {
    const day = salonDate.getUTCDay();
    return day === 0 ? 7 : day;
  }

  private timeToSeconds(value: string): number {
    const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
    if (!match)
      throw new ConflictException('Рабочий интервал задан некорректно');
    return (
      Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] ?? 0)
    );
  }

  private toSalonIso(date: Date): string {
    return `${this.toSalonDate(date).toISOString().slice(0, 19)}+08:00`;
  }
}
