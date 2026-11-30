<script setup lang="ts">
// AI modified: declarative dynamic FieldArray control supporting add, remove, reorder, min/max bounds, and per-row field validation.
import {
  computed,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useTemplateRef,
  watch,
  type VNodeChild,
} from 'vue';
import { ArrowDown, ArrowUp, Plus, Trash2 } from '@lucide/vue';

import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel, FieldGroup } from '@/components/ui/field';
import { copySnapshot } from '@/composables/state-snapshot';
import { useAppI18n } from '@/locales';
import { readField, writeField } from './field-path';
import type { FieldControlContext, RuntimeFormField } from './SchemaFieldControl.vue';
import type { FieldColSpan, FieldContext, FormColumns } from './types';

const { t } = useAppI18n();

type RowRecord = Record<string, unknown>;

interface RuntimeArraySubField extends RuntimeFormField {
  readonly colSpan?: FieldColSpan;
  readonly render?: (context: FieldContext<unknown>) => VNodeChild;
}

type RowErrors = Readonly<Record<string, readonly string[]>>;

defineSlots<{
  control(props: {
    field: RuntimeFormField;
    context: FieldControlContext<unknown>;
    row: RowRecord;
    childErrors?: RowErrors;
  }): VNodeChild;
}>();

const props = withDefaults(
  defineProps<{
    context: FieldControlContext<readonly RowRecord[]>;
    itemFields: readonly RuntimeArraySubField[];
    createItem: () => RowRecord;
    columns?: FormColumns;
    minItems?: number;
    maxItems?: number;
    sortable?: boolean;
    addLabel?: string;
    emptyText?: string;
    itemErrors?: RowErrors;
  }>(),
  {
    columns: 2,
    minItems: 0,
    sortable: true,
  },
);

const addButton = useTemplateRef<InstanceType<typeof Button>>('addButton');
// AI modified: keep each mounted control and its draft attached to the same row when rows move.
let lastRowKey = 0;
const rowKeys = shallowRef(props.context.value.map(() => ++lastRowKey));
const rowDrafts = shallowRef<ReadonlySet<string>>(new Set());
const focusHandlers = new Map<string, () => void>();
const RenderField = (props: { content: () => VNodeChild }) => props.content();

watch(
  () => props.context.draftRevision(),
  () => {
    rowKeys.value = props.context.value.map(() => ++lastRowKey);
    rowDrafts.value = new Set();
  },
);

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const resolvedAddLabel = computed(() => props.addLabel ?? t('form.array.add'));
const resolvedEmptyText = computed(() => props.emptyText ?? t('form.array.empty'));

const canAdd = computed(
  () =>
    !isDisabled.value &&
    (props.maxItems === undefined || props.context.value.length < props.maxItems),
);
const canRemove = computed(() => !isDisabled.value && props.context.value.length > props.minItems);

const gridClass = computed(() => {
  if (props.columns === 3) return 'grid grid-cols-1 md:grid-cols-3 gap-3';
  if (props.columns === 2) return 'grid grid-cols-1 md:grid-cols-2 gap-3';
  return 'flex flex-col gap-3';
});

function addItem() {
  if (!canAdd.value) return;
  if (props.context.updateCurrent((rows) => [...rows, copySnapshot(props.createItem())])) {
    rowKeys.value = [...rowKeys.value, ++lastRowKey];
  }
}

function removeItem(index: number) {
  if (!canRemove.value) return;
  if (!props.context.updateCurrent((rows) => rows.filter((_, rowIndex) => rowIndex !== index)))
    return;
  const removedKey = rowKeys.value[index];
  rowKeys.value = rowKeys.value.filter((_, rowIndex) => rowIndex !== index);
  rowDrafts.value = new Set(
    [...rowDrafts.value].filter((key) => !key.startsWith(`${removedKey}:`)),
  );
  syncPendingRows();
}

function moveItem(index: number, delta: -1 | 1) {
  if (isDisabled.value) return;
  const target = index + delta;
  if (target < 0 || target >= rowKeys.value.length) return;
  if (
    !props.context.updateCurrent((rows) => {
      const next = [...rows];
      const moved = next.splice(index, 1)[0];
      if (!moved) return;
      next.splice(target, 0, moved);
      return next;
    })
  )
    return;
  const keys = [...rowKeys.value];
  keys.splice(target, 0, keys.splice(index, 1)[0]!);
  rowKeys.value = keys;
}

