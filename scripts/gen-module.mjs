import ts from 'typescript';
import { format } from 'vite-plus/fmt';
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { ProjectChanges, applyChanges } from './project-changes.mjs';

import { readModuleOptions, readFields, fieldMessages, validation } from './module-config.mjs';
const options = Object.fromEntries(
  [
    'config',
    'label-en',
    'filters',
    'name',
    'label',
    'group',
    'subject',
    'fields',
    'backend-dir',
  ].map((key) => [key, { type: 'string' }]),
);
for (const key of [
  'mock',
  'crud-permissions',
  'with-test',
  'dry-run',
  'force',
  'with-backend',
  'with-data-scope',
  'apply-backend-wiring',
])
  options[key] = { type: 'boolean' };
const { values: cli } = parseArgs({
  options,
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
});
const values = readModuleOptions(cli);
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
  ['constructor', 'prototype'].includes(name) ||
  (values['label-en'] !== undefined &&
    (!values['label-en'].trim() || values['label-en'].length > 80)) ||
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
const fields = readFields(definition, values.filters, withDataScope);
const filters = fields.filter((f) => f.filter);
const crud = values['crud-permissions'];
const actions = crud ? ['read', 'create', 'update', 'delete'] : ['manage'];
const modelTitle = values['label-en'] ?? label;
const model = name
  .split('-')
  .map((part) => part[0].toUpperCase() + part.slice(1))
  .join('');
const json = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const create = (owner, path, source) =>
  owner.write(path, source.trim() + '\n', { create: true, force: values.force });
const render = (file, replacements) =>
  readFileSync(resolve(templates, file), 'utf8').replace(/__([A-Z_]+?)__/g, (_, key) => {
    const token = { NAME: name, MODEL: model, ...replacements }[key];
    if (token === undefined) throw Error('Unknown template key: ' + key);
    return token;
  });
const rule = (f) =>
  f.type === 'enum'
    ? 'z.enum(' + json(f.choices) + ')'
    : f.type === 'string'
      ? 'z.string().trim()' +
        (f.required ? '.min(1)' : '') +
        '.max(255)' +
        (validation(f, 'text') ? '.refine(text=>' + validation(f, 'text') + ')' : '')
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
export const listRecords=(page:number,pageSize:number,signal?:AbortSignal${filters.length ? ', filters?:Record<string,string>' : ''})=>apiClient.get(endpoint,{params:{page,pageSize${filters.length ? ',...filters' : ''}},signal,schema:listSchema});
export const getRecord=(id:string)=>apiClient.get(endpoint+'/'+encodeURIComponent(id),{schema:recordSchema});
export const createRecord=(input:RecordInput)=>apiClient.post(endpoint,input,{schema:recordSchema});
export const updateRecord=(id:string,input:RecordInput)=>apiClient.patch(endpoint+'/'+encodeURIComponent(id),input,{schema:recordSchema});
export const deleteRecord=(id:string)=>apiClient.delete(endpoint+'/'+encodeURIComponent(id),{schema:deleteResultSchema});`,
);
// AI modified: option values remain stable when the display language changes.
const messages = { 'zh-CN': fieldMessages(fields, false), 'en-US': fieldMessages(fields, true) };
create(
  project,
  dirname(page) + '/labels.ts',
  'export const labels = ' + json(messages) + ' as const;',
);
function formField(f, search = false) {
  const control =
    f.kind === 'date'
      ? 'date'
      : { string: 'input', boolean: 'switch', number: 'number', enum: 'select' }[f.type];
  return `{name:'${f.key}',label:copy.value.${f.key}.label,control:'${control}'${search ? '' : ',rule:' + rule(f)}${f.choices ? ',props:{options:copy.value.' + f.key + '.options}' : ''}},`;
}
create(
  project,
  page,
  render('module-page.vue.tpl', {
    QUERY_KEYS: model[0].toLowerCase() + model.slice(1) + 'QueryKeys',
    SESSION_IMPORT: crud ? "import {useSession} from '@/auth/session';" : '',
    SESSION: crud
      ? `const session=useSession();\nconst can=(action:'create'|'update'|'delete')=>session.can({action,subject:'${subject}'});`
      : '',
    CREATE_IF: crud ? `v-if="can('create')"` : '',
    EDIT_VISIBLE: crud ? "visible:can('update')," : '',
    DELETE_VISIBLE: crud ? "visible:can('delete')," : '',
    FILTERS: filters.length
      ? `const searchDefaults={${filters.map((f) => f.key + ":''").join(',')}};
