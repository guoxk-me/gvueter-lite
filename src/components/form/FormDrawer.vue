<script
  setup
  lang="ts"
  generic="T extends object, F extends readonly FormField<T>[], C extends EditorContext, R"
>
// AI modified: FormDrawer shares the exact editing container lifecycle with FormDialog over shadcn-vue Sheet.
import { computed, useTemplateRef } from 'vue';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  type SheetSide,
} from '@/components/ui/sheet';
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
    side?: SheetSide;
    blocked?: boolean;
    columns?: FormColumns;
    groups?: readonly FormGroup[];
    rules?: readonly FormCrossRule<T>[];
    load: (context: C) => T | Promise<T>;
    submit: (values: SubmitValues<T, F>, context: C) => R | Promise<R>;
  }>(),
  { side: 'right', blocked: false },
);
const { t } = useAppI18n();
const resolvedTitle = computed(() => props.title ?? t('form.defaultEditTitle'));
const resolvedDescription = computed(() => props.description ?? t('form.dialogDescription'));
const slots = defineSlots<FormSlots<T, R> & { notice?: () => unknown }>();
const fieldSlotNames = computed(
  () => Object.keys(slots).filter((key) => key !== 'notice') as (keyof FormSlots<T, R> & string)[],
);
const emit = defineEmits<{
  'update:open': [open: boolean];
  closed: [];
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

// AI modified: allow a follow-up dialog to claim focus after the drawer releases it.
function finishClose(event: Event) {
  if (isOpen.value) return;
  afterClose(event);
  emit('closed');
}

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
  <Sheet
    :open="isOpen"
    @update:open="
      (open) => {
        if (!open) requestClose();
      }
    "
  >
    <SheetContent
      :side="side"
      class="sm:max-w-xl"
      :show-close-button="!isSubmitting"
      @close-auto-focus="finishClose"
    >
      <SheetHeader
        ><SheetTitle>{{ resolvedTitle }}</SheetTitle
        ><SheetDescription>{{ resolvedDescription }}</SheetDescription></SheetHeader
      >
      <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
        <slot name="notice" />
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
      <div class="flex justify-end border-t pt-3">
        <Button type="button" variant="ghost" :disabled="isSubmitting" @click="requestClose">{{
          t('common.cancel')
        }}</Button>
      </div>
    </SheetContent>
  </Sheet>
  <DiscardDialog ref="confirmation" />
</template>
