import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';

import { Appointment } from './models/appointment.model.js';
import { AppointmentStatus } from '../common/enums/appointment-status.enum.js';
import { Role } from '../common/enums/role.enum.js';
import { Status } from '../common/enums/status.enum.js';
import { Master } from '../masters/models/master.model.js';
import { MasterService } from '../masters/models/master-service.model.js';
import { Service } from '../services/models/service.model.js';
import { User } from '../users/models/user.model.js';
import { MasterWorkingHours } from '../schedules/models/master-working-hours.model.js';
import { AvailabilityQueryDto } from './dto/availability-query.dto.js';
import { AvailabilityResponseDto } from './dto/availability-response.dto.js';

const SALON_OFFSET_MINUTES = 8 * 60;
const SLOT_STEP_MINUTES = 15;
const MINUTE_MS = 60_000;

@Injectable()
export class AvailabilityService {
  constructor(
    @InjectModel(MasterService)
    private readonly masterServices: typeof MasterService,
    @InjectModel(Master) private readonly masters: typeof Master,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(Service) private readonly services: typeof Service,
    @InjectModel(MasterWorkingHours)
    private readonly workingHours: typeof MasterWorkingHours,
    @InjectModel(Appointment) private readonly appointments: typeof Appointment,
  ) {}

  async findSlots(
    query: AvailabilityQueryDto,
  ): Promise<AvailabilityResponseDto> {
    const { master_service_id: masterServiceId, date } = query;
    const day = this.parseSalonDate(date);
    const today = this.formatSalonDate(new Date());
    if (date < today)
      throw new BadRequestException('Дата не может быть в прошлом');

    const link = await this.masterServices.findByPk(masterServiceId);
    if (!link)
      throw new NotFoundException(
        'Связка мастера и услуги недоступна для бронирования',
      );

    const [master, service] = await Promise.all([
      this.masters.findByPk(link.masterId),
      this.services.findByPk(link.serviceId),
    ]);
    if (!master || !service)
      throw new NotFoundException(
        'Связка мастера и услуги недоступна для бронирования',
      );
    const owner = await this.users.findByPk(master.userId, {
      attributes: ['id', 'role'],
    });
    if (
      link.status !== Status.ACTIVE ||
      master.status !== Status.ACTIVE ||
      service.status !== Status.ACTIVE ||
      owner?.role !== Role.MASTER
    ) {
      throw new NotFoundException(
        'Связка мастера и услуги недоступна для бронирования',
      );
    }

    const intervals = await this.workingHours.findAll({
      where: { masterId: master.id, dayOfWeek: this.dayOfWeek(day) },
      order: [['startTime', 'ASC']],
    });
    const { start: dayStart, end: dayEnd } = this.dayBounds(day);
    const bookings = await this.appointments.findAll({
      attributes: ['startTime', 'endTime'],
      where: {
        status: {
          [Op.in]: [AppointmentStatus.PLANNED, AppointmentStatus.COMPLETED],
        },
        startTime: { [Op.lt]: dayEnd },
        endTime: { [Op.gt]: dayStart },
      },
      include: [
        {
          model: MasterService,
          attributes: [],
          where: { masterId: master.id },
          required: true,
        },
      ],
    });

    const busy = bookings.map((booking) => ({
      start: new Date(booking.startTime).getTime(),
      end: new Date(booking.endTime).getTime(),
    }));
    const now = Date.now();
    const duration = service.durationMinutes * MINUTE_MS;
    const slots: AvailabilityResponseDto['slots'] = [];

    for (const interval of intervals) {
      const startMinute = this.timeToMinutes(interval.startTime);
      const endMinute = this.timeToMinutes(interval.endTime);
      for (
        let minute = startMinute;
        minute + service.durationMinutes <= endMinute;
        minute += SLOT_STEP_MINUTES
      ) {
        const start = dayStart.getTime() + minute * MINUTE_MS;
        const end = start + duration;
        if (
          start <= now ||
          busy.some((booking) => start < booking.end && end > booking.start)
        )
          continue;
        slots.push({
          start_time: this.toSalonIso(start),
          end_time: this.toSalonIso(end),
        });
      }
    }

    return { master_service_id: masterServiceId, date, slots };
  }

  private parseSalonDate(value: string): {
    year: number;
    month: number;
    day: number;
  } {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match)
      throw new BadRequestException('date должна иметь формат YYYY-MM-DD');
    const [, yearText, monthText, dayText] = match;
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      throw new BadRequestException('Некорректная календарная дата');
    }
    return { year, month, day };
  }

  private dayBounds(day: { year: number; month: number; day: number }): {
    start: Date;
    end: Date;
  } {
    const startMs =
      Date.UTC(day.year, day.month - 1, day.day) -
      SALON_OFFSET_MINUTES * MINUTE_MS;
    return {
      start: new Date(startMs),
      end: new Date(startMs + 24 * 60 * MINUTE_MS),
    };
  }

  private dayOfWeek(day: { year: number; month: number; day: number }): number {
    const weekday = new Date(
      Date.UTC(day.year, day.month - 1, day.day),
    ).getUTCDay();
    return weekday === 0 ? 7 : weekday;
  }

  private timeToMinutes(value: string): number {
    const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
    if (!match)
      throw new BadRequestException('Некорректное время рабочего интервала');
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59)
      throw new BadRequestException('Некорректное время рабочего интервала');
    return hour * 60 + minute;
  }

  private formatSalonDate(date: Date): string {
    return new Date(date.getTime() + SALON_OFFSET_MINUTES * MINUTE_MS)
      .toISOString()
      .slice(0, 10);
  }

  private toSalonIso(timestamp: number): string {
    return `${new Date(timestamp + SALON_OFFSET_MINUTES * MINUTE_MS).toISOString().slice(0, 19)}+08:00`;
  }
}
