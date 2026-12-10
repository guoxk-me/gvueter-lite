<script setup lang="ts">
// AI modified: formal Select and searchable Combobox control supporting static & async optionsSource, remote search with IME guard, pagination load-more, and label resolution.
import { useFieldFocus } from './use-field-focus';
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
import { encodeSelectKey, useSelectOptions } from './use-select-options';
import type { FieldContext, SelectOption, SelectOptionsSource, SelectOptionValue } from './types';

type SelectFieldModel = string | number | null | readonly string[] | readonly number[];

const { t } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldContext<SelectFieldModel>;
    options?: readonly SelectOption<SelectOptionValue>[];
    optionsSource?: SelectOptionsSource<SelectOptionValue, unknown, unknown, unknown, unknown>;
    formValues?: object;
    multiple?: boolean;
    searchable?: boolean;
    nullable?: boolean;
    clearable?: boolean;
    searchPlaceholder?: string;
    emptyText?: string;
    maxDisplayCount?: number;
    placeholder?: string;
    allLabel?: string;
    clearLabel?: string;
    separator?: string;
  }>(),
  {
    // AI modified: distinguish omitted nullable from an explicit false when clearing.
    nullable: undefined,
    multiple: false,
    clearable: true,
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
const fallbackErrorText = computed(() => t('form.select.loadError'));

const root = useTemplateRef<HTMLElement>('root');
const allChoice = '__all__';
const isPopupOpen = shallowRef(false);
const { onFocusOut, afterPickerClose } = useFieldFocus(
  root,
  () => props.context.blur(),
  isPopupOpen,
);
const searchTerm = shallowRef('');
const isComposing = shallowRef(false);
const initialWasNull = props.context.value === null;
let shouldRestoreFocus = false;

const useSearchablePopup = computed(
  () => props.searchable || Boolean(props.optionsSource?.remoteSearch),
);

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

const selectedRawValues = computed<readonly SelectOptionValue[]>(() => {
  const current = props.context.value;
  if (current === null) return [];
  if (typeof current === 'number') return [current];
  if (typeof current === 'string') {
    if (!current) return [];
    return props.multiple ? current.split(props.separator).filter(Boolean) : [current];
  }
  return current;
});

const {
  normalizedOptions,
  isLoading,
  isError,
  errorMessage,
  hasNextPage,
  isFetchingNextPage,
  isRemoteSearch,
  resolveLabel,
  retry,
  loadMore,
} = useSelectOptions({
  staticOptions: computed(() => props.options),
  optionsSource: computed(() => props.optionsSource),
  formValues: computed(() => (props.formValues ?? {}) as Readonly<Record<string, unknown>>),
  selectedRawValues,
  searchTerm,
  isOpen: isPopupOpen,
  isComposing,
  disabled: computed(() => props.context.disabled || props.context.isSubmitting),
  readonly: computed(() => props.context.readonly),
  fallbackErrorText,
});

const optionByKey = computed(
  () => new Map(normalizedOptions.value.map((option) => [option.key, option])),
);

const isNumberBacked = computed(
  () =>
    typeof props.context.value === 'number' ||
    (Array.isArray(props.context.value) &&
      props.context.value.some((item) => typeof item === 'number')) ||
    normalizedOptions.value.some((option) => typeof option.value === 'number'),
);

const useNullEmpty = computed(() => props.nullable ?? (initialWasNull || isNumberBacked.value));

const selectableOptionKeys = computed(() =>
  normalizedOptions.value.filter((option) => !option.disabled).map((option) => option.key),
);

const isArrayBacked = computed(() => Array.isArray(props.context.value));

const selectedKeys = computed<string[]>(() =>
  selectedRawValues.value.map((item) => encodeSelectKey(item)),
);

const allSelected = computed(
  () =>
    selectableOptionKeys.value.length > 0 &&
    selectableOptionKeys.value.every((key) => selectedKeys.value.includes(key)),
);

const multiplePlaceholderText = computed(
  () => props.placeholder ?? t('form.select.multiplePlaceholder', { all: resolvedAllLabel.value }),
);

const fullMultipleDisplayText = computed(() =>
  selectedKeys.value.map(resolveLabel).join(t('common.separator')),
);

const visibleMultipleDisplayText = computed(() => {
  if (!selectedKeys.value.length) return multiplePlaceholderText.value;
  const limit = Math.max(1, props.maxDisplayCount);
  return selectedKeys.value.slice(0, limit).map(resolveLabel).join(t('common.separator'));
});

const overflowCount = computed(() =>
  Math.max(0, selectedKeys.value.length - Math.max(1, props.maxDisplayCount)),
);

const singleModelKey = computed(() => {
  const current = props.context.value;
  if (current === null) return allChoice;
  if (typeof current === 'number') return encodeSelectKey(current);
  if (typeof current === 'string') return current ? encodeSelectKey(current) : allChoice;
  return current.length ? encodeSelectKey(current[0]!) : allChoice;
});

const singleDisplayText = computed(() => {
  if (singleModelKey.value === allChoice) return props.placeholder ?? resolvedAllLabel.value;
  return resolveLabel(singleModelKey.value);
});

const triggerTitle = computed(() => {
  if (props.multiple) return selectedKeys.value.length ? fullMultipleDisplayText.value : undefined;
  return singleModelKey.value === allChoice ? undefined : singleDisplayText.value;
});

const normalizedQuery = computed(() => searchTerm.value.trim().toLowerCase());

const filteredOptions = computed(() => {
  if (isRemoteSearch.value) return normalizedOptions.value;
  const query = normalizedQuery.value;
  if (!query) return normalizedOptions.value;
  return normalizedOptions.value.filter(
    (option) =>
      option.label.toLowerCase().includes(query) ||
      String(option.value).toLowerCase().includes(query),
  );
});

const showAllOption = computed(
  () =>
    props.clearable &&
    !props.multiple &&
    !isLoading.value &&
    !isError.value &&
    (!normalizedQuery.value ||
      resolvedAllLabel.value.toLowerCase().includes(normalizedQuery.value)),
);

function focusComboboxInput() {
  document
    .querySelector<HTMLInputElement>(
      `[data-combobox-popup="${CSS.escape(props.context.inputId)}"] [data-slot="combobox-input"]`,
    )
    ?.focus();
}

watch(isPopupOpen, async (open) => {
  if (!open || !useSearchablePopup.value) return;
  shouldRestoreFocus = false;
  searchTerm.value = '';
  isComposing.value = false;
  await nextTick();
  focusComboboxInput();
});

function openSearchPopover() {
  if (!isDisabled.value) isPopupOpen.value = true;
}

function closeSearchPopover() {
  shouldRestoreFocus = true;
  isPopupOpen.value = false;
}

function restoreSearchFocus(event: Event) {
  afterPickerClose();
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
    const selectedSet = new Set(next.map(String));
    const ordered: SelectOptionValue[] = [];
    // Preserve already-selected IDs that might not be in the current filtered/remote page.
    for (const raw of selectedRawValues.value) {
      const key = encodeSelectKey(raw);
      if (selectedSet.has(key) && !optionByKey.value.has(key)) ordered.push(raw);
    }
    for (const option of normalizedOptions.value) {
      if (selectedSet.has(option.key)) ordered.push(option.value);
    }
    if (isArrayBacked.value) {
      props.context.update(ordered as readonly string[] | readonly number[]);
    } else {
      props.context.update(ordered.map(String).join(props.separator));
    }
    return;
  }
  if (typeof next === 'string') {
    if (next === allChoice) {
      if (props.clearable) props.context.update(useNullEmpty.value ? null : '');
      return;
    }
    const found = optionByKey.value.get(next);
    if (found) props.context.update(found.value);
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

function handleSingleItemSelect(key: string) {
  if (props.multiple) return;
  chooseValues(key);
  closeSearchPopover();
}

function selectAll() {
  // AI modified: include earlier remote selections when selecting the loaded options.
  chooseValues([...new Set([...selectedKeys.value, ...selectableOptionKeys.value])]);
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
  <div ref="root" @focusout="onFocusOut" class="min-w-0">
    <Popover v-if="useSearchablePopup" v-model:open="isPopupOpen">
      <PopoverTrigger as-child>
        <Button
          :id="context.inputId"
          type="button"
          variant="field"
          role="combobox"
          data-slot="select-trigger"
          data-searchable="true"
          :aria-expanded="isPopupOpen"
          aria-haspopup="listbox"
          :title="triggerTitle"
          :disabled="isDisabled"
          :aria-invalid="Boolean(context.errors.length)"
          :aria-describedby="describedBy"
          class="h-8 w-full min-w-0 justify-between gap-1.5 rounded-lg border border-transparent py-2 pr-2 pl-2.5 text-sm font-normal"
          @keydown.down.prevent="openSearchPopover"
        >
          <span
            v-if="multiple"
            class="flex min-w-0 flex-1 items-center gap-1.5"
            :class="!selectedKeys.length && 'text-muted-foreground'"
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
            :class="singleModelKey === allChoice && 'text-muted-foreground'"
            >{{ singleDisplayText }}</span
          >
          <ChevronDownIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        :data-combobox-popup="context.inputId"
        align="start"
        :collision-padding="8"
        class="shell-theme shell-popover w-[max(var(--reka-popover-trigger-width),13rem)] max-w-[calc(100vw-16px)] gap-0 p-0"
        @close-auto-focus="restoreSearchFocus"
        @escape-key-down="closeSearchPopover"
      >
        <Combobox
          :model-value="multiple ? selectedKeys : singleModelKey"
          :multiple="multiple"
          :open="true"
          ignore-filter
          @update:model-value="chooseSearchableValues"
          @keydown.esc.stop.prevent="closeSearchPopover"
        >
          <ComboboxInput
            v-model="searchTerm"
            :display-value="() => ''"
            :placeholder="resolvedSearchPlaceholder"
            :aria-label="resolvedSearchPlaceholder"
            @compositionstart="isComposing = true"
            @compositionend="isComposing = false"
            @keydown.esc.stop.prevent="closeSearchPopover"
          >
            <Button
              v-if="searchTerm"
              type="button"
              variant="ghost"
              size="icon"
              class="size-6 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
              :aria-label="t('common.clear')"
              @click="
                searchTerm = '';
                focusComboboxInput();
              "
            >
              <X class="size-3.5" aria-hidden="true" />
            </Button>
          </ComboboxInput>
          <ComboboxList position="inline">
            <ComboboxViewport>
              <p
                v-if="isLoading && !filteredOptions.length"
                data-slot="select-loading"
                role="status"
                class="py-5 text-center text-xs text-muted-foreground"
              >
                {{ t('form.select.loadingOptions') }}
              </p>
              <div
                v-else-if="isError && !filteredOptions.length"
                data-slot="select-error"
                role="alert"
                class="flex flex-col items-center gap-2 px-3 py-4 text-center"
              >
                <p class="text-xs text-destructive">{{ errorMessage }}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  :disabled="isLoading || isFetchingNextPage"
                  @click="retry"
                  >{{ t('form.select.retryOptions') }}</Button
                >
              </div>
              <template v-else>
                <ComboboxGroup>
                  <ComboboxItem
                    v-if="showAllOption"
                    :value="allChoice"
                    @select.prevent="handleSingleItemSelect(allChoice)"
                    >{{ resolvedAllLabel }}</ComboboxItem
                  >
                  <ComboboxItem
                    v-for="option in filteredOptions"
                    :key="option.key"
                    :value="option.key"
                    :disabled="option.disabled"
                    @select="
                      (event) => {
                        if (!multiple) {
                          event.preventDefault();
                          handleSingleItemSelect(option.key);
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
                <div
                  v-if="isError && filteredOptions.length"
                  data-slot="select-append-error"
                  role="alert"
                  class="flex items-center justify-between gap-2 border-t px-2.5 py-1.5 text-xs text-destructive"
                >
                  <span class="truncate">{{ errorMessage }}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    :disabled="isLoading || isFetchingNextPage"
                    @click="retry"
                    >{{ t('form.select.retryOptions') }}</Button
                  >
                </div>
                <div v-if="hasNextPage" class="border-t p-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-slot="select-load-more"
                    class="w-full"
                    :disabled="isFetchingNextPage"
                    @click="loadMore"
                  >
                    {{
                      isFetchingNextPage ? t('form.select.loadingMore') : t('form.select.loadMore')
                    }}
                  </Button>
                </div>
              </template>
            </ComboboxViewport>
          </ComboboxList>
          <!-- AI modified: keep bulk actions inside the combobox accessibility boundary. -->
          <div v-if="multiple" class="flex items-center justify-between gap-1 border-t p-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="min-h-11 flex-1 md:min-h-8"
              :disabled="allSelected || !selectableOptionKeys.length"
              @click="selectAll"
              >{{ t('form.select.selectAll') }}</Button
            >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="min-h-11 flex-1 md:min-h-8"
              :disabled="!selectedKeys.length"
              @click="clearSelection"
              >{{ resolvedClearLabel }}</Button
            >
          </div>
        </Combobox>
      </PopoverContent>
    </Popover>

    <Select
      v-else
      v-model:open="isPopupOpen"
      :model-value="multiple ? selectedKeys : singleModelKey"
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
      >
        <SelectValue v-if="!multiple" :placeholder="placeholder ?? resolvedAllLabel">{{
          singleDisplayText
        }}</SelectValue>
        <span
          v-else
          class="flex min-w-0 flex-1 items-center gap-1.5"
          :class="!selectedKeys.length && 'text-muted-foreground'"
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
      <SelectContent @close-auto-focus="afterPickerClose" position="popper" :collision-padding="8">
        <p
          v-if="isLoading && !normalizedOptions.length"
          data-slot="select-loading"
          role="status"
          class="py-4 text-center text-xs text-muted-foreground"
        >
          {{ t('form.select.loadingOptions') }}
        </p>
        <div
          v-else-if="isError && !normalizedOptions.length"
          data-slot="select-error"
          role="alert"
          class="flex flex-col items-center gap-2 px-3 py-3 text-center"
        >
          <p class="text-xs text-destructive">{{ errorMessage }}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="isLoading || isFetchingNextPage"
            @click="retry"
            >{{ t('form.select.retryOptions') }}</Button
          >
        </div>
        <template v-else>
          <SelectGroup>
            <SelectItem v-if="!multiple && clearable" :value="allChoice">{{
              resolvedAllLabel
            }}</SelectItem>
            <SelectItem
              v-for="option in normalizedOptions"
              :key="option.key"
              :value="option.key"
              :disabled="option.disabled"
              >{{ option.label }}</SelectItem
            >
          </SelectGroup>
          <div
            v-if="isError && normalizedOptions.length"
            data-slot="select-append-error"
            role="alert"
            class="mt-1 flex items-center justify-between gap-2 border-t px-2.5 py-1.5 text-xs text-destructive"
          >
            <span class="truncate">{{ errorMessage }}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              :disabled="isLoading || isFetchingNextPage"
              @click="retry"
              >{{ t('form.select.retryOptions') }}</Button
            >
          </div>
          <div v-if="hasNextPage" class="mt-1 border-t pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-slot="select-load-more"
              class="w-full"
              :disabled="isFetchingNextPage"
              @click="loadMore"
            >
              {{ isFetchingNextPage ? t('form.select.loadingMore') : t('form.select.loadMore') }}
            </Button>
          </div>
        </template>
        <div v-if="multiple" class="mt-1 flex items-center justify-between gap-1 border-t pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 flex-1 md:min-h-8"
            :disabled="allSelected || !selectableOptionKeys.length"
            @click="selectAll"
            >{{ t('form.select.selectAll') }}</Button
          >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 flex-1 md:min-h-8"
            :disabled="!selectedKeys.length"
            @click="clearSelection"
            >{{ resolvedClearLabel }}</Button
          >
        </div>
      </SelectContent>
    </Select>
  </div>
</template>
