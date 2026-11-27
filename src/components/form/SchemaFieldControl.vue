<script setup lang="ts">
// AI modified: single centralized control dispatcher for SchemaForm across grouped, grid, and stacked layouts.
import { defineAsyncComponent } from 'vue';
import { X } from '@lucide/vue';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAppI18n } from '@/locales';
import FormArrayField from './FormArrayField.vue';
import FormCheckboxGroupField from './FormCheckboxGroupField.vue';
import FormDateField from './FormDateField.vue';
import FormDateTimeField from './FormDateTimeField.vue';
import FormNumberField from './FormNumberField.vue';
import FormNumberRangeField from './FormNumberRangeField.vue';
import FormPasswordField from './FormPasswordField.vue';
import FormPinInputField from './FormPinInputField.vue';
import FormRadioGroupField from './FormRadioGroupField.vue';
import FormSelectField from './FormSelectField.vue';
import FormSliderField from './FormSliderField.vue';
import FormTagsInputField from './FormTagsInputField.vue';
import FormTimeField from './FormTimeField.vue';
import FormTreeSelectField from './FormTreeSelectField.vue';
import FormUploadField from './FormUploadField.vue';
import type {
  ArrayFieldProps,
  CheckboxGroupFieldProps,
  DateFieldProps,
  DateTimeFieldProps,
  FieldContext,
  NumberFieldProps,
  NumberRangeFieldProps,
  NumberRangeValue,
  PasswordFieldProps,
  PinInputFieldProps,
  RadioGroupFieldProps,
  RichTextFieldProps,
  SelectFieldProps,
  SelectOptionValue,
  SliderFieldProps,
  TagsInputFieldProps,
  TextareaFieldProps,
  TimeFieldProps,
  TreeSelectFieldProps,
  UploadedFileItem,
  UploadFieldProps,
} from './types';

export interface RuntimeFormField {
  readonly name: string;
  readonly label: string;
  readonly control: string;
  readonly props?: Record<string, unknown>;
}

const FormRichTextField = defineAsyncComponent(() => import('./FormRichTextField.vue'));

const { t } = useAppI18n();

const props = defineProps<{
  field: RuntimeFormField;
  context: FieldContext<unknown>;
  formValues: object;
  defaultClearable: boolean;
  arrayErrors?: Readonly<Record<string, readonly string[]>>;
  registerElement: (name: string, element: unknown) => void;
  clearInputField: (name: string, context: FieldContext<unknown>) => void;
}>();

function isInputClearable(): boolean {
  return (
    props.field.control === 'input' &&
    Boolean((props.field.props?.clearable as boolean | undefined) ?? props.defaultClearable)
  );
}

function inputControlProps() {
  if (props.field.control !== 'input' || !props.field.props) return undefined;
  const { clearable: _clearable, ...rest } = props.field.props;
  return rest;
}

function checkboxControlProps() {
  if (props.field.control !== 'checkbox' || !props.field.props) return undefined;
  const { text: _text, ...rest } = props.field.props;
  return rest;
}

function describedBy(): string | undefined {
  return (
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined
  );
}
</script>

