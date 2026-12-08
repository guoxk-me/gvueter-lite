import { shallowRef, toRaw, watch, type Ref } from 'vue';
import { useAppI18n } from '@/locales';
import { readField } from './field-path';
import type { FormField, FormCrossRule, FieldState, FieldPath } from './types';
import { cascaderLevels } from './cascader';
import type { TreeOptionNode, SelectOptionValue } from './types';
import { isObjectArray, isNumberRange, isDateTimeRange } from './schema-field-values';
import type { RuntimeFormField } from './SchemaFieldControl.vue';
export function useSchemaFormFields<T extends object>(
  props: { active: boolean; fields: readonly FormField<T>[]; rules?: readonly FormCrossRule<T>[] },
  values: Readonly<Ref<T>>,
  isSubmitting: Readonly<Ref<boolean>>,
  revision: () => number,
  isAlive: () => boolean,
) {
  const { t } = useAppI18n();
  const errors = shallowRef<Record<string, string[]>>({});
  const arrayErrors = shallowRef<Record<string, Record<string, string[]>>>({});
  const crossErrors = shallowRef<Record<string, string[]>>({});
  const serverErrors = shallowRef<Record<string, string>>({});
  const touched = shallowRef<ReadonlySet<string>>(new Set());
  const drafts = shallowRef<ReadonlySet<string>>(new Set());
  function state(condition?: FieldState<T>): boolean {
    return typeof condition === 'function' ? condition(values.value) : Boolean(condition);
  }
  function canEdit(field: FormField<T>) {
    return (
      props.active &&
      !isSubmitting.value &&
      !state(field.hidden) &&
      !state(field.disabled) &&
      !state(field.readonly)
    );
  }
  function participates(field: FormField<T>) {
    return !state(field.hidden) && !state(field.disabled) && !state(field.readonly);
  }
  function shouldRunCrossRule(rule: FormCrossRule<T>): boolean {
    const targetField = props.fields.find((field) => field.name === rule.target);
    if (!targetField || !participates(targetField)) return false;
    if (rule.whenDependencyHiddenOrDisabled === 'skip') {
      for (const depName of rule.dependencies) {
        const depField = props.fields.find((field) => field.name === depName);
        if (depField && (state(depField.hidden) || state(depField.disabled))) return false;
      }
    }
    return true;
  }
  async function checkCrossRules(targets?: ReadonlySet<string>) {
    const activeRules = props.rules ?? [];
    if (!activeRules.length) {
      if (Object.keys(crossErrors.value).length) crossErrors.value = {};
      return;
    }
    const before = revision();
    const relevantRules = targets
      ? activeRules.filter((rule) => targets.has(rule.target))
      : activeRules;
    const nextByTarget = new Map<string, string[]>();
    const touchedTargets = targets
      ? new Set(targets)
      : new Set(activeRules.map((rule) => rule.target));
    for (const target of touchedTargets) nextByTarget.set(target, []);

    await Promise.all(
      relevantRules.map(async (rule) => {
        if (!shouldRunCrossRule(rule)) return;
        const issue = await rule.validate(values.value);
        if (!isAlive() || before !== revision()) return;
        if (typeof issue === 'string' && issue.length > 0) {
          nextByTarget.get(rule.target)?.push(issue);
        }
      }),
    );
    if (!isAlive() || before !== revision()) return;
    const merged = targets ? { ...crossErrors.value } : {};
    for (const [target, messages] of nextByTarget.entries()) {
      merged[target] = messages;
    }
    crossErrors.value = merged;
  }
  function crossTargetsForField(fieldName: string): Set<string> {
    const targets = new Set<string>();
    for (const rule of props.rules ?? []) {
      if (rule.target === fieldName || rule.dependencies.includes(fieldName as FieldPath<T>)) {
        if (touched.value.has(rule.target) || (crossErrors.value[rule.target]?.length ?? 0) > 0) {
          targets.add(rule.target);
        }
      }
    }
    return targets;
  }
  // AI modified: nested rows and top-level filters enforce the same path and interval rules.
  function selectionErrors(
    control: string,
    value: unknown,
    nodes?: readonly TreeOptionNode<SelectOptionValue>[],
  ): string[] {
    if (control === 'datetime-range' && isDateTimeRange(value) && value.start && value.end) {
      const start = value.start.replace('T', ' ').padEnd(19, ':00');
      const end = value.end.replace('T', ' ').padEnd(19, ':00');
      if (end < start) return [t('form.datetime.invalidOrder')];
    }
    if (control === 'cascader' && Array.isArray(value) && value.length && nodes) {
      const levels = cascaderLevels(nodes, value);
      if (
        levels.length !== value.length ||
        levels.some((level) => !level.selected || level.selected.disabled)
      )
        return [t('form.cascader.incomplete')];
    }
    return [];
  }
  // AI modified: validate row controls rendered through the shared dispatcher, including child arrays.
  async function checkArrayRows(
    rows: readonly Record<string, unknown>[],
    fields: readonly RuntimeFormField[],
    before: number,
    path = '',
    errors: Record<string, string[]> = {},
  ): Promise<boolean> {
    let hasErrors = false;
    for (const [index, row] of rows.entries()) {
      for (const field of fields) {
        if (
          [field.hidden, field.disabled, field.readonly].some((state) =>
            typeof state === 'function' ? state(row) : state,
          )
        )
          continue;
        const fieldPath = `${path}${index}.${field.name}`;
        const value = readField(row, field.name);
        const fieldErrors = selectionErrors(
          field.control,
          value,
          field.props?.nodes as readonly TreeOptionNode<SelectOptionValue>[] | undefined,
        );
        if (field.control === 'field-array' && isObjectArray(value)) {
          const nestedFields = field.props?.itemFields as readonly RuntimeFormField[];
          if (await checkArrayRows(value, nestedFields, before, `${fieldPath}.`, errors)) {
            fieldErrors.push(t('form.array.invalidItems'));
          }
        }
        if (field.rule && !fieldErrors.length) {
          const result = await toRaw(field.rule)['~standard'].validate(value);
          fieldErrors.push(...(result.issues?.map((issue) => issue.message) ?? []));
        }
        if (!isAlive() || before !== revision()) return false;
        if (fieldErrors.length) {
          errors[fieldPath] = fieldErrors;
          hasErrors = true;
        }
      }
    }
    return hasErrors;
  }
  async function checkField(field: FormField<T>) {
    if (!participates(field)) {
      errors.value = { ...errors.value, [field.name]: [] };
      if (arrayErrors.value[field.name]) {
        const nextArr = { ...arrayErrors.value };
        delete nextArr[field.name];
        arrayErrors.value = nextArr;
      }
      return;
    }
    const before = revision();
    const currentValue = readField(values.value, field.name);
    const builtInErrors = selectionErrors(
      field.control,
      currentValue,
      field.control === 'cascader' ? field.props.nodes : undefined,
    );
    if (
      (field.control === 'number' || field.control === 'number-range') &&
      drafts.value.has(field.name)
    ) {
      builtInErrors.push(t('form.number.invalid'));
    }
    if (field.control === 'pin-input' && drafts.value.has(field.name)) {
      builtInErrors.push(t('form.pinInvalid'));
    }
    if (field.control === 'upload' && drafts.value.has(field.name)) {
      builtInErrors.push(t('form.upload.pendingError'));
    }
    if (
      field.control === 'number-range' &&
      isNumberRange(currentValue) &&
      currentValue.min !== null &&
      currentValue.max !== null &&
      currentValue.min > currentValue.max
    ) {
      builtInErrors.push(t('form.numberRange.invalidOrder'));
    }
    if (field.control === 'field-array' && isObjectArray(currentValue)) {
      const itemErrors: Record<string, string[]> = {};
      const itemFields = field.props.itemFields as unknown as readonly RuntimeFormField[];
      const hasItemError = await checkArrayRows(currentValue, itemFields, before, '', itemErrors);
      if (!isAlive() || before !== revision()) return;
      arrayErrors.value = { ...arrayErrors.value, [field.name]: itemErrors };
      // AI modified: row drafts already show their own error and block Save through the draft guard.
      if (hasItemError) builtInErrors.push(t('form.array.invalidItems'));
    }
    // AI modified: schemas supplied inside reactive field configs retain non-proxy Zod internals.
    const issues =
      builtInErrors.length === 0 && field.rule
        ? (await toRaw(field.rule)['~standard'].validate(currentValue)).issues
        : undefined;
    if (!isAlive() || before !== revision()) return;
    errors.value = {
      ...errors.value,
      [field.name]: [...builtInErrors, ...(issues?.map((issue) => issue.message) ?? [])],
    };
  }
  function fieldErrorList(name: string): string[] {
    return [
      ...(errors.value[name] ?? []),
      ...(crossErrors.value[name] ?? []),
      ...(serverErrors.value[name] ? [serverErrors.value[name]!] : []),
    ];
  }
  async function validate() {
    if (!isAlive() || !props.active) return false;
    await Promise.all([Promise.all(props.fields.map(checkField)), checkCrossRules()]);
    return (
      // AI modified: errors belonging to removed schema fields cannot block a valid submission.
      props.fields.every((field) => !errors.value[field.name]?.length) &&
      Object.values(crossErrors.value).every((messages) => !messages.length) &&
      !props.fields.some((field) => participates(field) && drafts.value.has(field.name))
    );
  }
  watch(
    () =>
      props.fields.map((field) => [
        field.name,
        participates(field),
        state(field.hidden),
        state(field.disabled),
      ]),
    () => {
      let nextCross: Record<string, string[]> | null = null;
      for (const field of props.fields)
        if (!participates(field)) {
          errors.value = { ...errors.value, [field.name]: [] };
          if (crossErrors.value[field.name]?.length) {
            nextCross = { ...(nextCross ?? crossErrors.value), [field.name]: [] };
          }
          const remaining = { ...serverErrors.value };
          delete remaining[field.name];
          serverErrors.value = remaining;
        }
      for (const rule of props.rules ?? []) {
        if (!shouldRunCrossRule(rule) && (crossErrors.value[rule.target]?.length ?? 0) > 0) {
          nextCross = { ...(nextCross ?? crossErrors.value), [rule.target]: [] };
        }
      }
      if (nextCross) crossErrors.value = nextCross;
    },
  );
  return {
    errors,
    arrayErrors,
    crossErrors,
    serverErrors,
    touched,
    drafts,
    state,
    canEdit,
    participates,
    checkField,
    checkCrossRules,
    crossTargetsForField,
    fieldErrorList,
    validate,
  };
}
