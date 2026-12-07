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
  createContactFormSchema,
  type Contact,
  type ContactContext,
  type ContactFormValues,
  type ContactSearch,
} from '@/api/contacts/contracts';
import { appBrand } from '@/config/brand';
import { useAppI18n } from '@/locales';
import { contactListQuery, loadContact } from './queries';

// AI modified: the application owns this page; development controls are removed from production.
const MockControls = import.meta.env.DEV
  ? defineAsyncComponent(() => import('@/mocks/contacts/ContactMockControls.vue'))
  : null;
const { t } = useAppI18n();
const runtime = useQueryRuntime();
const isEditorOpen = shallowRef(false);
const editingContext = shallowRef<ContactContext>({ mode: 'create' });
const identity = computed(() => runtime.identity.value?.context ?? '');
const localizedFormSchema = computed(() =>
  createContactFormSchema({
    nameRequired: t('pages.contacts.validation.nameRequired'),
    nameMax: t('pages.contacts.validation.nameMax'),
    emailInvalid: t('pages.contacts.validation.emailInvalid'),
    emailMax: t('pages.contacts.validation.emailMax'),
  }),
);
const contactFields = computed(
  () =>
    [
      {
        name: 'name',
        label: t('pages.contacts.fields.name'),
        control: 'input',
        rule: localizedFormSchema.value.shape.name,
        props: { autocomplete: 'name' },
      },
      {
        name: 'email',
        label: t('pages.contacts.fields.email'),
        control: 'input',
        rule: localizedFormSchema.value.shape.email,
        props: { type: 'email', autocomplete: 'email' },
      },
      {
        name: 'enabled',
        label: t('pages.contacts.fields.enabled'),
        control: 'switch',
        rule: z.boolean(),
      },
    ] as const satisfies readonly FormField<ContactFormValues>[],
);
const searchFields = computed(
  () =>
    [
      { name: 'keyword', label: t('pages.contacts.fields.keyword'), control: 'input' },
      { name: 'enabledOnly', label: t('pages.contacts.fields.enabledOnly'), control: 'switch' },
    ] as const satisfies readonly FormField<ContactSearch>[],
);
const searchDefaults: ContactSearch = { keyword: '', enabledOnly: false };
const columns = computed<readonly DataTableColumn<Contact>[]>(() => [
  { id: 'name', title: t('pages.contacts.columns.name'), field: 'name', sortField: 'name' },
  {
    id: 'email',
    title: t('pages.contacts.columns.email'),
    field: 'email',
    sortField: 'email',
    render: ({ row }) =>
      h('a', { href: `mailto:${row.email}`, class: 'underline underline-offset-4' }, row.email),
  },
  {
    id: 'enabled',
    title: t('pages.contacts.columns.status'),
    field: 'enabled',
    exportValue: (row) =>
      row.enabled ? t('pages.contacts.status.enabled') : t('pages.contacts.status.disabled'),
  },
  { id: 'actions', title: t('pages.contacts.columns.actions') },
]);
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
  <main class="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-6 px-2 py-4 sm:px-4">
    <header class="flex items-start justify-between gap-6">
      <div class="flex flex-col gap-1.5">
        <p class="text-xs font-medium tracking-wider text-muted-foreground">
          {{ `${appBrand.name} ${appBrand.edition}`.trim().toUpperCase() }}
        </p>
        <h1 class="text-2xl font-semibold tracking-tight">{{ t('pages.contacts.title') }}</h1>
        <p class="text-sm text-muted-foreground">{{ t('pages.contacts.subtitle') }}</p>
      </div>
    </header>
    <MockControls v-if="MockControls" :is-locked="isEditorOpen || mutation.isPending.value" />
    <Alert v-for="operation in mutation.unresolved.value" :key="operation.operationId">
      <AlertTitle>{{
        operation.status === 'pending'
          ? t('pages.contacts.unresolved.pendingTitle')
          : t('pages.contacts.unresolved.uncertainTitle')
      }}</AlertTitle>
      <AlertDescription
        ><div class="flex items-center justify-between gap-4">
          <p>
            {{
              t('pages.contacts.unresolved.description', {
                target:
                  operation.target === 'create'
                    ? t('pages.contacts.unresolved.targetCreate')
                    : t('pages.contacts.unresolved.targetContact', { id: operation.target }),
              })
            }}
          </p>
          <Button
            variant="outline"
            :disabled="
              operation.status === 'pending' || mutation.checking.value.has(operation.operationId)
            "
            @click="mutation.verifyOperation(operation.operationId)"
            >{{ t('pages.contacts.actions.verify') }}</Button
          >
        </div></AlertDescription
      >
    </Alert>
    <DataTable
      table-id="contacts"
      :label="t('pages.contacts.title')"
      :query="listQuery"
      :columns="columns"
      :search-fields="searchFields"
      search-summary
      :search-defaults="searchDefaults"
      selectable
    >
      <template #toolbar
        ><Button @click="openEditor({ mode: 'create' })">{{
          t('pages.contacts.actions.create')
        }}</Button></template
      >
      <template #cell-enabled="{ row }"
        ><Badge :variant="row.enabled ? 'default' : 'secondary'">{{
          row.enabled ? t('pages.contacts.status.enabled') : t('pages.contacts.status.disabled')
        }}</Badge></template
      >
      <template #cell-actions="{ row }"
        ><Button
          variant="ghost"
          size="sm"
          :aria-label="t('pages.contacts.actions.editRowLabel', { name: row.name })"
          @click="openEditor({ mode: 'edit', id: row.id })"
          >{{ t('common.edit') }}</Button
        ></template
      >
    </DataTable>
    <FormDialog
      v-model:open="isEditorOpen"
      :context="editingContext"
      :title="
        editingContext.mode === 'create'
          ? t('pages.contacts.actions.create')
          : t('pages.contacts.actions.editTitle')
      "
      :fields="contactFields"
      :load="loadForm"
      :submit="saveForm"
      :blocked="blocked"
      @saved="toast.success(t('pages.contacts.savedToast'))"
    />
  </main>
</template>
