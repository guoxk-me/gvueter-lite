<script setup lang="ts">
import { shallowRef } from 'vue';
import { toast } from 'vue-sonner';
import { BookOpenText, LoaderCircle, Pencil, Plus, Search, Trash2 } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAppI18n } from '@/locales';
import { deleteDictType, type DictType } from '@/api/dicts';

const props = defineProps<{
  dictTypes: readonly DictType[];
  invalidateDicts: () => Promise<void>;
  isLoading: boolean;
  hasError: boolean;
  isFetching: boolean;
}>();
const typeKeyword = defineModel<string>('keyword', { required: true });
const selectedTypeId = defineModel<string | null>('selected', { required: true });
const emit = defineEmits<{ retry: []; create: []; edit: [dictType: DictType] }>();
const { t } = useAppI18n();
const deleteTypeOpen = shallowRef(false);
const deletingType = shallowRef(false);
const pendingDeleteType = shallowRef<DictType | null>(null);
function askDeleteType(dictType: DictType) {
  pendingDeleteType.value = dictType;
  deleteTypeOpen.value = true;
}

async function handleConfirmDeleteType() {
  const target = pendingDeleteType.value;
  if (!target || deletingType.value) return;
  deletingType.value = true;
  try {
    await deleteDictType(target.id);
    deleteTypeOpen.value = false;
    if (selectedTypeId.value === target.id) {
      selectedTypeId.value = null;
    }
    await props.invalidateDicts();
    toast.success(t('pages.system.dicts.messages.typeDeleted'));
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t('common.unknownError'));
  } finally {
    deletingType.value = false;
  }
}
</script>
<template>
  <section
    class="flex min-h-0 flex-col rounded-xl border border-border/60 bg-card p-4"
    :aria-label="t('pages.system.dicts.typesRegion')"
  >
    <div class="flex items-center justify-between gap-2">
      <p class="text-sm font-semibold text-foreground">
        {{ t('pages.system.dicts.typesTitle') }}
      </p>
      <Button size="sm" @click="emit('create')">
        <Plus :size="14" aria-hidden="true" />
        {{ t('pages.system.dicts.actions.createType') }}
      </Button>
    </div>

    <div class="relative mt-3">
      <Search
        :size="14"
        class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        :model-value="typeKeyword"
        :placeholder="t('pages.system.dicts.typeSearchPlaceholder')"
        class="h-9 pl-8 text-[13px]"
        @update:model-value="typeKeyword = String($event)"
      />
    </div>

    <div class="mt-3 min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
      <div v-if="isLoading" class="space-y-2">
        <Skeleton class="h-14 w-full rounded-lg" />
        <Skeleton class="h-14 w-full rounded-lg" />
        <Skeleton class="h-14 w-full rounded-lg" />
      </div>

      <div v-else-if="hasError" role="alert" class="space-y-2 text-sm">
        <p>{{ t('table.loadFailed') }}</p>
        <Button size="sm" variant="outline" :disabled="isFetching" @click="emit('retry')">{{
          t('common.retry')
        }}</Button>
      </div>
      <div
        v-else-if="!dictTypes.length"
        class="flex flex-col items-center justify-center gap-2 py-10 text-center text-xs text-muted-foreground"
      >
        <BookOpenText :size="22" class="opacity-60" aria-hidden="true" />
        <p>{{ t('pages.system.dicts.emptyTypes') }}</p>
      </div>

      <ul
        v-else
        class="space-y-1.5"
        role="listbox"
        :aria-label="t('pages.system.dicts.typesTitle')"
      >
        <li v-for="dictType in dictTypes" :key="dictType.id">
          <div
            class="group flex items-start justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors"
            :class="
              selectedTypeId === dictType.id
                ? 'border-primary/40 bg-accent/60'
                : 'border-transparent hover:bg-muted/60'
            "
          >
            <Button
              variant="ghost"
              type="button"
              role="option"
              :aria-selected="selectedTypeId === dictType.id"
              class="h-auto min-w-0 flex-1 flex-col items-start gap-1 p-0 text-left hover:bg-transparent"
              @click="selectedTypeId = dictType.id"
            >
              <div class="flex w-full items-center gap-1.5">
                <span class="truncate text-[13px] font-medium text-foreground">
                  {{ dictType.name }}
                </span>
                <Badge variant="secondary" class="px-1.5 py-0 text-[10px] tabular-nums">
                  {{ dictType.itemCount }}
                </Badge>
                <Badge v-if="!dictType.enabled" variant="outline" class="px-1.5 py-0 text-[10px]">
                  {{ t('pages.system.dicts.statusDisabled') }}
                </Badge>
              </div>
              <span class="truncate font-mono text-[11px] text-muted-foreground">
                {{ dictType.code }}
              </span>
            </Button>

            <div class="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon-sm"
                :aria-label="`${t('common.edit')} ${dictType.name}`"
                @click="emit('edit', dictType)"
              >
                <Pencil :size="13" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                class="text-destructive hover:text-destructive"
                :disabled="dictType.isSystem"
                :aria-label="`${t('pages.system.dicts.actions.delete')} ${dictType.name}`"
                @click="askDeleteType(dictType)"
              >
                <Trash2 :size="13" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </li>
      </ul>
    </div>
  </section>
  <AlertDialog
    :open="deleteTypeOpen"
    @update:open="(open) => !deletingType && (deleteTypeOpen = open)"
  >
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{{ t('pages.system.dicts.confirm.deleteTypeTitle') }}</AlertDialogTitle>
        <AlertDialogDescription>
          {{
            t('pages.system.dicts.confirm.deleteTypeDescription', {
              name: pendingDeleteType?.name ?? '',
            })
          }}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel :disabled="deletingType">{{ t('common.cancel') }}</AlertDialogCancel>
        <Button variant="destructive" :disabled="deletingType" @click="handleConfirmDeleteType">
          <LoaderCircle v-if="deletingType" class="size-4 animate-spin" aria-hidden="true" />
          {{ t('pages.system.dicts.actions.delete') }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
