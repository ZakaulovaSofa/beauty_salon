import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Op } from 'sequelize';
import { ListMastersQueryDto } from '../masters/dto/list-masters-query.dto.js';
import { ListServicesQueryDto } from '../services/dto/list-services-query.dto.js';
import { Master } from '../masters/models/master.model.js';
import { MasterService } from '../masters/models/master-service.model.js';
import { Service } from '../services/models/service.model.js';
import { User } from '../users/models/user.model.js';
import { MastersService } from '../masters/masters.service.js';
import { ServicesService } from '../services/services.service.js';

describe('Catalog search', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    for (const dto of [ListMastersQueryDto, ListServicesQueryDto]) {
        it(dto.name + ' validates optional search', () => {
            for (const search of [undefined, '', 'Анна', 'а'.repeat(255)]) {
                expect(validateSync(plainToInstance(dto, { search }))).toHaveLength(0);
            }
            for (const search of [['a', 'b'], 'а'.repeat(256)]) {
                expect(validateSync(plainToInstance(dto, { search }))).toHaveLength(1);
            }
        });
    }

    it('matches each term against either name field for guests', async () => {
        const find = vi.spyOn(Master, 'findAll').mockResolvedValue([]);
        await new MastersService(Master, MasterService, User, Service)
            .findAll({ search: ' Петр   Иван ', limit: 6, offset: 6 });
        expect(find).toHaveBeenCalledWith(expect.objectContaining({
            limit: 6, offset: 6, where: { status: 'active' },
            include: [expect.objectContaining({ where: {
                role: 'master',
                [Op.and]: ['Петр', 'Иван'].map(word => ({
                    [Op.or]: [
                        { firstName: { [Op.like]: '%' + word + '%' } },
                        { lastName: { [Op.like]: '%' + word + '%' } },
                    ],
                })),
            } })],
        }));
    });

    it('treats SQL wildcards as literal service name characters', async () => {
        const find = vi.spyOn(Service, 'findAll').mockResolvedValue([]);
        await new ServicesService(Service, Master, MasterService).findAll({ search: ' 50%_ ' });
        expect(find).toHaveBeenCalledWith(expect.objectContaining({
            where: { name: { [Op.like]: '%50\\%\\_%' }, status: 'active' },
        }));
    });
});
