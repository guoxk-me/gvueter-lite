import type { DateValue } from '@internationalized/date';
import type { VNodeChild } from 'vue';
import type { z } from 'zod';

export type SelectOptionValue = string | number;

export type SelectOption<V extends SelectOptionValue = string> = V extends string
  ?
      | string
      | {
          readonly label: string;
          readonly value: string;
          readonly disabled?: boolean;
        }
  : {
      readonly label: string;
      readonly value: V;
      readonly disabled?: boolean;
    };

export type ChoiceOption<V extends SelectOptionValue = string> = V extends string
  ?
      | string
      | {
          readonly label: string;
          readonly value: string;
          readonly description?: string;
          readonly disabled?: boolean;
        }
  : {
      readonly label: string;
      readonly value: V;
      readonly description?: string;
      readonly disabled?: boolean;
    };

export interface RadioGroupFieldProps<V extends SelectOptionValue = string> {
  options: readonly ChoiceOption<V>[];
  orientation?: 'horizontal' | 'vertical';
  variant?: 'default' | 'card';
  nullable?: boolean;
}

export interface CheckboxGroupFieldProps<V extends SelectOptionValue = string> {
  options: readonly ChoiceOption<V>[];
  orientation?: 'horizontal' | 'vertical';
  showSelectAll?: boolean;
}

export interface SliderFieldProps {
  min?: number;
  max?: number;
  step?: number;
  showValue?: boolean;
  unit?: string;
}

export interface TagsInputFieldProps {
  placeholder?: string;
  max?: number;
  maxTagLength?: number;
  duplicate?: boolean;
  addOnBlur?: boolean;
  clearable?: boolean;
}

export interface PinInputFieldProps {
  length?: number;
  type?: 'text' | 'number';
  mask?: boolean;
  otp?: boolean;
  placeholder?: string;
}

export interface TimeFieldProps {
  granularity?: 'minute' | 'second';
  hourCycle?: 12 | 24;
  nullable?: boolean;
  clearLabel?: string;
}

export interface DateTimeFieldProps {
  granularity?: 'minute' | 'second';
  hourCycle?: 12 | 24;
  nullable?: boolean;
  showNow?: boolean;
  placeholder?: string;
  clearLabel?: string;
}

export interface TreeOptionNode<V extends SelectOptionValue = string> {
  readonly label: string;
  readonly value: V;
  readonly disabled?: boolean;
  readonly children?: readonly TreeOptionNode<V>[];
}

export interface DateTimeRangeValue {
  readonly start: string | null;
  readonly end: string | null;
}

export interface CascaderFieldProps<V extends SelectOptionValue = string> {
  nodes: readonly TreeOptionNode<V>[];
}

export interface TreeSelectFieldProps<V extends SelectOptionValue = string> {
  nodes: readonly TreeOptionNode<V>[];
  multiple?: boolean;
  searchable?: boolean;
  onlyLeaf?: boolean;
  nullable?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearLabel?: string;
  maxDisplayCount?: number;
}

export interface UploadedFileItem {
  readonly id: string;
  readonly name: string;
  readonly url?: string;
  readonly size?: number;
  readonly type?: string;
}

export interface UploadFieldProps {
  upload(
    file: File,
    context: { signal: AbortSignal; onProgress: (percent: number) => void },
  ): Promise<UploadedFileItem>;
  accept?: string;
  maxSize?: number;
  maxCount?: number;
  multiple?: boolean;
  listType?: 'list' | 'picture';
  label?: string;
  hint?: string;
}

export interface RichTextFieldProps {
  placeholder?: string;
  minHeight?: number;
  maxLength?: number;
}

export interface ArrayFieldProps<TItem extends object = Record<string, unknown>> {
  readonly itemFields: readonly FormField<TItem>[];
  createItem(): TItem;
  readonly columns?: FormColumns;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly sortable?: boolean;
  readonly addLabel?: string;
  readonly emptyText?: string;
}

