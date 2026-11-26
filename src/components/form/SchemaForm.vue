<script setup lang="ts" generic="T extends object, F extends readonly FormField<T>[], R = unknown">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  readonly,
  shallowRef,
  toRaw,
  useId,
  useSlots,
  useTemplateRef,
  watch,
  type VNodeChild,
} from 'vue';

import { FieldGroup, Field, FieldLabel, FieldDescription } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { X } from '@lucide/vue';

import { useForm } from '@tanstack/vue-form';
import { cn } from 'cn';
import { ApiError } from '@/http/api-error';
import { copySnapshot, snapshotKey } from '@/composables/state-snapshot';
import { useAppI18n } from '@/locales';
import DiscardDialog from '@/components/modal/DiscardDialog.vue';
import FormSelectField from './FormSelectField.vue';
import FormDateField from './FormDateField.vue';
import FormNumberRangeField from './FormNumberRangeField.vue';
import FormPasswordField from './FormPasswordField.vue';
import FormNumberField from './FormNumberField.vue';
import { readField, omitField, writeField } from './field-path';
import type {
  FormSlots,
  FormField,
  FormGroup,
  FormColumns,
  FieldColSpan,
  FormCrossRule,
  FieldState,
  FieldContext,
  NumberRangeValue,
  SubmitValues,
  SubmitOutcome,
  GuardOutcome,
  FieldPath,
} from './types';

