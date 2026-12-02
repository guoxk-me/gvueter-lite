<script setup lang="ts">
// AI modified: formal TreeSelect control supporting single/multi selection, keyword search, onlyLeaf, and string/number IDs.
import { useFieldFocus } from './use-field-focus';
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { ChevronDown, ChevronRight, X } from '@lucide/vue';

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
import { useAppI18n } from '@/locales';
import { encodeSelectKey } from './use-select-options';
import type { FieldContext, SelectOptionValue, TreeOptionNode } from './types';

type TreeSelectModel = string | number | null | readonly string[] | readonly number[];

interface FlattenedTreeRow {
  readonly key: string;
  readonly label: string;
  readonly value: SelectOptionValue;
  readonly depth: number;
  readonly disabled: boolean;
  readonly hasChildren: boolean;
  readonly selectable: boolean;
}

const { t } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldContext<TreeSelectModel>;
    nodes: readonly TreeOptionNode<SelectOptionValue>[];
    multiple?: boolean;
    searchable?: boolean;
    onlyLeaf?: boolean;
    nullable?: boolean;
    placeholder?: string;
    searchPlaceholder?: string;
    emptyText?: string;
    clearLabel?: string;
    maxDisplayCount?: number;
  }>(),
  {
    multiple: false,
    searchable: true,
    onlyLeaf: false,
    maxDisplayCount: 2,
  },
);

const root = useTemplateRef<HTMLElement>('root');
const isOpen = shallowRef(false);
const { onFocusOut, afterPickerClose } = useFieldFocus(root, () => props.context.blur(), isOpen);
const keyword = shallowRef('');
const expandedKeys = shallowRef<ReadonlySet<string>>(new Set());
let hasOpened = false;

const resolvedPlaceholder = computed(() => props.placeholder ?? t('form.treeSelect.placeholder'));
const resolvedSearchPlaceholder = computed(
  () => props.searchPlaceholder ?? t('form.treeSelect.searchPlaceholder'),
);
const resolvedEmptyText = computed(() => props.emptyText ?? t('form.treeSelect.empty'));
const resolvedClearLabel = computed(() => props.clearLabel ?? t('form.treeSelect.clear'));

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

// AI modified: derive selection mode from the model so a scalar cannot emit an array.
const isMultiple = computed(() => Array.isArray(props.context.value));

const labelMap = computed(() => {
  const map = new Map<string, string>();
  const walk = (list: readonly TreeOptionNode<SelectOptionValue>[]) => {
    for (const node of list) {
      map.set(encodeSelectKey(node.value), node.label);
      if (node.children?.length) walk(node.children);
    }
  };
  walk(props.nodes);
  return map;
});

function collectAllBranchKeys(list: readonly TreeOptionNode<SelectOptionValue>[]): Set<string> {
  const keys = new Set<string>();
  const walk = (items: readonly TreeOptionNode<SelectOptionValue>[]) => {
    for (const node of items) {
      if (node.children?.length) {
        keys.add(encodeSelectKey(node.value));
        walk(node.children);
      }
    }
  };
  walk(list);
  return keys;
}

watch(isOpen, (open) => {
  if (!open) return;
  keyword.value = '';
  if (!hasOpened) {
    hasOpened = true;
    expandedKeys.value = collectAllBranchKeys(props.nodes);
  }
});

const selectedRawValues = computed<readonly SelectOptionValue[]>(() => {
  const current = props.context.value;
  if (current === null) return [];
  if (typeof current === 'number') return [current];
  if (typeof current === 'string') return current ? [current] : [];
  return current;
});

const selectedKeys = computed(() => selectedRawValues.value.map(encodeSelectKey));

const normalizedQuery = computed(() => keyword.value.trim().toLowerCase());

function filterNodes(
  list: readonly TreeOptionNode<SelectOptionValue>[],
  query: string,
): TreeOptionNode<SelectOptionValue>[] {
  if (!query) return [...list];
  const matched: TreeOptionNode<SelectOptionValue>[] = [];
  for (const node of list) {
    const childMatches = node.children?.length ? filterNodes(node.children, query) : [];
    const selfMatches =
      node.label.toLowerCase().includes(query) || String(node.value).toLowerCase().includes(query);
    if (selfMatches || childMatches.length > 0) {
      matched.push({
        ...node,
        children: childMatches.length > 0 ? childMatches : node.children,
      });
    }
  }
  return matched;
}

const visibleRows = computed<FlattenedTreeRow[]>(() => {
  const query = normalizedQuery.value;
  const source = filterNodes(props.nodes, query);
  const rows: FlattenedTreeRow[] = [];
  const walk = (list: readonly TreeOptionNode<SelectOptionValue>[], depth: number) => {
    for (const node of list) {
      const key = encodeSelectKey(node.value);
      const hasChildren = Boolean(node.children?.length);
      const disabled = Boolean(node.disabled);
      const selectable = !disabled && (!props.onlyLeaf || !hasChildren);
      rows.push({
        key,
        label: node.label,
        value: node.value,
        depth,
        disabled,
        hasChildren,
        selectable,
      });
      if (hasChildren && (query || expandedKeys.value.has(key))) {
        walk(node.children!, depth + 1);
      }
    }
  };
  walk(source, 0);
  return rows;
});