export interface SelectOptionsListResult<Raw> {
  readonly records: readonly Raw[];
  readonly total?: number;
}

export interface SelectOptionsRequest<T> {
  readonly keyword: string;
  readonly values: Readonly<T>;
}

export interface SelectResolveSelectedQuery<Raw = unknown> {
  readonly queryKey: readonly unknown[];
  queryFn(context: { signal?: AbortSignal }): Promise<readonly Raw[]>;
  readonly staleTime?: number;
  readonly gcTime?: number;
}

export interface SelectOptionsSourceBase<V extends SelectOptionValue, T, Raw> {
  getOptionLabel?(item: Raw): string;
  getOptionValue?(item: Raw): V;
  isOptionDisabled?(item: Raw): boolean;
  readonly preload?: boolean;
  readonly remoteSearch?: boolean;
  readonly searchDebounceMs?: number;
  enabled?(values: Readonly<T>): boolean;
  readonly selectedLabels?: Readonly<Record<string | number, string>>;
  resolveSelected?(ids: readonly V[], values: Readonly<T>): SelectResolveSelectedQuery<Raw> | null;
}

export interface SelectListOptionsSource<
  V extends SelectOptionValue = string,
  T = Record<string, unknown>,
  Raw = unknown,
> extends SelectOptionsSourceBase<V, T, Raw> {
  readonly mode?: 'list';
  query(request: SelectOptionsRequest<T>): {
    readonly queryKey: readonly unknown[];
    queryFn(context: {
      signal?: AbortSignal;
    }): Promise<readonly Raw[] | SelectOptionsListResult<Raw>>;
    readonly enabled?: boolean;
    readonly staleTime?: number;
    readonly gcTime?: number;
  };
  getOptions?(data: unknown): readonly Raw[];
}

export interface SelectPaginatedOptionsSource<
  V extends SelectOptionValue = string,
  T = Record<string, unknown>,
  Raw = unknown,
  PageParam = unknown,
  PageData = readonly Raw[] | SelectOptionsListResult<Raw>,
> extends SelectOptionsSourceBase<V, T, Raw> {
  readonly mode: 'paginated';
  query(request: SelectOptionsRequest<T>): {
    readonly queryKey: readonly unknown[];
    readonly initialPageParam: PageParam;
    queryFn(context: { pageParam: PageParam; signal?: AbortSignal }): Promise<PageData>;
    getNextPageParam(
      lastPage: PageData,
      allPages: readonly PageData[],
    ): PageParam | null | undefined;
    readonly enabled?: boolean;
    readonly staleTime?: number;
    readonly gcTime?: number;
  };
  getOptions?(page: PageData): readonly Raw[];
}

export type SelectOptionsSource<
  V extends SelectOptionValue = string,
  T = Record<string, unknown>,
  Raw = unknown,
  PageParam = unknown,
  PageData = readonly Raw[] | SelectOptionsListResult<Raw>,
> =
  | SelectListOptionsSource<V, T, Raw>
  | SelectPaginatedOptionsSource<V, T, Raw, PageParam, PageData>;

export interface SelectFieldProps<
  V extends SelectOptionValue = string,
  T = Record<string, unknown>,
> {
  options?: readonly SelectOption<V>[];
  optionsSource?: SelectOptionsSource<V, T, unknown, unknown, unknown>;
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
}

export interface MultiSelectFieldProps<
  V extends SelectOptionValue = string,
  T = Record<string, unknown>,
> {
  options?: readonly SelectOption<V>[];
  optionsSource?: SelectOptionsSource<V, T, unknown, unknown, unknown>;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  maxDisplayCount?: number;
  placeholder?: string;
  allLabel?: string;
  clearLabel?: string;
}

export interface TextareaFieldProps {
  placeholder?: string;
  rows?: number;
  maxlength?: number;
}

export interface PasswordFieldProps {
  placeholder?: string;
  autocomplete?: string;
  maxlength?: number;
  showToggle?: boolean;
}

