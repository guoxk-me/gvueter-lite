import { readFileSync } from 'node:fs';
import { z } from 'zod';

const caption = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\r\n]+$/);
const field = z.strictObject({
  key: z.string().regex(/^[a-z][a-zA-Z0-9]{0,62}$/),
  type: z.enum(['string', 'number', 'boolean', 'enum', 'date', 'image', 'relation']),
  label: caption.optional(),
  labelEn: caption.optional(),
  required: z.boolean().optional(),
  filter: z.boolean().optional(),
  options: z
    .array(
      z.strictObject({
        value: z.string().regex(/^[a-zA-Z0-9_-]{1,255}$/),
        label: caption,
        labelEn: caption.optional(),
      }),
    )
    .min(1)
    .optional(),
});
const config = z.strictObject({
  name: z.string(),
  label: caption,
  labelEn: caption.optional(),
  subject: z.string(),
  group: z.string().optional(),
  groupLabel: caption.optional(),
  groupLabelEn: caption.optional(),
  fields: z.array(field).min(1).max(64),
  mock: z.boolean().optional(),
  withTest: z.boolean().optional(),
  withAi: z.boolean().optional(),
  crudPermissions: z.boolean().optional(),
});

// AI modified: configuration describes a module, never filesystem or backend write permissions.
export function readModuleOptions(cli) {
  if (!cli.config) return cli;
  if (cli.fields) throw Error('Choose either --config or --fields');
  const spec = config.parse(JSON.parse(readFileSync(cli.config, 'utf8')));
  return {
    ...spec,
    'label-en': spec.labelEn,
    'with-test': spec.withTest,
    'with-ai': spec.withAi,
    'crud-permissions': spec.crudPermissions,
    ...cli,
  };
}

export function readFields(definition, filters, withDataScope) {
  const reserved = new Set([
    'id',
    'actions',
    'constructor',
    'prototype',
    'toString',
    '__proto__',
    'page',
    'pageSize',
  ]);
  if (withDataScope) {
    reserved.add('createdByUserId');
    reserved.add('departmentId');
  }
  const requested = new Set(filters?.split(',').map((key) => key.trim()));
  const entries = Array.isArray(definition)
    ? definition
    : definition.split(',').map((part) => {
        const match =
          /^([a-z][a-zA-Z0-9]{0,62}):(string|number|boolean|date|image|enum\(([a-zA-Z0-9_-]+(?:\|[a-zA-Z0-9_-]+)*)\))(:required)?$/.exec(
            part.trim(),
          );
        if (!match) throw Error('Invalid or duplicate field: ' + part);
        return field.parse({
          key: match[1],
          type: match[3] ? 'enum' : match[2],
          options: match[3]?.split('|').map((value) => ({ value, label: value })),
          required: !!match[4],
        });
      });
  if (!entries.length || entries.length > 64) throw Error('Choose between one and 64 fields.');
  const fields = entries.map((entry) => {
    const { key, options, type: kind } = entry;
    if (reserved.has(key)) throw Error('Invalid or duplicate field: ' + key);
    reserved.add(key);
    const choices = options?.map((option) => option.value);
    if (
      ['enum', 'relation'].includes(kind) !== !!choices ||
      (choices && new Set(choices).size !== choices.length)
    )
      throw Error('Only enum and relation fields require distinct options: ' + key);
    const filter = requested.delete(key) || entry.filter;
    if (filter && !['string', 'enum', 'relation', 'date'].includes(kind))
      throw Error('Unsupported filter: ' + key);
    return {
      ...entry,
      kind,
      type: choices ? 'enum' : ['image', 'date'].includes(kind) ? 'string' : kind,
      choices,
      filter,
    };
  });
  if (requested.size) throw Error('Unknown filter: ' + [...requested].join(','));
  return fields;
}

// AI modified: keep page translations inside its lazy route and out of the login bundle.
export function fieldMessages(fields, english) {
  const title = (entry) => (english && entry.labelEn) || entry.label || entry.key;
  return Object.fromEntries(
    fields.map((field) => [
      field.key,
      {
        label: title(field),
        ...(field.options
          ? {
              options: field.options.map((option) => ({
                value: option.value,
                label: title(option),
              })),
            }
          : {}),
      },
    ]),
  );
}

// AI modified: use identical date and image rules in the browser and generated service.
export function validation(field, expression) {
  const text = expression + '.trim()';
  if (field.kind === 'date')
    return (
      '(' +
      text +
      " === '' || (/^\\d{4}-\\d{2}-\\d{2}$/.test(" +
      text +
      ') && Number.isFinite(Date.parse(' +
      text +
      ')) && new Date(' +
      text +
      ').toISOString().slice(0,10) === ' +
      text +
      '))'
    );
  if (field.kind === 'image')
    return (
      '(' +
      text +
      " === '' || (/^(?:https?:\\/\\/|\\/(?![/\\\\]))/i.test(" +
      text +
      ') && URL.canParse(' +
      text +
      ", 'https://example.org')))"
    );
  return '';
}
