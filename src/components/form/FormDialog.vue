<script
  setup
  lang="ts"
  generic="T extends object, F extends readonly FormField<T>[], C extends EditorContext, R"
>
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, useTemplateRef } from 'vue';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

import { useAppI18n } from '@/locales';
import DiscardDialog from '@/components/modal/DiscardDialog.vue';
import SchemaForm from './SchemaForm.vue';
import { useFormContainer, type DiscardConfirmation } from './use-form-container';
import type {
  FormSlots,
  EditorContext,
  FormField,
  FormGroup,
  FormColumns,
  FormCrossRule,
  FormHandle,
  SubmitValues,
} from './types';

const props = withDefaults(
  defineProps<{
    open: boolean;
    context: C;
    fields: F;
    title?: string;
    description?: string;
    blocked?: boolean;
    columns?: FormColumns;
    groups?: readonly FormGroup[];
    rules?: readonly FormCrossRule<T>[];
    load: (context: C) => T | Promise<T>;
    submit: (values: SubmitValues<T, F>, context: C) => R | Promise<R>;
  }>(),
  { blocked: false },
);
const { t } = useAppI18n();
const resolvedTitle = computed(() => props.title ?? t('form.defaultEditTitle'));
const resolvedDescription = computed(() => props.description ?? t('form.dialogDescription'));
const slots = defineSlots<FormSlots<T, R>>();
const fieldSlotNames = computed(() => Object.keys(slots) as (keyof FormSlots<T, R> & string)[]);
const emit = defineEmits<{
  'update:open': [open: boolean];
  saved: [event: { context: C; saved: R }];
}>();
const confirmation = useTemplateRef<DiscardConfirmation>('confirmation');

const {
  isOpen,
  isLoading,
  initialValues,
  loadError,
  sessionKey,
  formRef,
  isReady,
  isSubmitting,
  isDirty,
  initialize,
  requestClose,
  save,
  saved,
  afterClose,
  submit,
  validate,
  reset,
  focusField,
} = useFormContainer<T, F, C, R>({
  open: () => props.open,
  context: () => props.context,
  load: (ctx) => props.load(ctx),
  submit: (values, ctx) => props.submit(values, ctx),
  confirmation,
  onUpdateOpen: (open) => emit('update:open', open),
  onSaved: (event) => emit('saved', event),
});

defineExpose({
  submit,
  validate,
  reset,
  focusField,
  requestClose,
  isDirty,
  isSubmitting,
  isLoading,
  isReady,
});
</script>
<template>
  <Dialog
    :open="isOpen"
    @update:open="
      (open) => {
        if (!open) requestClose();
      }
    "
  >
    <DialogContent
      class="flex max-h-[90dvh] flex-col sm:max-w-lg"
      :show-close-button="!isSubmitting"
      @close-auto-focus="afterClose"
    >
      <DialogHeader
        ><DialogTitle>{{ resolvedTitle }}</DialogTitle
        ><DialogDescription>{{ resolvedDescription }}</DialogDescription></DialogHeader
      >
      <!-- AI modified: scroll long editors inside the viewport while preserving header and cancel access. -->
      <div
        class="flex min-h-0 flex-col gap-4 overflow-y-auto px-1 [&_[data-slot=form-actions]]:sticky [&_[data-slot=form-actions]]:bottom-0 [&_[data-slot=form-actions]]:z-10 [&_[data-slot=form-actions]]:bg-popover [&_[data-slot=form-actions]]:py-2"
      >
        <p v-if="isLoading" role="status">{{ t('form.loading') }}</p>
        <div v-else-if="loadError" class="flex flex-col gap-3">
          <p role="alert">{{ loadError }}</p>
          <Button type="button" variant="outline" :disabled="isLoading" @click="initialize">{{
            t('form.retryLoad')
          }}</Button>
        </div>
        <SchemaForm
          protect-navigation
          save-shortcut
          v-else-if="initialValues"
          :key="sessionKey"
          :ref="(instance: unknown) => (formRef = instance as FormHandle<R> | null)"
          :initial-values="initialValues"
          :fields="fields"
          :columns="columns"
          :groups="groups"
          :rules="rules"
          :submit="save"
          :active="isOpen"
          :blocked="blocked"
          @saved="saved"
        >
          <template v-for="name in fieldSlotNames" #[name]="scope"
            ><slot :name="name" v-bind="scope"
          /></template>
        </SchemaForm>
        <p v-if="blocked" role="status" class="text-muted-foreground text-sm">
          {{ t('form.blockedNotice') }}
        </p>
      </div>
      <Button type="button" variant="ghost" :disabled="isSubmitting" @click="requestClose">{{
        t('common.cancel')
      }}</Button>
    </DialogContent>
  </Dialog>
  <DiscardDialog ref="confirmation" />
</template>
