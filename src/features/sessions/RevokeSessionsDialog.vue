<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { LoaderCircle } from '@lucide/vue';
import { toast } from 'vue-sonner';
import {
  authQueryKeys,
  revokeAuthSession,
  revokeOtherAuthSessions,
  revokeAllAuthSessions,
} from '@/api/auth';
import { sessionsQueryKeys } from '@/api/sessions';
import { useSession } from '@/auth/session';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';

type Revocation =
  | { kind: 'single'; id: string }
  | { kind: 'others'; count: number }
  | { kind: 'all' };
const labels = {
  single: {
    title: 'pages.home.sessions.confirmSingleTitle',
    description: 'pages.home.sessions.confirmSingleDescription',
    action: 'pages.home.sessions.revokeOne',
  },
  others: {
    title: 'pages.home.sessions.confirmOthersTitle',
    description: 'pages.home.sessions.confirmOthersDescription',
    action: 'pages.home.sessions.revokeOthers',
  },
  all: {
    title: 'auth.sessions.confirmAllTitle',
    description: 'auth.sessions.confirmAllDescription',
    action: 'auth.sessions.revokeAll',
  },
} as const;
const { t } = useAppI18n();
const session = useSession();
const runtime = useQueryRuntime();
const isBusy = shallowRef(false);
const emit = defineEmits<{ revokedAll: [] }>();
const isOpen = shallowRef(false);
const target = shallowRef<Revocation>();
const prompt = computed(() => labels[target.value?.kind ?? 'single']);
function ask(targetSessions: Revocation) {
  if (isBusy.value || isOpen.value) return;
  target.value = targetSessions;
  isOpen.value = true;
}
defineExpose({ ask, isBusy });

// AI modified: keep the same target available for retry until the server confirms the revocation.
async function revoke() {
  const selection = target.value;
  if (!selection || !isOpen.value || isBusy.value) return;
  const context = runtime.identity.value?.context;
  if (!context) return;
  const generation = runtime.generation.value;
  isBusy.value = true;
  try {
    if (selection.kind === 'all') {
      await revokeAllAuthSessions();
      if (generation !== runtime.generation.value) return;
      isOpen.value = false;
      emit('revokedAll');
      toast.success(t('auth.sessions.revokedAll'));
      await session.restore(true);
      return;
    }
    if (selection.kind === 'single') {
      await revokeAuthSession(selection.id);
      if (generation !== runtime.generation.value) return;
      toast.success(t('pages.home.sessions.revokedSingle'));
    } else {
      const { revokedCount } = await revokeOtherAuthSessions();
      if (generation !== runtime.generation.value) return;
      toast.success(t('pages.home.sessions.revokedOthers', { count: revokedCount }));
    }
    isOpen.value = false;
    await Promise.all([
      runtime.client.invalidateQueries({ queryKey: authQueryKeys.sessions(context) }),
      runtime.client.invalidateQueries({ queryKey: sessionsQueryKeys.list(context) }),
    ]);
  } catch {
    if (generation === runtime.generation.value) toast.error(t('pages.profile.deviceRevokeFailed'));
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <AlertDialog :open="isOpen" @update:open="(open) => !isBusy && (isOpen = open)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{{ t(prompt.title) }}</AlertDialogTitle>
        <AlertDialogDescription>{{
          t(prompt.description, { count: target?.kind === 'others' ? target.count : 0 })
        }}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel :disabled="isBusy">{{ t('common.cancel') }}</AlertDialogCancel>
        <Button variant="destructive" :disabled="isBusy" :aria-busy="isBusy" @click="revoke">
          <LoaderCircle v-if="isBusy" class="size-4 animate-spin" aria-hidden="true" />
          {{ t(prompt.action) }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
