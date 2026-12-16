<script setup lang="ts" generic="T extends object, F extends readonly FormField<T>[], R = unknown">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  readonly,
  shallowRef,
  useId,
  useSlots,
  useTemplateRef,
  watch,
  type VNodeChild,
} from 'vue';
import { FieldGroup, Field, FieldLabel, FieldDescription } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { useForm } from '@tanstack/vue-form';
import SchemaFormSection from './SchemaFormSection.vue';
import { useTabActive, useUnsavedGuard } from '@/composables/use-tab-lifecycle';
import { copySnapshot, snapshotKey } from '@/composables/state-snapshot';
import { useAppI18n } from '@/locales';
import DiscardDialog from '@/components/modal/DiscardDialog.vue';
import { readField, writeField } from './field-path';
import type {
  FormSlots,
  FormField,
  FormGroup,
  FormColumns,
  FieldColSpan,
  FormCrossRule,
  FieldContext,
  SubmitValues,
  SubmitOutcome,
  GuardOutcome,
  FieldPath,
} from './types';
import SchemaFieldControl, {
  type FieldControlContext,
  type RuntimeFormField,
} from './SchemaFieldControl.vue';
import { useSchemaFormFields } from './use-schema-form-fields';
import { useSchemaFormSubmit } from './use-schema-form-submit';
import {
  isValidValueForControl,
  omitInactiveFields,
  isCompatibleFieldValue,
  emptyValueForField,
  shouldClearOnDependency,
  type RuntimeFieldValue,
} from './schema-field-values';
const props = withDefaults(
  defineProps<{
    initialValues: T;
    fields: F;
    submit?: (values: SubmitValues<T, F>) => R | Promise<R>;
    active?: boolean;
    blocked?: boolean;
    protectReset?: boolean;
    protectNavigation?: boolean;
    submitLabel?: string;
    saveShortcut?: boolean;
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
// AI modified: signal when a reset or programmatic replacement discards local control state.
const resetRevision = shallowRef(0);
const fieldResetRevisions = shallowRef<Record<string, number>>({});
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
    omitInactiveFields(
      values.value,
      snapshot,
      props.fields as unknown as readonly RuntimeFormField[],
    );
    const saved = await props.submit(snapshot as SubmitValues<T, F>);
    outcome = { status: 'success', saved };
  },
});
const engineValues = form.useSelector((state) => state.values);
const values = computed(() => engineValues.value as T);