export interface NumberFieldProps {
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  prefix?: string;
  suffix?: string;
  clearable?: boolean;
  controls?: boolean;
}

export interface CheckboxFieldProps {
  name?: string;
  text?: string;
}

export interface NumberRangeValue {
  readonly min: number | null;
  readonly max: number | null;
}

export interface NumberRangeFieldProps {
  minPlaceholder?: string;
  maxPlaceholder?: string;
  min?: number;
  max?: number;
  step?: number;
  prefix?: string;
  suffix?: string;
}

export interface DateRangePreset {
  readonly label: string;
  readonly resolve: (todayDate: DateValue) => { start: DateValue; end: DateValue };
}

export interface DateFieldProps {
  placeholder?: string;
  startPlaceholder?: string;
  endPlaceholder?: string;
  defaultMonth?: string;
  presets?: boolean | readonly DateRangePreset[];
  clearLabel?: string;
  nullable?: boolean;
}

export type FormColumns = 1 | 2 | 3;
export type FieldColSpan = 1 | 2 | 3 | 'full';

export interface FormGroup {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly columns?: FormColumns;
}

// AI modified: a date-time range also retains its existing nested endpoint paths.
export type FieldPath<T> = T extends object
  ? {
      [K in keyof T & string]: [T[K]] extends [string | boolean | number | null]
        ? K
        : [T[K]] extends [readonly (string | number)[]]
          ? K
          : [T[K]] extends [readonly UploadedFileItem[]]
            ? K
            : [T[K]] extends [readonly object[]]
              ? K
              : [T[K]] extends [NumberRangeValue]
                ? K
                : T[K] extends object
                  ? ([T[K]] extends [DateTimeRangeValue] ? K : never) | `${K}.${FieldPath<T[K]>}`
                  : never;
    }[keyof T & string]
  : never;

export type FieldValue<T, P extends string> = P extends `${infer K}.${infer Rest}`
  ? K extends keyof T
    ? FieldValue<T[K], Rest>
    : never
  : P extends keyof T
    ? T[P]
    : never;

export type FieldState<T> = boolean | ((values: Readonly<T>) => boolean);

export interface FieldContext<V> {
  value: V;
  update: (value: V) => void;
  blur: () => void;
  disabled: boolean;
  readonly: boolean;
  isSubmitting: boolean;
  draftPending: boolean;
  inputId: string;
  descriptionId: string;
  errorId: string;
  errors: readonly string[];
  registerFocus: (focus: (() => void) | undefined) => void;
  setDraftPending: (pending: boolean) => void;
}

type StringFieldControl<T> =
  | {
      control: 'input';
      props?: {
        placeholder?: string;
        type?: 'text' | 'email';
        autocomplete?: string;
        maxlength?: number;
        clearable?: boolean;
      };
    }
  | {
      control: 'textarea';
      props?: TextareaFieldProps;
    }
  | {
      control: 'password';
      props?: PasswordFieldProps;
    }
  | {
      control: 'pin-input';
      props?: PinInputFieldProps;
    }
  | {
      control: 'richtext';
      props?: RichTextFieldProps;
    }
  | {
      control: 'radio-group';
      props: RadioGroupFieldProps<string>;
    }
  | {
      control: 'select';
      props: SelectFieldProps<string, T>;
    }
  | {
      control: 'date' | 'date-range';
      props?: DateFieldProps;
    }
  | {
      control: 'time';
      props?: TimeFieldProps;
    }
  | {
      control: 'datetime';
      props?: DateTimeFieldProps;
    };

type NullableStringFieldControl<T> =
  | {
      control: 'select';
      props: SelectFieldProps<string, T>;
    }
  | {
      control: 'radio-group';
      props: RadioGroupFieldProps<string>;
    }
  | {
      control: 'tree-select';
      // AI modified: scalar fields can only use single selection.
      props: TreeSelectFieldProps<string> & { multiple?: false };
    }
  | {
      control: 'date';
      props?: DateFieldProps;
    }
  | {
      control: 'time';
      props?: TimeFieldProps;
    }
  | {
      control: 'datetime';
      props?: DateTimeFieldProps;
    };

