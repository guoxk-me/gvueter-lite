import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { ProjectChanges, applyChanges } from './project-changes.mjs';

const options = Object.fromEntries(
  ['name', 'label', 'group', 'subject', 'fields', 'backend-dir'].map((key) => [
    key,
    { type: 'string' },
  ]),
);
for (const key of ['dry-run', 'force', 'with-backend', 'with-data-scope', 'apply-backend-wiring'])
  options[key] = { type: 'boolean' };
const { values } = parseArgs({
  options,
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
});
const withDataScope = values['with-data-scope'] === true;
if (withDataScope && !values['with-backend'])
  throw Error('--with-data-scope requires --with-backend');
const project = new ProjectChanges(process.cwd());
const templates = resolve(dirname(fileURLToPath(import.meta.url)), 'templates');
const prompts = {
  name: 'Module name (projects)',
  label: 'Page title',
  subject: 'Permission subject (Project)',
  fields: 'Fields (code:string:required,name:string:required)',
};
if (stdin.isTTY && Object.keys(prompts).some((key) => !values[key])) {
  const input = createInterface({ input: stdin, output: stdout });
  try {
    for (const [key, prompt] of Object.entries(prompts))
      if (!values[key]) values[key] = await input.question(prompt + ': ');
  } finally {
    input.close();
  }
}
const { name, label, subject, fields: definition } = values;
const group = values.group ?? 'system';
if (
  !/^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/.test(name ?? '') ||
  name.length > 45 ||
  !/^[A-Z][A-Za-z0-9]{0,45}$/.test(subject ?? '') ||
  !/^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/.test(group) ||
  group.length > 45 ||
  ['constructor', 'prototype'].includes(group) ||
  !label?.trim() ||
  label.length > 80 ||
  !definition
)
  throw Error(
    'Supply --name --label --subject and --fields. Group must be a kebab-case directory name.',
  );
const seen = new Set(['id', 'constructor', 'prototype', 'toString', '__proto__']);
// AI modified: ownership is assigned by the session and cannot be declared as an editable field.
if (withDataScope) {
  seen.add('createdByUserId');
  seen.add('departmentId');
}
const fields = definition.split(',').map((part) => {
  const match =
    /^([a-z][a-zA-Z0-9]*):(string|number|boolean|enum\(([a-zA-Z0-9_-]+(?:\|[a-zA-Z0-9_-]+)*)\))(:required)?$/.exec(
      part.trim(),
    );
  if (!match || seen.has(match[1])) throw Error('Invalid or duplicate field: ' + part);
  seen.add(match[1]);
  return {
    key: match[1],
    type: match[3] ? 'enum' : match[2],
    choices: match[3]?.split('|'),
    required: !!match[4],
  };
});
if (!fields.length || fields.length > 64) throw Error('Choose between one and 64 fields.');
const model = name
  .split('-')
  .map((part) => part[0].toUpperCase() + part.slice(1))
  .join('');
const json = JSON.stringify;
const create = (owner, path, source) =>
  owner.write(path, source.trim() + '\n', { create: true, force: values.force });
const render = (file, replacements) =>
  Object.entries({ NAME: name, MODEL: model, ...replacements }).reduce(
    (source, [key, value]) => source.replaceAll('__' + key + '__', () => value),
    readFileSync(resolve(templates, file), 'utf8'),
  );
const rule = (f) =>
  f.type === 'enum'
    ? 'z.enum(' + json(f.choices) + ')'
    : f.type === 'string'
      ? 'z.string().trim()' + (f.required ? '.min(1)' : '') + '.max(255)'
      : f.type === 'boolean'
        ? 'z.boolean()'
        : 'z.number().finite()';
const fieldType = (f) => (f.choices ? f.choices.map((v) => json(v)).join(' | ') : f.type);
const initial = (f) =>
  f.type === 'enum'
    ? json(f.choices[0])
    : f.type === 'number'
      ? '0'
      : f.type === 'boolean'
        ? 'false'
        : "''";
