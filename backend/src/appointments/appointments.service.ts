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
import { ListAppointmentsQueryDto } from './dto/list-appointments-query.dto.js';
import { SetAppointmentStatusDto } from './dto/set-appointment-status.dto.js';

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

      // The client row locked above serializes bookings across different masters.
      const overlap = {
        status: {
          [Op.in]: [AppointmentStatus.PLANNED, AppointmentStatus.COMPLETED],
        },
        startTime: { [Op.lt]: endTime },
        endTime: { [Op.gt]: startTime },
      };
      const existing = await this.appointments.findOne({
        attributes: ['startTime', 'endTime'],
        where: { ...overlap, clientId: client.id },
        order: [['startTime', 'ASC']],
        include: [{
          association: 'masterService',
          attributes: ['id'],
          include: [
            { association: 'service', attributes: ['name'] },
            {
              association: 'master',
              attributes: ['id'],
              include: [{ association: 'user', attributes: ['firstName', 'lastName'] }],
            },
          ],
        }],
        transaction,
      });
      if (existing) {
        const { service, master } = existing.masterService;
        const start = this.toSalonIso(existing.startTime);
        const end = this.toSalonIso(existing.endTime);
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          message: 'В это время вы уже записаны на услугу:',
          conflictingAppointment: {
            service: service.name,
            master: `${master.user.firstName} ${master.user.lastName}`,
            start_time: start,
            end_time: end,
          },
        });
      }

      const bookings = await this.appointments.findAll({
        attributes: ['startTime', 'endTime'],
        where: overlap,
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

  async findOne(
    id: number,
    user: AuthenticatedUser,
  ): Promise<AppointmentResponseDto> {
    const row = await this.appointments.findByPk(id, {
      include: [
        {
          model: User,
          as: 'client',
          attributes: ['id', 'firstName', 'lastName'],
          required: true,
        },
        {
          model: MasterService,
          as: 'masterService',
          attributes: ['id'],
          required: true,
          include: [
            {
              model: Master,
              as: 'master',
              attributes: ['id', 'userId'],
              required: true,
              include: [
                {
                  model: User,
                  as: 'user',
                  attributes: ['id', 'firstName', 'lastName'],
                  required: true,
                },
              ],
            },
            {
              model: Service,
              as: 'service',
              attributes: ['id', 'name'],
              required: true,
            },
          ],
        },
      ],
    });
    if (!row) throw new NotFoundException('Запись не найдена');

    const item = row as Appointment & {
      client: User;
      masterService: MasterService & {
        master: Master & { user: User };
        service: Service;
      };
    };
    const permitted =
      user.role === Role.ADMIN ||
      (user.role === Role.CLIENT && item.clientId === user.id) ||
      (user.role === Role.MASTER &&
        item.masterService.master.userId === user.id);
    if (!permitted) throw new NotFoundException('Запись не найдена');

    return {
      id: item.id,
      client_id: item.clientId,
      master_service_id: item.masterServiceId,
      start_time: this.toSalonIso(item.startTime),
      end_time: this.toSalonIso(item.endTime),
      price: item.price,
      status: item.status,
      client: {
        id: item.client.id,
        first_name: item.client.firstName,
        last_name: item.client.lastName,
      },
      master: {
        id: item.masterService.master.id,
        first_name: item.masterService.master.user.firstName,
        last_name: item.masterService.master.user.lastName,
      },
      service: {
        id: item.masterService.service.id,
        name: item.masterService.service.name,
      },
    };
  }

  async updateStatus(
    id: number,
    dto: SetAppointmentStatusDto,
    authenticatedUser: AuthenticatedUser,
  ): Promise<AppointmentResponseDto> {
    // The master lock is shared with booking creation so cancellation/completion
    // and a new booking cannot make conflicting availability decisions.
    const snapshot = await this.appointments.findByPk(id, {
      include: [
        {
          model: MasterService,
          as: 'masterService',
          attributes: ['masterId'],
          required: true,
        },
      ],
    });
    if (!snapshot) throw new NotFoundException('Запись не найдена');
    const snapshotWithLink = snapshot as Appointment & {
      masterService: MasterService;
    };

    return this.sequelize.transaction(async (transaction) => {
      const master = await this.masters.findByPk(
        snapshotWithLink.masterService.masterId,
        {
          transaction,
          lock: transaction.LOCK.UPDATE,
        },
      );
      if (!master) throw new NotFoundException('Запись не найдена');

      const actor = await this.users.findByPk(authenticatedUser.id, {
        attributes: ['id', 'role'],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!actor) throw new NotFoundException('Запись не найдена');

      const row = await this.appointments.findByPk(id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
        include: [
          {
            model: User,
            as: 'client',
            attributes: ['id', 'firstName', 'lastName'],
            required: true,
          },
          {
            model: MasterService,
            as: 'masterService',
            attributes: ['id', 'masterId'],
            required: true,
            include: [
              {
                model: Master,
                as: 'master',
                attributes: ['id', 'userId'],
                required: true,
                include: [
                  {
                    model: User,
                    as: 'user',
                    attributes: ['id', 'firstName', 'lastName'],
                    required: true,
                  },
                ],
              },
              {
                model: Service,
                as: 'service',
                attributes: ['id', 'name'],
                required: true,
              },
            ],
          },
        ],
      });
      if (!row) throw new NotFoundException('Запись не найдена');

      const item = row as Appointment & {
        client: User;
        masterService: MasterService & {
          master: Master & { user: User };
          service: Service;
        };
      };
      if (item.masterService.master.id !== master.id) {
        throw new NotFoundException('Запись не найдена');
      }
      if (actor.role === Role.MASTER) {
        throw new ForbiddenException('Мастер не может изменять статус записи');
      }
      if (actor.role === Role.CLIENT && item.clientId !== actor.id) {
        throw new NotFoundException('Запись не найдена');
      }
      if (actor.role !== Role.CLIENT && actor.role !== Role.ADMIN) {
        throw new ForbiddenException('Недостаточно прав для изменения статуса');
      }
      if (
        dto.status === AppointmentStatus.COMPLETED &&
        actor.role !== Role.ADMIN
      ) {
        throw new ForbiddenException(
          'Только администратор может завершить запись',
        );
      }

      const now = Date.now();
      if (item.status === dto.status) {
        return this.toAppointmentResponse(item);
      }
      if (item.status !== AppointmentStatus.PLANNED) {
        throw new ConflictException('Из конечного статуса переход невозможен');
      }
      if (dto.status === AppointmentStatus.CANCELLED) {
        if (actor.role === Role.CLIENT && now >= item.startTime.getTime()) {
          throw new ConflictException(
            'Клиент может отменить запись только до начала',
          );
        }
      } else if (now < item.endTime.getTime()) {
        throw new ConflictException(
          'Завершить запись можно не раньше времени окончания',
        );
      }

      await item.update(
        { status: dto.status },
        { fields: ['status'], transaction },
      );
      item.status = dto.status;
      return this.toAppointmentResponse(item);
    });
  }

  private toAppointmentResponse(
    item: Appointment & {
      client: User;
      masterService: MasterService & {
        master: Master & { user: User };
        service: Service;
      };
    },
  ): AppointmentResponseDto {
    return {
      id: item.id,
      client_id: item.clientId,
      master_service_id: item.masterServiceId,
      start_time: this.toSalonIso(item.startTime),
      end_time: this.toSalonIso(item.endTime),
      price: item.price,
      status: item.status,
      client: {
        id: item.client.id,
        first_name: item.client.firstName,
        last_name: item.client.lastName,
      },
      master: {
        id: item.masterService.master.id,
        first_name: item.masterService.master.user.firstName,
        last_name: item.masterService.master.user.lastName,
      },
      service: {
        id: item.masterService.service.id,
        name: item.masterService.service.name,
      },
    };
  }

  async findAll(
    query: ListAppointmentsQueryDto,
    user: AuthenticatedUser,
  ): Promise<AppointmentResponseDto[]> {
    const isAdmin = user.role === Role.ADMIN;
    if (
      !isAdmin &&
      (query.client_id !== undefined || query.master_id !== undefined)
    ) {
      throw new ForbiddenException(
        'Фильтры client_id и master_id доступны только администратору',
      );
    }
    const from = query.from === undefined ? undefined : new Date(query.from);
    const to = query.to === undefined ? undefined : new Date(query.to);
    if (
      (from && !Number.isFinite(from.getTime())) ||
      (to && !Number.isFinite(to.getTime()))
    ) {
      throw new BadRequestException('Неверная граница времени');
    }
    if (from && to && from.getTime() >= to.getTime()) {
      throw new BadRequestException('Параметр from должен быть раньше to');
    }

    const where: Record<string, unknown> = {};
    if (query.status !== undefined) where.status = query.status;
    if (from || to)
      where.startTime = {
        ...(from ? { [Op.gte]: from } : {}),
        ...(to ? { [Op.lt]: to } : {}),
      };
    if (user.role === Role.CLIENT) where.clientId = user.id;
    if (isAdmin && query.client_id !== undefined)
      where.clientId = query.client_id;

    let masterId: number | undefined;
    if (user.role === Role.MASTER) {
      const profile = await this.masters.findOne({
        where: { userId: user.id },
        attributes: ['id'],
      });
      if (!profile) return [];
      masterId = profile.id;
    } else if (isAdmin && query.master_id !== undefined)
      masterId = query.master_id;

    const rows = await this.appointments.findAll({
      where,
      include: [
        {
          model: User,
          as: 'client',
          attributes: ['id', 'firstName', 'lastName'],
          required: true,
        },
        {
          model: MasterService,
          as: 'masterService',
          attributes: ['id'],
          required: true,
          ...(masterId === undefined ? {} : { where: { masterId } }),
          include: [
            {
              model: Master,
              as: 'master',
              attributes: ['id'],
              required: true,
              include: [
                {
                  model: User,
                  as: 'user',
                  attributes: ['id', 'firstName', 'lastName'],
                  required: true,
                },
              ],
            },
            {
              model: Service,
              as: 'service',
              attributes: ['id', 'name'],
              required: true,
            },
          ],
        },
      ],
      order: [
        ['startTime', 'ASC'],
        ['id', 'ASC'],
      ],
      limit: query.limit ?? 20,
      offset: query.offset ?? 0,
    });

    return rows.map((row) => {
      const item = row as Appointment & {
        client: User;
        masterService: MasterService & {
          master: Master & { user: User };
          service: Service;
        };
      };
      return {
        id: item.id,
        client_id: item.clientId,
        master_service_id: item.masterServiceId,
        start_time: this.toSalonIso(item.startTime),
        end_time: this.toSalonIso(item.endTime),
        price: item.price,
        status: item.status,
        client: {
          id: item.client.id,
          first_name: item.client.firstName,
          last_name: item.client.lastName,
        },
        master: {
          id: item.masterService.master.id,
          first_name: item.masterService.master.user.firstName,
          last_name: item.masterService.master.user.lastName,
        },
        service: {
          id: item.masterService.service.id,
          name: item.masterService.service.name,
        },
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
