<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, defineAsyncComponent, h, onBeforeUnmount, shallowRef } from 'vue';

import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataTableColumn, type TableRequest } from '@/components/table';
import { Badge } from '@/components/ui/badge';
import { FormDialog, type FormField } from '@/components/form';

import { z } from 'zod';
import { toast } from 'vue-sonner';

import { useQueryRuntime } from '@/query/runtime';
import { useResourceMutation } from '@/query/use-resource-mutation';
import { contactKeys, saveContact, verifyContact } from '@/api/contacts';
import {
  contactFormSchema,
  type Contact,
  type ContactContext,
  type ContactFormValues,
  type ContactSearch,
} from '@/api/contacts/contracts';
import { contactListQuery, loadContact } from './queries';

// AI modified: the application owns this page; development controls are removed from production.
const MockControls = import.meta.env.DEV
  ? defineAsyncComponent(() => import('@/mocks/contacts/ContactMockControls.vue'))
  : null;
const runtime = useQueryRuntime();
const isEditorOpen = shallowRef(false);
const editingContext = shallowRef<ContactContext>({ mode: 'create' });
const identity = computed(() => runtime.identity.value?.context ?? '');
const contactFields = [
  {
    name: 'name',
    label: '姓名',
    control: 'input',
    rule: contactFormSchema.shape.name,
    props: { autocomplete: 'name' },
  },
  {
    name: 'email',
    label: '邮箱',
    control: 'input',
    rule: contactFormSchema.shape.email,
    props: { type: 'email', autocomplete: 'email' },
  },
  { name: 'enabled', label: '启用', control: 'switch', rule: z.boolean() },
] as const satisfies readonly FormField<ContactFormValues>[];
const searchFields = [
  { name: 'keyword', label: '搜索姓名或邮箱', control: 'input' },
  { name: 'enabledOnly', label: '仅显示启用联系人', control: 'switch' },
] as const satisfies readonly FormField<ContactSearch>[];
const searchDefaults: ContactSearch = { keyword: '', enabledOnly: false };
const columns: readonly DataTableColumn<Contact>[] = [
  { id: 'name', title: '姓名', field: 'name', sortField: 'name' },
  {
    id: 'email',
    title: '邮箱',
    field: 'email',
    sortField: 'email',
    render: ({ row }) =>
      h('a', { href: `mailto:${row.email}`, class: 'underline underline-offset-4' }, row.email),
  },
  { id: 'enabled', title: '状态', field: 'enabled' },
  { id: 'actions', title: '操作' },
];
function scope(context: ContactContext) {
  return {
    resource: 'contacts',
    action: context.mode,
    target: context.mode === 'create' ? 'create' : context.id,
  };
}
const mutation = useResourceMutation({
  resource: 'contacts',
  scope: (input: { values: ContactFormValues; context: ContactContext }) => scope(input.context),
  write: saveContact,
  verify: (operation) => verifyContact(operation.operationId),
  onUncertain(operation) {
    // AI modified: potentially committed writes make cached details stale, even before verification.
    void runtime.client.invalidateQueries({
      queryKey: contactKeys.lists(identity.value),
      refetchType: 'none',
    });
    if (operation.target !== 'create')
      void runtime.client.invalidateQueries({
        queryKey: contactKeys.detail(identity.value, operation.target),
        refetchType: 'none',
      });
  },
  onConfirmed(contact) {
    runtime.client.setQueryData(contactKeys.detail(identity.value, contact.id), contact);
    // AI modified: list refresh is independent of the completed write and cannot keep the editor pending.
    void runtime.client.invalidateQueries({ queryKey: contactKeys.lists(identity.value) });
  },
});
const blocked = computed(() => mutation.isBlocked(scope(editingContext.value)));
const listQuery = (request: TableRequest<ContactSearch, undefined>) =>
  contactListQuery(identity.value, request);
const loadForm = (context: ContactContext) => loadContact(runtime.client, identity.value, context);
const saveForm = (values: ContactFormValues, context: ContactContext) =>
  mutation.mutateAsync({ values, context });
function openEditor(context: ContactContext) {
  editingContext.value = context;
  isEditorOpen.value = true;
}
onBeforeUnmount(mutation.dispose);
</script>
<template>
  <main class="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-8 px-4 py-10 sm:px-8">
    <header class="flex items-start justify-between gap-6">
      <div class="flex flex-col gap-2">
        <p class="text-sm text-muted-foreground">GVUETER LITE</p>
        <h1 class="text-3xl font-semibold tracking-tight">联系人</h1>
        <p class="text-muted-foreground">管理联系人信息、邮箱与启用状态。</p>
      </div>
    </header>
    <MockControls v-if="MockControls" :is-locked="isEditorOpen || mutation.isPending.value" />
    <Alert v-for="operation in mutation.unresolved.value" :key="operation.operationId">
      <AlertTitle>{{
        operation.status === 'pending' ? '操作进行中' : '操作结果待确认'
      }}</AlertTitle>
      <AlertDescription
        ><div class="flex items-center justify-between gap-4">
          <p>
            {{
              operation.target === 'create' ? '新增联系人' : `联系人 ${operation.target}`
            }}：相关写入暂不可重复执行。
          </p>
          <Button
            variant="outline"
            :disabled="
              operation.status === 'pending' || mutation.checking.value.has(operation.operationId)
            "
            @click="mutation.verifyOperation(operation.operationId)"
            >核实结果</Button
          >
        </div></AlertDescription
      >
    </Alert>
    <DataTable
      table-id="contacts"
      :query="listQuery"
      :columns="columns"
      :search-fields="searchFields"
      :search-defaults="searchDefaults"
      selectable
    >
      <template #toolbar
        ><Button @click="openEditor({ mode: 'create' })">新增联系人</Button></template
      >
      <template #cell-enabled="{ row }"
        ><Badge :variant="row.enabled ? 'default' : 'secondary'">{{
          row.enabled ? '已启用' : '已停用'
        }}</Badge></template
      >
      <template #cell-actions="{ row }"
        ><Button
          variant="ghost"
          size="sm"
          :aria-label="`编辑 ${row.name}`"
          @click="openEditor({ mode: 'edit', id: row.id })"
          >编辑</Button
        ></template
      >
    </DataTable>
    <FormDialog
      v-model:open="isEditorOpen"
      :context="editingContext"
      :title="editingContext.mode === 'create' ? '新增联系人' : '编辑联系人'"
      :fields="contactFields"
      :load="loadForm"
      :submit="saveForm"
      :blocked="blocked"
      @saved="toast.success('保存成功')"
    />
  </main>
</template>
