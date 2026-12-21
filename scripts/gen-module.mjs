import ts from 'typescript';
import { format } from 'vite-plus/fmt';
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';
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
  'with-ai',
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
registerPage();
create(
  project,
  api + '/contracts.ts',
  `import { z } from 'zod';
export const inputSchema = z.object({
${fields.map((f) => '  ' + f.key + ': ' + rule(f) + ',').join('\n')}
});
export type RecordInput = z.infer<typeof inputSchema>;
// AI modified: a patch cannot reset omitted fields or submit an empty change.
export const updateSchema = inputSchema.partial().refine(changes=>Object.keys(changes).length>0);
export type UpdateInput = z.infer<typeof updateSchema>;
export const recordSchema=inputSchema.extend({id:z.string()${withDataScope ? ',createdByUserId:z.uuid(),departmentId:z.uuid().nullable()' : ''}});
export type ModuleRecord=z.infer<typeof recordSchema>;
export const listSchema=z.object({records:z.array(recordSchema),total:z.number().int().nonnegative()});`,
);
create(
  project,
  api + '/index.ts',
  `import {deleteResultSchema} from '../shared/results';
import {apiClient} from '../client';
import {listSchema,recordSchema,type RecordInput,type UpdateInput} from './contracts';
const endpoint='/${name}';
export * from './contracts';
export const ${model[0].toLowerCase() + model.slice(1)}QueryKeys = { list:(context:string)=>[context,'${name}'] as const };
export const listRecords=(page:number,pageSize:number,signal?:AbortSignal${filters.length ? ', filters?:Record<string,string>' : ''})=>apiClient.get(endpoint,{params:{page,pageSize${filters.length ? ',...filters' : ''}},signal,schema:listSchema});
export const getRecord=(id:string)=>apiClient.get(endpoint+'/'+encodeURIComponent(id),{schema:recordSchema});
export const createRecord=(input:RecordInput)=>apiClient.post(endpoint,input,{schema:recordSchema});
export const updateRecord=(id:string,input:UpdateInput)=>apiClient.patch(endpoint+'/'+encodeURIComponent(id),input,{schema:recordSchema});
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
// AI modified: inspect route names, paths and owners in the same syntax tree, independent of quotes.
function registerPage() {
  const meta = 'src/router/page-meta.ts';
  const source = project.read(meta);
  const routePath = '/' + group + '/' + name;
  const owners = [];
  let existing;
  for (const file of [meta, 'src/router/routes.ts']) {
    const tree = ts.createSourceFile(
      file,
      file === meta ? source : project.read(file),
      ts.ScriptTarget.Latest,
      true,
    );
    function visit(node) {
      const routeName = property(node, 'name')?.text;
      const path = property(node, 'path')?.text;
      const permission = property(property(node, 'meta'), 'permission');
      if (property(permission, 'subject')?.text === subject) owners.push(routeName);
      if (routeName === name || path === routePath) {
        if (!values.force || file !== meta || existing || routeName !== name)
          throw Error('Route already exists: ' + name);
        if (path !== routePath) throw Error('Cannot move existing route with --force: ' + name);
        if (property(permission, 'subject')?.text !== subject)
          throw Error('Cannot change the permission subject with --force: ' + name);
        existing = permission;
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
  const ability = 'src/auth/ability.ts';
  const registered = new RegExp(`['"]${subject}['"]`).test(project.read(ability));
  if ((registered || owners.length) && (owners.length !== 1 || owners[0] !== name))
    throw Error('Permission subject already exists: ' + subject);
  if (!registered)
    project.insert(ability, 'export const APP_SUBJECTS = [', "\n  '" + subject + "',");
  const permission = `{action:'${crud ? 'read' : 'manage'}',subject:'${subject}'}`;
  if (existing) {
    project.write(
      meta,
      source.slice(0, existing.getStart()) + permission + source.slice(existing.end),
    );
  } else {
    project.insert(
      meta,
      'const shellPages = [',
      `\n  {name: '${name}',path:'${routePath}',meta:{titleKey:'nav.pages.${name}',icon:'table',group:'${group}',permission:${permission},keepAlive:true}},`,
    );
  }
}
function replaceLabel(file, source, replacement) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const matches = [];
  function visit(node) {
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
    if (replacement) owner.write(file, replaceLabel(file, source, replacement));
    return;
  }
  owner.insert(file, anchor, addition);
}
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
// AI modified: opt in per module. Only generated list queries are discoverable, never CRUD writes.
if (values['with-ai']) {
  if (['users', 'roles'].includes(name)) throw Error('Reserved assistant tool name');
  create(
    project,
    'src/features/ai/generated/' + name + '.ts',
    render('module-ai.ts.tpl', {
      TOOL_NAME: 'gvueter_list_' + name.replaceAll('-', '_'),
      DESCRIPTION: json(
        'List ' + label + ' (' + modelTitle + ') records by page. Returns only IDs and the total.',
      ),
      FILTERS: filters
        .map((f) => f.key + ': z.string().trim().min(1).max(255).optional(),')
        .join(''),
      FILTER_ARGS: filters.length ? ', ...filters' : '',
      QUERY: filters.length
        ? ', Object.fromEntries(Object.entries(filters).filter((entry): entry is [string, string] => entry[1] !== undefined))'
        : '',
    }),
  );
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
  // AI modified: the paired backend owns registration, migrations, schema rules and DTO names.
  const generator = backend.path('scripts/paired-module.mjs');
  if (!existsSync(generator))
    throw Error(
      'Update gnester-lite to a version with scripts/paired-module.mjs before using --with-backend.',
    );
  const { stagePairedModule } = await import(pathToFileURL(generator).href);
  await stagePairedModule(backend, {
    name,
    subject,
    fields,
    label,
    crud,
    withDataScope,
    validation,
    force: values.force,
    wiring: values['apply-backend-wiring'],
  });
} else if (values['apply-backend-wiring'])
  throw Error('--apply-backend-wiring requires --with-backend');
// AI modified: preview and apply stage the same readable files, including route registration.
for (const [path, change] of project.files) {
  const { code, errors } = await format(path, change.after, { singleQuote: true });
  if (errors.length) throw Error('Cannot format ' + path + ': ' + errors[0].message);
  project.write(path, code);
}
applyChanges(projects, !values['dry-run']);