type NumberFieldControl = {
  control: 'slider';
  props?: SliderFieldProps;
};

type NullableNumberFieldControl<T> =
  | {
      control: 'number';
      props?: NumberFieldProps;
    }
  | {
      control: 'slider';
      props?: SliderFieldProps;
    }
  | {
      control: 'radio-group';
      props: RadioGroupFieldProps<number>;
    }
  | {
      control: 'select';
      props: SelectFieldProps<number, T>;
    }
  | {
      control: 'tree-select';
      props: TreeSelectFieldProps<number> & { multiple?: false };
    };

type StringArrayFieldControl<T> =
  | { control: 'cascader'; props: CascaderFieldProps<string> }
  | {
      control: 'multi-select';
      props: MultiSelectFieldProps<string, T>;
    }
  | {
      control: 'select';
      props: SelectFieldProps<string, T> & { multiple: true };
    }
  | {
      control: 'checkbox-group';
      props: CheckboxGroupFieldProps<string>;
    }
  | {
      control: 'tags-input';
      props?: TagsInputFieldProps;
    }
  | {
      control: 'tree-select';
      props: TreeSelectFieldProps<string> & { multiple: true };
    };

type NumberArrayFieldControl<T> =
  | { control: 'cascader'; props: CascaderFieldProps<number> }
  | {
      control: 'multi-select';
      props: MultiSelectFieldProps<number, T>;
    }
  | {
      control: 'select';
      props: SelectFieldProps<number, T> & { multiple: true };
    }
  | {
      control: 'checkbox-group';
      props: CheckboxGroupFieldProps<number>;
    }
  | {
      control: 'tree-select';
      props: TreeSelectFieldProps<number> & { multiple: true };
    };

type UploadFieldControl = {
  control: 'upload';
  props: UploadFieldProps;
};

type ArrayFieldControl<TItem extends object> = {
  control: 'field-array';
  props: ArrayFieldProps<TItem>;
};

type NumberRangeFieldControl = {
  control: 'number-range';
  props?: NumberRangeFieldProps;
};

type BooleanFieldControl =
  | {
      control: 'switch';
      props?: { name?: string };
    }
  | {
      control: 'checkbox';
      props?: CheckboxFieldProps;
    };

type ControlForValue<V, T> = [V] extends [boolean]
  ? BooleanFieldControl
  : [V] extends [string]
    ? StringFieldControl<T>
    : [V] extends [string | null]
      ? NullableStringFieldControl<T>
      : [V] extends [number]
        ? NumberFieldControl
        : [V] extends [number | null]
          ? [null] extends [V]
            ? NullableNumberFieldControl<T>
            : NumberFieldControl
          : [V] extends [readonly string[]]
            ? StringArrayFieldControl<T>
            : [V] extends [readonly number[]]
              ? NumberArrayFieldControl<T>
              : [V] extends [readonly UploadedFileItem[]]
                ? UploadFieldControl
                : [V] extends [readonly (infer TItem extends object)[]]
                  ? ArrayFieldControl<TItem>
                  : [V] extends [NumberRangeValue]
                    ? NumberRangeFieldControl
                    : [V] extends [DateTimeRangeValue]
                      ? {
                          control: 'datetime-range';
                          props?: Omit<DateTimeFieldProps, 'nullable' | 'placeholder'>;
                        }
                      : never;

