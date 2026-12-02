<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAppI18n } from '@/locales';

const props = defineProps<{ page: number; pageCount: number; disabled: boolean }>();
const emit = defineEmits<{ navigate: [page: number] }>();
const { t } = useAppI18n();
const isOpen = shallowRef(false);
const target = shallowRef<string | number>('');
const pageNumber = computed(() => Number(target.value));
const canJump = computed(
  () =>
    !props.disabled &&
    Number.isInteger(pageNumber.value) &&
    pageNumber.value >= 1 &&
    pageNumber.value <= props.pageCount,
);
function jump(page: number) {
  if (props.disabled || !Number.isInteger(page) || page < 1 || page > props.pageCount) return;
  isOpen.value = false;
  if (page !== props.page) emit('navigate', page);
}
</script>

<template>
  <!-- AI modified: use the existing page indicator as the entry point so short screens keep a compact footer. -->
  <Popover
    v-model:open="isOpen"
    @update:open="
      (open) => {
        if (open) target = String(page);
      }
    "
  >
    <PopoverTrigger as-child
      ><Button
        size="sm"
        variant="link"
        :aria-label="t('table.pagination.jumpLabel')"
        class="h-auto min-h-0 px-0 text-xs"
        :disabled="disabled || pageCount < 2"
        >{{ t('table.pagination.pageIndicator', { page, pageCount }) }}</Button
      ></PopoverTrigger
    >
    <PopoverContent
      class="w-60 p-3"
      :collision-padding="8"
      :aria-label="t('table.pagination.jumpLabel')"
    >
      <form class="flex items-end gap-2" @submit.prevent="jump(pageNumber)">
        <Label class="flex min-w-0 flex-1 flex-col gap-1"
          >{{ t('table.pagination.jumpInputHeading', { pageCount }) }}
          <Input
            type="number"
            inputmode="numeric"
            min="1"
            :max="pageCount"
            v-model="target"
            :aria-label="t('table.pagination.jumpTargetLabel')"
          />
        </Label>
        <Button type="submit" :disabled="!canJump">{{ t('table.pagination.jumpAction') }}</Button>
      </form>
      <div class="flex justify-between">
        <Button variant="ghost" size="sm" :disabled="disabled || page === 1" @click="jump(1)">{{
          t('table.pagination.firstPage')
        }}</Button>
        <Button
          variant="ghost"
          size="sm"
          :disabled="disabled || page === pageCount"
          @click="jump(pageCount)"
          >{{ t('table.pagination.lastPage') }}</Button
        >
      </div>
    </PopoverContent>
  </Popover>
</template>
