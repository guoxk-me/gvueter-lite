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
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { X } from '@lucide/vue';

import { useForm } from '@tanstack/vue-form';
import { ApiError } from '@/http/api-error';
import { copySnapshot, snapshotKey } from '@/composables/state-snapshot';
import { useAppI18n } from '@/locales';
import DiscardDialog from '@/components/modal/DiscardDialog.vue';
import FormSelectField from './FormSelectField.vue';
import FormDateField from './FormDateField.vue';
import FormNumberRangeField from './FormNumberRangeField.vue';
import { readField, omitField, writeField } from './field-path';
import type {
  FormSlots,
  FormField,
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
  }>(),
  { active: true, blocked: false, protectReset: true, defaultClearable: false },
);
const { t } = useAppI18n();
const resolvedSubmitLabel = computed(() => props.submitLabel ?? t('common.save'));
const emit = defineEmits<{ saved: [saved: R] }>();
defineSlots<FormSlots<T, R>>();
const slots = useSlots();
const initial = copySnapshot(props.initialValues);
// AI modified: retain field-level baselines so one restored filter does not accept other drafts.
const baseline = shallowRef(copySnapshot(initial));
const errors = shallowRef<Record<string, string[]>>({});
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
async function checkField(field: FormField<T>) {
  if (!participates(field)) {
    errors.value = { ...errors.value, [field.name]: [] };
    return;
  }
  const before = revision;
  const currentValue = readField(values.value, field.name);
  const builtInErrors: string[] = [];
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
  const issues = field.rule
    ? (await toRaw(field.rule)['~standard'].validate(currentValue)).issues
    : undefined;
  if (!alive || before !== revision) return;
  errors.value = {
    ...errors.value,
    [field.name]: [...builtInErrors, ...(issues?.map((issue) => issue.message) ?? [])],
  };
}
async function validate() {
  if (!alive || !props.active) return false;
  await Promise.all(props.fields.map(checkField));
  return (
    Object.values(errors.value).every((messages) => !messages.length) &&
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
      await nextTick();
      const first = props.fields.find(
        (field) =>
          participates(field) && (errors.value[field.name]?.length || drafts.value.has(field.name)),
      );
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
    const first = props.fields.find((field) => fieldErrors[field.name] && participates(field));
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
  serverErrors.value = { ...serverErrors.value, [name]: '' };
  drafts.value = new Set([...drafts.value].filter((path) => path !== name));
  touched.value = new Set([...touched.value].filter((path) => path !== name));
  return true;
}
// AI modified: external URL sync restores declared search fields while preserving undeclared drafts.
function syncField(name: string, value: unknown): boolean {
  const field = props.fields.find((entry) => entry.name === name);
  if (!alive || !field) return false;
  const expected = readField(initial, name);
  const isCompatible = Array.isArray(expected)
    ? Array.isArray(value) && value.every((item) => typeof item === 'string')
    : isNumberRange(expected)
      ? isNumberRange(value)
      : typeof value === typeof expected;
  if (!isCompatible) return false;
  const nextValue = copySnapshot(value);
  const nextBaseline = copySnapshot(baseline.value);
  if (!writeField(nextBaseline, name, nextValue)) return false;
  revision++;
  form.setFieldValue(name, copySnapshot(nextValue));
  baseline.value = nextBaseline;
  errors.value = { ...errors.value, [name]: [] };
  serverErrors.value = { ...serverErrors.value, [name]: '' };
  drafts.value = new Set([...drafts.value].filter((path) => path !== name));
  touched.value = new Set([...touched.value].filter((path) => path !== name));
  return true;
}
type RuntimeFieldValue = string | boolean | readonly string[] | NumberRangeValue;
function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
function isNumberRange(value: unknown): value is NumberRangeValue {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  if (!('min' in candidate) || !('max' in candidate)) return false;
  const minValid =
    candidate.min === null || (typeof candidate.min === 'number' && Number.isFinite(candidate.min));
  const maxValid =
    candidate.max === null || (typeof candidate.max === 'number' && Number.isFinite(candidate.max));
  return minValid && maxValid;
}
function isValidValueForControl(control: FormField<T>['control'], value: unknown): boolean {
  if (control === 'switch') return typeof value === 'boolean';
  if (control === 'select') return typeof value === 'string' || isStringArray(value);
  if (control === 'number-range') return isNumberRange(value);
  return typeof value === 'string';
}
function isInputClearable(field: FormField<T>): boolean {
  return field.control === 'input' && (field.props?.clearable ?? props.defaultClearable);
}
function inputControlProps(field: FormField<T>) {
  if (field.control !== 'input' || !field.props) return undefined;
  const { clearable: _clearable, ...rest } = field.props;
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
      const sameShape = Array.isArray(current)
        ? isStringArray(next)
        : isNumberRange(current)
          ? isNumberRange(next)
          : typeof next === typeof current;
      if (!canEdit(field) || !sameShape) return;
      revision++;
      form.setFieldValue(
        String(field.name),
        Array.isArray(next) || isNumberRange(next) ? copySnapshot(next) : next,
      );
      const remaining = { ...serverErrors.value };
      delete remaining[field.name];
      serverErrors.value = remaining;
      if (errors.value[field.name]?.length || touched.value.has(field.name)) void checkField(field);
    },
    blur() {
      touched.value = new Set([...touched.value, field.name]);
      void checkField(field);
    },
    disabled: state(field.disabled) || isSubmitting.value || !props.active,
    readonly: state(field.readonly),
    isSubmitting: isSubmitting.value,
    inputId,
    descriptionId: field.description ? `${inputId}-description` : '',
    errorId: `${inputId}-error`,
    errors: [
      ...(errors.value[field.name] ?? []),
      ...(serverErrors.value[field.name] ? [serverErrors.value[field.name]!] : []),
    ],
    registerFocus(focus) {
      if (focus) focusHandlers.set(field.name, focus);
      else focusHandlers.delete(field.name);
    },
    setDraftPending(pending) {
      if (!canEdit(field)) return;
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
  () => props.fields.map((field) => [field.name, participates(field)]),
  () => {
    for (const field of props.fields)
      if (!participates(field)) {
        errors.value = { ...errors.value, [field.name]: [] };
        const remaining = { ...serverErrors.value };
        delete remaining[field.name];
        serverErrors.value = remaining;
      }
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
      <Field
        v-for="({ field, context }, visibleIndex) in rows"
        :key="field.name"
        :data-invalid="context.errors.length ? true : undefined"
        :data-disabled="context.disabled ? true : undefined"
        :data-collapsed-field="
          collapsedCount !== undefined && visibleIndex >= collapsedCount ? 'true' : undefined
        "
      >
        <FieldLabel :for="context.inputId">{{ field.label }}</FieldLabel>
        <slot v-if="slots[`field-${field.name}`]" :name="`field-${field.name}`" v-bind="context" />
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
        <FormSelectField
          v-else-if="field.control === 'select'"
          v-bind="field.props"
          :context="context as FieldContext<string | readonly string[]>"
        />
        <FormDateField
          v-else-if="field.control === 'date' || field.control === 'date-range'"
          v-bind="field.props"
          :label="field.label"
          :range="field.control === 'date-range'"
          :context="context as FieldContext<string>"
        />
        <FormNumberRangeField
          v-else-if="field.control === 'number-range'"
          v-bind="field.props"
          :label="field.label"
          :context="context as FieldContext<NumberRangeValue>"
        />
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
