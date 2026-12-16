import { readField, omitField } from './field-path';
import type { FormField, FieldPath, UploadedFileItem } from './types';
import type { RuntimeFormField } from './SchemaFieldControl.vue';
// AI modified: evaluate submission rules against the intact row before omitting fields from its copy.
export function omitInactiveFields(
  model: object,
  submission: object,
  fields: readonly RuntimeFormField[],
) {
  const row = model as Readonly<Record<string, unknown>>;
  for (const field of fields) {
    const hidden = typeof field.hidden === 'function' ? field.hidden(row) : field.hidden;
    const disabled = typeof field.disabled === 'function' ? field.disabled(row) : field.disabled;
    if ((hidden && !field.submitWhenHidden) || (disabled && !field.submitWhenDisabled)) {
      omitField(submission, field.name);
    }
  }
}
export type RuntimeFieldValue =
  | string
  | number
  | boolean
  | null
  | readonly string[]
  | readonly number[]
  | readonly UploadedFileItem[];
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
function isNumberArray(value: unknown): value is readonly number[] {
  return Array.isArray(value) && value.every((item) => isFiniteNumber(item));
}
export function isValidValueForControl(
  control: RuntimeFormField['control'],
  value: unknown,
): boolean {
  // AI modified: form snapshots hold uploaded descriptors, never File objects or pending requests.
  if (control === 'upload')
    return (
      Array.isArray(value) &&
      value.every(
        (file: unknown) =>
          !!file &&
          typeof file === 'object' &&
          'id' in file &&
          typeof file.id === 'string' &&
          'name' in file &&
          typeof file.name === 'string',
      )
    );
  if (control === 'switch' || control === 'checkbox') return typeof value === 'boolean';
  if (control === 'number') return value === null || isFiniteNumber(value);
  if (control === 'radio-group') {
    return value === null || typeof value === 'string' || isFiniteNumber(value);
  }
  if (control === 'custom' && typeof value === 'boolean') return true;
  if (control === 'select' || control === 'custom') {
    return (
      value === null ||
      typeof value === 'string' ||
      isFiniteNumber(value) ||
      isStringArray(value) ||
      isNumberArray(value)
    );
  }
  if (control === 'multi-select' || control === 'checkbox-group') {
    return isStringArray(value) || isNumberArray(value);
  }
  if (control === 'date' || control === 'time' || control === 'datetime') {
    return value === null || typeof value === 'string';
  }
  return typeof value === 'string';
}
export function isCompatibleFieldValue<T extends object>(
  initial: T,
  field: FormField<T>,
  next: unknown,
): boolean {
  if (!isValidValueForControl(field.control, next)) return false;
  const expected = readField(initial, field.name);
  if (field.control === 'custom')
    return (
      expected === null ||
      next === null ||
      (Array.isArray(expected) ? Array.isArray(next) : typeof expected === typeof next)
    );
  if (field.control === 'upload') return Array.isArray(expected);
  if (Array.isArray(expected)) {
    if (!Array.isArray(next)) return false;
    if (
      field.control === 'select' ||
      field.control === 'multi-select' ||
      field.control === 'checkbox-group'
    ) {
      const opts = field.props.options ?? [];
      const hasNumberOption =
        expected.some((item) => typeof item === 'number') ||
        opts.some((opt) => typeof opt !== 'string' && typeof opt.value === 'number');
      return hasNumberOption ? isNumberArray(next) : isStringArray(next) || isNumberArray(next);
    }
    return isStringArray(next) || isNumberArray(next);
  }
  if (field.control === 'number') {
    return next === null || isFiniteNumber(next);
  }
  if (field.control === 'date' || field.control === 'time' || field.control === 'datetime') {
    return next === null || typeof next === 'string';
  }
  if (field.control === 'radio-group') {
    const hasNumberOption =
      typeof expected === 'number' ||
      field.props.options.some((opt) => typeof opt !== 'string' && typeof opt.value === 'number');
    return hasNumberOption
      ? next === null || isFiniteNumber(next)
      : next === null || typeof next === 'string';
  }
  if (field.control === 'select') {
    const hasNumberOption =
      typeof expected === 'number' ||
      (field.props.options?.some(
        (opt) => typeof opt !== 'string' && typeof opt.value === 'number',
      ) ??
        false);
    if (hasNumberOption) {
      return next === null || isFiniteNumber(next);
    }
    if (field.props.optionsSource && expected === null) {
      return next === null || typeof next === 'string' || isFiniteNumber(next);
    }
    return next === null || typeof next === 'string';
  }
  return typeof next === typeof expected;
}
export function emptyValueForField<T extends object>(
  initial: T,
  field: FormField<T>,
): RuntimeFieldValue {
  const initialVal = readField(initial, field.name);
  // AI modified: a custom renderer owns its editing semantics; restore its declared initial value on dependency changes.
  if (field.control === 'custom') return initialVal as RuntimeFieldValue;
  if (field.control === 'switch' || field.control === 'checkbox') return false;
  if (field.control === 'upload') return [];
  if (field.control === 'number') return null;
  if (field.control === 'multi-select' || field.control === 'checkbox-group') {
    return [];
  }
  if (field.control === 'radio-group') {
    const hasNumberOption =
      typeof initialVal === 'number' ||
      field.props.options.some((opt) => typeof opt !== 'string' && typeof opt.value === 'number');
    return field.props.nullable || initialVal === null || hasNumberOption ? null : '';
  }
  if (field.control === 'select') {
    if (Array.isArray(initialVal)) return [];
    const hasNumberOption =
      typeof initialVal === 'number' ||
      (field.props.options?.some(
        (opt) => typeof opt !== 'string' && typeof opt.value === 'number',
      ) ??
        false);
    if (field.props.nullable || initialVal === null || hasNumberOption) return null;
    return '';
  }
  if (field.control === 'date' || field.control === 'time' || field.control === 'datetime') {
    return field.props?.nullable || initialVal === null ? null : '';
  }
  return '';
}
export function shouldClearOnDependency<T extends object>(
  field: FormField<T>,
  changedPath: string,
): boolean {
  if (!field.dependencies?.includes(changedPath as FieldPath<T>)) return false;
  if (!field.clearOnDependencyChange) return false;
  if (field.clearOnDependencyChange === true) return true;
  return field.clearOnDependencyChange.includes(changedPath as FieldPath<T>);
}
