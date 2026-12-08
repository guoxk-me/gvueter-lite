import { computed, nextTick, type Ref } from 'vue';
import type { FormField, FormHandle, NumberRangeValue, SubmitValues } from '@/components/form';
import { isDateTimeRange } from '@/components/form/schema-field-values';
import { cascaderLevels } from '@/components/form/cascader';
import { readField, writeField } from '@/components/form/field-path';
import { copySnapshot, snapshotKey } from '@/composables/state-snapshot';
import { useAppI18n } from '@/locales';
interface SearchSummarySource<S extends object> {
  fields: () => readonly FormField<S>[] | undefined;
  defaults: S;
  search: () => S;
  collapsedCount: () => number;
  canChange: () => boolean;
  form: Readonly<Ref<FormHandle | null>>;
  summary: Readonly<Ref<{ focus: () => void } | null>>;
  resetSearch: () => Promise<unknown>;
  applySearch: (search: SubmitValues<S, readonly FormField<S>[]>) => Promise<unknown>;
}
export function useTableSearchSummary<S extends object>(source: SearchSummarySource<S>) {
  const { t, locale } = useAppI18n();
  const hasAppliedSearch = computed(
    () => snapshotKey(source.search()) !== snapshotKey(source.defaults),
  );
  function isNumberRangeValue(value: unknown): value is NumberRangeValue {
    return typeof value === 'object' && value !== null && 'min' in value && 'max' in value;
  }
  // AI modified: summaries describe submitted conditions and translate select, date-range and number-range values into localized text.
  function formatSearchConditionText(field: FormField<S>, current: unknown): string {
    if (typeof current === 'boolean') return current ? t('common.yes') : t('common.no');
    if (
      field.control === 'select' ||
      field.control === 'multi-select' ||
      field.control === 'radio-group' ||
      field.control === 'checkbox-group'
    ) {
      const separator = field.control === 'select' ? (field.props.separator ?? '、') : '、';
      const labelMap = new Map(
        (field.props.options ?? []).map((option) =>
          typeof option === 'string' ? [option, option] : [String(option.value), option.label],
        ),
      );
      const isMultiple =
        field.control === 'multi-select' ||
        field.control === 'checkbox-group' ||
        (field.control === 'select' && Boolean(field.props.multiple));
      const items = Array.isArray(current)
        ? current.map(String)
        : isMultiple && typeof current === 'string'
          ? current.split(separator).filter(Boolean)
          : [String(current)];
      const selectedLabels =
        'optionsSource' in field.props ? field.props.optionsSource?.selectedLabels : undefined;
      return items
        .map((item) => selectedLabels?.[item] ?? labelMap.get(item) ?? item)
        .join(t('common.separator'));
    }
    if (field.control === 'date-range' && typeof current === 'string') {
      const [start, end] = current.split(' 至 ');
      if (start && end) return `${start}${t('form.date.rangeSeparator')}${end}`;
      return current;
    }
    if (field.control === 'datetime-range' && isDateTimeRange(current)) {
      return [current.start ?? '…', current.end ?? '…'].join(t('form.date.rangeSeparator'));
    }
    if (field.control === 'cascader' && Array.isArray(current)) {
      return cascaderLevels(field.props.nodes, current)
        .flatMap((level) => (level.selected ? [level.selected.label] : []))
        .join(' / ');
    }
    if (field.control === 'number-range' && isNumberRangeValue(current)) {
      const formatter = new Intl.NumberFormat(locale.value);
      const prefix = field.props?.prefix ?? '';
      const suffix = field.props?.suffix ?? '';
      const formatBound = (value: number) => `${prefix}${formatter.format(value)}${suffix}`;
      if (current.min !== null && current.max !== null) {
        return `${formatBound(current.min)} ${t('form.numberRange.separator')} ${formatBound(current.max)}`;
      }
      if (current.min !== null) {
        return t('form.numberRange.atLeast', { value: formatBound(current.min) });
      }
      if (current.max !== null) {
        return t('form.numberRange.atMost', { value: formatBound(current.max) });
      }
      return '';
    }
    if (Array.isArray(current)) return current.map(String).join(t('common.separator'));
    return String(current);
  }
  const searchConditions = computed(() =>
    (source.fields() ?? []).flatMap((field, fieldIndex) => {
      const current = readField(source.search(), field.name);
      if (
        current === undefined ||
        snapshotKey(current) === snapshotKey(readField(source.defaults, field.name))
      )
        return [];
      return [
        {
          name: field.name,
          label: field.label,
          fieldIndex,
          text: formatSearchConditionText(field, current),
        },
      ];
    }),
  );
  const hiddenAppliedSearchCount = computed(
    () =>
      searchConditions.value.filter((condition) => condition.fieldIndex >= source.collapsedCount())
        .length,
  );
  function hasHiddenDraft(dirtyFieldNames: readonly string[]): boolean {
    const fields = source.fields();
    if (!dirtyFieldNames.length || !fields?.length) return false;
    const dirtySet = new Set(dirtyFieldNames);
    return fields.some(
      (field, index) => index >= source.collapsedCount() && dirtySet.has(field.name),
    );
  }
  async function clearAllSearchConditions(event: MouseEvent) {
    if (!source.canChange()) return;
    const trigger = event.currentTarget;
    const pending = source.resetSearch();
    await nextTick();
    if (document.activeElement === trigger || document.activeElement === document.body) {
      const firstField = source.fields()?.[0];
      if (firstField) source.form.value?.focusField(firstField.name);
    }
    await pending;
  }
  async function removeSearchCondition(name: string, event: MouseEvent) {
    if (!source.canChange()) return;
    const search = copySnapshot(source.search());
    if (
      !writeField(search, name, readField(source.defaults, name)) ||
      !source.form.value?.restoreField(name)
    )
      return;
    const trigger = event.currentTarget;
    const pending = source.applySearch(search as SubmitValues<S, readonly FormField<S>[]>);
    await nextTick();
    // AI modified: return focus to remaining conditions or the first field after a chip disappears.
    if (document.activeElement === trigger || document.activeElement === document.body) {
      if (searchConditions.value.length) source.summary.value?.focus();
      else {
        const firstField = source.fields()?.[0];
        if (firstField) source.form.value?.focusField(firstField.name);
      }
    }
    await pending;
  }
  return {
    hasAppliedSearch,
    searchConditions,
    hiddenAppliedSearchCount,
    hasHiddenDraft,
    clearAllSearchConditions,
    removeSearchCondition,
  };
}
