import { expectTypeOf, test } from 'vite-plus/test';
import { z } from 'zod';
import type { FormCrossRule, FormField, NumberRangeValue, SubmitValues } from './types';
import type { DataTableColumn, TableQuery } from '../table/types';
interface Profile {
  name: string;
  bio: string;
  password: string;
  age: number | null;
  enabled: boolean;
  agreed: boolean;
  roleId: number | null;
  departmentCode: string | null;
  tags: string[];
  teamIds: number[];
  createdOn: string;
  birthday: string | null;
  period: string;
  budget: NumberRangeValue;
  details: { email: string; label: string };
}
const fields = [
  { name: 'name', label: '姓名', control: 'input', rule: z.string(), props: { clearable: true } },
  { name: 'bio', label: '简介', control: 'textarea', colSpan: 'full', props: { rows: 3 } },
  {
    name: 'password',
    label: '密码',
    control: 'password',
    props: { autocomplete: 'new-password' },
  },
  {
    name: 'age',
    label: '年龄',
    control: 'number',
    rule: z.number().nullable(),
    props: { min: 0, max: 120 },
  },
  { name: 'enabled', label: '启用', control: 'switch' },
  { name: 'agreed', label: '协议', control: 'checkbox', props: { text: '同意条款' } },
  {
    name: 'roleId',
    label: '角色',
    control: 'select',
    props: {
      options: [
        { label: '管理员', value: 1 },
        { label: '成员', value: 2 },
      ],
    },
  },
  {
    name: 'departmentCode',
    label: '部门',
    control: 'select',
    dependencies: ['roleId'],
    clearOnDependencyChange: ['roleId'],
    props: { options: ['eng', 'ops'], nullable: true },
  },
  {
    name: 'tags',
    label: '标签',
    control: 'multi-select',
    props: {
      options: [{ label: '重点', value: 'vip' }],
      searchable: true,
      maxDisplayCount: 2,
    },
  },
  {
    name: 'teamIds',
    label: '团队',
    control: 'multi-select',
    props: {
      options: [
        { label: '平台组', value: 10 },
        { label: '数据组', value: 20 },
      ],
    },
  },
  { name: 'createdOn', label: '创建日期', control: 'date' },
  { name: 'birthday', label: '出生日期', control: 'date', props: { nullable: true } },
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

const crossRules = [
  {
    id: 'age-requires-agreement',
    dependencies: ['age', 'agreed'],
    target: 'agreed',
    whenDependencyHiddenOrDisabled: 'skip',
    validate: (profile: Readonly<Profile>) =>
      profile.age !== null && !profile.agreed ? '请先同意条款' : null,
  },
] as const satisfies readonly FormCrossRule<Profile>[];
void crossRules;

test('conditional array children become optional in the submitted row type', () => {
  type Roster = { members: { email: string; name: string }[] };
  const childFields = [
    { name: 'email', label: 'Email', control: 'input', disabled: true } as const,
  ] satisfies readonly FormField<Roster['members'][number]>[];
  const memberFields = [
    {
      name: 'members',
      label: 'Members',
      control: 'field-array',
      props: {
        createItem: () => ({ email: '', name: '' }),
        itemFields: childFields,
      },
    },
  ] as const satisfies readonly FormField<Roster>[];
  type Member = SubmitValues<Roster, typeof memberFields>['members'][number];
  expectTypeOf<Member['email']>().toEqualTypeOf<string | undefined>();
  expectTypeOf<Member['name']>().toEqualTypeOf<string>();
});

test('conditional submission preserves required siblings and nested path types', () => {
  type Submitted = SubmitValues<Profile, typeof fields>;
  expectTypeOf<Submitted['name']>().toEqualTypeOf<string>();
  expectTypeOf<Submitted['bio']>().toEqualTypeOf<string>();
  expectTypeOf<Submitted['password']>().toEqualTypeOf<string>();
  expectTypeOf<Submitted['age']>().toEqualTypeOf<number | null>();
  expectTypeOf<Submitted['enabled']>().toEqualTypeOf<boolean>();
  expectTypeOf<Submitted['agreed']>().toEqualTypeOf<boolean>();
  expectTypeOf<Submitted['roleId']>().toEqualTypeOf<number | null>();
  expectTypeOf<Submitted['departmentCode']>().toEqualTypeOf<string | null>();
  expectTypeOf<Submitted['tags']>().toEqualTypeOf<string[]>();
  expectTypeOf<Submitted['teamIds']>().toEqualTypeOf<number[]>();
  expectTypeOf<Submitted['createdOn']>().toEqualTypeOf<string>();
  expectTypeOf<Submitted['birthday']>().toEqualTypeOf<string | null>();
  expectTypeOf<Submitted['period']>().toEqualTypeOf<string>();
  expectTypeOf<Submitted['budget']>().toEqualTypeOf<NumberRangeValue>();
  expectTypeOf<Submitted['details']['email']>().toEqualTypeOf<string | undefined>();
  expectTypeOf<Submitted['details']['label']>().toEqualTypeOf<string>();
  // AI modified: tree selectors cannot opt into a mode that contradicts the model shape.
  type TreeField = Extract<FormField<Profile>, { control: 'tree-select' }>;
  expectTypeOf<Extract<TreeField, { name: 'roleId' }>['props']['multiple']>().toEqualTypeOf<
    false | undefined
  >();
  expectTypeOf<Extract<TreeField, { name: 'departmentCode' }>['props']['multiple']>().toEqualTypeOf<
    false | undefined
  >();
  expectTypeOf<
    Extract<TreeField, { name: 'teamIds' }>['props']['multiple']
  >().toEqualTypeOf<true>();
});
// AI modified: these negative samples are compiled by vue-tsc, not just transpiled by the test runner.
function rejectedContracts() {
  // @ts-expect-error a field must exist
  const wrongPath: FormField<Profile> = { name: 'missing', label: '', control: 'input' };
  // @ts-expect-error boolean values cannot use a text control
  const wrongControl: FormField<Profile> = { name: 'enabled', label: '', control: 'input' };
  // @ts-expect-error boolean values cannot use textarea
  const wrongTextarea: FormField<Profile> = { name: 'enabled', label: '', control: 'textarea' };
  // @ts-expect-error string values cannot use checkbox
  const wrongCheckbox: FormField<Profile> = { name: 'name', label: '', control: 'checkbox' };
  // @ts-expect-error string values cannot use number control
  const wrongNumber: FormField<Profile> = { name: 'name', label: '', control: 'number' };
  const nonNullableNumber: FormField<{ count: number }> = {
    name: 'count',
    label: '',
    // @ts-expect-error non-nullable number cannot use number control because clearing emits null
    control: 'number',
  };
  // @ts-expect-error number select cannot accept string options
  const wrongNumericSelect: FormField<Profile> = {
    name: 'roleId',
    label: '',
    control: 'select',
    props: { options: ['admin'] },
  };
  // @ts-expect-error number array multi-select cannot accept string options
  const wrongNumericMulti: FormField<Profile> = {
    name: 'teamIds',
    label: '',
    control: 'multi-select',
    props: { options: ['a'] },
  };
  // @ts-expect-error string array fields require multiple: true on select
  const wrongArraySelect: FormField<Profile> = {
    name: 'tags',
    label: '',
    control: 'select',
    props: { options: ['a'] },
  };
  // @ts-expect-error boolean values cannot use date controls
  const wrongDateControl: FormField<Profile> = { name: 'enabled', label: '', control: 'date' };
  const wrongCrossTarget: FormCrossRule<Profile> = {
    dependencies: ['name'],
    // @ts-expect-error cross-rule target must be a valid field path
    target: 'unknown',
    whenDependencyHiddenOrDisabled: 'skip',
    validate: () => null,
  };
  const wrongDependency: FormField<Profile> = {
    name: 'departmentCode',
    label: '',
    control: 'select',
    // @ts-expect-error dependency path must exist on the form model
    dependencies: ['missingDep'],
    props: { options: ['eng'] },
  };
  // @ts-expect-error cross-rule requires explicit hidden/disabled policy
  const missingCrossPolicy: FormCrossRule<Profile> = {
    dependencies: ['name'],
    target: 'bio',
    validate: () => null,
  };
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
    wrongTextarea,
    wrongCheckbox,
    wrongNumber,
    nonNullableNumber,
    wrongNumericSelect,
    wrongNumericMulti,
    wrongArraySelect,
    wrongDateControl,
    wrongCrossTarget,
    wrongDependency,
    missingCrossPolicy,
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