const props = withDefaults(
  defineProps<{
    initialValues: T;
    fields: F;
    submit?: (values: SubmitValues<T, F>) => R | Promise<R>;
    active?: boolean;
    blocked?: boolean;
    protectReset?: boolean;
    submitLabel?: string;
    collapsedCount?: number;
    defaultClearable?: boolean;
    columns?: FormColumns;
    groups?: readonly FormGroup[];
    rules?: readonly FormCrossRule<T>[];
  }>(),
  { active: true, blocked: false, protectReset: true, defaultClearable: false, columns: 1 },
);
const { t } = useAppI18n();
const resolvedSubmitLabel = computed(() => props.submitLabel ?? t('common.save'));
const emit = defineEmits<{
  saved: [saved: R];
  validationFailed: [fieldName?: string];
}>();
defineSlots<FormSlots<T, R>>();
const slots = useSlots();
const initial = copySnapshot(props.initialValues);
// AI modified: retain field-level baselines so one restored filter does not accept other drafts.
const baseline = shallowRef(copySnapshot(initial));
const errors = shallowRef<Record<string, string[]>>({});
const crossErrors = shallowRef<Record<string, string[]>>({});
const serverErrors = shallowRef<Record<string, string>>({});
const touched = shallowRef<ReadonlySet<string>>(new Set());
const drafts = shallowRef<ReadonlySet<string>>(new Set());
const message = shallowRef('');
const isSubmitting = shallowRef(false);
// AI modified: a verified unknown write must not allow the same editor to replay its submission.
const hasUnknownOutcome = shallowRef(false);
const confirmation = useTemplateRef('confirmation');
const focusHandlers = new Map<string, () => void>();
const formId = useId();
let alive = true;
let revision = 0;
let outcome: SubmitOutcome<R> = { status: 'not-executed' };
// AI modified: TanStack owns the only business-value tree; presentation errors never mirror values.
const form = useForm({
  defaultValues: initial as Record<string, unknown>,
  onSubmit: async () => {
    if (!props.submit) {
      outcome = { status: 'not-executed' };
      return;
    }
    const snapshot = copySnapshot(values.value);
    for (const field of props.fields) {
      if (
        (state(field.hidden) && !field.submitWhenHidden) ||
        (state(field.disabled) && !field.submitWhenDisabled)
      )
        omitField(snapshot, field.name);
    }
    const saved = await props.submit(snapshot as SubmitValues<T, F>);
    outcome = { status: 'success', saved };
  },
});
const engineValues = form.useSelector((state) => state.values);
const values = computed(() => engineValues.value as T);
const dirtyFieldNames = computed<readonly string[]>(() =>
  props.fields
    .filter(
      (field) =>
        drafts.value.has(field.name) ||
        snapshotKey(readField(values.value, field.name)) !==
          snapshotKey(readField(baseline.value, field.name)),
    )
    .map((field) => field.name),
);
const isDirty = computed(
  () => drafts.value.size > 0 || snapshotKey(values.value) !== snapshotKey(baseline.value),
);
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
  const before = revision;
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
      if (!alive || before !== revision) return;
      if (typeof issue === 'string' && issue.length > 0) {
        nextByTarget.get(rule.target)?.push(issue);
      }
    }),
  );
  if (!alive || before !== revision) return;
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
  const before = revision;
  const currentValue = readField(values.value, field.name);
  const builtInErrors: string[] = [];
  if (field.control === 'number' && drafts.value.has(field.name)) {
    builtInErrors.push(t('form.number.invalid'));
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
  // AI modified: schemas supplied inside reactive field configs retain non-proxy Zod internals.
  const issues =
    builtInErrors.length === 0 && field.rule
      ? (await toRaw(field.rule)['~standard'].validate(currentValue)).issues
      : undefined;
  if (!alive || before !== revision) return;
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
  if (!alive || !props.active) return false;
  await Promise.all([Promise.all(props.fields.map(checkField)), checkCrossRules()]);
  return (
    Object.values(errors.value).every((messages) => !messages.length) &&
    Object.values(crossErrors.value).every((messages) => !messages.length) &&
    !props.fields.some((field) => participates(field) && drafts.value.has(field.name))
  );
}
function focusField(name: FieldPath<T>): boolean {
  const field = props.fields.find((entry) => entry.name === name);
  if (!field || !canEdit(field)) return false;
  const focus = focusHandlers.get(name);
  if (!focus) return false;
  focus();
  return true;
}
async function submit(): Promise<SubmitOutcome<R>> {
  if (!alive || !props.active || props.blocked || hasUnknownOutcome.value || isSubmitting.value)
    return { status: 'not-executed' };
  isSubmitting.value = true;
  message.value = '';
  outcome = { status: 'not-executed' };
  const run = revision;
  try {
    const valid = await validate();
    if (!alive || !props.active || run !== revision) return { status: 'not-executed' };
    if (!valid) {
      // Temporarily release the interaction lock so error focus uses the ordinary editable predicate.
      isSubmitting.value = false;
      const first = orderedVisibleFields.value.find(
        (field) =>
          participates(field) &&
          (errors.value[field.name]?.length ||
            crossErrors.value[field.name]?.length ||
            drafts.value.has(field.name)),
      );
      // AI modified: notify hosts (e.g. collapsed filter bars) before focusing the first invalid field.
      emit('validationFailed', first?.name);
      await nextTick();
      if (!first || !focusField(first.name)) message.value = t('form.checkErrors');
      return { status: 'validation-failed' };
    }
    await form.handleSubmit();
    if (!alive || !props.active || run !== revision) return { status: 'not-executed' };
    // The engine invokes onSubmit indirectly; TypeScript cannot track that callback assignment.
    const submitted = outcome as SubmitOutcome<R>;
    if (submitted.status === 'success') {
      baseline.value = copySnapshot(values.value);
      drafts.value = new Set();
      // Success cleanup is independent from consumers' notification callbacks.
      try {
        emit('saved', submitted.saved);
      } catch {
        message.value = t('form.savedSuccess');
      }
    }
    return submitted;
  } catch (error) {
    if (!alive || run !== revision) return { status: 'not-executed' };
    const failure =
      error instanceof ApiError
        ? error
        : new ApiError({ message: t('form.saveFailed'), kind: 'contract' });
    const fieldErrors: Record<string, string> = {};
    const unlocated: string[] = [];
    for (const [name, text] of Object.entries(failure.fieldErrors)) {
      if (props.fields.some((field) => field.name === name && participates(field)))
        fieldErrors[name] = text;
      else unlocated.push(text);
    }
    if (failure.kind === 'unknown') hasUnknownOutcome.value = true;
    serverErrors.value = fieldErrors;
    message.value = unlocated.length
      ? unlocated.join('；')
      : Object.keys(fieldErrors).length
        ? ''
        : failure.message;
    const first = orderedVisibleFields.value.find(
      (field) => fieldErrors[field.name] && participates(field),
    );
    if (first) {
      // AI modified: server field failures use the same editable-focus policy as local validation.
      isSubmitting.value = false;
      await nextTick();
      if (alive && props.active && run === revision) focusField(first.name);
    }
    return {
      status:
        failure.kind === 'unknown'
          ? 'unknown'
          : failure.kind === 'not-executed'
            ? 'not-executed'
            : 'failed',
    };
  } finally {
    if (alive) isSubmitting.value = false;
  }
}
async function reset(): Promise<GuardOutcome> {
  if (!alive || !props.active || isSubmitting.value) return { status: 'blocked' };
  if (props.protectReset && isDirty.value && !(await confirmation.value?.ask()))
    return { status: 'cancelled' };
  if (!alive || !props.active || isSubmitting.value) return { status: 'blocked' };
  revision++;
  form.reset(copySnapshot(initial) as Record<string, unknown>);
  baseline.value = copySnapshot(initial);
  errors.value = {};
  crossErrors.value = {};
  serverErrors.value = {};
  drafts.value = new Set();
  touched.value = new Set();
  message.value = hasUnknownOutcome.value ? t('form.unknownOutcomeLocked') : '';
  return { status: 'completed' };
}
// AI modified: removing one applied filter must preserve all other unsubmitted edits.
function restoreField(name: string): boolean {
  const field = props.fields.find((entry) => entry.name === name);
  if (
    !alive ||
    !props.active ||
    props.blocked ||
    isSubmitting.value ||
    hasUnknownOutcome.value ||
    (props.protectReset && isDirty.value) ||
    !field ||
    state(field.disabled) ||
    state(field.readonly)
  )
    return false;
  const original = copySnapshot(readField(initial, name));
  const nextBaseline = copySnapshot(baseline.value);
  if (!writeField(nextBaseline, name, original)) return false;
  revision++;
  form.setFieldValue(name, copySnapshot(original));
  baseline.value = nextBaseline;
  errors.value = { ...errors.value, [name]: [] };
  crossErrors.value = { ...crossErrors.value, [name]: [] };
  serverErrors.value = { ...serverErrors.value, [name]: '' };
  drafts.value = new Set([...drafts.value].filter((path) => path !== name));
  touched.value = new Set([...touched.value].filter((path) => path !== name));
  return true;
}
// AI modified: external URL sync restores declared search fields while preserving undeclared drafts.
function syncField(name: string, value: unknown): boolean {
  const field = props.fields.find((entry) => entry.name === name);
  if (!alive || !field || !isCompatibleFieldValue(field, value)) return false;
  const nextValue = copySnapshot(value);
  const nextBaseline = copySnapshot(baseline.value);
  if (!writeField(nextBaseline, name, nextValue)) return false;
  revision++;
  form.setFieldValue(name, copySnapshot(nextValue));
  baseline.value = nextBaseline;
  errors.value = { ...errors.value, [name]: [] };
  crossErrors.value = { ...crossErrors.value, [name]: [] };
  serverErrors.value = { ...serverErrors.value, [name]: '' };
  drafts.value = new Set([...drafts.value].filter((path) => path !== name));
  touched.value = new Set([...touched.value].filter((path) => path !== name));
  return true;
}
type RuntimeFieldValue =
  | string
  | number
  | boolean
  | null
  | readonly string[]
  | readonly number[]
  | NumberRangeValue;
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
function isNumberArray(value: unknown): value is readonly number[] {
  return Array.isArray(value) && value.every((item) => isFiniteNumber(item));
}
function isNumberRange(value: unknown): value is NumberRangeValue {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  if (!('min' in candidate) || !('max' in candidate)) return false;
  const minValid = candidate.min === null || isFiniteNumber(candidate.min);
  const maxValid = candidate.max === null || isFiniteNumber(candidate.max);
  return minValid && maxValid;
}
function isValidValueForControl(control: FormField<T>['control'], value: unknown): boolean {
  if (control === 'switch' || control === 'checkbox') return typeof value === 'boolean';
  if (control === 'number') return value === null || isFiniteNumber(value);
  if (control === 'select') {
    return (
      value === null ||
      typeof value === 'string' ||
      isFiniteNumber(value) ||
      isStringArray(value) ||
      isNumberArray(value)
    );
  }
  if (control === 'multi-select') return isStringArray(value) || isNumberArray(value);
  if (control === 'date') return value === null || typeof value === 'string';
  if (control === 'number-range') return isNumberRange(value);
  return typeof value === 'string';
}
function isCompatibleFieldValue(field: FormField<T>, next: unknown): boolean {
  if (!isValidValueForControl(field.control, next)) return false;
  const expected = readField(initial, field.name);
  if (Array.isArray(expected)) {
    if (!Array.isArray(next)) return false;
    if (field.control === 'select' || field.control === 'multi-select') {
      const hasNumberOption =
        expected.some((item) => typeof item === 'number') ||
        (field.props.options?.some(
          (opt) => typeof opt !== 'string' && typeof opt.value === 'number',
        ) ??
          false);
      return hasNumberOption ? isNumberArray(next) : isStringArray(next) || isNumberArray(next);
    }
    return isStringArray(next) || isNumberArray(next);
  }
  if (isNumberRange(expected)) return isNumberRange(next);
  if (field.control === 'number') return next === null || isFiniteNumber(next);
  if (field.control === 'date') return next === null || typeof next === 'string';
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
function emptyValueForField(field: FormField<T>): RuntimeFieldValue {
  const initialVal = readField(initial, field.name);
  if (field.control === 'switch' || field.control === 'checkbox') return false;
  if (field.control === 'number') return null;
  if (field.control === 'number-range') return { min: null, max: null };
  if (field.control === 'multi-select') return [];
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
  if (field.control === 'date') {
    return field.props?.nullable || initialVal === null ? null : '';
  }
  return '';
}
function shouldClearOnDependency(field: FormField<T>, changedPath: string): boolean {
  if (!field.dependencies?.includes(changedPath as FieldPath<T>)) return false;
  if (!field.clearOnDependencyChange) return false;
  if (field.clearOnDependencyChange === true) return true;
  return field.clearOnDependencyChange.includes(changedPath as FieldPath<T>);
}
function cascadeClearFrom(originPath: string): Set<string> {
  const queue: string[] = [originPath];
  const visited = new Set<string>([originPath]);
  const affectedTargets = new Set<string>();

  while (queue.length) {
    const sourcePath = queue.shift()!;
    for (const candidate of props.fields) {
      if (visited.has(candidate.name)) continue;
      if (!shouldClearOnDependency(candidate, sourcePath)) continue;
      visited.add(candidate.name);
      const emptyVal = emptyValueForField(candidate);
      const currentVal = readField(values.value, candidate.name);
      if (snapshotKey(currentVal) !== snapshotKey(emptyVal)) {
        form.setFieldValue(
          String(candidate.name),
          Array.isArray(emptyVal) || isNumberRange(emptyVal) ? copySnapshot(emptyVal) : emptyVal,
        );
        errors.value = { ...errors.value, [candidate.name]: [] };
        const remainingServer = { ...serverErrors.value };
        delete remainingServer[candidate.name];
        serverErrors.value = remainingServer;
        if (drafts.value.has(candidate.name)) {
          drafts.value = new Set([...drafts.value].filter((path) => path !== candidate.name));
        }
        for (const target of crossTargetsForField(candidate.name)) affectedTargets.add(target);
        queue.push(candidate.name);
      }
    }
  }
  return affectedTargets;
}
function isInputClearable(field: FormField<T>): boolean {
  return field.control === 'input' && (field.props?.clearable ?? props.defaultClearable);
}
function inputControlProps(field: FormField<T>) {
  if (field.control !== 'input' || !field.props) return undefined;
  const { clearable: _clearable, ...rest } = field.props;
  return rest;
}
function checkboxControlProps(field: FormField<T>) {
  if (field.control !== 'checkbox' || !field.props) return undefined;
  const { text: _text, ...rest } = field.props;
  return rest;
}
function clearInputField(name: string, context: FieldContext<RuntimeFieldValue>) {
  context.update('');
  focusHandlers.get(name)?.();
}
function fieldContext(field: FormField<T>): FieldContext<RuntimeFieldValue> {
  const current = readField(values.value, field.name);
  if (!isValidValueForControl(field.control, current))
    throw new Error(t('form.missingField', { name: String(field.name) }));
  const inputId = `${formId}-${field.name}`;
  return {
    value: current as RuntimeFieldValue,
    update(next) {
      if (!canEdit(field) || !isCompatibleFieldValue(field, next)) return;
      const didChange = snapshotKey(next) !== snapshotKey(current);
      revision++;
      form.setFieldValue(
        String(field.name),
        Array.isArray(next) || isNumberRange(next) ? copySnapshot(next) : next,
      );
      const remaining = { ...serverErrors.value };
      delete remaining[field.name];
      serverErrors.value = remaining;
      const affected = crossTargetsForField(field.name);
      if (didChange) {
        for (const target of cascadeClearFrom(field.name)) affected.add(target);
      }
      if (errors.value[field.name]?.length || touched.value.has(field.name)) void checkField(field);
      if (affected.size) void checkCrossRules(affected);
    },
    blur() {
      touched.value = new Set([...touched.value, field.name]);
      void checkField(field);
      const affected = crossTargetsForField(field.name);
      if (affected.size) void checkCrossRules(affected);
    },
    disabled: state(field.disabled) || isSubmitting.value || !props.active,
    readonly: state(field.readonly),
    isSubmitting: isSubmitting.value,
    draftPending: drafts.value.has(field.name),
    inputId,
    descriptionId: field.description ? `${inputId}-description` : '',
    errorId: `${inputId}-error`,
    errors: fieldErrorList(field.name),
    registerFocus(focus) {
      if (focus) focusHandlers.set(field.name, focus);
      else focusHandlers.delete(field.name);
    },
    setDraftPending(pending) {
      if (!canEdit(field) || drafts.value.has(field.name) === pending) return;
      const next = new Set(drafts.value);
      if (pending) next.add(field.name);
      else next.delete(field.name);
      drafts.value = next;
    },
  };
}
const rows = computed(() =>
  props.fields
    .filter((field) => !state(field.hidden))
    .map((field) => ({ field, context: fieldContext(field) })),
);
interface RenderedSection {
  id: string;
  title?: string;
  description?: string;
  columns: FormColumns;
  items: { field: FormField<T>; context: FieldContext<RuntimeFieldValue>; visibleIndex: number }[];
}
const sections = computed<RenderedSection[]>(() => {
  const allRows = rows.value;
  if (!props.groups?.length) {
    return [
      {
        id: '__default__',
        columns: props.columns,
        items: allRows.map((row, visibleIndex) => ({ ...row, visibleIndex })),
      },
    ];
  }
  const declaredIds = new Set(props.groups.map((group) => group.id));
  const result: RenderedSection[] = [];
  let cursor = 0;

  const ungrouped = allRows.filter(({ field }) => !field.group || !declaredIds.has(field.group));
  if (ungrouped.length) {
    result.push({
      id: '__ungrouped__',
      columns: props.columns,
      items: ungrouped.map((row) => ({ ...row, visibleIndex: cursor++ })),
    });
  }
  for (const group of props.groups) {
    const groupRows = allRows.filter(({ field }) => field.group === group.id);
    if (!groupRows.length) continue;
    result.push({
      id: group.id,
      title: group.title,
      description: group.description,
      columns: group.columns ?? props.columns,
      items: groupRows.map((row) => ({ ...row, visibleIndex: cursor++ })),
    });
  }
  return result;
});
const orderedVisibleFields = computed(() =>
  sections.value.flatMap((section) => section.items.map((item) => item.field)),
);
function gridClassForColumns(cols: FormColumns): string | undefined {
  if (cols === 2) return 'grid grid-cols-1 md:grid-cols-2 gap-4';
  if (cols === 3) return 'grid grid-cols-1 md:grid-cols-3 gap-4';
  return undefined;
}
function spanClassForField(span: FieldColSpan | undefined, cols: FormColumns): string | undefined {
  if (cols === 1 || !span || span === 1) return undefined;
  if (span === 'full') return 'md:col-span-full';
  if (span === 2) return 'md:col-span-2';
  return cols === 3 ? 'md:col-span-3' : 'md:col-span-full';
}
const RenderField = (props: { content: () => VNodeChild }) => props.content();
function renderField(field: FormField<T>, context: FieldContext<RuntimeFieldValue>) {
  // Type erasure is local to rendering; the public mapped union checks each callback against its path.
  return (field.render as ((context: FieldContext<RuntimeFieldValue>) => VNodeChild) | undefined)?.(
    context,
  );
}
function registerElement(name: string, element: unknown) {
  const node = element && typeof element === 'object' && '$el' in element ? element.$el : element;
  if (node instanceof HTMLElement)
    focusHandlers.set(name, () => {
      node.scrollIntoView?.({ block: 'nearest' });
      node.focus();
    });
  else focusHandlers.delete(name);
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
watch(
  () => props.active,
  () => {
    revision++;
  },
);
onBeforeUnmount(() => {
  alive = false;
  revision++;
});
defineExpose({
  validate,
  submit,
  reset,
  focusField,
  restoreField,
  syncField,
  isDirty,
  dirtyFieldNames,
  isSubmitting: readonly(isSubmitting),
});
</script>
<template>
  <form novalidate @submit.prevent="submit">
    <FieldGroup>
      <template v-for="section in sections" :key="section.id">
        <fieldset
          v-if="section.title"
          data-slot="form-group"
          :data-group-id="section.id"
          class="flex min-w-0 flex-col gap-3 border-0 p-0 m-0"
        >
          <div class="flex flex-col gap-0.5">
            <legend class="text-sm font-semibold text-foreground">{{ section.title }}</legend>
            <p v-if="section.description" class="text-xs text-muted-foreground">
              {{ section.description }}
            </p>
          </div>
          <div
            data-slot="form-grid"
            :data-columns="section.columns"
            :class="cn('flex flex-col gap-4', gridClassForColumns(section.columns))"
          >
            <Field
              v-for="{ field, context, visibleIndex } in section.items"
              :key="field.name"
              :class="spanClassForField(field.colSpan, section.columns)"
              :data-invalid="context.errors.length ? true : undefined"
              :data-disabled="context.disabled ? true : undefined"
              :data-collapsed-field="
                collapsedCount !== undefined && visibleIndex >= collapsedCount ? 'true' : undefined
              "
            >
              <FieldLabel :for="context.inputId">{{ field.label }}</FieldLabel>
              <slot
                v-if="slots[`field-${field.name}`]"
                :name="`field-${field.name}`"
                v-bind="context"
              />
              <RenderField v-else-if="field.render" :content="() => renderField(field, context)" />
              <div
                v-else-if="field.control === 'input' && isInputClearable(field)"
                data-slot="field-input-wrap"
                class="flex min-w-0 flex-1 items-center gap-0.5"
              >
                <Input
                  v-bind="inputControlProps(field)"
                  :id="context.inputId"
                  :ref="(el) => registerElement(field.name, el)"
                  :model-value="String(context.value)"
                  :disabled="context.disabled"
                  :readonly="context.readonly"
                  :aria-invalid="Boolean(context.errors.length)"
                  :aria-describedby="
                    [context.descriptionId, context.errors.length ? context.errorId : '']
                      .filter(Boolean)
                      .join(' ') || undefined
                  "
                  class="min-w-0 flex-1"
                  @update:model-value="(next) => context.update(String(next))"
                  @blur="context.blur"
                />
                <Button
                  v-if="
                    String(context.value).length > 0 &&
                    !context.disabled &&
                    !context.readonly &&
                    !context.isSubmitting
                  "
                  type="button"
                  variant="ghost"
                  size="icon"
                  data-slot="field-clear"
                  class="size-6 shrink-0 rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                  :aria-label="t('form.input.clearLabel')"
                  @click="clearInputField(field.name, context)"
                >
                  <X class="size-3.5" aria-hidden="true" />
                </Button>
              </div>
              <Input
                v-else-if="field.control === 'input'"
                v-bind="inputControlProps(field)"
                :id="context.inputId"
                :ref="(el) => registerElement(field.name, el)"
                :model-value="String(context.value)"
                :disabled="context.disabled"
                :readonly="context.readonly"
                :aria-invalid="Boolean(context.errors.length)"
                :aria-describedby="
                  [context.descriptionId, context.errors.length ? context.errorId : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                "
                @update:model-value="(next) => context.update(String(next))"
                @blur="context.blur"
              />
              <Textarea
                v-else-if="field.control === 'textarea'"
                v-bind="field.props"
                :id="context.inputId"
                :ref="(el) => registerElement(field.name, el)"
                :model-value="String(context.value)"
                :disabled="context.disabled"
                :readonly="context.readonly"
                :aria-invalid="Boolean(context.errors.length)"
                :aria-describedby="
                  [context.descriptionId, context.errors.length ? context.errorId : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                "
                @update:model-value="(next) => context.update(String(next))"
                @blur="context.blur"
              />
              <FormPasswordField
                v-else-if="field.control === 'password'"
                v-bind="field.props"
                :context="context as FieldContext<string>"
              />
              <FormNumberField
                v-else-if="field.control === 'number'"
                v-bind="field.props"
                :context="context as FieldContext<number | null>"
              />
              <FormSelectField
                v-else-if="field.control === 'select' || field.control === 'multi-select'"
                v-bind="field.props"
                :multiple="field.control === 'multi-select' ? true : field.props.multiple"
                :form-values="values"
                :context="
                  context as FieldContext<
                    string | number | null | readonly string[] | readonly number[]
                  >
                "
              />
              <FormDateField
                v-else-if="field.control === 'date' || field.control === 'date-range'"
                v-bind="field.props"
                :label="field.label"
                :range="field.control === 'date-range'"
                :context="context as FieldContext<string | null>"
              />
              <FormNumberRangeField
                v-else-if="field.control === 'number-range'"
                v-bind="field.props"
                :label="field.label"
                :context="context as FieldContext<NumberRangeValue>"
              />
              <div
                v-else-if="field.control === 'checkbox'"
                data-slot="field-checkbox-control"
                class="flex items-center gap-2"
              >
                <Checkbox
                  v-bind="checkboxControlProps(field)"
                  :id="context.inputId"
                  :ref="(el) => registerElement(field.name, el)"
                  :model-value="context.value === true"
                  :disabled="context.disabled || context.readonly"
                  :aria-readonly="context.readonly"
                  :aria-invalid="Boolean(context.errors.length)"
                  :aria-describedby="
                    [context.descriptionId, context.errors.length ? context.errorId : '']
                      .filter(Boolean)
                      .join(' ') || undefined
                  "
                  @update:model-value="(next) => context.update(next === true)"
                  @blur="context.blur"
                />
                <Label
                  v-if="field.props?.text"
                  :for="context.inputId"
                  class="text-sm leading-none font-normal text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
                >
                  {{ field.props.text }}
                </Label>
              </div>
              <div v-else data-slot="field-switch-control" class="flex items-center">
                <Switch
                  v-bind="field.props"
                  :id="context.inputId"
                  :ref="(el) => registerElement(field.name, el)"
                  :model-value="context.value === true"
                  :disabled="context.disabled || context.readonly"
                  :aria-readonly="context.readonly"
                  :aria-invalid="Boolean(context.errors.length)"
                  :aria-describedby="
                    [context.descriptionId, context.errors.length ? context.errorId : '']
                      .filter(Boolean)
                      .join(' ') || undefined
                  "
                  @update:model-value="context.update"
                  @blur="context.blur"
                />
              </div>
              <!-- AI modified: empty descriptions must not add a flex gap below the control. -->
              <FieldDescription v-if="field.description" :id="context.descriptionId">{{
                field.description
              }}</FieldDescription>
              <p
                v-if="context.errors.length"
                :id="context.errorId"
                class="text-sm text-destructive"
                role="alert"
              >
                {{ context.errors.join('；') }}
              </p>
            </Field>
          </div>
        </fieldset>

        <div
          v-else-if="section.columns > 1"
          data-slot="form-grid"
          :data-columns="section.columns"
          :class="gridClassForColumns(section.columns)"
        >
          <Field
            v-for="{ field, context, visibleIndex } in section.items"
            :key="field.name"
            :class="spanClassForField(field.colSpan, section.columns)"
            :data-invalid="context.errors.length ? true : undefined"
            :data-disabled="context.disabled ? true : undefined"
            :data-collapsed-field="
              collapsedCount !== undefined && visibleIndex >= collapsedCount ? 'true' : undefined
            "
          >
            <FieldLabel :for="context.inputId">{{ field.label }}</FieldLabel>
            <slot
              v-if="slots[`field-${field.name}`]"
              :name="`field-${field.name}`"
              v-bind="context"
            />
            <RenderField v-else-if="field.render" :content="() => renderField(field, context)" />
            <div
              v-else-if="field.control === 'input' && isInputClearable(field)"
              data-slot="field-input-wrap"
              class="flex min-w-0 flex-1 items-center gap-0.5"
            >
              <Input
                v-bind="inputControlProps(field)"
                :id="context.inputId"
                :ref="(el) => registerElement(field.name, el)"
                :model-value="String(context.value)"
                :disabled="context.disabled"
                :readonly="context.readonly"
                :aria-invalid="Boolean(context.errors.length)"
                :aria-describedby="
                  [context.descriptionId, context.errors.length ? context.errorId : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                "
                class="min-w-0 flex-1"
                @update:model-value="(next) => context.update(String(next))"
                @blur="context.blur"
              />
              <Button
                v-if="
                  String(context.value).length > 0 &&
                  !context.disabled &&
                  !context.readonly &&
                  !context.isSubmitting
                "
                type="button"
                variant="ghost"
                size="icon"
                data-slot="field-clear"
                class="size-6 shrink-0 rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                :aria-label="t('form.input.clearLabel')"
                @click="clearInputField(field.name, context)"
              >
                <X class="size-3.5" aria-hidden="true" />
              </Button>
            </div>
            <Input
              v-else-if="field.control === 'input'"
              v-bind="inputControlProps(field)"
              :id="context.inputId"
              :ref="(el) => registerElement(field.name, el)"
              :model-value="String(context.value)"
              :disabled="context.disabled"
              :readonly="context.readonly"
              :aria-invalid="Boolean(context.errors.length)"
              :aria-describedby="
                [context.descriptionId, context.errors.length ? context.errorId : '']
                  .filter(Boolean)
                  .join(' ') || undefined
              "
              @update:model-value="(next) => context.update(String(next))"
              @blur="context.blur"
            />
            <Textarea
              v-else-if="field.control === 'textarea'"
              v-bind="field.props"
              :id="context.inputId"
              :ref="(el) => registerElement(field.name, el)"
              :model-value="String(context.value)"
              :disabled="context.disabled"
              :readonly="context.readonly"
              :aria-invalid="Boolean(context.errors.length)"
              :aria-describedby="
                [context.descriptionId, context.errors.length ? context.errorId : '']
                  .filter(Boolean)
                  .join(' ') || undefined
              "
              @update:model-value="(next) => context.update(String(next))"
              @blur="context.blur"
            />
            <FormPasswordField
              v-else-if="field.control === 'password'"
              v-bind="field.props"
              :context="context as FieldContext<string>"
            />
            <FormNumberField
              v-else-if="field.control === 'number'"
              v-bind="field.props"
              :context="context as FieldContext<number | null>"
            />
            <FormSelectField
              v-else-if="field.control === 'select' || field.control === 'multi-select'"
              v-bind="field.props"
              :multiple="field.control === 'multi-select' ? true : field.props.multiple"
              :form-values="values"
              :context="
                context as FieldContext<
                  string | number | null | readonly string[] | readonly number[]
                >
              "
            />
            <FormDateField
              v-else-if="field.control === 'date' || field.control === 'date-range'"
              v-bind="field.props"
              :label="field.label"
              :range="field.control === 'date-range'"
              :context="context as FieldContext<string | null>"
            />
            <FormNumberRangeField
              v-else-if="field.control === 'number-range'"
              v-bind="field.props"
              :label="field.label"
              :context="context as FieldContext<NumberRangeValue>"
            />
            <div
              v-else-if="field.control === 'checkbox'"
              data-slot="field-checkbox-control"
              class="flex items-center gap-2"
            >
              <Checkbox
                v-bind="checkboxControlProps(field)"
                :id="context.inputId"
                :ref="(el) => registerElement(field.name, el)"
                :model-value="context.value === true"
                :disabled="context.disabled || context.readonly"
                :aria-readonly="context.readonly"
                :aria-invalid="Boolean(context.errors.length)"
                :aria-describedby="
                  [context.descriptionId, context.errors.length ? context.errorId : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                "
                @update:model-value="(next) => context.update(next === true)"
                @blur="context.blur"
              />
              <Label
                v-if="field.props?.text"
                :for="context.inputId"
                class="text-sm leading-none font-normal text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
              >
                {{ field.props.text }}
              </Label>
            </div>
            <div v-else data-slot="field-switch-control" class="flex items-center">
              <Switch
                v-bind="field.props"
                :id="context.inputId"
                :ref="(el) => registerElement(field.name, el)"
                :model-value="context.value === true"
                :disabled="context.disabled || context.readonly"
                :aria-readonly="context.readonly"
                :aria-invalid="Boolean(context.errors.length)"
                :aria-describedby="
                  [context.descriptionId, context.errors.length ? context.errorId : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                "
                @update:model-value="context.update"
                @blur="context.blur"
              />
            </div>
            <FieldDescription v-if="field.description" :id="context.descriptionId">{{
              field.description
            }}</FieldDescription>
            <p
              v-if="context.errors.length"
              :id="context.errorId"
              class="text-sm text-destructive"
              role="alert"
            >
              {{ context.errors.join('；') }}
            </p>
          </Field>
        </div>

        <template v-else>
          <Field
            v-for="{ field, context, visibleIndex } in section.items"
            :key="field.name"
            :data-invalid="context.errors.length ? true : undefined"
            :data-disabled="context.disabled ? true : undefined"
            :data-collapsed-field="
              collapsedCount !== undefined && visibleIndex >= collapsedCount ? 'true' : undefined
            "
          >
            <FieldLabel :for="context.inputId">{{ field.label }}</FieldLabel>
            <slot
              v-if="slots[`field-${field.name}`]"
              :name="`field-${field.name}`"
              v-bind="context"
            />
            <RenderField v-else-if="field.render" :content="() => renderField(field, context)" />
            <div
              v-else-if="field.control === 'input' && isInputClearable(field)"
              data-slot="field-input-wrap"
              class="flex min-w-0 flex-1 items-center gap-0.5"
            >
              <Input
                v-bind="inputControlProps(field)"
                :id="context.inputId"
                :ref="(el) => registerElement(field.name, el)"
                :model-value="String(context.value)"
                :disabled="context.disabled"
                :readonly="context.readonly"
                :aria-invalid="Boolean(context.errors.length)"
                :aria-describedby="
                  [context.descriptionId, context.errors.length ? context.errorId : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                "
                class="min-w-0 flex-1"
                @update:model-value="(next) => context.update(String(next))"
                @blur="context.blur"
              />
              <Button
                v-if="
                  String(context.value).length > 0 &&
                  !context.disabled &&
                  !context.readonly &&
                  !context.isSubmitting
                "
                type="button"
                variant="ghost"
                size="icon"
                data-slot="field-clear"
                class="size-6 shrink-0 rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                :aria-label="t('form.input.clearLabel')"
                @click="clearInputField(field.name, context)"
              >
                <X class="size-3.5" aria-hidden="true" />
              </Button>
            </div>
            <Input
              v-else-if="field.control === 'input'"
              v-bind="inputControlProps(field)"
              :id="context.inputId"
              :ref="(el) => registerElement(field.name, el)"
              :model-value="String(context.value)"
              :disabled="context.disabled"
              :readonly="context.readonly"
              :aria-invalid="Boolean(context.errors.length)"
              :aria-describedby="
                [context.descriptionId, context.errors.length ? context.errorId : '']
                  .filter(Boolean)
                  .join(' ') || undefined
              "
              @update:model-value="(next) => context.update(String(next))"
              @blur="context.blur"
            />
            <Textarea
              v-else-if="field.control === 'textarea'"
              v-bind="field.props"
              :id="context.inputId"
              :ref="(el) => registerElement(field.name, el)"
              :model-value="String(context.value)"
              :disabled="context.disabled"
              :readonly="context.readonly"
              :aria-invalid="Boolean(context.errors.length)"
              :aria-describedby="
                [context.descriptionId, context.errors.length ? context.errorId : '']
                  .filter(Boolean)
                  .join(' ') || undefined
              "
              @update:model-value="(next) => context.update(String(next))"
              @blur="context.blur"
            />
            <FormPasswordField
              v-else-if="field.control === 'password'"
              v-bind="field.props"
              :context="context as FieldContext<string>"
            />
            <FormNumberField
              v-else-if="field.control === 'number'"
              v-bind="field.props"
              :context="context as FieldContext<number | null>"
            />
            <FormSelectField
              v-else-if="field.control === 'select' || field.control === 'multi-select'"
              v-bind="field.props"
              :multiple="field.control === 'multi-select' ? true : field.props.multiple"
              :form-values="values"
              :context="
                context as FieldContext<
                  string | number | null | readonly string[] | readonly number[]
                >
              "
            />
            <FormDateField
              v-else-if="field.control === 'date' || field.control === 'date-range'"
              v-bind="field.props"
              :label="field.label"
              :range="field.control === 'date-range'"
              :context="context as FieldContext<string | null>"
            />
            <FormNumberRangeField
              v-else-if="field.control === 'number-range'"
              v-bind="field.props"
              :label="field.label"
              :context="context as FieldContext<NumberRangeValue>"
            />
            <div
              v-else-if="field.control === 'checkbox'"
              data-slot="field-checkbox-control"
              class="flex items-center gap-2"
            >
              <Checkbox
                v-bind="checkboxControlProps(field)"
                :id="context.inputId"
                :ref="(el) => registerElement(field.name, el)"
                :model-value="context.value === true"
                :disabled="context.disabled || context.readonly"
                :aria-readonly="context.readonly"
                :aria-invalid="Boolean(context.errors.length)"
                :aria-describedby="
                  [context.descriptionId, context.errors.length ? context.errorId : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                "
                @update:model-value="(next) => context.update(next === true)"
                @blur="context.blur"
              />
              <Label
                v-if="field.props?.text"
                :for="context.inputId"
                class="text-sm leading-none font-normal text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
              >
                {{ field.props.text }}
              </Label>
            </div>
            <div v-else data-slot="field-switch-control" class="flex items-center">
              <Switch
                v-bind="field.props"
                :id="context.inputId"
                :ref="(el) => registerElement(field.name, el)"
                :model-value="context.value === true"
                :disabled="context.disabled || context.readonly"
                :aria-readonly="context.readonly"
                :aria-invalid="Boolean(context.errors.length)"
                :aria-describedby="
                  [context.descriptionId, context.errors.length ? context.errorId : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                "
                @update:model-value="context.update"
                @blur="context.blur"
              />
            </div>
            <!-- AI modified: empty descriptions must not add a flex gap below the control. -->
            <FieldDescription v-if="field.description" :id="context.descriptionId">{{
              field.description
            }}</FieldDescription>
            <p
              v-if="context.errors.length"
              :id="context.errorId"
              class="text-sm text-destructive"
              role="alert"
            >
              {{ context.errors.join('；') }}
            </p>
          </Field>
        </template>
      </template>
      <p v-if="message" role="alert" class="text-sm text-destructive">{{ message }}</p>
      <slot
        name="actions"
        :submit="submit"
        :reset="reset"
        :is-submitting="isSubmitting"
        :is-dirty="isDirty"
        :dirty-field-names="dirtyFieldNames"
      >
        <div class="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            :disabled="isSubmitting || !active"
            @click="reset"
            >{{ t('common.reset') }}</Button
          ><Button
            type="submit"
            :disabled="isSubmitting || !active || blocked || hasUnknownOutcome"
            >{{ isSubmitting ? t('common.saving') : resolvedSubmitLabel }}</Button
          >
        </div>
      </slot>
    </FieldGroup>
    <DiscardDialog ref="confirmation" />
  </form>
</template>
