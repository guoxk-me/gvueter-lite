<script setup lang="ts">
// AI modified: formal Select and searchable Combobox control for SchemaForm supporting single, string-joined and array multi-select.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue';
import { ChevronDownIcon, X } from '@lucide/vue';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Combobox,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxViewport,
} from '@/components/ui/combobox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from '@/components/ui/select';

import { useAppI18n } from '@/locales';
import type { FieldContext, SelectOption } from './types';

const { t } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldContext<string | readonly string[]>;
    options: readonly SelectOption[];
    multiple?: boolean;
    searchable?: boolean;
    searchPlaceholder?: string;
    emptyText?: string;
    maxDisplayCount?: number;
    placeholder?: string;
    allLabel?: string;
    clearLabel?: string;
    separator?: string;
  }>(),
  {
    multiple: false,
    searchable: false,
    maxDisplayCount: 1,
    separator: '、',
  },
);

const resolvedAllLabel = computed(() => props.allLabel ?? t('form.select.all'));
const resolvedClearLabel = computed(() => props.clearLabel ?? t('form.select.clear'));
const resolvedSearchPlaceholder = computed(
  () => props.searchPlaceholder ?? t('form.select.searchPlaceholder'),
);
const resolvedEmptyText = computed(() => props.emptyText ?? t('form.select.noResults'));

const root = useTemplateRef<HTMLElement>('root');
const allChoice = '__all__';
const isSearchOpen = shallowRef(false);
const searchTerm = shallowRef('');
let shouldRestoreFocus = false;

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

const normalizedOptions = computed(() =>
  props.options.map((option) =>
    typeof option === 'string'
      ? { label: option, value: option, disabled: false }
      : { label: option.label, value: option.value, disabled: Boolean(option.disabled) },
  ),
);

const optionLabelMap = computed(
  () => new Map(normalizedOptions.value.map((option) => [option.value, option.label])),
);

const selectableOptionValues = computed(() =>
  normalizedOptions.value.filter((option) => !option.disabled).map((option) => option.value),
);

const isArrayBacked = computed(() => Array.isArray(props.context.value));

const selectedValues = computed<string[]>(() => {
  const current = props.context.value;
  if (typeof current !== 'string') return [...current];
  return current ? current.split(props.separator).filter(Boolean) : [];
});

const allSelected = computed(
  () =>
    selectableOptionValues.value.length > 0 &&
    selectableOptionValues.value.every((value) => selectedValues.value.includes(value)),
);

const multiplePlaceholderText = computed(
  () => props.placeholder ?? t('form.select.multiplePlaceholder', { all: resolvedAllLabel.value }),
);

const fullMultipleDisplayText = computed(() =>
  selectedValues.value
    .map((value) => optionLabelMap.value.get(value) ?? value)
    .join(t('common.separator')),
);

const visibleMultipleDisplayText = computed(() => {
  if (!selectedValues.value.length) return multiplePlaceholderText.value;
  const limit = Math.max(1, props.maxDisplayCount);
  return selectedValues.value
    .slice(0, limit)
    .map((value) => optionLabelMap.value.get(value) ?? value)
    .join(t('common.separator'));
});

const overflowCount = computed(() =>
  Math.max(0, selectedValues.value.length - Math.max(1, props.maxDisplayCount)),
);

const singleModelValue = computed(() => {
  const current = props.context.value;
  if (typeof current !== 'string') return current[0] || allChoice;
  return current || allChoice;
});

const singleDisplayText = computed(() => {
  if (singleModelValue.value === allChoice) return props.placeholder ?? resolvedAllLabel.value;
  return optionLabelMap.value.get(singleModelValue.value) ?? singleModelValue.value;
});

const triggerTitle = computed(() => {
  if (props.multiple)
    return selectedValues.value.length ? fullMultipleDisplayText.value : undefined;
  return singleModelValue.value === allChoice ? undefined : singleDisplayText.value;
});

const normalizedQuery = computed(() => searchTerm.value.trim().toLowerCase());

const filteredOptions = computed(() => {
  const query = normalizedQuery.value;
  if (!query) return normalizedOptions.value;
  return normalizedOptions.value.filter(
    (option) =>
      option.label.toLowerCase().includes(query) || option.value.toLowerCase().includes(query),
  );
});