<template>
  <div
    v-if="field.control === 'input' && isInputClearable()"
    data-slot="field-input-wrap"
    class="flex min-w-0 flex-1 items-center gap-0.5"
  >
    <Input
      v-bind="inputControlProps()"
      :id="context.inputId"
      :ref="(el) => registerElement(field.name, el)"
      :model-value="String(context.value)"
      :disabled="context.disabled"
      :readonly="context.readonly"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy()"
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
    v-bind="inputControlProps()"
    :id="context.inputId"
    :ref="(el) => registerElement(field.name, el)"
    :model-value="String(context.value)"
    :disabled="context.disabled"
    :readonly="context.readonly"
    :aria-invalid="Boolean(context.errors.length)"
    :aria-describedby="describedBy()"
    @update:model-value="(next) => context.update(String(next))"
    @blur="context.blur"
  />
  <Textarea
    v-else-if="field.control === 'textarea'"
    v-bind="field.props as TextareaFieldProps | undefined"
    :id="context.inputId"
    :ref="(el) => registerElement(field.name, el)"
    :model-value="String(context.value)"
    :disabled="context.disabled"
    :readonly="context.readonly"
    :aria-invalid="Boolean(context.errors.length)"
    :aria-describedby="describedBy()"
    @update:model-value="(next) => context.update(String(next))"
    @blur="context.blur"
  />
  <FormPasswordField
    v-else-if="field.control === 'password'"
    v-bind="field.props as PasswordFieldProps | undefined"
    :context="context as FieldContext<string>"
  />
  <FormNumberField
    v-else-if="field.control === 'number'"
    v-bind="field.props as NumberFieldProps | undefined"
    :context="context as FieldContext<number | null>"
  />
  <FormSliderField
    v-else-if="field.control === 'slider'"
    v-bind="field.props as SliderFieldProps | undefined"
    :context="context as FieldContext<number | null>"
  />
  <FormRadioGroupField
    v-else-if="field.control === 'radio-group'"
    v-bind="field.props as unknown as RadioGroupFieldProps<SelectOptionValue>"
    :context="context as FieldContext<string | number | null>"
  />
  <FormCheckboxGroupField
    v-else-if="field.control === 'checkbox-group'"
    v-bind="field.props as unknown as CheckboxGroupFieldProps<SelectOptionValue>"
    :context="context as FieldContext<readonly string[] | readonly number[]>"
  />
  <FormTagsInputField
    v-else-if="field.control === 'tags-input'"
    v-bind="field.props as TagsInputFieldProps | undefined"
    :context="context as FieldContext<readonly string[]>"
  />
  <FormPinInputField
    v-else-if="field.control === 'pin-input'"
    v-bind="field.props as PinInputFieldProps | undefined"
    :context="context as FieldContext<string>"
  />
  <FormSelectField
    v-else-if="field.control === 'select' || field.control === 'multi-select'"
    v-bind="field.props as unknown as SelectFieldProps<SelectOptionValue, unknown>"
    :multiple="
      field.control === 'multi-select'
        ? true
        : Boolean((field.props as { multiple?: boolean } | undefined)?.multiple)
    "
    :form-values="formValues"
    :context="
      context as FieldContext<string | number | null | readonly string[] | readonly number[]>
    "
  />
  <FormTreeSelectField
    v-else-if="field.control === 'tree-select'"
    v-bind="field.props as unknown as TreeSelectFieldProps<SelectOptionValue>"
    :context="
      context as FieldContext<string | number | null | readonly string[] | readonly number[]>
    "
  />
  <FormDateField
    v-else-if="field.control === 'date' || field.control === 'date-range'"
    v-bind="field.props as DateFieldProps | undefined"
    :label="field.label"
    :range="field.control === 'date-range'"
    :context="context as FieldContext<string | null>"
  />
  <FormTimeField
    v-else-if="field.control === 'time'"
    v-bind="field.props as TimeFieldProps | undefined"
    :context="context as FieldContext<string | null>"
  />
  <FormDateTimeField
    v-else-if="field.control === 'datetime'"
    v-bind="field.props as DateTimeFieldProps | undefined"
    :label="field.label"
    :context="context as FieldContext<string | null>"
  />
  <FormNumberRangeField
    v-else-if="field.control === 'number-range'"
    v-bind="field.props as NumberRangeFieldProps | undefined"
    :label="field.label"
    :context="context as FieldContext<NumberRangeValue>"
  />
  <FormUploadField
    v-else-if="field.control === 'upload'"
    v-bind="field.props as unknown as UploadFieldProps"
    :context="context as FieldContext<readonly UploadedFileItem[]>"
  />
  <FormRichTextField
    v-else-if="field.control === 'richtext'"
    v-bind="field.props as RichTextFieldProps | undefined"
    :context="context as FieldContext<string>"
  />
  <FormArrayField
    v-else-if="field.control === 'field-array'"
    v-bind="
      field.props as unknown as Omit<ArrayFieldProps<Record<string, unknown>>, 'itemFields'> & {
        itemFields: readonly RuntimeFormField[];
      }
    "
    :item-errors="arrayErrors"
    :context="context as FieldContext<readonly Record<string, unknown>[]>"
  />
  <div
    v-else-if="field.control === 'checkbox'"
    data-slot="field-checkbox-control"
    class="flex items-center gap-2"
  >
    <Checkbox
      v-bind="checkboxControlProps()"
      :id="context.inputId"
      :ref="(el) => registerElement(field.name, el)"
      :model-value="context.value === true"
      :disabled="context.disabled || context.readonly"
      :aria-readonly="context.readonly"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy()"
      @update:model-value="(next) => context.update(next === true)"
      @blur="context.blur"
    />
    <Label
      v-if="typeof field.props?.text === 'string' && field.props.text"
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
      :aria-describedby="describedBy()"
      @update:model-value="context.update"
      @blur="context.blur"
    />
  </div>
</template>