const searchFields=computed(()=>[${filters.map((f) => formField(f, true)).join('\n')}] as const satisfies readonly FormField<typeof searchDefaults>[]);`
      : '',
    SEARCH_BINDINGS: filters.length
      ? ':search-fields="searchFields" :search-defaults="searchDefaults" search-summary'
      : '',
    SEARCH_TYPE: filters.length ? 'typeof searchDefaults' : 'Record<string,never>',
    SEARCH_ARGUMENT: filters.length ? ', request.search' : '',
    FIELDS: fields.map((f) => formField(f)).join('\n'),
    COLUMNS: fields
      .map(
        (f) =>
          `{id:'${f.key}',field:'${f.key}',title:copy.value.${f.key}.label${f.kind === 'image' ? ",type:'image',imageAlt:()=>copy.value." + f.key + '.label' : f.choices ? `,read:row=>copy.value.${f.key}.options.find(option=>option.value===row.${f.key})?.label??row.${f.key}` : ''}},`,
      )
      .join('\n'),
    DEFAULTS: fields.map((f) => f.key + ':' + initial(f)).join(', '),
  }),
);
// AI modified: update only the generated module's own entries, preserving adjacent routes and custom metadata.
function property(object, key) {
  if (!object || !ts.isObjectLiteralExpression(object)) return;
  return object.properties.find(
    (entry) => ts.isPropertyAssignment(entry) && entry.name.text === key,
  )?.initializer;
}
function replaceEntry(file, source, replacement) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const matches = [];
  function visit(node) {
    if (
      ts.isObjectLiteralExpression(node) &&
      property(node, 'name')?.text === name &&
      property(node, 'path')
    ) {
      if (property(node, 'path').text !== '/' + group + '/' + name)
        throw Error('Cannot move existing route with --force: ' + name);
      matches.push(property(property(node, 'meta'), 'permission'));
    }
    if (ts.isExportAssignment(node)) {
      const messages = ts.isAsExpression(node.expression)
        ? node.expression.expression
        : node.expression;
      const label = property(property(property(messages, 'nav'), 'pages'), name);
      if (label) matches.push(label);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  const [entry] = matches;
  if (matches.length !== 1 || !entry)
    throw Error('Missing or ambiguous registration in ' + file + ': ' + name);
  return source.slice(0, entry.getStart(tree)) + replacement + source.slice(entry.end);
}
function register(owner, file, anchor, addition, needle, replacement) {
  const source = owner.read(file);
  if (needle instanceof RegExp ? needle.test(source) : source.includes(needle)) {
    if (!values.force) throw Error('Registration already exists: ' + needle);
    if (replacement) owner.write(file, replaceEntry(file, source, replacement));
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
const permission = `{action:'${crud ? 'read' : 'manage'}',subject:'${subject}'}`;
register(
  project,
  'src/router/page-meta.ts',
  'const shellPages = [',
  `\n  {name: '${name}',path:'/${group}/${name}',meta:{titleKey:'nav.pages.${name}',icon:'table',group:'${group}',permission:${permission},keepAlive:true}},`,
  "name: '" + name + "'",
  permission,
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
    '\n      ' + json(name) + ': ' + json(lang === 'en-US' ? modelTitle : label) + ',',
    new RegExp(`^      ['"]?${name}['"]?:`, 'm'),
    json(lang === 'en-US' ? modelTitle : label),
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
      '\n      ' +
        json(group) +
        ': ' +
        json((language === 'en-US' && values.groupLabelEn) || values.groupLabel || group) +
        ',',
    );
  }
}
if (values.mock) {
  const sample = Object.fromEntries(
    fields.map((f) => [
      f.key,
      f.choices?.[0] ??
        {
          boolean: true,
          number: 1,
          date: '2026-01-01',
          image: '/' + JSON.parse(project.read('src/config/brand-defaults.json')).logoFile,
        }[f.kind] ??
        'Demo',
    ]),
  );
  create(
    project,
    'src/mocks/generated/' + name + '.ts',
    render('module-mock.ts.tpl', {
      SUBJECT: subject,
      SAMPLE: json(sample).slice(1, -1),
      OWNER: withDataScope ? ',createdByUserId:owner,departmentId:null' : '',
      OWNER_ID: withDataScope
        ? 'const owner=owners.get(user.id)??crypto.randomUUID();owners.set(user.id,owner);'
        : '',
      OWNERS: withDataScope ? 'const owners = new Map<string,string>();' : '',
      ACTION: crud
        ? "{GET:'read',POST:'create',PATCH:'update',DELETE:'delete'}[request.method]"
        : "'manage'",
      MATCH: filters
        .map(
          (f) => `const ${'match_' + f.key}=params.get('${f.key}')?.trim();
    if(match_${f.key}) rows=rows.filter(row=>${f.kind === 'string' ? `row.${f.key}.toLowerCase().includes(match_${f.key}.toLowerCase())` : `row.${f.key}===match_${f.key}`});`,
        )
        .join('\n'),
      ROWS_DECL: filters.length ? 'let' : 'const',
    }),
  );
  const mockFile = 'src/mocks/browser.ts';
  const statement = `import {handlers as ${model}Handlers} from './generated/${name}';`;
  project.change(mockFile, (source) => {
    if (source.includes("from './generated/" + name + "';")) return source;
    const start = 'setupWorker(';
    if (source.split(start).length !== 2) throw Error('Mock registration point missing');
    return statement + '\n' + source.replace(start, start + '...' + model + 'Handlers, ');
  });
}
if (values['with-test']) {
  const spec = 'generated-' + name + '.spec.ts';
  create(
    project,
    'tests/e2e/' + spec,
    render('module-test.ts.tpl', {
      GROUP: group,
      TITLE: json(label),
      TITLE_EN: json(modelTitle),
      CHECK_MOCK: values.mock
        ? "await list.getByRole('button', {name: language.edit + ' ' + language.title, exact:true}).click();\n    await editor.getByRole('button', {name: language.save, exact:true}).click();\n    await expect(editor).toBeHidden();"
        : '',
    }),
  );
  register(
    project,
    'playwright.config.ts',
    "        'foundation.spec.ts',",
    "\n        '" + spec + "',",
    "'" + spec + "'",
  );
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
import {asRecord,FieldValidator} from '../../common/request-parsers.js';
export interface ${model}Input {
${fields.map((f) => '  ' + f.key + ': ' + fieldType(f) + ';').join('\n')}
}
export function read${model}(body:unknown):${model}Input {
 if(!body || typeof body!=='object' || Array.isArray(body))throw new AppError({status:400,code:ERROR_CODES.VALIDATION_FAILED,message:'请求内容无效'});
 const input=asRecord(body);
 // AI modified: collect every field error before accepting the typed input.
 const validator=new FieldValidator();
 const record:${model}Input={${fields.map((f) => f.key + ':' + initial(f)).join(',')}};
${fields
  .map((f) => {
    const field = 'field_' + f.key;
    const invalid = [];
    if (f.type === 'enum') {
      invalid.push(f.choices.map((choice) => field + '!==' + json(choice)).join(' && '));
    } else {
      invalid.push(`typeof ${field}!=='${f.type}'`);
      if (f.type === 'number') invalid.push(`!Number.isFinite(${field})`);
      if (f.type === 'string') {
        invalid.push(field + '.length>255');
        const rule = validation(f, field);
        if (rule) invalid.push('!' + rule);
        if (f.required) invalid.push('!' + field + '.trim()');
      }
    }
    return ` const ${field}=input['${f.key}']${f.required ? '' : ' ?? ' + initial(f)};
 if(${invalid.join(' || ')}) validator.errors.${f.key}='值无效';
 else record.${f.key}=${field}${f.type === 'string' ? '.trim()' : ''};`;
  })
  .join('\n')}
 validator.assertValid('字段无效');
 return record;
}`,
  );
  create(
    backend,
    folder + '/' + name + '.service.ts',
    render('module-service.ts.tpl', {
      IN_IMPORT:
        (withDataScope || filters.some((f) => f.choices) ? ', In' : '') +
        (filters.some((f) => f.kind === 'string') ? ', ILike' : ''),
      FILTER_PARAM: filters.map((f) => ', filter_' + f.key + '?: string').join(''),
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
      LIST_WHERE: filters.length
        ? `
      where:{${withDataScope ? '...this.ownership(allowedUserIds),' : ''}
      ${filters
        .map((f) => {
          const param = 'filter_' + f.key;
          const term =
            f.kind === 'string'
              ? `ILike('%'+${param}.trim().replace(/[\\\\%_]/g,'\\\\$&')+'%')`
              : f.choices
                ? `In((${json(f.choices)} as const).filter(choice=>choice===${param}.trim()))`
                : param + '.trim()';
          return `...(typeof ${param}==='string' && ${param}.trim()?{${f.key}:${term}}:{}),`;
        })
        .join('\n')}},`
        : withDataScope
          ? '\n      where: this.ownership(allowedUserIds),'
          : '',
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
      CLASS_PERMISSION: crud ? '' : `@RequirePermission('manage', '${subject}')`,
      ...Object.fromEntries(
        ['read', 'create', 'update', 'delete'].map((action) => [
          action.toUpperCase(),
          crud ? `@RequirePermission('${action}', '${subject}')` : '',
        ]),
      ),
      FILTER_QUERY: filters.map((f) => `, @Query('${f.key}') filter_${f.key}?: string`).join(''),
      FILTER_ARG: filters.map((f) => ', filter_' + f.key).join(''),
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
    ...actions.map((action) => [
      'src/modules/access/access.types.ts',
      'export const PERMISSION_CATALOG: readonly PermissionCatalogItem[] = [',
      `\n  {key:'${action}:${subject}',action:'${action}',subject:'${subject}',label:${json(({ read: '查看', create: '新增', update: '编辑', delete: '删除' }[action] ?? '') + label)},group:'业务管理'},`,
    ]),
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
// AI modified: preview and apply stage the same readable files, including route registration.
for (const [path, change] of project.files) {
  const { code, errors } = await format(path, change.after, { singleQuote: true });
  if (errors.length) throw Error('Cannot format ' + path + ': ' + errors[0].message);
  project.write(path, code);
}
applyChanges(projects, !values['dry-run']);
