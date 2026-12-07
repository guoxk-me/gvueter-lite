<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  ArrowDown,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUp,
  GripVertical,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  SlidersHorizontal,
} from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useAppI18n } from '@/locales';
import { MAX_STORED_COLUMN_WIDTH, type ColumnSetting } from './use-column-layout';
import type { TableDensity } from './types';

const { t } = useAppI18n();

const props = withDefaults(
  defineProps<{
    columns: readonly ColumnSetting[];
    hasOverrides: boolean;
    density: TableDensity;
    hasSearch?: boolean;
    searchVisible?: boolean;
    isFullscreen?: boolean;
  }>(),
  {
    hasSearch: false,
    searchVisible: true,
    isFullscreen: false,
  },
);
const emit = defineEmits<{
  visibility: [id: string, visible: boolean];
  visibilityAll: [visible: boolean];
  move: [id: string, target: string];
  width: [id: string, width?: number];
  fixed: [id: string, fixed?: 'left' | 'right' | 'none'];
  density: [density: TableDensity];
  toggleSearch: [];
  toggleFullscreen: [];
  reset: [];
}>();
const isOpen = shallowRef(false);
const dragging = shallowRef('');
const searchQuery = shallowRef('');
const densityOptions = computed<readonly { value: TableDensity; label: string }[]>(() => [
  { value: 'compact', label: t('table.columns.densityCompact') },
  { value: 'default', label: t('table.columns.densityDefault') },
  { value: 'comfortable', label: t('table.columns.densityComfortable') },
]);
const optionalColumns = computed(() => props.columns.filter((column) => !column.isRequired));
const visibleOptionalCount = computed(
  () => optionalColumns.value.filter((column) => column.isVisible).length,
);
const allOptionalChecked = computed<boolean | 'indeterminate'>(() => {
  if (!optionalColumns.value.length || visibleOptionalCount.value === optionalColumns.value.length)
    return true;
  if (visibleOptionalCount.value === 0) return false;
  return 'indeterminate';
});
const filteredColumns = computed(() => {
  const keyword = searchQuery.value.trim().toLowerCase();
  if (!keyword) return props.columns;
  return props.columns.filter(
    (column) =>
      column.title.toLowerCase().includes(keyword) || column.group.toLowerCase().includes(keyword),
  );
});
const hasActiveIndicator = computed(
  () => props.hasOverrides || (props.hasSearch && !props.searchVisible),
);
const pinnedTotalWidth = computed(() =>
  props.columns
    .filter((column) => column.isVisible && Boolean(column.fixed))
    .reduce((sum, column) => sum + (column.width ?? 160), 0),
);
const pinnedColumnCount = computed(
  () => props.columns.filter((column) => column.isVisible && Boolean(column.fixed)).length,
);
function adjacent(column: ColumnSetting, step: number) {
  return column.peers[column.peers.indexOf(column.id) + step];
}
function shift(column: ColumnSetting, step: number) {
  const target = adjacent(column, step);
  if (target) emit('move', column.id, target);
}
function toggleFixed(column: ColumnSetting, side: 'left' | 'right') {
  emit('fixed', column.id, column.fixed === side ? 'none' : side);
}
function commitWidth(column: ColumnSetting, event: Event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (input.validity.badInput) input.value = column.width?.toString() ?? '';
  else if (!input.value) {
    const fallbackWidth =
      column.defaultWidth ?? (column.fixed ? Math.max(160, column.minWidth) : undefined);
    input.value = fallbackWidth?.toString() ?? '';
    emit('width', column.id);
  } else {
    const width = Math.min(
      MAX_STORED_COLUMN_WIDTH,
      Math.max(column.minWidth, Math.round(input.valueAsNumber)),
    );
    input.value = String(width);
    emit('width', column.id, width);
  }
}
function handleToggleFullscreen() {
  isOpen.value = false;
  emit('toggleFullscreen');
}
</script>