const api = 'src/api/' + name;
const page = 'src/pages/' + group + '/' + name + '/' + model + 'Page.vue';
if (
  !values.force &&
  ['src/router/page-meta.ts', 'src/router/routes.ts'].some((file) =>
    project.read(file).includes("name: '" + name + "'"),
  )
)
  throw Error('Route already exists: ' + name);
create(
  project,
  api + '/contracts.ts',
  `import { z } from 'zod';
export const inputSchema = z.object({
${fields.map((f) => '  ' + f.key + ': ' + rule(f) + ',').join('\n')}
});
export type RecordInput = z.infer<typeof inputSchema>;
export const recordSchema=inputSchema.extend({id:z.string()${withDataScope ? ',createdByUserId:z.uuid(),departmentId:z.uuid().nullable()' : ''}});
export type ModuleRecord=z.infer<typeof recordSchema>;
export const listSchema=z.object({records:z.array(recordSchema),total:z.number().int().nonnegative()});`,
);
create(
  project,
  api + '/index.ts',
  `import {deleteResultSchema} from '../shared/results';
import {apiClient} from '../client';
import {listSchema,recordSchema,type RecordInput} from './contracts';
const endpoint='/${name}';
export * from './contracts';
export const ${model[0].toLowerCase() + model.slice(1)}QueryKeys = { list:(context:string)=>[context,'${name}'] as const };
export const listRecords=(page:number,pageSize:number,signal?:AbortSignal)=>apiClient.get(endpoint,{params:{page,pageSize},signal,schema:listSchema});
export const getRecord=(id:string)=>apiClient.get(endpoint+'/'+encodeURIComponent(id),{schema:recordSchema});
export const createRecord=(input:RecordInput)=>apiClient.post(endpoint,input,{schema:recordSchema});
export const updateRecord=(id:string,input:RecordInput)=>apiClient.patch(endpoint+'/'+encodeURIComponent(id),input,{schema:recordSchema});
export const deleteRecord=(id:string)=>apiClient.delete(endpoint+'/'+encodeURIComponent(id),{schema:deleteResultSchema});`,
);
create(
  project,
  page,
  render('module-page.vue.tpl', {
    QUERY_KEYS: model[0].toLowerCase() + model.slice(1) + 'QueryKeys',
    FIELDS: fields
      .map(
        (f) =>
          `  {name:'${f.key}',label:'${f.key}',control:'${{ string: 'input', boolean: 'switch', number: 'number', enum: 'select' }[f.type]}',rule:${rule(f)}${f.choices ? ',props:{options:' + json(f.choices.map((v) => ({ value: v, label: v }))) + '}' : ''}},`,
      )
      .join('\n'),
    COLUMNS: fields.map((f) => `  {id:'${f.key}',field:'${f.key}',title:'${f.key}'},`).join('\n'),
    DEFAULTS: fields.map((f) => f.key + ':' + initial(f)).join(', '),
  }),
);
function register(owner, file, anchor, addition, needle) {
  if (needle && owner.read(file).includes(needle)) {
    if (!values.force) throw Error('Registration already exists: ' + needle);
    return;
  }
  owner.insert(file, anchor, addition);
}
register(
  project,
  'src/auth/ability.ts',
  'export const APP_SUBJECTS = [',
  "\n  '" + subject + "',",
  "'" + subject + "'",
);
register(
  project,
  'src/router/page-meta.ts',
  'const shellPages = [',
  `\n  {name: '${name}',path:'/${group}/${name}',meta:{titleKey:'nav.pages.${name}',icon:'table',group:'${group}',permission:{action:'manage',subject:'${subject}'},keepAlive:true}},`,
  "name: '" + name + "'",
);
register(
  project,
  'src/router/routes.ts',
  'const componentPages = {',
  `\n  '${name}':()=>import('../pages/${group}/${name}/${model}Page.vue'),`,
  model + 'Page.vue',
);
for (const lang of ['zh-CN', 'en-US'])
  register(
    project,
    'src/locales/' + lang + '/core.ts',
    '    pages: {',
    '\n      ' + json(name) + ': ' + json(label) + ',',
    '\n      ' + json(name) + ':',
  );