function checkRowState(condition: RuntimeArraySubField['hidden'], row: RowRecord) {
  return typeof condition === 'function' ? condition(row) : Boolean(condition);
}

function isEditableRowField(field: RuntimeArraySubField, row: RowRecord) {
  return ![field.hidden, field.disabled, field.readonly].some((state) => checkRowState(state, row));
}

// AI modified: pause validation for inactive row controls while keeping their mounted drafts.
function syncPendingRows() {
  const isPending =
    rowDrafts.value.size > 0 &&
    props.context.value.some((row, index) =>
      props.itemFields.some(
        (field) =>
          rowDrafts.value.has(`${rowKeys.value[index]}:${field.name}`) &&
          isEditableRowField(field, row),
      ),
    );
  props.context.setDraftPending(isPending);
}
watch([() => props.context.value, () => props.itemFields], syncPendingRows);

function visibleFields(row: RowRecord) {
  return props.itemFields.filter((field) => !checkRowState(field.hidden, row));
}

function rowFieldErrors(index: number, field: RuntimeArraySubField) {
  const errors = props.itemErrors?.[`${index}.${field.name}`] ?? [];
  const isPending = rowDrafts.value.has(`${rowKeys.value[index]}:${field.name}`);
  if (!isPending) return errors;
  if (field.control === 'number' || field.control === 'number-range')
    return [t('form.number.invalid'), ...errors];
  if (field.control === 'pin-input') return [t('form.pinInvalid'), ...errors];
  if (field.control === 'upload') return [t('form.upload.pendingError'), ...errors];
  return errors.length ? errors : [t('form.array.invalidItems')];
}

function nestedErrors(index: number, field: RuntimeArraySubField) {
  if (field.control !== 'field-array' || !props.itemErrors) return;
  const prefix = `${index}.${field.name}.`;
  return Object.fromEntries(
    Object.entries(props.itemErrors)
      .filter(([path]) => path.startsWith(prefix))
      .map(([path, errors]) => [path.slice(prefix.length), errors]),
  );
}

function childContext(
  index: number,
  row: RowRecord,
  field: RuntimeArraySubField,
): FieldControlContext<unknown> {
  const rowKey = rowKeys.value[index];
  const key = `${rowKey}:${field.name}`;
  const inputId = `${props.context.inputId}-${index}-${field.name}`;
  const parent = props.context;
  const displayedRevision = parent.draftRevision();
  const isReadonly = parent.readonly || checkRowState(field.readonly, row);
  const isFieldDisabled = parent.disabled || checkRowState(field.disabled, row);

  function updateCurrent(edit: (current: unknown) => unknown) {
    if (displayedRevision !== parent.draftRevision() || rowKey === undefined) return false;
    return parent.updateCurrent((rows) => {
      const rowIndex = rowKeys.value.indexOf(rowKey);
      const current = rows[rowIndex];
      if (!current || !isEditableRowField(field, current)) return;
      const nextRow = copySnapshot(current);
      const next = edit(readField(current, field.name));
      if (next === undefined || !writeField(nextRow, field.name, next)) return;
      const nextRows = [...rows];
      nextRows[rowIndex] = nextRow;
      return nextRows;
    });
  }

  return {
    value: readField(row, field.name),
    update: (next) => updateCurrent(() => next),
    updateCurrent,
    draftRevision: parent.draftRevision,
    blur: parent.blur,
    disabled: isFieldDisabled,
    readonly: isReadonly,
    isSubmitting: parent.isSubmitting,
    draftPending: rowDrafts.value.has(key),
    inputId,
    descriptionId: field.description ? `${inputId}-description` : '',
    errorId: `${inputId}-error`,
    errors: rowFieldErrors(index, field),
    registerFocus(focus) {
      if (focus) focusHandlers.set(key, focus);
      else focusHandlers.delete(key);
    },
    setDraftPending(pending) {
      if (
        displayedRevision !== parent.draftRevision() ||
        rowKey === undefined ||
        !rowKeys.value.includes(rowKey)
      )
        return;
      if (pending && (isFieldDisabled || isReadonly)) return;
      const next = new Set(rowDrafts.value);
      if (pending) next.add(key);
      else next.delete(key);
      rowDrafts.value = next;
      syncPendingRows();
    },
  };
}