<template>
  <Dialog
    v-model:open="isOpen"
    @update:open="
      (open) => {
        dragging = '';
        // AI modified: keep the filtered list visible through its closing transition.
        if (open) searchQuery = '';
      }
    "
  >
    <DialogTrigger as-child>
      <Button
        variant="ghost"
        data-slot="table-view-settings-trigger"
        class="relative size-11 gap-1.5 rounded-md text-xs font-medium text-foreground/80 hover:bg-card hover:text-foreground hover:shadow-2xs aria-expanded:bg-card aria-expanded:text-foreground aria-expanded:shadow-2xs md:h-7 md:w-auto md:px-2.5"
        :aria-label="t('table.columns.buttonLabel')"
        :title="t('table.columns.buttonTitle')"
      >
        <SlidersHorizontal class="size-3.5" aria-hidden="true" /><span class="hidden md:inline">{{
          t('table.columns.buttonLabel')
        }}</span>
        <span
          v-if="hasActiveIndicator"
          aria-hidden="true"
          class="absolute top-1 right-1 size-1.5 rounded-full bg-primary"
        />
      </Button>
    </DialogTrigger>
    <DialogContent
      class="flex max-h-[85dvh] flex-col gap-0 p-0 sm:max-w-lg"
      :show-close-button="false"
    >
      <DialogHeader class="border-b p-4 text-left">
        <DialogTitle>{{ t('table.columns.title') }}</DialogTitle>
        <DialogDescription>
          {{ t('table.columns.description') }}
        </DialogDescription>
      </DialogHeader>
      <div class="space-y-2.5 border-b bg-muted/40 px-4 py-3 text-xs">
        <div
          class="flex items-center justify-between gap-2"
          role="group"
          :aria-label="t('table.columns.densityGroupLabel')"
        >
          <span class="font-medium text-muted-foreground">{{
            t('table.columns.densityLabel')
          }}</span>
          <div class="inline-flex items-center gap-1 rounded-lg bg-secondary p-0.5">
            <Button
              v-for="option in densityOptions"
              :key="option.value"
              type="button"
              variant="ghost"
              size="sm"
              class="h-7 rounded-md px-2.5 text-xs"
              :class="
                density === option.value
                  ? 'bg-card font-semibold text-accent-foreground shadow-2xs hover:bg-card'
                  : 'text-muted-foreground hover:text-foreground'
              "
              :aria-pressed="density === option.value"
              @click="emit('density', option.value)"
              >{{ option.label }}</Button
            >
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3 pt-0.5">
          <Label
            v-if="hasSearch"
            class="flex min-h-8 items-center gap-2 text-xs font-medium text-muted-foreground"
          >
            <span>{{ t('table.columns.showFilterBar') }}</span>
            <Switch
              :aria-label="t('table.columns.showFilterBar')"
              :model-value="searchVisible"
              @update:model-value="emit('toggleSearch')"
            />
          </Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="ml-auto h-7 gap-1.5 text-xs"
            :aria-label="isFullscreen ? t('table.exitFullscreen') : t('table.enterFullscreen')"
            :aria-pressed="isFullscreen"
            @click="handleToggleFullscreen"
          >
            <component
              :is="isFullscreen ? Minimize2 : Maximize2"
              class="size-3.5"
              aria-hidden="true"
            />
            <span>{{ isFullscreen ? t('table.exitFullscreen') : t('table.enterFullscreen') }}</span>
          </Button>
        </div>
      </div>
      <template v-if="columns.length">
        <div
          v-if="optionalColumns.length > 0 || columns.length > 6"
          class="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
        >
          <Label
            v-if="optionalColumns.length > 0"
            class="flex min-h-8 items-center gap-2 text-xs font-medium text-muted-foreground"
          >
            <Checkbox
              :aria-label="t('table.columns.showAllOptionalLabel')"
              class="data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground"
              :model-value="allOptionalChecked"
              @update:model-value="emit('visibilityAll', $event === true)"
            >
              <template v-if="allOptionalChecked === 'indeterminate'" #default
                ><Minus class="size-3.5" aria-hidden="true"
              /></template>
            </Checkbox>
            <span>{{
              t('table.columns.showAllColumns', {
                visible: columns.filter((c) => c.isVisible).length,
                total: columns.length,
              })
            }}</span>
          </Label>
          <Input
            v-if="columns.length > 6"
            :model-value="searchQuery"
            type="search"
            :aria-label="t('table.columns.searchLabel')"
            :placeholder="t('table.columns.searchPlaceholder')"
            class="h-8 w-40 text-xs"
            @update:model-value="searchQuery = String($event)"
          />
        </div>
        <p
          v-if="pinnedColumnCount >= 3 || pinnedTotalWidth > 640"
          role="status"
          class="border-b bg-amber-500/10 px-4 py-1.5 text-xs text-amber-800 dark:text-amber-300"
        >
          {{
            t('table.columns.pinnedWarning', {
              count: pinnedColumnCount,
              width: pinnedTotalWidth,
            })
          }}
        </p>
        <ul class="min-h-0 overflow-y-auto px-3" :aria-label="t('table.columns.listLabel')">
          <li
            v-for="column in filteredColumns"
            :key="column.id"
            class="flex flex-wrap items-center gap-1 border-b py-1.5 last:border-0"
            :class="dragging === column.id && 'opacity-60'"
            @dragover="column.peers.includes(dragging) && $event.preventDefault()"
            @drop.prevent="
              emit('move', dragging, column.id);
              dragging = '';
            "
          >
            <!-- AI modified: arrow buttons provide the same ordering on touchscreens and keyboards as dragging. -->
            <span
              class="hidden w-5 sm:inline-flex"
              :draggable="column.peers.length > 1"
              @dragstart="
                dragging = column.id;
                $event.dataTransfer?.setData('text/plain', column.id);
              "
              @dragend="dragging = ''"
            >
              <GripVertical
                v-if="column.peers.length > 1"
                class="size-4 cursor-grab text-muted-foreground"
                aria-hidden="true"
              />
              <Lock
                v-else-if="column.lockReason"
                class="size-3.5 text-muted-foreground/70"
                aria-hidden="true"
              />
            </span>
            <Label class="flex min-h-11 min-w-24 flex-1 items-center gap-2">
              <Checkbox
                :model-value="column.isVisible"
                :disabled="column.isRequired"
                :aria-label="t('table.columns.showColumn', { title: column.title })"
                @update:model-value="emit('visibility', column.id, $event === true)"
              />
              <span class="min-w-0 break-words">
                <small v-if="column.group" class="block text-muted-foreground">{{
                  column.group
                }}</small>
                {{ column.title }}
                <small v-if="column.lockReason" class="ml-1 text-[11px] text-muted-foreground">{{
                  column.lockReason
                }}</small>
                <span
                  v-if="column.fixed"
                  class="ml-1 inline-flex items-center rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground"
                  >{{
                    column.fixed === 'left'
                      ? t('table.columns.pinnedLeftBadge')
                      : t('table.columns.pinnedRightBadge')
                  }}</span
                >
              </span>
            </Label>
            <div
              v-if="column.canPinLeft || column.canPinRight"
              class="inline-flex items-center gap-0.5"
              role="group"
              :aria-label="t('table.columns.pinGroupLabel', { title: column.title })"
            >
              <Button
                v-if="column.canPinLeft"
                type="button"
                size="icon"
                variant="ghost"
                class="size-11 md:size-8"
                :class="
                  column.fixed === 'left'
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground'
                "
                :aria-pressed="column.fixed === 'left'"
                :aria-label="
                  column.fixed === 'left'
                    ? t('table.columns.unpinLeftColumn', { title: column.title })
                    : t('table.columns.pinLeftColumn', { title: column.title })
                "
                :title="
                  column.fixed === 'left'
                    ? t('table.content.unpinLeft')
                    : t('table.content.pinLeft')
                "
                @click="toggleFixed(column, 'left')"
              >
                <ArrowLeftToLine class="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                v-if="column.canPinRight"
                type="button"
                size="icon"
                variant="ghost"
                class="size-11 md:size-8"
                :class="
                  column.fixed === 'right'
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground'
                "
                :aria-pressed="column.fixed === 'right'"
                :aria-label="
                  column.fixed === 'right'
                    ? t('table.columns.unpinRightColumn', { title: column.title })
                    : t('table.columns.pinRightColumn', { title: column.title })
                "
                :title="
                  column.fixed === 'right'
                    ? t('table.content.unpinRight')
                    : t('table.content.pinRight')
                "
                @click="toggleFixed(column, 'right')"
              >
                <ArrowRightToLine class="size-3.5" aria-hidden="true" />
              </Button>
            </div>
            <Input
              class="h-11 w-16 md:h-8"
              type="number"
              :min="column.minWidth"
              :max="MAX_STORED_COLUMN_WIDTH"
              step="1"
              inputmode="numeric"
              :placeholder="t('common.auto')"
              :title="
                t('table.columns.widthRangeTitle', {
                  min: column.minWidth,
                  max: MAX_STORED_COLUMN_WIDTH,
                })
              "
              :aria-label="t('table.columns.widthInputLabel', { title: column.title })"
              :model-value="column.width ?? ''"
              @change="commitWidth(column, $event)"
              @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
            />
            <Button
              v-for="step in [-1, 1]"
              :key="step"
              size="icon"
              variant="ghost"
              class="size-11 md:size-8"
              :disabled="!adjacent(column, step)"
              :aria-label="
                step < 0
                  ? t('table.columns.moveUp', { title: column.title })
                  : t('table.columns.moveDown', { title: column.title })
              "
              @click="shift(column, step)"
              ><component :is="step < 0 ? ArrowUp : ArrowDown" aria-hidden="true"
            /></Button>
          </li>
          <li
            v-if="!filteredColumns.length"
            class="py-6 text-center text-xs text-muted-foreground"
            role="status"
          >
            {{ t('table.columns.noMatch') }}
          </li>
        </ul>
      </template>
      <DialogFooter
        class="mx-0 mb-0 flex-row items-center justify-between border-t p-3 sm:justify-between"
      >
        <Button variant="ghost" :disabled="!hasOverrides" @click="emit('reset')">{{
          t('table.columns.resetLayout')
        }}</Button>
        <DialogClose as-child
          ><Button>{{ t('common.done') }}</Button></DialogClose
        >
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