const showAllOption = computed(
  () =>
    !props.multiple &&
    (!normalizedQuery.value ||
      resolvedAllLabel.value.toLowerCase().includes(normalizedQuery.value)),
);

watch(isSearchOpen, async (open) => {
  if (!open) return;
  shouldRestoreFocus = false;
  searchTerm.value = '';
  await nextTick();
  document
    .querySelector<HTMLInputElement>('[data-combobox-popup] [data-slot="combobox-input"]')
    ?.focus();
});

function openSearchPopover() {
  if (!isDisabled.value) isSearchOpen.value = true;
}

function closeSearchPopover() {
  shouldRestoreFocus = true;
  isSearchOpen.value = false;
}

function restoreSearchFocus(event: Event) {
  if (!shouldRestoreFocus) return;
  event.preventDefault();
  shouldRestoreFocus = false;
  if (
    document.activeElement !== document.body &&
    !document.activeElement?.closest('[data-combobox-popup]')
  )
    return;
  root.value?.querySelector<HTMLButtonElement>('[role="combobox"]')?.focus();
}

function chooseValues(next: unknown) {
  if (props.multiple && Array.isArray(next)) {
    const ordered = normalizedOptions.value
      .map((option) => option.value)
      .filter((value) => next.includes(value));
    props.context.update(isArrayBacked.value ? ordered : ordered.join(props.separator));
    return;
  }
  if (typeof next === 'string') {
    props.context.update(next === allChoice ? '' : next);
  }
}

function chooseSearchableValues(next: unknown) {
  if (props.multiple) {
    chooseValues(next);
    return;
  }
  if (typeof next === 'string') {
    chooseValues(next);
    closeSearchPopover();
  }
}

function handleSingleItemSelect(value: string) {
  if (props.multiple) return;
  chooseValues(value);
  closeSearchPopover();
}

function selectAll() {
  const all = selectableOptionValues.value;
  props.context.update(isArrayBacked.value ? all : all.join(props.separator));
}

function clearSelection() {
  props.context.update(isArrayBacked.value ? [] : '');
}

