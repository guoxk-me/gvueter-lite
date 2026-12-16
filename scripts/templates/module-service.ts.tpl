import { Inject, Injectable } from '@nestjs/common';
import { DataSource__IN_IMPORT__ } from 'typeorm';
import { ERROR_CODES } from '../../common/error-codes.js';
import { AppError } from '../../common/app-error.js';
import { __MODEL__Entity } from './__NAME__.entity.js';
import type { __MODEL__Input } from './__NAME__.types.js';
@Injectable()
export class __MODEL__Service {
  constructor(@Inject(DataSource) private readonly database: DataSource) {}
  private get repository() {
    return this.database.getRepository(__MODEL__Entity);
  }
__SCOPE_WHERE__
  async list(page: number, pageSize: number__SCOPE_PARAM____FILTER_PARAM__) {
    const [records, total] = await this.repository.findAndCount({__LIST_WHERE__
      order: { id: 'ASC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { records, total };
  }
  async get(id: string__SCOPE_PARAM__) {
    const record = await this.repository.findOneBy(__RECORD_WHERE__);
    if (!record)
      throw new AppError({
        status: 404,
        code: ERROR_CODES.RECORD_NOT_FOUND,
        message: '记录不存在',
      });
    return record;
  }
  create(input: __MODEL__Input__OWNER_INPUT__) {
    return this.repository.save(this.repository.create(input));
  }
  async update(id: string, input: __MODEL__Input__SCOPE_PARAM__) {
    const result = await this.repository.update(__RECORD_WHERE__, input);
    if (!result.affected)
      throw new AppError({
        status: 404,
        code: ERROR_CODES.RECORD_NOT_FOUND,
        message: '记录不存在',
      });
    return this.get(id__SCOPE_ARG__);
  }
  async remove(id: string__SCOPE_PARAM__) {
    const result = await this.repository.delete(__RECORD_WHERE__);
    if (!result.affected)
      throw new AppError({
        status: 404,
        code: ERROR_CODES.RECORD_NOT_FOUND,
        message: '记录不存在',
      });
    return { deleted: true };
  }
}
