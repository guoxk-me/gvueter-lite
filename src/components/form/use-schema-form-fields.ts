import { shallowRef, toRaw, watch, type Ref } from 'vue';
import { useAppI18n } from '@/locales';
import { readField } from './field-path';
import type { FormField, FormCrossRule, FieldState, FieldPath } from './types';
export function useSchemaFormFields<T extends object>(
  props: { active: boolean; fields: readonly FormField<T>[]; rules?: readonly FormCrossRule<T>[] },
  values: Readonly<Ref<T>>,
  isSubmitting: Readonly<Ref<boolean>>,
  revision: () => number,
  isAlive: () => boolean,
) {
  const { t } = useAppI18n();
  const errors = shallowRef<Record<string, string[]>>({});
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
  async function checkField(field: FormField<T>) {
    if (!participates(field)) {
      errors.value = { ...errors.value, [field.name]: [] };
      return;
    }
    const before = revision();
    const currentValue = readField(values.value, field.name);
    const builtInErrors: string[] = [];
    if (field.control === 'upload' && drafts.value.has(field.name))
      builtInErrors.push(t('form.upload.pendingError'));
    if (field.control === 'number' && drafts.value.has(field.name)) {
      builtInErrors.push(t('form.number.invalid'));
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
      !props.fields.some((field) => {
        if (!drafts.value.has(field.name)) return false;
        // AI modified: an included upload must finish committing even if editing is locked.
        if (field.control === 'upload')
          return (
            (!state(field.hidden) || field.submitWhenHidden) &&
            (!state(field.disabled) || field.submitWhenDisabled)
          );
        return participates(field);
      })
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
