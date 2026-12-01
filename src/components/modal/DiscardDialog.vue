<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { onBeforeUnmount, shallowRef } from 'vue';

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { useAppI18n } from '@/locales';

const description = shallowRef('');
const { t } = useAppI18n();
const isOpen = shallowRef(false);
let resolveDecision: ((accepted: boolean) => void) | undefined;
// AI modified: all discard entry points await the same confirmation, including unmount cancellation.
function ask(prompt?: string): Promise<boolean> {
  if (resolveDecision) return Promise.resolve(false);
  description.value = prompt ?? '';
  isOpen.value = true;
  return new Promise((resolve) => {
    resolveDecision = resolve;
  });
}
// AI modified: the action uses capture so Reka close events cannot settle acceptance as cancellation.
function settle(accepted: boolean) {
  isOpen.value = false;
  resolveDecision?.(accepted);
  resolveDecision = undefined;
}
onBeforeUnmount(() => settle(false));
defineExpose({ ask });
</script>
<template>
  <AlertDialog
    :open="isOpen"
    @update:open="
      (open) => {
        if (!open) settle(false);
      }
    "
  >
    <AlertDialogContent>
      <AlertDialogHeader
        ><AlertDialogTitle>{{ t('form.discardTitle') }}</AlertDialogTitle
        ><AlertDialogDescription>{{
          description || t('form.discardDescription')
        }}</AlertDialogDescription></AlertDialogHeader
      >
      <AlertDialogFooter
        ><AlertDialogCancel @click="settle(false)">{{
          t('form.continueEditing')
        }}</AlertDialogCancel
        ><AlertDialogAction @click.capture="settle(true)">{{
          t('form.discardChanges')
        }}</AlertDialogAction></AlertDialogFooter
      >
    </AlertDialogContent>
  </AlertDialog>
</template>
