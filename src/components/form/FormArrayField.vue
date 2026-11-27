<script setup lang="ts">
// AI modified: declarative dynamic FieldArray control supporting add, remove, reorder, min/max bounds, and per-row field validation.
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { ArrowDown, ArrowUp, Plus, Trash2 } from '@lucide/vue';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { copySnapshot } from '@/composables/state-snapshot';
import { useAppI18n } from '@/locales';
import FormDateField from './FormDateField.vue';
import FormNumberField from './FormNumberField.vue';
import FormSelectField from './FormSelectField.vue';
import { readField, writeField } from './field-path';
import type {
  DateFieldProps,
  FieldColSpan,
  FieldContext,
  FormColumns,
  NumberFieldProps,
  SelectOption,
  SelectOptionValue,
  TextareaFieldProps,
} from './types';

const { t } = useAppI18n();

type RowRecord = Record<string, unknown>;

interface RuntimeArraySubField {
  readonly name: string;
  readonly label: string;
  readonly control: string;
  readonly colSpan?: FieldColSpan;
  readonly props?: Record<string, unknown>;
}

const props = withDefaults(
  defineProps<{
    context: FieldContext<readonly RowRecord[]>;
    itemFields: readonly RuntimeArraySubField[];
    createItem: () => RowRecord;
    columns?: FormColumns;
    minItems?: number;
    maxItems?: number;
    sortable?: boolean;
    addLabel?: string;
    emptyText?: string;
    itemErrors?: Readonly<Record<string, readonly string[]>>;
  }>(),
  {
    columns: 2,
    minItems: 0,
    sortable: true,
  },
);

const root = useTemplateRef<HTMLElement>('root');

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
  props.context.update([...props.context.value, copySnapshot(props.createItem())]);
}

function removeItem(index: number) {
  if (!canRemove.value) return;
  props.context.update(props.context.value.filter((_, idx) => idx !== index));
}

function moveItem(index: number, delta: -1 | 1) {
  if (isDisabled.value) return;
  const target = index + delta;
  if (target < 0 || target >= props.context.value.length) return;
  const next = [...props.context.value];
  const [moved] = next.splice(index, 1);
  if (moved === undefined) return;
  next.splice(target, 0, moved);
  props.context.update(next);
}

function updateItemField(index: number, name: string, value: unknown) {
  if (isDisabled.value) return;
  const next = props.context.value.map((row, idx) => {
    if (idx !== index) return row;
    const cloned = copySnapshot(row);
    writeField(cloned, name, value);
    return cloned;
  });
  props.context.update(next);
}

function rowFieldErrors(index: number, name: string): readonly string[] {
  return props.itemErrors?.[`${index}.${name}`] ?? [];
}

function childContext<V>(index: number, field: RuntimeArraySubField): FieldContext<V> {
  const row = props.context.value[index] ?? {};
  const value = readField(row, field.name) as V;
  const inputId = `${props.context.inputId}-${index}-${field.name}`;
  const errs = rowFieldErrors(index, field.name);
  return {
    value,
    update: (next) => updateItemField(index, field.name, next),
    blur: () => props.context.blur(),
    disabled: isDisabled.value,
    readonly: props.context.readonly,
    isSubmitting: props.context.isSubmitting,
    draftPending: false,
    inputId,
    descriptionId: '',
    errorId: `${inputId}-error`,
    errors: errs,
    registerFocus: () => {},
    setDraftPending: () => {},
  };
}

