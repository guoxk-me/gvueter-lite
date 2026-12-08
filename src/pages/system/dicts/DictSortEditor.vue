<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { updateDictItem, type DictItem } from '@/api/dicts';
import { useUnsavedGuard } from '@/composables/use-tab-lifecycle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppI18n } from '@/locales';
const props = defineProps<{ entry: DictItem }>();
const emit = defineEmits<{ saved: [] }>();
const { t } = useAppI18n();
const isEditing = shallowRef(false);
const isSaving = shallowRef(false);
const draft = shallowRef('');
const message = shallowRef('');
useUnsavedGuard(computed(() => isEditing.value && draft.value !== String(props.entry.sortOrder)));
function edit() {
  draft.value = String(props.entry.sortOrder);
  message.value = '';
  isEditing.value = true;
}
async function save() {
  const sortOrder = Number(draft.value);
  if (!draft.value.trim() || !Number.isInteger(sortOrder) || Math.abs(sortOrder) > 9999) {
    message.value = t('common.sortRange');
    return;
  }
  if (isSaving.value) return;
  isSaving.value = true;
  message.value = '';
  const { id, dictTypeId } = props.entry;
  try {
    await updateDictItem(dictTypeId, id, { sortOrder });
    isEditing.value = false;
    emit('saved');
  } catch (error) {
    message.value = error instanceof Error ? error.message : t('form.loadFailed');
  } finally {
    isSaving.value = false;
  }
}
</script>
<template>
  <Button
    v-if="!isEditing"
    variant="ghost"
    size="sm"
    :aria-label="
      t('common.edit') + ' ' + t('pages.system.dicts.itemForm.sortOrder') + ' ' + entry.label
    "
    @click.stop="edit"
    >{{ entry.sortOrder }}</Button
  >
  <form v-else class="flex flex-wrap gap-1" @submit.prevent="save" @click.stop>
    <Input
      :model-value="draft"
      @update:model-value="draft = String($event)"
      type="number"
      step="1"
      min="-9999"
      max="9999"
      required
      :aria-label="t('pages.system.dicts.itemForm.sortOrder')"
      :disabled="isSaving"
    />
    <Button type="submit" size="sm" :disabled="isSaving">{{ t('common.save') }}</Button
    ><Button
      type="button"
      variant="ghost"
      size="sm"
      :disabled="isSaving"
      @click="isEditing = false"
      >{{ t('common.cancel') }}</Button
    >
    <span v-if="message" role="alert">{{ message }}</span>
  </form>
</template>