onMounted(() =>
  props.context.registerFocus(() => {
    // AI modified: follow validation order and skip row actions when focusing an invalid control.
    let firstEditable: (() => void) | undefined;
    for (const [index, row] of props.context.value.entries()) {
      for (const field of props.itemFields) {
        if (!isEditableRowField(field, row)) continue;
        const focus = focusHandlers.get(`${rowKeys.value[index]}:${field.name}`);
        if (!focus) continue;
        if (
          rowFieldErrors(index, field).length ||
          rowDrafts.value.has(`${rowKeys.value[index]}:${field.name}`)
        ) {
          focus();
          return;
        }
        firstEditable ??= focus;
      }
    }
    if (firstEditable) firstEditable();
    else addButton.value?.$el.focus();
  }),
);
onBeforeUnmount(() => {
  props.context.registerFocus(undefined);
  props.context.setDraftPending(false);
});
</script>

<template>
  <div data-slot="field-array-wrap" class="flex min-w-0 flex-col gap-3">
    <p
      v-if="!context.value.length"
      data-slot="field-array-empty"
      class="rounded-lg border border-dashed border-border/80 bg-secondary/30 px-4 py-5 text-center text-xs text-muted-foreground"
    >
      {{ resolvedEmptyText }}
    </p>

    <div
      v-for="(row, index) in context.value"
      :key="rowKeys[index]"
      data-slot="field-array-item"
      class="flex flex-col gap-3 rounded-lg border border-border/80 bg-card/60 p-3.5"
    >
      <div class="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
        <span class="text-xs font-semibold text-muted-foreground">
          {{ t('form.array.itemTitle', { index: index + 1 }) }}
        </span>
        <div class="flex items-center gap-0.5">
          <Button
            v-if="sortable"
            type="button"
            variant="ghost"
            size="icon"
            data-slot="array-move-up"
            class="size-6 text-muted-foreground"
            :disabled="isDisabled || index === 0"
            :aria-label="t('form.array.moveUp')"
            @click="moveItem(index, -1)"
          >
            <ArrowUp class="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            v-if="sortable"
            type="button"
            variant="ghost"
            size="icon"
            data-slot="array-move-down"
            class="size-6 text-muted-foreground"
            :disabled="isDisabled || index === context.value.length - 1"
            :aria-label="t('form.array.moveDown')"
            @click="moveItem(index, 1)"
          >
            <ArrowDown class="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            data-slot="array-remove"
            class="size-6 text-muted-foreground hover:text-destructive"
            :disabled="!canRemove"
            :aria-label="t('form.array.remove')"
            @click="removeItem(index)"
          >
            <Trash2 class="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <FieldGroup :class="gridClass">
        <Field
          v-for="subField in visibleFields(row)"
          :key="subField.name"
          :class="subField.colSpan === 'full' ? 'md:col-span-full' : undefined"
          :data-invalid="rowFieldErrors(index, subField).length ? true : undefined"
        >
          <FieldLabel :for="`${context.inputId}-${index}-${subField.name}`">
            {{ subField.label }}
          </FieldLabel>
          <RenderField
            v-if="subField.render"
            :content="() => subField.render?.(childContext(index, row, subField))"
          />
          <slot
            v-else
            name="control"
            :field="subField"
            :context="childContext(index, row, subField)"
            :row="row"
            :child-errors="nestedErrors(index, subField)"
          />
          <FieldDescription
            v-if="subField.description"
            :id="`${context.inputId}-${index}-${subField.name}-description`"
          >
            {{ subField.description }}
          </FieldDescription>
          <p
            v-if="rowFieldErrors(index, subField).length"
            :id="`${context.inputId}-${index}-${subField.name}-error`"
            role="alert"
            class="text-xs text-destructive"
          >
            {{ rowFieldErrors(index, subField).join('；') }}
          </p>
        </Field>
      </FieldGroup>
    </div>

    <div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        ref="addButton"
        data-slot="array-add"
        :disabled="!canAdd"
        @click="addItem"
      >
        <Plus class="size-3.5" aria-hidden="true" />
        {{ resolvedAddLabel }}
      </Button>
    </div>
  </div>
</template>
