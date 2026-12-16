import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query__REQ_IMPORT__ } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../../common/auth-decorators.js';
import { parsePagination } from '../../common/request-parsers.js';
import { __MODEL__Service } from '../__NAME__/__NAME__.service.js';
import { read__MODEL__ } from '../__NAME__/__NAME__.types.js';__SCOPE_IMPORTS__

@ApiTags('__NAME__')
__CLASS_PERMISSION__
@Controller('api/__NAME__')
export class __MODEL__Controller {
  constructor(
    @Inject(__MODEL__Service) private readonly records: __MODEL__Service,__SCOPE_INJECTION__
  ) {}
__SCOPE_RESOLUTION__
  __READ__
  @Get()
  async list(__REQUEST__@Query('page') page?: string, @Query('pageSize') size?: string__FILTER_QUERY__) {
    const pagination = parsePagination({ page, pageSize: size }, { maxPage: 100000 });
    return { data: await this.records.list(pagination.page, pagination.pageSize__SCOPE_ARG____FILTER_ARG__) };
  }

  __READ__
  @Get(':id')
  async get(__REQUEST__@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.records.get(id__SCOPE_ARG__) };
  }

  __CREATE__
  @Post()
  async create(__REQUEST__@Body() body: unknown) {
    return { data: await this.records.create(__CREATE_INPUT__) };
  }

  __UPDATE__
  @Patch(':id')
  async update(__REQUEST__@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {__UPDATE_SCOPE_CHECK__
    return { data: await this.records.update(id, read__MODEL__(body)__UPDATE_SCOPE_ARG__) };
  }

  __DELETE__
  @Delete(':id')
  async remove(__REQUEST__@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.records.remove(id__SCOPE_ARG__) };
  }
}