onMounted(() =>
  props.context.registerFocus(() =>
    root.value?.querySelector<HTMLButtonElement>('[role="combobox"]')?.focus(),
  ),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>

<template>
  <div ref="root" class="min-w-0">
    <Popover v-if="searchable" v-model:open="isSearchOpen">
      <PopoverTrigger as-child>
        <Button
          :id="context.inputId"
          type="button"
          variant="field"
          role="combobox"
          data-slot="select-trigger"
          data-searchable="true"
          :aria-expanded="isSearchOpen"
          aria-haspopup="listbox"
          :title="triggerTitle"
          :disabled="isDisabled"
          :aria-invalid="Boolean(context.errors.length)"
          :aria-describedby="describedBy"
          class="h-8 w-full min-w-0 justify-between gap-1.5 rounded-lg border border-transparent py-2 pr-2 pl-2.5 text-sm font-normal"
          @blur="context.blur"
          @keydown.down.prevent="openSearchPopover"
        >
          <span
            v-if="multiple"
            class="flex min-w-0 flex-1 items-center gap-1.5"
            :class="!selectedValues.length && 'text-muted-foreground'"
          >
            <span class="truncate">{{ visibleMultipleDisplayText }}</span>
            <Badge
              v-if="overflowCount > 0"
              variant="secondary"
              data-slot="select-overflow-badge"
              class="h-5 shrink-0 rounded px-1.5 text-[11px] font-medium"
              >+{{ overflowCount }}</Badge
            >
          </span>
          <span
            v-else
            class="min-w-0 flex-1 truncate text-left"
            :class="singleModelValue === allChoice && 'text-muted-foreground'"
            >{{ singleDisplayText }}</span
          >
          <ChevronDownIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        data-combobox-popup
        align="start"
        :collision-padding="8"
        class="shell-theme shell-popover w-[max(var(--reka-popover-trigger-width),13rem)] max-w-[calc(100vw-16px)] gap-0 p-0"
        @close-auto-focus="restoreSearchFocus"
        @escape-key-down="closeSearchPopover"
      >
        <Combobox
          :model-value="multiple ? selectedValues : singleModelValue"
          :multiple="multiple"
          :open="true"
          ignore-filter
          @update:model-value="chooseSearchableValues"
        >
          <ComboboxInput
            v-model="searchTerm"
            :display-value="() => ''"
            :placeholder="resolvedSearchPlaceholder"
            :aria-label="resolvedSearchPlaceholder"
          >
            <Button
              v-if="searchTerm"
              type="button"
              variant="ghost"
              size="icon"
              class="size-6 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
              :aria-label="t('common.clear')"
              @click="searchTerm = ''"
            >
              <X class="size-3.5" aria-hidden="true" />
            </Button>
          </ComboboxInput>
          <ComboboxList position="inline">
            <ComboboxViewport>
              <ComboboxGroup>
                <ComboboxItem
                  v-if="showAllOption"
                  :value="allChoice"
                  @select.prevent="handleSingleItemSelect(allChoice)"
                  >{{ resolvedAllLabel }}</ComboboxItem
                >
                <ComboboxItem
                  v-for="option in filteredOptions"
                  :key="option.value"
                  :value="option.value"
                  :disabled="option.disabled"
                  @select="
                    (event) => {
                      if (!multiple) {
                        event.preventDefault();
                        handleSingleItemSelect(option.value);
                      }
                    }
                  "
                  >{{ option.label }}</ComboboxItem
                >
              </ComboboxGroup>
              <p
                v-if="!filteredOptions.length && !showAllOption"
                data-slot="combobox-empty"
                class="py-5 text-center text-xs text-muted-foreground"
              >
                {{ resolvedEmptyText }}
              </p>
            </ComboboxViewport>
          </ComboboxList>
        </Combobox>
        <div v-if="multiple" class="flex items-center justify-between gap-1 border-t p-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 flex-1 md:min-h-8"
            :disabled="allSelected || !selectableOptionValues.length"
            @click="selectAll"
            >{{ t('form.select.selectAll') }}</Button
          >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 flex-1 md:min-h-8"
            :disabled="!selectedValues.length"
            @click="clearSelection"
            >{{ resolvedClearLabel }}</Button
          >
        </div>
      </PopoverContent>
    </Popover>

    <Select
      v-else
      :model-value="multiple ? selectedValues : singleModelValue"
      :multiple="multiple"
      :disabled="isDisabled"
      @update:model-value="chooseValues"
    >
      <SelectTrigger
        :id="context.inputId"
        class="w-full min-w-0"
        :title="triggerTitle"
        :aria-invalid="Boolean(context.errors.length)"
        :aria-describedby="describedBy"
        @blur="context.blur"
      >
        <SelectValue v-if="!multiple" :placeholder="placeholder ?? resolvedAllLabel">{{
          singleDisplayText
        }}</SelectValue>
        <span
          v-else
          class="flex min-w-0 flex-1 items-center gap-1.5"
          :class="!selectedValues.length && 'text-muted-foreground'"
        >
          <span class="truncate">{{ visibleMultipleDisplayText }}</span>
          <Badge
            v-if="overflowCount > 0"
            variant="secondary"
            data-slot="select-overflow-badge"
            class="h-5 shrink-0 rounded px-1.5 text-[11px] font-medium"
            >+{{ overflowCount }}</Badge
          >
        </span>
      </SelectTrigger>
      <SelectContent position="popper" :collision-padding="8">
        <SelectGroup>
          <SelectItem v-if="!multiple" :value="allChoice">{{ resolvedAllLabel }}</SelectItem>
          <SelectItem
            v-for="option in normalizedOptions"
            :key="option.value"
            :value="option.value"
            :disabled="option.disabled"
            >{{ option.label }}</SelectItem
          >
        </SelectGroup>
        <div v-if="multiple" class="mt-1 flex items-center justify-between gap-1 border-t pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 flex-1 md:min-h-8"
            :disabled="allSelected || !selectableOptionValues.length"
            @click="selectAll"
            >{{ t('form.select.selectAll') }}</Button
          >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 flex-1 md:min-h-8"
            :disabled="!selectedValues.length"
            @click="clearSelection"
            >{{ resolvedClearLabel }}</Button
          >
        </div>
      </SelectContent>
    </Select>
  </div>
</template>
