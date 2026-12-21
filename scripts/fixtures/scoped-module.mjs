// Copied into the generated backend so this exercises its compiled controller, service and migration.
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { schemaPipe } from './dist/common/schema-validation.pipe.js';
import { createSchema, listSchema } from './dist/modules/products/products.schemas.js';
import { ContractsDemoEntity } from './dist/modules/contracts-demo/contracts-demo.entity.js';
import { ContractsDemoService } from './dist/modules/contracts-demo/contracts-demo.service.js';
import { ContractsDemoController } from './dist/modules/contracts-demo/contracts-demo.controller.js';
import { ProductsEntity } from './dist/modules/products/products.entity.js';
import { ProductsService } from './dist/modules/products/products.service.js';
import { ProductsController } from './dist/modules/products/products.controller.js';
import { DataScopeService } from './dist/modules/identity/data-scope.service.js';
import { AccessService } from './dist/modules/access/access.service.js';
import { RoleEntity } from './dist/modules/access/role.entity.js';
import { InitIdentitySchema1764250000000 } from './dist/database/migrations/1764250000000-InitIdentitySchema.js';
import { AddRoleDataScope1764750000000 } from './dist/database/migrations/1764750000000-AddRoleDataScope.js';

const migrationModule = await import('./dist/database/migrations/' + process.argv[2]);
const [Migration] = Object.values(migrationModule);
const database = new DataSource({
  type: 'postgres',
  host: '127.0.0.1',
  port: Number(process.env.TEST_DATABASE_PORT ?? 15432),
  database: 'postgres',
  username: process.env.TEST_DATABASE_USERNAME ?? 'gnester_lite',
  password: process.env.TEST_DATABASE_PASSWORD ?? 'gnester_lite_local',
  entities: [ContractsDemoEntity, ProductsEntity, RoleEntity],
});
await database.initialize();
try {
  const runner = database.createQueryRunner();
  await runner.connect();
  try {
    await runner.startTransaction();
    // A private schema and rollback isolate the generated DDL and all fixture records.
    const schema = 'scaffold_' + randomUUID().replaceAll('-', '');
    await runner.query('CREATE SCHEMA ' + schema);
    await runner.query('SET LOCAL search_path TO ' + schema);
    // AI modified: test an old stored grant against the regenerated CRUD catalog and real role locks.
    await new InitIdentitySchema1764250000000().up(runner);
    await new AddRoleDataScope1764750000000().up(runner);
    const roles = runner.manager.getRepository(RoleEntity);
    const access = new AccessService(roles);
    const legacy = [{ action: 'manage', subject: 'Product' }];
    const role = await roles.save({ code: 'legacy', name: 'Legacy', permissions: legacy });
    const grants = ['read', 'create', 'update', 'delete'].map((action) => ({
      action,
      subject: 'Product',
    }));
    const loaded = await access.findById(role.id);
    assert.deepEqual(loaded.permissions, grants);
    for (const { action } of grants) assert.ok(access.hasPermission(loaded, action, 'Product'));
    assert.equal(access.hasPermission(loaded, 'manage', 'Product'), false);
    assert.deepEqual((await roles.findOneByOrFail({ id: role.id })).permissions, legacy);
    const saveRole = (permissions) =>
      access.updateRole(role.id, { name: role.name, permissions }, runner.manager);
    assert.throws(() => access.validateCustomPermissions(legacy), { code: 'INVALID_PERMISSION' });
    assert.deepEqual((await saveRole(legacy)).permissions, grants);
    assert.deepEqual((await roles.findOneByOrFail({ id: role.id })).permissions, grants);
    const reader = await saveRole([grants[0]]);
    assert.equal(access.hasPermission(reader, 'delete', 'Product'), false);
    await assert.rejects(saveRole(legacy), { code: 'INVALID_PERMISSION' });
    assert.deepEqual((await saveRole([])).permissions, []);
    const migration = new Migration();
    await migration.up(runner);
    const department = randomUUID();
    const ana = {
      user: { id: randomUUID(), departmentId: department },
      role: { dataScope: 'dept' },
    };
    const bao = { user: { id: randomUUID(), departmentId: null }, role: { dataScope: 'self' } };
    const member = {
      user: { id: randomUUID(), departmentId: department },
      role: { dataScope: 'self' },
    };
    const scopes = new DataScopeService(
      {},
      {
        listDepartmentMemberIds: async (ids) =>
          ids.includes(department) ? [ana.user.id, member.user.id] : [],
      },
    );
    const service = new ContractsDemoService(runner.manager.getRepository(ContractsDemoEntity));
    const controller = new ContractsDemoController(service, scopes);
    const create = (principal) =>
      controller.create(
        { principal },
        {
          title: 'original',
          createdByUserId: randomUUID(),
          departmentId: randomUUID(),
        },
      );
    const { data: mine } = await create(ana);
    const { data: other } = await create(bao);
    const { data: shared } = await create(member);
    assert.equal(mine.createdByUserId, ana.user.id);
    assert.equal(mine.departmentId, department);
    assert.equal(other.departmentId, null);
    const req = { principal: ana };
    const list = (principal) => controller.list({ principal }, { page: 1, pageSize: 10 });
    assert.deepEqual(
      new Set((await list(ana)).data.records.map((row) => row.id)),
      new Set([mine.id, shared.id]),
    );
    assert.equal((await list(bao)).data.total, 1);
    assert.equal((await list({ ...ana, isSuperAdmin: true })).data.total, 3);
    assert.deepEqual(await service.list({ page: 1, pageSize: 10 }, []), { records: [], total: 0 });
    const missing = (err) => err.code === 'RECORD_NOT_FOUND' && err.getStatus() === 404;
    for (const id of [other.id, randomUUID()]) {
      await assert.rejects(controller.get(req, id), missing);
      await assert.rejects(controller.update(req, id, { title: 'changed' }), missing);
      await assert.rejects(controller.update(req, id, {}), missing);
      await assert.rejects(controller.remove(req, id), missing);
    }
    assert.equal((await controller.get({ principal: bao }, other.id)).data.title, 'original');
    const { data: updated } = await controller.update(req, shared.id, {
      title: 'edited',
      createdByUserId: bao.user.id,
    });
    assert.equal(updated.title, 'edited');
    assert.equal(updated.createdByUserId, member.user.id);
    assert.deepEqual((await controller.remove(req, shared.id)).data, { deleted: true });
    // AI modified: filters must narrow the existing visibility predicate and escape SQL wildcards.
    const productModule = await import('./dist/database/migrations/' + process.argv[3]);
    const [ProductMigration] = Object.values(productModule);
    const catalog = new ProductMigration();
    await catalog.up(runner);
    const products = new ProductsController(
      new ProductsService(runner.manager.getRepository(ProductsEntity)),
      scopes,
    );
    const book = {
      title: 'Book 10%',
      category: 'book',
      publishedOn: '2026-02-28',
      cover: '/cover.png',
    };
    // AI modified: when invoking a controller directly, run the same bound Nest pipes.
    const publish = async (request, body) =>
      products.create(request, await schemaPipe(createSchema).transform(body, { type: 'body' }));
    const { data: original } = await publish(req, book);
    await assert.rejects(products.update(req, original.id, {}), { code: 'VALIDATION_FAILED' });
    await assert.rejects(products.update(req, original.id, { createdByUserId: bao.user.id }), {
      code: 'VALIDATION_FAILED',
    });
    const { data: changed } = await products.update(req, original.id, { category: 'music' });
    assert.equal(changed.category, 'music');
    assert.equal(changed.title, book.title);
    const { data: renamed } = await products.update(req, original.id, { title: book.title });
    assert.equal(renamed.category, 'music');
    assert.equal(renamed.publishedOn, book.publishedOn);
    assert.equal(renamed.cover, book.cover);
    await products.update(req, original.id, { category: 'book' });
    await publish({ principal: bao }, book);
    await publish({ principal: member }, { ...book, title: 'Book 100', category: 'music' });
    const count = async (title, category, publishedOn) => {
      const query = await schemaPipe(listSchema).transform(
        { page: '1', pageSize: '10', title, category, publishedOn },
        { type: 'query' },
      );
      return (await products.list(req, query)).data.total;
    };
    assert.equal(await count('book'), 2);
    assert.equal(await count('10%'), 1);
    assert.equal(await count('10_'), 0);
    assert.equal(await count('BOOK', 'book', '2026-02-28'), 1);
    assert.equal(await count('BOOK', 'missing'), 0);
    assert.equal(await count('', 'music', '2026-03-01'), 0);
    await assert.rejects(publish(req, { ...book, publishedOn: '2026-02-29' }), /字段无效/);
    await assert.rejects(publish(req, { ...book, cover: 'javascript:void(0)' }), /字段无效/);
    // AI modified: the controller must reject the entire write with all field errors.
    await assert.rejects(
      publish(req, { ...book, title: ' ', category: 'bad', publishedOn: 'invalid' }),
      {
        code: 'VALIDATION_FAILED',
        status: 400,
        fieldErrors: { title: '值无效', category: '值无效', publishedOn: '值无效' },
      },
    );
    assert.equal(await count('book'), 2);
    await catalog.down(runner);
    await migration.down(runner);
    assert.equal(
      (await runner.query("SELECT to_regclass('contracts_demo') AS table"))[0].table,
      null,
    );
  } finally {
    try {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
    } finally {
      await runner.release();
    }
  }
} finally {
  await database.destroy();
}