function toggleExpand(key: string) {
  const next = new Set(expandedKeys.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expandedKeys.value = next;
}

function selectRow(row: FlattenedTreeRow) {
  if (!row.selectable || isDisabled.value) return;
  if (isMultiple.value) {
    const exists = selectedKeys.value.includes(row.key);
    const next = exists
      ? selectedRawValues.value.filter((val) => encodeSelectKey(val) !== row.key)
      : [...selectedRawValues.value, row.value];
    props.context.update(next as readonly string[] | readonly number[]);
    return;
  }
  props.context.update(row.value);
  isOpen.value = false;
}

function clearSelection() {
  if (isMultiple.value) {
    props.context.update([]);
  } else {
    props.context.update(null);
  }
  isOpen.value = false;
}

const displayLabels = computed(() =>
  selectedRawValues.value.map((val) => labelMap.value.get(encodeSelectKey(val)) ?? String(val)),
);

const visibleDisplayText = computed(() => {
  if (!displayLabels.value.length) return resolvedPlaceholder.value;
  if (!isMultiple.value) return displayLabels.value[0]!;
  return displayLabels.value
    .slice(0, Math.max(1, props.maxDisplayCount))
    .join(t('common.separator'));
});

const overflowCount = computed(() =>
  isMultiple.value
    ? Math.max(0, displayLabels.value.length - Math.max(1, props.maxDisplayCount))
    : 0,
);

onMounted(() =>
  props.context.registerFocus(() => {
    const trigger = root.value?.querySelector<HTMLButtonElement>('[data-tree-select-trigger]');
    trigger?.scrollIntoView?.({ block: 'nearest' });
    trigger?.focus();
  }),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>

<template>
  <div ref="root" @focusout="onFocusOut" data-slot="field-tree-select-wrap" class="min-w-0">
    <Popover v-model:open="isOpen">
      <PopoverTrigger as-child>
        <Button
          :id="context.inputId"
          data-tree-select-trigger
          type="button"
          variant="field"
          :aria-expanded="isOpen"
          :disabled="isDisabled"
          :aria-invalid="Boolean(context.errors.length)"
          :aria-describedby="describedBy"
          class="h-8 w-full min-w-0 justify-between gap-1.5 rounded-lg border border-transparent py-2 pr-2 pl-2.5 text-sm font-normal"
          @keydown.down.prevent="isOpen = !isDisabled"
          @keydown.up.prevent="isOpen = !isDisabled"
        >
          <span
            class="flex min-w-0 flex-1 items-center gap-1.5"
            :class="!displayLabels.length && 'text-muted-foreground'"
          >
            <span class="truncate">{{ visibleDisplayText }}</span>
            <Badge
              v-if="overflowCount > 0"
              variant="secondary"
              class="h-5 shrink-0 rounded px-1.5 text-[11px] font-medium"
            >
              +{{ overflowCount }}
            </Badge>
          </span>
          <ChevronDown class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        @close-auto-focus="afterPickerClose"
        data-tree-select-popup
        align="start"
        :collision-padding="8"
        class="shell-theme shell-popover w-[max(var(--reka-popover-trigger-width),16rem)] max-w-[calc(100vw-16px)] gap-0 p-0"
        @escape-key-down="isOpen = false"
      >
        <!-- AI modified: keep the hierarchy while delegating keyboard selection to the shared Combobox. -->
        <Combobox
          :model-value="isMultiple ? selectedKeys : selectedKeys[0]"
          :multiple="isMultiple"
          :open="true"
          ignore-filter
          @keydown.esc.stop.prevent="isOpen = false"
        >
          <div :class="{ 'sr-only': !searchable }">
            <ComboboxInput
              v-model="keyword"
              :readonly="!searchable"
              :display-value="() => ''"
              :placeholder="resolvedSearchPlaceholder"
              :aria-label="searchable ? resolvedSearchPlaceholder : resolvedPlaceholder"
            >
              <Button
                v-if="searchable && keyword"
                type="button"
                variant="ghost"
                size="icon"
                class="size-6 shrink-0 rounded-full text-muted-foreground"
                :aria-label="t('common.clear')"
                @click="keyword = ''"
              >
                <X aria-hidden="true" />
              </Button>
            </ComboboxInput>
          </div>
          <ComboboxList position="inline">
            <ComboboxViewport>
              <ComboboxGroup>
                <div
                  v-for="row in visibleRows"
                  :key="row.key"
                  class="flex items-center gap-1"
                  :style="{ paddingInlineStart: `${row.depth * 16}px` }"
                >
                  <Button
                    v-if="row.hasChildren"
                    type="button"
                    variant="ghost"
                    size="icon"
                    class="size-11 shrink-0 md:size-8"
                    :aria-label="`${expandedKeys.has(row.key) || normalizedQuery ? t('form.treeSelect.collapse') : t('form.treeSelect.expand')} ${row.label}`"
                    :aria-expanded="Boolean(normalizedQuery) || expandedKeys.has(row.key)"
                    :disabled="Boolean(normalizedQuery)"
                    @click="toggleExpand(row.key)"
                  >
                    <ChevronDown
                      v-if="expandedKeys.has(row.key) || normalizedQuery"
                      aria-hidden="true"
                    />
                    <ChevronRight v-else aria-hidden="true" />
                  </Button>
                  <span v-else class="w-11 shrink-0 md:w-8" aria-hidden="true" />
                  <ComboboxItem
                    :value="row.key"
                    :disabled="!row.selectable"
                    class="min-w-0 flex-1"
                    @select.prevent="selectRow(row)"
                  >
                    <span class="truncate">{{ row.label }}</span>
                  </ComboboxItem>
                </div>
              </ComboboxGroup>
              <p v-if="!visibleRows.length" class="py-5 text-center text-xs text-muted-foreground">
                {{ resolvedEmptyText }}
              </p>
            </ComboboxViewport>
          </ComboboxList>
        </Combobox>
        <div v-if="selectedRawValues.length > 0" class="flex justify-end border-t p-1.5">
          <Button type="button" variant="ghost" size="sm" @click="clearSelection">
            {{ resolvedClearLabel }}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  </div>
</template>