// AI modified: register a new source group once; later modules reuse its label and ancestry.
const groupsFile = 'src/router/menu-groups.json';
const groupParents = JSON.parse(project.read(groupsFile));
if (!Object.hasOwn(groupParents, group)) {
  project.write(groupsFile, JSON.stringify({ ...groupParents, [group]: null }, null, 2) + '\n');
  for (const language of ['zh-CN', 'en-US']) {
    project.insert(
      'src/locales/' + language + '/core.ts',
      '    groups: {',
      '\n      ' + json(group) + ': ' + json(group) + ',',
    );
  }
}
const projects = [project];
if (values['with-backend']) {
  const backend = new ProjectChanges(
    resolve(project.root, values['backend-dir'] ?? '../gnester-lite'),
  );
  projects.push(backend);
  const folder = 'src/modules/' + name;
  const table = name.replaceAll('-', '_');
  const scopeColumns = withDataScope
    ? `
  @Index('IDX_${table}_created_by')
  @Column({ name: 'created_by_user_id', type: 'uuid' })
  createdByUserId!: string;

  @Index('IDX_${table}_department')
  @Column({ name: 'department_id', type: 'uuid', nullable: true })
  departmentId!: string | null;`
    : '';
  const columns = fields
    .map(
      (f) =>
        `  @Column({name:'${f.key}',type:'${f.type === 'number' ? 'double precision' : f.type === 'boolean' ? 'boolean' : 'varchar'}'${['string', 'enum'].includes(f.type) ? ',length:255' : ''}})\n  ${f.key}!: ${fieldType(f)};`,
    )
    .join('\n');
  create(
    backend,
    folder + '/' + name + '.entity.ts',
    `import {Column,Entity,${withDataScope ? 'Index,' : ''}PrimaryGeneratedColumn} from 'typeorm';
@Entity({name:'${table}'})
export class ${model}Entity {
  @PrimaryGeneratedColumn('uuid') id!: string;
${columns}${scopeColumns}
}`,
  );
  create(
    backend,
    folder + '/' + name + '.types.ts',
    `import {AppError} from '../../common/app-error.js';
import {ERROR_CODES} from '../../common/error-codes.js';
import {asRecord} from '../../common/request-parsers.js';
export interface ${model}Input {
${fields.map((f) => '  ' + f.key + ': ' + fieldType(f) + ';').join('\n')}
}
export function read${model}(body:unknown):${model}Input {
 if(!body || typeof body!=='object' || Array.isArray(body))throw new AppError({status:400,code:ERROR_CODES.VALIDATION_FAILED,message:'请求内容无效'});
 const input=asRecord(body);
${fields
  .map(
    (f) => ` const ${'field_' + f.key}=input['${f.key}']${f.required ? '' : ' ?? ' + initial(f)};
 if(${f.type === 'enum' ? f.choices.map((v) => 'field_' + f.key + '!==' + json(v)).join(' && ') : 'typeof field_' + f.key + "!=='" + f.type + "'" + (f.type === 'string' ? ' || field_' + f.key + '.length>255' + (f.required ? ' || !field_' + f.key + '.trim()' : '') : f.type === 'number' ? ' || !Number.isFinite(field_' + f.key + ')' : '')})throw new AppError({status:400,code:ERROR_CODES.VALIDATION_FAILED,message:'字段无效',fieldErrors:{${f.key}:'值无效'}});`,
  )
  .join('\n')}
 return {${fields.map((f) => f.key + ':field_' + f.key + (f.type === 'string' ? '.trim()' : '')).join(',')}};
}`,
  );
  create(
    backend,
    folder + '/' + name + '.service.ts',
    render('module-service.ts.tpl', {
      IN_IMPORT: withDataScope ? ', In' : '',
      SCOPE_PARAM: withDataScope ? ', allowedUserIds: readonly string[] | undefined' : '',
      SCOPE_ARG: withDataScope ? ', allowedUserIds' : '',
      OWNER_INPUT: withDataScope
        ? ` & Pick<${model}Entity, 'createdByUserId' | 'departmentId'>`
        : '',
      SCOPE_WHERE: withDataScope
        ? `
  // Apply ownership in the SQL predicate for both reads and writes.
  private ownership(allowedUserIds: readonly string[] | undefined) {
    return allowedUserIds === undefined ? {} : { createdByUserId: In([...allowedUserIds]) };
  }`
        : '',
      LIST_WHERE: withDataScope ? '\n      where: this.ownership(allowedUserIds),' : '',
      RECORD_WHERE: withDataScope ? '{ id, ...this.ownership(allowedUserIds) }' : '{ id }',
    }),
  );
  create(
    backend,
    folder + '/' + name + '.module.ts',
    `import {Module} from '@nestjs/common';
import {${model}Service} from './${name}.service.js';
@Module({providers:[${model}Service],exports:[${model}Service]}) export class ${model}Module {}`,
  );
  const requestParam = withDataScope ? '@Req() req: AuthenticatedRequest, ' : '';
  const scopeArg = withDataScope ? ', await this.allowedCreators(req)' : '';
  create(
    backend,
    'src/modules/identity/' + name + '.controller.ts',
    render('module-controller.ts.tpl', {
      SUBJECT: subject,
      REQ_IMPORT: withDataScope ? ', Req' : '',
      SCOPE_IMPORTS: withDataScope
        ? "\nimport { DataScopeService } from './data-scope.service.js';\nimport type { AuthenticatedRequest } from './identity.types.js';"
        : '',
      SCOPE_INJECTION: withDataScope
        ? '\n    @Inject(DataScopeService) private readonly dataScope: DataScopeService,'
        : '',
      SCOPE_RESOLUTION: withDataScope
        ? `
  private async allowedCreators(req: AuthenticatedRequest) {
    const scope = await this.dataScope.resolveDataScope(req.principal!);
    return scope.mode === 'all' ? undefined : (scope.userIds ?? []);
  }
`
        : '',
      REQUEST: requestParam,
      SCOPE_ARG: scopeArg,
      UPDATE_SCOPE_CHECK: withDataScope
        ? `
    const allowedCreators = await this.allowedCreators(req);
    // Resolve visibility before reporting field errors for a record.
    await this.records.get(id, allowedCreators);`
        : '',
      UPDATE_SCOPE_ARG: withDataScope ? ', allowedCreators' : '',
      CREATE_INPUT: withDataScope
        ? `{ ...read${model}(body), createdByUserId: req.principal!.user.id, departmentId: req.principal!.user.departmentId }`
        : `read${model}(body)`,
    }),
  );
  const migrations = 'src/database/migrations';
  const existing = readdirSync(backend.path(migrations));
  const suffix = '-Create' + model + 'Table.ts';
  const previous = existing.find((file) => file.endsWith(suffix));
  const timestamp = previous
    ? Number(previous.split('-')[0])
    : Math.max(Date.now(), ...existing.map((file) => Number(file.split('-')[0]) || 0)) + 1;
  const tableColumns = fields.map((field) => {
    const sqlType = {
      number: 'double precision',
      boolean: 'boolean',
      string: 'varchar(255)',
      enum: 'varchar(255)',
    }[field.type];
    return '"' + field.key + '" ' + sqlType + ' NOT NULL';
  });
  if (withDataScope)
    tableColumns.push('"created_by_user_id" uuid NOT NULL', '"department_id" uuid');
  const indexSql = withDataScope
    ? `
    await queryRunner.query('CREATE INDEX "IDX_${table}_created_by" ON "${table}" ("created_by_user_id")');
    await queryRunner.query('CREATE INDEX "IDX_${table}_department" ON "${table}" ("department_id")');`
    : '';
  const migrationSource = `import type { MigrationInterface, QueryRunner } from 'typeorm';
export class Create${model}Table${timestamp} implements MigrationInterface {
 async up(queryRunner:QueryRunner) {
    await queryRunner.query('CREATE TABLE "${table}" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ${tableColumns.join(', ')})');${indexSql}
 }
 async down(queryRunner:QueryRunner){await queryRunner.query('DROP TABLE "${table}"');}
}`;
  // AI modified: an applied migration keeps its identity and contents across forced regeneration.
  if (previous) {
    // Compare the template tokens so formatting outside SQL does not prevent regeneration.
    const migrationTokens = (source) => {
      const tokens = source.match(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|[\w$]+|[^\s]/g) ?? [];
      return JSON.stringify(
        tokens.filter((token, index) => token !== ',' || tokens[index + 1] !== ')'),
      );
    };
    if (
      migrationTokens(backend.read(migrations + '/' + previous)) !==
      migrationTokens(migrationSource)
    )
      throw Error('Changing an existing table requires a new migration.');
  } else {
    create(backend, migrations + '/' + timestamp + suffix, migrationSource);
  }
  const boundariesSource = backend.read('scripts/check-boundaries.mjs');
  const boundariesAnchor = [
    "                  'departments',",
    "                  'roles',",
    "                  'access',",
  ].find((candidate) => boundariesSource.includes(candidate));
  if (!boundariesAnchor) throw Error('Registration point missing in scripts/check-boundaries.mjs');
  const wiring = [
    ['src/database/database.config.ts', '    entities: [', '\n      ' + model + 'Entity,'],
    ['scripts/check-boundaries.mjs', boundariesAnchor, "\n                  '" + name + "',"],
    ['scripts/check-boundaries.mjs', 'const moduleNames = [', "\n  '" + name + "',"],
    [
      'scripts/check-boundaries.mjs',
      'const registeredEntities = new Set([',
      "\n  '" + folder + '/' + name + ".entity.ts',",
    ],
    [
      'src/modules/access/access.types.ts',
      'export const APP_SUBJECTS = [',
      "\n  '" + subject + "',",
    ],
    [
      'src/modules/access/access.types.ts',
      'export const PERMISSION_CATALOG: readonly PermissionCatalogItem[] = [',
      `\n  {key:'manage:${subject}',action:'manage',subject:'${subject}',label:${json(label)},group:'业务管理'},`,
    ],
    ['src/modules/identity/identity.module.ts', '  imports: [', '\n    ' + model + 'Module,'],
    [
      'src/modules/identity/identity.module.ts',
      '  controllers: [',
      '\n    ' + model + 'Controller,',
    ],
  ];
  const imports = [
    [
      'src/modules/identity/identity.module.ts',
      `import {${model}Module} from '../${name}/${name}.module.js';\nimport {${model}Controller} from './${name}.controller.js';`,
    ],
    [
      'src/database/database.config.ts',
      `import {${model}Entity} from '../modules/${name}/${name}.entity.js';`,
    ],
  ];
  for (const [file, anchor, addition] of wiring) {
    if (values['apply-backend-wiring']) backend.insert(file, anchor, addition);
    else console.log('register ' + file + ': ' + addition.trim());
  }
  for (const [file, declaration] of imports) {
    if (values['apply-backend-wiring'])
      backend.change(file, (s) => (s.includes(declaration) ? s : declaration + '\n' + s));
    else console.log('register ' + file + ': ' + declaration);
  }
} else if (values['apply-backend-wiring'])
  throw Error('--apply-backend-wiring requires --with-backend');
applyChanges(projects, !values['dry-run']);
