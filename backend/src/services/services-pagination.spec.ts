import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ListServicesQueryDto } from './dto/list-services-query.dto.js';
import { ServicesService } from './services.service.js';
import { Service } from './models/service.model.js';
import { Master } from '../masters/models/master.model.js';
import { MasterService } from '../masters/models/master-service.model.js';

describe('GET /api/services pagination', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    it.each([
        [{}, 20, 0],
        [{ limit: '1', offset: '0' }, 1, 0],
        [{ limit: '100', offset: '200' }, 100, 200],
    ] as const)('paginates filtered services for %o', async (params, limit, offset) => {
        const query = plainToInstance(ListServicesQueryDto, params);
        expect(validateSync(query)).toHaveLength(0);
        const find = vi.spyOn(Service, 'findAll').mockResolvedValue([]);
        const service = new ServicesService(Service, Master, MasterService);
        expect(await service.findAll(query)).toEqual([]);
        expect(find).toHaveBeenCalledWith(expect.objectContaining({
            limit, offset, order: [['id', 'ASC']], where: { status: 'active' },
        }));
    });

    it.each([
        { limit: '0' }, { limit: '101' }, { limit: '1.5' },
        { offset: '-1' }, { offset: 'abc' }, { offset: '9007199254740992' },
    ])('rejects %o', (params) => {
        expect(validateSync(plainToInstance(ListServicesQueryDto, params))).toHaveLength(1);
    });
});
