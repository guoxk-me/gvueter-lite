import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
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
  async list(page: number, pageSize: number) {
    const [records, total] = await this.repository.findAndCount({
      order: { id: 'ASC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { records, total };
  }
  async get(id: string) {
    const record = await this.repository.findOneBy({ id });
    if (!record)
      throw new AppError({
        status: 404,
        code: ERROR_CODES.RECORD_NOT_FOUND,
        message: '记录不存在',
      });
    return record;
  }
  create(input: __MODEL__Input) {
    return this.repository.save(this.repository.create(input));
  }
  async update(id: string, input: __MODEL__Input) {
    const result = await this.repository.update(id, input);
    if (!result.affected)
      throw new AppError({
        status: 404,
        code: ERROR_CODES.RECORD_NOT_FOUND,
        message: '记录不存在',
      });
    return this.get(id);
  }
  async remove(id: string) {
    const result = await this.repository.delete(id);
    if (!result.affected)
      throw new AppError({
        status: 404,
        code: ERROR_CODES.RECORD_NOT_FOUND,
        message: '记录不存在',
      });
    return { deleted: true };
  }
}
