import { expectTypeOf, test } from 'vite-plus/test';
import { z } from 'zod';
import type { FormField, NumberRangeValue, SubmitValues } from './types';
import type { DataTableColumn, TableQuery } from '../table/types';
interface Profile {
  name: string;
  enabled: boolean;
  tags: string[];
  createdOn: string;
  period: string;
  budget: NumberRangeValue;
  details: { email: string; label: string };
}
const fields = [
  { name: 'name', label: '姓名', control: 'input', rule: z.string(), props: { clearable: true } },
  { name: 'enabled', label: '启用', control: 'switch' },
  {
    name: 'tags',
    label: '标签',
    control: 'select',
    props: {
      options: [{ label: '重点', value: 'vip' }],
      multiple: true,
      searchable: true,
      maxDisplayCount: 2,
    },
  },
  { name: 'createdOn', label: '创建日期', control: 'date' },
  { name: 'period', label: '时间范围', control: 'date-range' },
  { name: 'budget', label: '预算区间', control: 'number-range', props: { prefix: '¥' } },
  {
    name: 'details.email',
    label: '邮箱',
    control: 'input',
    hidden: (profile: Profile) => !profile.enabled,
  },
  {
    name: 'details.label',
    label: '分组',
    control: 'select',
    props: { options: ['研发', '产品'], searchable: true },
  },
] as const satisfies readonly FormField<Profile>[];

test('conditional submission preserves required siblings and nested path types', () => {
  type Submitted = SubmitValues<Profile, typeof fields>;
  expectTypeOf<Submitted['name']>().toEqualTypeOf<string>();
  expectTypeOf<Submitted['enabled']>().toEqualTypeOf<boolean>();
  expectTypeOf<Submitted['tags']>().toEqualTypeOf<string[]>();
  expectTypeOf<Submitted['createdOn']>().toEqualTypeOf<string>();
  expectTypeOf<Submitted['period']>().toEqualTypeOf<string>();
  expectTypeOf<Submitted['budget']>().toEqualTypeOf<NumberRangeValue>();
  expectTypeOf<Submitted['details']['email']>().toEqualTypeOf<string | undefined>();
  expectTypeOf<Submitted['details']['label']>().toEqualTypeOf<string>();
});
// AI modified: these negative samples are compiled by vue-tsc, not just transpiled by the test runner.
function rejectedContracts() {
  // @ts-expect-error a field must exist
  const wrongPath: FormField<Profile> = { name: 'missing', label: '', control: 'input' };
  // @ts-expect-error boolean values cannot use a text control
  const wrongControl: FormField<Profile> = { name: 'enabled', label: '', control: 'input' };
  // @ts-expect-error string array fields require multiple: true on select
  const wrongArraySelect: FormField<Profile> = {
    name: 'tags',
    label: '',
    control: 'select',
    props: { options: ['a'] },
  };
  // @ts-expect-error boolean values cannot use date controls
  const wrongDateControl: FormField<Profile> = { name: 'enabled', label: '', control: 'date' };
  // @ts-expect-error the validator must accept the field type
  const wrongRule: FormField<Profile> = {
    name: 'name',
    label: '',
    control: 'input',
    rule: z.boolean(),
  };
  const wrongProps: FormField<Profile> = {
    name: 'name',
    label: '',
    control: 'input',
    // @ts-expect-error protected props cannot replace controlled updates
    props: { modelValue: 'x' },
  };
  const column: DataTableColumn<Profile> = {
    id: 'name',
    title: '',
    render: ({ row }) => {
      // @ts-expect-error rows preserve their resource type
      return row.absent;
    },
  };
  // @ts-expect-error query result must carry records and total
  const wrongQuery: TableQuery<Profile> = { queryKey: [], queryFn: async () => ({ rows: [] }) };
  return [
    wrongPath,
    wrongControl,
    wrongArraySelect,
    wrongDateControl,
    wrongRule,
    wrongProps,
    column,
    wrongQuery,
  ];
}
void rejectedContracts;

test('constant visible fields and explicit submission overrides remain required', () => {
  const exactFields = [
    { name: 'name', label: '', control: 'input', hidden: false },
    { name: 'enabled', label: '', control: 'switch', disabled: true, submitWhenDisabled: true },
    { name: 'details.email', label: '', control: 'input', hidden: true, submitWhenHidden: true },
  ] as const satisfies readonly FormField<Profile>[];
  type Submitted = SubmitValues<Profile, typeof exactFields>;
  expectTypeOf<Submitted['name']>().toEqualTypeOf<string>();
  expectTypeOf<Submitted['enabled']>().toEqualTypeOf<boolean>();
  expectTypeOf<Submitted['details']['email']>().toEqualTypeOf<string>();
});
