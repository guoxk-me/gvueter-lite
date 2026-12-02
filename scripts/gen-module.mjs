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
for (const key of ['dry-run', 'force', 'with-backend', 'apply-backend-wiring'])
  options[key] = { type: 'boolean' };
const { values } = parseArgs({
  options,
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
});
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
  !['system', 'components'].includes(group) ||
  !label?.trim() ||
  label.length > 80 ||
  !definition
)
  throw Error('Supply --name --label --subject and --fields. Group must be system or components.');
const seen = new Set(['id', 'constructor', 'prototype', 'toString', '__proto__']);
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
if (project.read('src/router/routes.ts').includes("name: '" + name + "'") && !values.force)
  throw Error('Route already exists: ' + name);
create(
  project,
  api + '/contracts.ts',
  `import { z } from 'zod';
export const inputSchema = z.object({
${fields.map((f) => '  ' + f.key + ': ' + rule(f) + ',').join('\n')}
});
export type RecordInput = z.infer<typeof inputSchema>;
export const recordSchema=inputSchema.extend({id:z.string()});
export type ModuleRecord=z.infer<typeof recordSchema>;
export const listSchema=z.object({records:z.array(recordSchema),total:z.number().int().nonnegative()});`,
);
create(
  project,
  api + '/index.ts',
  `import {z} from 'zod';
import {apiClient} from '../auth';
import {listSchema,recordSchema,type RecordInput} from './contracts';
const endpoint='/${name}';
export * from './contracts';
export const ${model[0].toLowerCase() + model.slice(1)}QueryKeys = { list:(context:string)=>[context,'${name}'] as const };
export const listRecords=(page:number,pageSize:number,signal?:AbortSignal)=>apiClient.get(endpoint,{params:{page,pageSize},signal,schema:listSchema});
export const getRecord=(id:string)=>apiClient.get(endpoint+'/'+encodeURIComponent(id),{schema:recordSchema});
export const createRecord=(input:RecordInput)=>apiClient.post(endpoint,input,{schema:recordSchema});
export const updateRecord=(id:string,input:RecordInput)=>apiClient.patch(endpoint+'/'+encodeURIComponent(id),input,{schema:recordSchema});
export const deleteRecord=(id:string)=>apiClient.delete(endpoint+'/'+encodeURIComponent(id),{schema:z.object({deleted:z.boolean()})});`,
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
  'src/router/routes.ts',
  'export type PageTitleKey =',
  "\n  | 'nav.pages." + name + "'",
  "| 'nav.pages." + name + "'",
);
register(
  project,
  'src/router/routes.ts',
  'export const pageRoutes: ShellPage[] = [',
  `\n  {name: '${name}',path:'/${group}/${name}',meta:{titleKey:'nav.pages.${name}',icon:'table',group:'${group}',permission:{action:'manage',subject:'${subject}'},keepAlive:true}},`,
  "name: '" + name + "'",
);
register(
  project,
  'src/router/routes.ts',
  "const componentPages: Record<string, RouteRecordRaw['component']> = {",
  `\n  '${name}':()=>import('../pages/${group}/${name}/${model}Page.vue'),`,
  model + 'Page.vue',
);
for (const lang of ['zh-CN', 'en-US'])
  register(
    project,
    'src/locales/' + lang + '.ts',
    '    pages: {',
    '\n      ' + json(name) + ': ' + json(label) + ',',
  );
const projects = [project];
if (values['with-backend']) {
  const backend = new ProjectChanges(
    resolve(project.root, values['backend-dir'] ?? '../gnester-lite'),
  );
  projects.push(backend);
  const folder = 'src/modules/' + name;
  const table = name.replaceAll('-', '_');
  const columns = fields
    .map(
      (f) =>
        `  @Column({name:'${f.key}',type:'${f.type === 'number' ? 'double precision' : f.type === 'boolean' ? 'boolean' : 'varchar'}'${['string', 'enum'].includes(f.type) ? ',length:255' : ''}})\n  ${f.key}!: ${fieldType(f)};`,
    )
    .join('\n');
  create(
    backend,
    folder + '/' + name + '.entity.ts',
    `import {Column,Entity,PrimaryGeneratedColumn} from 'typeorm';
@Entity({name:'${table}'})
export class ${model}Entity {
  @PrimaryGeneratedColumn('uuid') id!: string;
${columns}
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
  create(backend, folder + '/' + name + '.service.ts', render('module-service.ts.tpl', {}));
  create(
    backend,
    folder + '/' + name + '.module.ts',
    `import {Module} from '@nestjs/common';
import {${model}Service} from './${name}.service.js';
@Module({providers:[${model}Service],exports:[${model}Service]}) export class ${model}Module {}`,
  );
  create(
    backend,
    'src/modules/identity/' + name + '.controller.ts',
    `import {Body,Controller,Delete,Get,Inject,Param,ParseUUIDPipe,Patch,Post,Query} from '@nestjs/common';
import {ApiTags} from '@nestjs/swagger';
import {RequirePermission} from '../../common/auth-decorators.js';
import {parsePagination} from '../../common/request-parsers.js';
import {${model}Service} from '../${name}/${name}.service.js';
import {read${model}} from '../${name}/${name}.types.js';
@ApiTags('${name}') @RequirePermission('manage','${subject}') @Controller('api/${name}')
export class ${model}Controller {
 constructor(@Inject(${model}Service) private readonly records:${model}Service){}
 @Get() async list(@Query('page') page?:string,@Query('pageSize') size?:string){const pagination=parsePagination({page,pageSize:size},{maxPage:100000}); return {data:await this.records.list(pagination.page,pagination.pageSize)};}
 @Get(':id') async get(@Param('id',ParseUUIDPipe) id:string){return {data:await this.records.get(id)};}
 @Post() async create(@Body() body:unknown){return {data:await this.records.create(read${model}(body))};}
 @Patch(':id') async update(@Param('id',ParseUUIDPipe) id:string,@Body() body:unknown){return {data:await this.records.update(id,read${model}(body))};}
 @Delete(':id') async remove(@Param('id',ParseUUIDPipe) id:string){return {data:await this.records.remove(id)};}
}`,
  );
  const migrations = 'src/database/migrations';
  const existing = readdirSync(backend.path(migrations));
  const suffix = '-Create' + model + 'Table.ts';
  const previous = existing.find((file) => file.endsWith(suffix));
  const timestamp = previous
    ? Number(previous.split('-')[0])
    : Math.max(Date.now(), ...existing.map((file) => Number(file.split('-')[0]) || 0)) + 1;
  create(
    backend,
    migrations + '/' + timestamp + suffix,
    `import type { MigrationInterface, QueryRunner } from 'typeorm';
export class Create${model}Table${timestamp} implements MigrationInterface {
 async up(queryRunner:QueryRunner){await queryRunner.query(${json('CREATE TABLE "' + table + '" (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ' + fields.map((f) => '"' + f.key + '" ' + (f.type === 'number' ? 'double precision' : f.type === 'boolean' ? 'boolean' : 'varchar(255)') + ' NOT NULL').join(', ') + ')')});}
 async down(queryRunner:QueryRunner){await queryRunner.query('DROP TABLE "${table}"');}
}`,
  );
  const wiring = [
    ['src/database/database.config.ts', '    entities: [', '\n      ' + model + 'Entity,'],
    [
      'scripts/check-boundaries.mjs',
      "                  'departments',",
      "\n                  '" + name + "',",
    ],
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