onMounted(() =>
  props.context.registerFocus(() => {
    const first = root.value?.querySelector<HTMLElement>('input, textarea, button');
    first?.scrollIntoView?.({ block: 'nearest' });
    first?.focus();
  }),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>

<template>
  <div ref="root" data-slot="field-array-wrap" class="flex min-w-0 flex-col gap-3">
    <p
      v-if="!context.value.length"
      data-slot="field-array-empty"
      class="rounded-lg border border-dashed border-border/80 bg-secondary/30 px-4 py-5 text-center text-xs text-muted-foreground"
    >
      {{ resolvedEmptyText }}
    </p>

    <div
      v-for="(_, index) in context.value"
      :key="index"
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

      <div :class="gridClass">
        <Field
          v-for="subField in itemFields"
          :key="subField.name"
          :class="subField.colSpan === 'full' ? 'md:col-span-full' : undefined"
          :data-invalid="rowFieldErrors(index, subField.name).length ? true : undefined"
        >
          <FieldLabel :for="`${context.inputId}-${index}-${subField.name}`">
            {{ subField.label }}
          </FieldLabel>

          <Input
            v-if="subField.control === 'input'"
            :id="`${context.inputId}-${index}-${subField.name}`"
            :model-value="String(readField(context.value[index]!, subField.name) ?? '')"
            :placeholder="subField.props?.placeholder as string | undefined"
            :type="subField.props?.type as 'text' | 'email' | undefined"
            :disabled="isDisabled"
            :aria-invalid="Boolean(rowFieldErrors(index, subField.name).length)"
            @update:model-value="(val) => updateItemField(index, subField.name, String(val))"
            @blur="context.blur"
          />
          <Textarea
            v-else-if="subField.control === 'textarea'"
            v-bind="subField.props as TextareaFieldProps | undefined"
            :id="`${context.inputId}-${index}-${subField.name}`"
            :model-value="String(readField(context.value[index]!, subField.name) ?? '')"
            :disabled="isDisabled"
            :aria-invalid="Boolean(rowFieldErrors(index, subField.name).length)"
            @update:model-value="(val) => updateItemField(index, subField.name, String(val))"
            @blur="context.blur"
          />
          <FormNumberField
            v-else-if="subField.control === 'number'"
            v-bind="subField.props as NumberFieldProps | undefined"
            :context="childContext<number | null>(index, subField)"
          />
          <FormSelectField
            v-else-if="subField.control === 'select' || subField.control === 'multi-select'"
            :options="
              subField.props?.options as readonly SelectOption<SelectOptionValue>[] | undefined
            "
            :multiple="
              subField.control === 'multi-select' ? true : Boolean(subField.props?.multiple)
            "
            :searchable="Boolean(subField.props?.searchable)"
            :placeholder="subField.props?.placeholder as string | undefined"
            :context="
              childContext<string | number | null | readonly string[] | readonly number[]>(
                index,
                subField,
              )
            "
          />
          <FormDateField
            v-else-if="subField.control === 'date'"
            v-bind="subField.props as DateFieldProps | undefined"
            :label="subField.label"
            :context="childContext<string | null>(index, subField)"
          />
          <div v-else-if="subField.control === 'checkbox'" class="flex items-center gap-2">
            <Checkbox
              :id="`${context.inputId}-${index}-${subField.name}`"
              :model-value="readField(context.value[index]!, subField.name) === true"
              :disabled="isDisabled"
              @update:model-value="(val) => updateItemField(index, subField.name, val === true)"
            />
            <Label
              v-if="typeof subField.props?.text === 'string' && subField.props.text"
              :for="`${context.inputId}-${index}-${subField.name}`"
              class="text-sm font-normal"
            >
              {{ subField.props.text }}
            </Label>
          </div>
          <div v-else-if="subField.control === 'switch'" class="flex items-center">
            <Switch
              :id="`${context.inputId}-${index}-${subField.name}`"
              :model-value="readField(context.value[index]!, subField.name) === true"
              :disabled="isDisabled"
              @update:model-value="(val) => updateItemField(index, subField.name, val)"
            />
          </div>

          <p
            v-if="rowFieldErrors(index, subField.name).length"
            role="alert"
            class="text-xs text-destructive"
          >
            {{ rowFieldErrors(index, subField.name).join('；') }}
          </p>
        </Field>
      </div>
    </div>

    <div>
      <Button
        type="button"
        variant="outline"
        size="sm"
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
