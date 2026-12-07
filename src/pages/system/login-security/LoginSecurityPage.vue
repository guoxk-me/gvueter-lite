<script setup lang="ts">
import { useQueryRuntime } from '@/query/runtime';

import { PageContainer } from '@/components/layout';

import { formatDateTime } from '@/utils';

import { computed, ref } from 'vue';
import { LoaderCircle } from '@lucide/vue';
import { Skeleton } from '@/components/ui/skeleton';
import { useQuery } from '@tanstack/vue-query';
import { toast } from 'vue-sonner';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { useTabActive } from '@/composables/use-tab-lifecycle';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import { securityQueryKeys, getLoginSecurity, unlockLoginAccount } from '@/api/security';
import AuditLogTable from '@/features/audit/AuditLogTable.vue';
const runtime = useQueryRuntime();
const session = useSession();
const { t } = useAppI18n();
const active = useTabActive();
const { data, isPending, isFetched, isFetching, isError, refetch } = useQuery({
  queryKey: computed(() => securityQueryKeys.overview(runtime.identity.value?.context)),
  enabled: computed(() => active.value && Boolean(runtime.identity.value)),
  refetchInterval: 30000,
  queryFn: ({ signal }) => getLoginSecurity(signal),
});
// AI modified: keep the account name visible while the confirmation closes.
const unlockOpen = ref(false);
function askUnlock(account: { userId: string; username: string }) {
  target.value = account;
  unlockOpen.value = true;
}
const target = ref<{ userId: string; username: string }>();
const saving = ref(false);
async function unlock() {
  if (!target.value || saving.value) return;
  saving.value = true;
  try {
    await unlockLoginAccount(target.value.userId);
    unlockOpen.value = false;
    await refetch();
    toast.success(t('pages.system.loginSecurity.unlocked'));
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t('common.unknownError'));
  } finally {
    saving.value = false;
  }
}
</script>
<template>
  <PageContainer layout="content" class="max-w-none">
    <h1 class="text-xl font-semibold">{{ t('nav.pages.login-security') }}</h1>
    <Skeleton v-if="isPending && !isFetched" class="h-24 w-full" />
    <div v-else-if="isError || isPending" role="alert" class="flex items-center gap-3">
      {{ t('form.loadFailed') }}
      <Button variant="outline" :disabled="isFetching" @click="refetch()">{{
        t('clientError.retry')
      }}</Button>
    </div>
    <template v-if="data"
      ><div class="grid gap-3 sm:grid-cols-3">
        <div
          v-for="key in ['lockedAccounts', 'failedAttempts', 'sourceIps'] as const"
          :key="key"
          class="rounded-lg border p-4"
        >
          <p class="text-sm text-muted-foreground">{{ t('pages.system.loginSecurity.' + key) }}</p>
          <strong class="text-2xl">{{ data[key] }}</strong>
        </div>
      </div>
      <Table
        ><TableHeader
          ><TableRow
            ><TableHead
              v-for="key in ['username', 'failures', 'status', 'unlocksAt', 'ip']"
              :key="key"
              >{{ t('pages.system.loginSecurity.' + key) }}</TableHead
            ><TableHead v-if="session.account.value?.user.isSuperAdmin">{{
              t('pages.system.loginSecurity.unlock')
            }}</TableHead></TableRow
          ></TableHeader
        ><TableBody>
          <TableRow v-for="account in data.accounts" :key="account.userId"
            ><TableCell>{{ account.username }}</TableCell
            ><TableCell>{{ account.failedCount }} / {{ data.threshold }}</TableCell
            ><TableCell
              ><Badge variant="outline">{{
                t(
                  account.locked
                    ? 'pages.system.loginSecurity.locked'
                    : 'pages.system.loginSecurity.observed',
                )
              }}</Badge></TableCell
            ><TableCell>{{
              account.unlocksAt ? formatDateTime(account.unlocksAt, undefined, 'local') : '—'
            }}</TableCell
            ><TableCell>{{ account.lastIpAddress }}</TableCell
            ><TableCell v-if="session.account.value?.user.isSuperAdmin"
              ><Button v-if="account.locked" size="sm" @click="askUnlock(account)">{{
                t('pages.system.loginSecurity.unlock')
              }}</Button></TableCell
            ></TableRow
          ><TableRow v-if="!data.accounts.length"
            ><TableCell :colspan="session.account.value?.user.isSuperAdmin ? 6 : 5">{{
              t('pages.system.loginSecurity.empty')
            }}</TableCell></TableRow
          ></TableBody
        ></Table
      ></template
    >
    <AuditLogTable failed-logins />
    <AlertDialog
      :open="unlockOpen"
      @update:open="
        (open) => {
          if (!saving) unlockOpen = open;
        }
      "
      ><AlertDialogContent
        ><AlertDialogHeader
          ><AlertDialogTitle>{{ t('pages.system.loginSecurity.unlock') }}</AlertDialogTitle
          ><AlertDialogDescription>{{
            t('pages.system.loginSecurity.confirm', { name: target?.username ?? '' })
          }}</AlertDialogDescription></AlertDialogHeader
        ><AlertDialogFooter
          ><AlertDialogCancel :disabled="saving">{{ t('common.cancel') }}</AlertDialogCancel
          ><Button :disabled="saving" @click="unlock"
            ><LoaderCircle v-if="saving" class="size-4 animate-spin" aria-hidden="true" />{{
              t('pages.system.loginSecurity.unlock')
            }}</Button
          ></AlertDialogFooter
        ></AlertDialogContent
      ></AlertDialog
    >
  </PageContainer>
</template>
