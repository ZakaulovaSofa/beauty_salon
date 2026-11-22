
import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';

import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { Master } from '../masters/models/master.model.js';

import { MasterWorkingHours } from './models/master-working-hours.model.js';
import type { WorkingHourIntervalDto } from './dto/working-hour-interval.dto.js';
import type { ReplaceWorkingHoursDto } from './dto/replace-working-hours.dto.js';
import type { WorkingHourResponseDto } from './dto/working-hour-response.dto.js';

@Injectable()
export class SchedulesService {
    constructor(
        @InjectConnection()
        private readonly sequelize: Sequelize,

        @InjectModel(Master)
        private readonly masters: typeof Master,

        @InjectModel(MasterWorkingHours)
        private readonly workingHours: typeof MasterWorkingHours,
    ) {}

    // Получение рабочих интервалов мастера.
    async findForMaster(
        masterId: number,
        user: AuthenticatedUser,
    ): Promise<WorkingHourResponseDto[]> {
        const master = await this.masters.findByPk(masterId, {
            attributes: ['id', 'userId'],
        });

        if (!master) {
            throw new NotFoundException('Master not found');
        }

        if (
            user.role !== Role.ADMIN &&
            user.role !== Role.MASTER
        ) {
            throw new ForbiddenException(
                'Access to working hours is forbidden',
            );
        }

        // Мастер может просматривать только собственный профиль.
        // Статус профиля не проверяем: неактивный профиль тоже доступен владельцу.
        if (
            user.role === Role.MASTER &&
            master.userId !== user.id
        ) {
            throw new NotFoundException('Master not found');
        }

        const intervals = await this.workingHours.findAll({
            where: { masterId },
            order: [
                ['dayOfWeek', 'ASC'],
                ['startTime', 'ASC'],
            ],
        });

        return intervals.map((interval) =>
            this.toResponse(interval),
        );
    }

    // Полная замена недельного расписания мастера.
    async replaceForMaster(
        masterId: number,
        dto: ReplaceWorkingHoursDto,
    ): Promise<WorkingHourResponseDto[]> {
        this.validateIntervals(dto.intervals);

        return this.sequelize.transaction(async (transaction) => {
            // Блокируем строку мастера, даже если у него ещё нет интервалов.
            // Параллельная замена расписания этого же мастера будет ждать.
            const master = await this.masters.findByPk(masterId, {
                attributes: ['id'],
                transaction,
                lock: transaction.LOCK.UPDATE,
            });

            if (!master) {
                throw new NotFoundException('Master not found');
            }

            // Удаляем прежнее расписание внутри транзакции.
            await this.workingHours.destroy({
                where: { masterId },
                transaction,
            });

            // Пустой массив означает полную очистку расписания.
            if (dto.intervals.length > 0) {
                await this.workingHours.bulkCreate(
                    dto.intervals.map((interval) => ({
                        masterId,
                        dayOfWeek: interval.day_of_week,
                        startTime: interval.start_time,
                        endTime: interval.end_time,
                    })),
                    { transaction },
                );
            }

            // Получаем итоговые строки в установленном порядке.
            const savedIntervals = await this.workingHours.findAll({
                where: { masterId },
                order: [
                    ['dayOfWeek', 'ASC'],
                    ['startTime', 'ASC'],
                ],
                transaction,
            });

            return savedIntervals.map((interval) =>
                this.toResponse(interval),
            );
        });
    }

    // Проверка корректности интервалов и отсутствия пересечений.
    private validateIntervals(
        intervals: WorkingHourIntervalDto[],
    ): void {
        if (!Array.isArray(intervals)) {
            throw new BadRequestException(
                'Intervals must be an array',
            );
        }

        const timePattern =
            /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;

        for (const interval of intervals) {
            if (
                !Number.isInteger(interval.day_of_week) ||
                interval.day_of_week < 1 ||
                interval.day_of_week > 7
            ) {
                throw new BadRequestException(
                    'Day of week must be an integer from 1 to 7',
                );
            }

            if (
                !timePattern.test(interval.start_time) ||
                !timePattern.test(interval.end_time)
            ) {
                throw new BadRequestException(
                    'Time must have HH:mm:ss format',
                );
            }

            if (interval.end_time <= interval.start_time) {
                throw new BadRequestException(
                    'End time must be later than start time',
                );
            }
        }

        const sortedIntervals = [...intervals].sort(
            (a, b) => {
                if (a.day_of_week !== b.day_of_week) {
                    return a.day_of_week - b.day_of_week;
                }

                if (a.start_time < b.start_time) {
                    return -1;
                }

                if (a.start_time > b.start_time) {
                    return 1;
                }

                return 0;
            },
        );

        for (let i = 1; i < sortedIntervals.length; i++) {
            const previous = sortedIntervals[i - 1];
            const current = sortedIntervals[i];

            if (
                previous.day_of_week === current.day_of_week &&
                current.start_time < previous.end_time
            ) {
                throw new BadRequestException(
                    'Working intervals must not overlap',
                );
            }
        }
    }

    // Преобразование модели базы данных в формат API.
    private toResponse(
        interval: MasterWorkingHours,
    ): WorkingHourResponseDto {
        return {
            id: interval.id,
            master_id: interval.masterId,
            day_of_week: interval.dayOfWeek,
            start_time: interval.startTime,
            end_time: interval.endTime,
        };
    }
}