export type FormField<T> = {
  [P in FieldPath<T>]: {
    name: P;
    label: string;
    description?: string;
    group?: string;
    colSpan?: FieldColSpan;
    dependencies?: readonly FieldPath<T>[];
    clearOnDependencyChange?: boolean | readonly FieldPath<T>[];
    hidden?: FieldState<T>;
    disabled?: FieldState<T>;
    readonly?: FieldState<T>;
    submitWhenHidden?: boolean;
    submitWhenDisabled?: boolean;
    rule?: z.ZodType<FieldValue<T, P>, FieldValue<T, P>>;
    render?: (context: FieldContext<FieldValue<T, P>>) => VNodeChild;
  } & ControlForValue<FieldValue<T, P>, T>;
}[FieldPath<T>];

export type CrossRuleHiddenDisabledPolicy = 'skip' | 'validate';

export interface FormCrossRule<T> {
  readonly id?: string;
  readonly dependencies: readonly FieldPath<T>[];
  readonly target: FieldPath<T>;
  readonly whenDependencyHiddenOrDisabled: CrossRuleHiddenDisabledPolicy;
  readonly validate: (
    values: Readonly<T>,
  ) => string | null | undefined | Promise<string | null | undefined>;
}

type HiddenOmission<F> = F extends { hidden: false | undefined }
  ? false
  : 'hidden' extends keyof F
    ? F extends { submitWhenHidden: true }
      ? false
      : true
    : false;
type DisabledOmission<F> = F extends { disabled: false | undefined }
  ? false
  : 'disabled' extends keyof F
    ? F extends { submitWhenDisabled: true }
      ? false
      : true
    : false;
type OmittedPath<F> = F extends { name: infer P extends string }
  ?
      | (true extends HiddenOmission<F> | DisabledOmission<F> ? P : never)
      | (F extends {
          control: 'field-array';
          // AI modified: named child field arrays carry the same omission rules as literal tuples.
          props: { itemFields: readonly (infer Child)[] };
        }
          ? `${P}.${OmittedPath<Child>}`
          : never)
  : never;
type ChildPaths<P, K extends string> = P extends `${K}.${infer Child}` ? Child : never;
// AI modified: array rows use the same submission contract as their declared child fields.
type SubmittedChild<V, P> = [P] extends [never]
  ? V
  : V extends readonly unknown[]
    ? { [I in keyof V]: OptionalPaths<V[I], P> }
    : V extends object
      ? OptionalPaths<V, P>
      : V;
type OptionalPaths<T, P> = {
  [K in keyof T as K extends P ? never : K]: SubmittedChild<T[K], ChildPaths<P, K & string>>;
} & { [K in keyof T as K extends P ? K : never]?: SubmittedChild<T[K], ChildPaths<P, K & string>> };
// AI modified: only conditionally omitted paths become optional, including nested leaves.
export type SubmitValues<T, F extends readonly FormField<T>[]> = OptionalPaths<
  T,
  OmittedPath<F[number]>
>;
export type SubmitOutcome<R> =
  | { status: 'success'; saved: R }
  | { status: 'validation-failed' | 'failed' | 'unknown' | 'not-executed' };
export type GuardOutcome = { status: 'completed' | 'cancelled' | 'blocked' };
export interface FormHandle<R = unknown> {
  validate: () => Promise<boolean>;
  submit: () => Promise<SubmitOutcome<R>>;
  reset: () => Promise<GuardOutcome>;
  focusField: (name: string) => boolean;
  restoreField: (name: string) => boolean;
  syncField: (name: string, value: unknown) => boolean;
  readonly isDirty: boolean;
  readonly dirtyFieldNames: readonly string[];
  readonly isSubmitting: boolean;
}

export type EditorContext = { mode: 'create' } | { mode: 'edit'; id: string | number };

export type FieldSlots<T> = {
  [P in FieldPath<T> as `field-${P}`]?: (context: FieldContext<FieldValue<T, P>>) => VNodeChild;
};

export type FormSlots<T, R> = FieldSlots<T> & {
  actions?: (
    commands: Pick<
      FormHandle<R>,
      'submit' | 'reset' | 'isSubmitting' | 'isDirty' | 'dirtyFieldNames'
    >,
  ) => VNodeChild;
};
