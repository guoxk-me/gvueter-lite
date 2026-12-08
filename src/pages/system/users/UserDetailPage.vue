<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { ApiError } from '@/http';
import { useQuery } from '@tanstack/vue-query';
import { getUser, usersQueryKeys } from '@/api/users';
import { useQueryRuntime } from '@/query/runtime';
import { useTabActive, usePageRefresh, usePageTabTitle } from '@/composables/use-tab-lifecycle';
import { PageContainer } from '@/components/layout';
import { Descriptions, DescriptionItem } from '@/components/descriptions';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
const props = defineProps<{ id: string }>();
const { t } = useAppI18n();
const runtime = useQueryRuntime();
const active = useTabActive();
// AI modified: capture the requested ID per query so inactive tabs keep their own record.
const user = useQuery(
  computed(() => {
    const id = props.id;
    const context = runtime.identity.value?.context;
    return {
      queryKey: [...usersQueryKeys.list(context), 'detail', id],
      enabled: !!context && active.value,
      queryFn: ({ signal }: { signal: AbortSignal }) => getUser(id, signal),
    };
  }),
);
// AI modified: only the explicit missing-user response is terminal for this record.
const isMissing = computed(() => {
  const error = user.error.value;
  return error instanceof ApiError && error.status === 404 && error.code === 'USER_NOT_FOUND';
});
usePageTabTitle(
  computed(() => {
    const record = user.data.value;
    return record && !isMissing.value ? `${record.displayName} · ${record.username}` : undefined;
  }),
);
usePageRefresh(() => user.refetch());
</script>
<template>
  <PageContainer layout="content">
    <div v-if="isMissing" class="space-y-3" role="alert">
      <p>{{ t('pages.system.users.missingRecord') }}</p>
      <Button as-child variant="outline">
        <RouterLink :to="{ name: 'users' }">{{ t('pages.system.users.returnToList') }}</RouterLink>
      </Button>
    </div>
    <div v-else-if="user.isError.value" role="alert">
      {{ t('form.loadFailed') }}
      <Button :disabled="user.isFetching.value" @click="user.refetch()">{{
        t('common.retry')
      }}</Button>
    </div>
    <p v-else-if="!user.data.value" role="status">{{ t('common.loading') }}</p>
    <Descriptions v-else :columns="2" bordered>
      <DescriptionItem
        :label="t('pages.system.users.form.username')"
        :value="user.data.value.username"
        copyable
      />
      <DescriptionItem
        :label="t('pages.system.users.form.displayName')"
        :value="user.data.value.displayName"
      />
      <DescriptionItem :label="t('pages.system.users.form.email')" :value="user.data.value.email" />
      <DescriptionItem
        :label="t('pages.system.users.form.role')"
        :value="user.data.value.roleName"
      /> </Descriptions
  ></PageContainer>
</template>
