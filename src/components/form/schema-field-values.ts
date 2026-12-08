import { readField, omitField } from './field-path';
import type {
  DateTimeRangeValue,
  FormField,
  NumberRangeValue,
  UploadedFileItem,
  FieldPath,
} from './types';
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
    } else if (field.control === 'field-array') {
      const rows = readField(model, field.name);
      const submittedRows = readField(submission, field.name);
      if (isObjectArray(rows) && isObjectArray(submittedRows)) {
        rows.forEach((child, index) =>
          omitInactiveFields(
            child,
            submittedRows[index]!,
            field.props?.itemFields as readonly RuntimeFormField[],
          ),
        );
      }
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
  | readonly UploadedFileItem[]
  | readonly Record<string, unknown>[]
  | NumberRangeValue
  | DateTimeRangeValue;
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
function isNumberArray(value: unknown): value is readonly number[] {
  return Array.isArray(value) && value.every((item) => isFiniteNumber(item));
}
export function isObjectArray(value: unknown): value is readonly Record<string, unknown>[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'object' && item !== null && !Array.isArray(item))
  );
}
export function isDateTimeRange(value: unknown): value is DateTimeRangeValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    'start' in value &&
    'end' in value &&
    (value.start === null || typeof value.start === 'string') &&
    (value.end === null || typeof value.end === 'string')
  );
}
export function isNumberRange(value: unknown): value is NumberRangeValue {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  if (!('min' in candidate) || !('max' in candidate)) return false;
  const minValid = candidate.min === null || isFiniteNumber(candidate.min);
  const maxValid = candidate.max === null || isFiniteNumber(candidate.max);
  return minValid && maxValid;
}
export function isValidValueForControl(
  control: RuntimeFormField['control'],
  value: unknown,
): boolean {
  if (control === 'switch' || control === 'checkbox') return typeof value === 'boolean';
  if (control === 'number' || control === 'slider') return value === null || isFiniteNumber(value);
  if (control === 'radio-group') {
    return value === null || typeof value === 'string' || isFiniteNumber(value);
  }
  if (control === 'select' || control === 'tree-select') {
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
  if (control === 'tags-input') return isStringArray(value);
  if (control === 'upload' || control === 'field-array') return isObjectArray(value);
  if (control === 'date' || control === 'time' || control === 'datetime') {
    return value === null || typeof value === 'string';
  }
  if (control === 'datetime-range') return isDateTimeRange(value);
  if (control === 'cascader') return isStringArray(value) || isNumberArray(value);
  if (control === 'number-range') return isNumberRange(value);
  return typeof value === 'string';
}
export function isCompatibleFieldValue<T extends object>(
  initial: T,
  field: FormField<T>,
  next: unknown,
): boolean {
  if (!isValidValueForControl(field.control, next)) return false;
  const expected = readField(initial, field.name);
  if (field.control === 'upload' || field.control === 'field-array') {
    return isObjectArray(next);
  }
  if (field.control === 'tags-input') return isStringArray(next);
  if (field.control === 'cascader') {
    const key = field.props.nodes[0]?.value ?? (Array.isArray(expected) ? expected[0] : undefined);
    return typeof key === 'number'
      ? isNumberArray(next)
      : typeof key === 'string'
        ? isStringArray(next)
        : isStringArray(next) || isNumberArray(next);
  }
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
  if (field.control === 'datetime-range') return isDateTimeRange(next);
  if (isNumberRange(expected)) return isNumberRange(next);
  if (field.control === 'number' || field.control === 'slider') {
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
  if (field.control === 'tree-select') {
    return next === null || typeof next === 'string' || isFiniteNumber(next);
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
  if (field.control === 'switch' || field.control === 'checkbox') return false;
  if (field.control === 'number') return null;
  if (field.control === 'slider') return initialVal === null ? null : (field.props?.min ?? 0);
  if (field.control === 'datetime-range') return { start: null, end: null };
  if (field.control === 'cascader') return [];
  if (field.control === 'number-range') return { min: null, max: null };
  if (
    field.control === 'multi-select' ||
    field.control === 'checkbox-group' ||
    field.control === 'tags-input' ||
    field.control === 'upload' ||
    field.control === 'field-array'
  ) {
    return [];
  }
  if (field.control === 'tree-select') {
    return Array.isArray(initialVal) ? [] : null;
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