const isSubmitting = shallowRef(false);
const {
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
} = useSchemaFormFields<T>(
  props,
  values,
  isSubmitting,
  () => revision,
  () => alive,
);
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
// AI modified: only business editors register drafts, including incomplete field input.
useUnsavedGuard(computed(() => props.protectNavigation && props.active && isDirty.value));
function focusField(name: FieldPath<T>): boolean {
  const field = props.fields.find((entry) => entry.name === name);
  if (!field || !canEdit(field)) return false;
  const focus = focusHandlers.get(name);
  if (!focus) return false;
  focus();
  return true;
}
async function reset(): Promise<GuardOutcome> {
  if (!alive || !props.active || isSubmitting.value) return { status: 'blocked' };
  if (props.protectReset && isDirty.value && !(await confirmation.value?.ask()))
    return { status: 'cancelled' };
  if (!alive || !props.active || isSubmitting.value) return { status: 'blocked' };
  revision++;
  form.reset(copySnapshot(initial) as Record<string, unknown>);
  resetRevision.value = revision;
  fieldResetRevisions.value = {};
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
  fieldResetRevisions.value = { ...fieldResetRevisions.value, [name]: revision };
  baseline.value = nextBaseline;
  errors.value = { ...errors.value, [name]: [] };
  crossErrors.value = { ...crossErrors.value, [name]: [] };
  serverErrors.value = { ...serverErrors.value, [name]: '' };
  drafts.value = new Set([...drafts.value].filter((path) => path !== name));
  touched.value = new Set([...touched.value].filter((path) => path !== name));
  const affected = cascadeClearFrom(name);
  affected.add(name);
  void checkCrossRules(affected);
  return true;
}
// AI modified: external URL sync restores declared search fields while preserving undeclared drafts.
function syncField(name: string, value: unknown): boolean {
  const field = props.fields.find((entry) => entry.name === name);
  if (!alive || !field || !isCompatibleFieldValue(initial, field, value)) return false;
  const nextValue = copySnapshot(value);
  const nextBaseline = copySnapshot(baseline.value);
  if (!writeField(nextBaseline, name, nextValue)) return false;
  revision++;
  form.setFieldValue(name, copySnapshot(nextValue));
  fieldResetRevisions.value = { ...fieldResetRevisions.value, [name]: revision };
  baseline.value = nextBaseline;
  errors.value = { ...errors.value, [name]: [] };
  crossErrors.value = { ...crossErrors.value, [name]: [] };
  serverErrors.value = { ...serverErrors.value, [name]: '' };
  drafts.value = new Set([...drafts.value].filter((path) => path !== name));
  touched.value = new Set([...touched.value].filter((path) => path !== name));
  return true;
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
      const emptyVal = emptyValueForField(initial, candidate);
      const currentVal = readField(values.value, candidate.name);
      const didChange = snapshotKey(currentVal) !== snapshotKey(emptyVal);
      const hasDraft = drafts.value.has(candidate.name);
      if (!didChange && !hasDraft) continue;
      fieldResetRevisions.value = { ...fieldResetRevisions.value, [candidate.name]: revision };
      if (hasDraft) {
        drafts.value = new Set([...drafts.value].filter((path) => path !== candidate.name));
      }
      errors.value = { ...errors.value, [candidate.name]: [] };
      const remainingServer = { ...serverErrors.value };
      delete remainingServer[candidate.name];
      serverErrors.value = remainingServer;
      for (const target of crossTargetsForField(candidate.name)) affectedTargets.add(target);
      if (didChange) {
        form.setFieldValue(
          String(candidate.name),
          Array.isArray(emptyVal) ? copySnapshot(emptyVal) : emptyVal,
        );
        queue.push(candidate.name);
      }
    }
  }
  return affectedTargets;
}
function fieldContext(field: FormField<T>): FieldControlContext<RuntimeFieldValue> {
  const current = readField(values.value, field.name);
  if (!isValidValueForControl(field.control, current))
    throw new Error(t('form.missingField', { name: String(field.name) }));
  const inputId = `${formId}-${field.name}`;
  const draftRevision = () => fieldResetRevisions.value[field.name] ?? resetRevision.value;
  const displayedRevision = draftRevision();
  function updateCurrent(edit: (latest: RuntimeFieldValue) => RuntimeFieldValue | undefined) {
    if (!alive || !canEdit(field) || displayedRevision !== draftRevision()) return false;
    const latest = readField(values.value, field.name) as RuntimeFieldValue;
    const next = edit(latest);
    if (!isCompatibleFieldValue(initial, field, next)) return false;
    const didChange = snapshotKey(next) !== snapshotKey(latest);
    revision++;
    form.setFieldValue(String(field.name), Array.isArray(next) ? copySnapshot(next) : next);
    const remaining = { ...serverErrors.value };
    delete remaining[field.name];
    serverErrors.value = remaining;
    const affected = crossTargetsForField(field.name);
    if (didChange) {
      for (const target of cascadeClearFrom(field.name)) affected.add(target);
    }
    if (errors.value[field.name]?.length || touched.value.has(field.name)) void checkField(field);
    if (affected.size) void checkCrossRules(affected);
    return true;
  }
  return {
    value: current as RuntimeFieldValue,
    draftRevision,
    updateCurrent,
    update(next) {
      updateCurrent(() => next);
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
      if (
        !alive ||
        displayedRevision !== draftRevision() ||
        (pending && !canEdit(field)) ||
        drafts.value.has(field.name) === pending
      )
        return;
      const next = new Set(drafts.value);
      if (pending) next.add(field.name);
      else next.delete(field.name);
      drafts.value = next;
      if (errors.value[field.name]?.length || touched.value.has(field.name)) void checkField(field);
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
  items: {
    field: FormField<T>;
    context: FieldControlContext<RuntimeFieldValue>;
    visibleIndex: number;
  }[];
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
// AI modified: validation and submission share one revision so obsolete async work cannot update the editor.
const { submit, message, hasUnknownOutcome } = useSchemaFormSubmit<R>(isSubmitting, {
  isAlive: () => alive,
  isActive: () => props.active,
  isBlocked: () => props.blocked,
  revision: () => revision,
  validate: (): Promise<boolean> => validate(),
  async focusInvalid() {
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
    return !!first && focusField(first.name);
  },
  async save() {
    outcome = { status: 'not-executed' };
    await form.handleSubmit();
    return outcome as SubmitOutcome<R>;
  },
  accept(saved) {
    baseline.value = copySnapshot(values.value);
    drafts.value = new Set();
    emit('saved', saved);
  },
  applyServerErrors(issues) {
    const fieldErrors: Record<string, string> = {};
    const unlocated: string[] = [];
    for (const [name, text] of Object.entries(issues)) {
      if (props.fields.some((field) => field.name === name && participates(field)))
        fieldErrors[name] = text;
      else unlocated.push(text);
    }
    serverErrors.value = fieldErrors;
    const first = orderedVisibleFields.value.find(
      (field) => fieldErrors[field.name] && participates(field),
    );
    return {
      unlocated,
      hasFieldErrors: Object.keys(fieldErrors).length > 0,
      focus: first ? () => focusField(first.name) : undefined,
    };
  },
});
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
// AI modified: scope save to the focused editor and reuse the normal submission gates.
const tabActive = useTabActive();
function saveFromKeyboard(event: KeyboardEvent) {
  if (
    !props.saveShortcut ||
    !props.active ||
    !tabActive.value ||
    event.defaultPrevented ||
    event.isComposing ||
    event.shiftKey ||
    event.altKey ||
    !(event.ctrlKey || event.metaKey) ||
    event.key.toLowerCase() !== 's'
  )
    return;
  event.preventDefault();
  if (!event.repeat) void submit();
}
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
  <form novalidate @submit.prevent="submit" @keydown="saveFromKeyboard">
    <FieldGroup>
      <SchemaFormSection
        v-for="section in sections"
        :key="section.id"
        :group-id="section.id"
        :title="section.title"
        :description="section.description"
        :columns="section.columns"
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
          <FieldLabel :id="`${context.inputId}-label`" :for="context.inputId">{{
            field.label
          }}</FieldLabel>
          <slot
            v-if="slots[`field-${field.name}`]"
            :name="`field-${field.name}`"
            v-bind="context"
          />
          <RenderField v-else-if="field.render" :content="() => renderField(field, context)" />
          <SchemaFieldControl
            v-else
            :field="field as unknown as RuntimeFormField"
            :context="context as FieldControlContext<unknown>"
            :form-values="values"
            :default-clearable="defaultClearable"
          />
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
            {{ context.errors.join(t('form.errorSeparator')) }}
          </p>
        </Field>
      </SchemaFormSection>
      <p v-if="message" role="alert" class="text-sm text-destructive">{{ message }}</p>
      <slot
        name="actions"
        :submit="submit"
        :reset="reset"
        :is-submitting="isSubmitting"
        :is-dirty="isDirty"
        :dirty-field-names="dirtyFieldNames"
      >
        <div data-slot="form-actions" class="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            :disabled="isSubmitting || !active"
            @click="reset"
            >{{ t('common.reset') }}</Button
          ><Button
            type="submit"
            :aria-keyshortcuts="saveShortcut ? 'Control+s Meta+s' : undefined"
            :aria-busy="isSubmitting"
            :disabled="isSubmitting || !active || blocked || hasUnknownOutcome"
            >{{ isSubmitting ? t('common.saving') : resolvedSubmitLabel }}</Button
          >
        </div>
      </slot>
    </FieldGroup>
    <DiscardDialog ref="confirmation" />
  </form>
</template>
