<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { z } from 'zod';
import { onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import {
  Activity,
  Building2,
  KeyRound,
  LogOut,
  Mail,
  MonitorSmartphone,
  ShieldCheck,
  Trash2,
  UserPen,
  UserRound,
} from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileUploadTrigger } from '@/components/ui/file-upload';
import { Separator } from '@/components/ui/separator';
import RevokeSessionsDialog from '@/features/sessions/RevokeSessionsDialog.vue';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import DiscardDialog from '@/components/modal/DiscardDialog.vue';
import { SchemaForm, type FormHandle, type FormCrossRule, type FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { useQueryRuntime } from '@/query/runtime';
import { listAuthSessions, listOwnActivity } from '@/api/auth';
import { uploadStoredFile } from '@/api/files';

interface ProfileFormValues {
  displayName: string;
  email: string;
}

interface PasswordFormValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const { t } = useAppI18n();
const session = useSession();
const runtime = useQueryRuntime();

const user = computed(() => session.account.value?.user ?? null);
const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const route = useRoute();
const router = useRouter();
const sections = [
  { tab: 'basic', icon: UserPen },
  { tab: 'security', icon: KeyRound },
  { tab: 'devices', icon: MonitorSmartphone },
  { tab: 'activity', icon: Activity },
] as const;
const activeTab = computed(
  () => sections.find((section) => section.tab === route.query.tab)?.tab ?? 'basic',
);
const passwordFormKey = shallowRef(0);
const editor = useTemplateRef<FormHandle>('editor');
const discardSection = useTemplateRef('discardSection');
const revokeDialog = useTemplateRef<InstanceType<typeof RevokeSessionsDialog>>('revokeDialog');
const isMutating = computed(() => revokeDialog.value?.isBusy ?? false);
// AI modified: route shortcuts and keyboard tabs share the same protection for in-flight and unsaved edits.
onBeforeRouteUpdate(async (to) => {
  const next = sections.find((section) => section.tab === to.query.tab)?.tab ?? 'basic';
  if (next === activeTab.value) return true;
  if (editor.value?.isSubmitting) return false;
  return !editor.value?.isDirty || (await discardSection.value?.ask()) === true;
});
function selectSection(requested: unknown) {
  const next = sections.find((section) => section.tab === requested);
  if (!next || next.tab === activeTab.value || editor.value?.isSubmitting) return;
  void router.replace({
    query: { ...route.query, tab: next.tab === 'basic' ? undefined : next.tab },
    hash: route.hash,
  });
}
const isUploadingAvatar = shallowRef(false);

// AI modified: revocations must invalidate the same list used by the dashboard and top bar.
const sessionsQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'dashboard-sessions']),
  queryFn: ({ signal }) => listAuthSessions(signal),
  enabled: computed(() => Boolean(authContextKey.value) && activeTab.value === 'devices'),
});

const otherSessionsCount = computed(
  () => sessionsQuery.data.value?.records.filter((session) => !session.current).length ?? 0,
);

const activityQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'profile-own-activity']),
  queryFn: ({ signal }) => listOwnActivity({ page: 1, pageSize: 15 }, signal),
  enabled: computed(() => Boolean(authContextKey.value) && activeTab.value === 'activity'),
});

const profileInitialValues = computed<ProfileFormValues>(() => ({
  displayName: user.value?.displayName ?? '',
  email: user.value?.email ?? '',
}));

const profileFields = computed(
  () =>
    [
      {
        name: 'displayName',
        label: t('auth.profile.displayName'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('auth.profile.displayNameRequired'))
          .max(64, t('auth.profile.displayNameMax')),
        props: {
          placeholder: t('auth.profile.displayNamePlaceholder'),
        },
      },
      {
        name: 'email',
        label: t('auth.profile.email'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .refine(
            (value) => value === '' || z.email().safeParse(value).success,
            t('auth.profile.emailInvalid'),
          ),
        props: {
          placeholder: t('auth.profile.emailPlaceholder'),
          type: 'email',
        },
      },
    ] as const satisfies readonly FormField<ProfileFormValues>[],
);

const passwordInitialValues: PasswordFormValues = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

const passwordSchema = computed(() =>
  z
    .string()
    .min(8, t('auth.changePassword.passwordRule'))
    .max(64, t('auth.changePassword.passwordRule'))
    .refine(
      (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
      t('auth.changePassword.passwordRule'),
    ),
);

const passwordFields = computed(
  () =>
    [
      {
        name: 'currentPassword',
        label: t('auth.changePassword.currentPassword'),
        control: 'password',
        rule: z.string().min(1, t('auth.changePassword.currentPasswordRequired')),
        props: {
          placeholder: t('auth.changePassword.currentPasswordPlaceholder'),
          autocomplete: 'current-password',
        },
      },
      {
        name: 'newPassword',
        label: t('auth.changePassword.newPassword'),
        control: 'password',
        description: t('auth.changePassword.passwordRule'),
        rule: passwordSchema.value,
        props: {
          placeholder: t('auth.changePassword.newPasswordPlaceholder'),
          autocomplete: 'new-password',
        },
      },
      {
        name: 'confirmPassword',
        label: t('auth.changePassword.confirmPassword'),
        control: 'password',
        rule: z.string().min(1, t('auth.changePassword.confirmPasswordRequired')),
        props: {
          placeholder: t('auth.changePassword.confirmPasswordPlaceholder'),
          autocomplete: 'new-password',
        },
      },
    ] as const satisfies readonly FormField<PasswordFormValues>[],
);

const passwordRules = computed<readonly FormCrossRule<PasswordFormValues>[]>(() => [
  {
    id: 'confirmPasswordMatch',
    dependencies: ['newPassword', 'confirmPassword'],
    target: 'confirmPassword',
    whenDependencyHiddenOrDisabled: 'skip',
    validate: (values) =>
      values.confirmPassword && values.newPassword !== values.confirmPassword
        ? t('auth.changePassword.confirmPasswordMismatch')
        : undefined,
  },
  {
    id: 'newPasswordDifferent',
    dependencies: ['currentPassword', 'newPassword'],
    target: 'newPassword',
    whenDependencyHiddenOrDisabled: 'skip',
    validate: (values) =>
      values.currentPassword && values.newPassword && values.currentPassword === values.newPassword
        ? t('auth.changePassword.sameAsCurrent')
        : undefined,
  },
]);

const effectivePermissionLabels = computed(() => {
  if (!user.value) return [];
  if (user.value.isSuperAdmin || session.ability.value.can('manage', 'all')) {
    return [t('pages.profile.allPermissions')];
  }
  return user.value.permissions.map((grant) => `${grant.action}:${grant.subject}`);
});

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function getActionLabel(action: string): string {
  const key = `pages.system.auditLogs.actions.${action}`;
  const translated = t(key);
  return translated === key ? action : translated;
}

const avatarMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

async function handleAvatarSelected(files: File[]) {
  const file = files[0];
  if (!file || !user.value || isUploadingAvatar.value) return;
  // Drag-and-drop bypasses the file input's accept filter.
  if (!avatarMimeTypes.includes(file.type)) {
    toast.error(t('pages.profile.avatarHint'));
    return;
  }
  const uploadContext = authContextKey.value;
  isUploadingAvatar.value = true;
  try {
    const uploaded = await uploadStoredFile(file, { category: 'avatar' });
    if (!uploadContext || authContextKey.value !== uploadContext || !user.value) return;
    await session.updateProfile({
      displayName: user.value.displayName,
      email: user.value.email,
      avatarUrl: uploaded.url,
    });
    toast.success(t('pages.profile.avatarUploadSuccess'));
  } catch (error) {
    const message = error instanceof Error ? error.message : t('pages.profile.avatarUploadFailed');
    toast.error(message);
  } finally {
    isUploadingAvatar.value = false;
  }
}

async function handleRemoveAvatar() {
  if (!user.value || !user.value.avatarUrl || isUploadingAvatar.value) return;
  isUploadingAvatar.value = true;
  try {
    await session.updateProfile({
      displayName: user.value.displayName,
      email: user.value.email,
      avatarUrl: null,
    });
    toast.success(t('pages.profile.avatarRemoved'));
  } catch {
    toast.error(t('pages.profile.avatarRemoveFailed'));
  } finally {
    isUploadingAvatar.value = false;
  }
}

async function handleSubmitProfile(values: ProfileFormValues) {
  await session.updateProfile({
    displayName: values.displayName.trim(),
    email: values.email.trim() || null,
  });
  toast.success(t('auth.profile.success'));
}

async function handleSubmitPassword(values: PasswordFormValues) {
  await session.changePassword({
    currentPassword: values.currentPassword,
    newPassword: values.newPassword,
  });
  toast.success(t('auth.changePassword.success'));
}
</script>

<template>
  <div class="mx-auto flex w-full min-h-0 min-w-0 max-w-[1280px] flex-1 flex-col gap-6 lg:flex-row">
    <DiscardDialog ref="discardSection" />
    <!-- Left Identity & Permissions Card -->
    <aside class="flex w-full shrink-0 flex-col gap-4 lg:w-80">
      <div class="rounded-xl border border-border/60 bg-card p-5">
        <div class="flex flex-col items-center text-center">
          <div
            class="flex size-20 items-center justify-center overflow-hidden rounded-full border border-border bg-accent text-accent-foreground"
          >
            <img
              v-if="user?.avatarUrl"
              :src="user.avatarUrl"
              :alt="user.displayName"
              data-testid="profile-avatar-image"
              class="size-full object-cover"
            />
            <UserRound v-else class="size-9" aria-hidden="true" />
          </div>

          <h2 class="mt-3 text-base font-semibold text-foreground">{{ user?.displayName }}</h2>
          <p class="font-mono text-xs text-muted-foreground">@{{ user?.username }}</p>

          <div class="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            <Badge variant="default">{{ user?.roleName }}</Badge
            ><Badge variant="outline">{{ t('scope.' + (user?.dataScope ?? 'all')) }}</Badge>
            <Badge v-if="user?.departmentName" variant="secondary" class="gap-1">
              <Building2 class="size-3" aria-hidden="true" />
              <span>{{ user.departmentName }}</span>
            </Badge>
          </div>

          <div class="mt-4 w-full space-y-2">
            <FileUploadTrigger
              :accept="avatarMimeTypes.join(',')"
              :multiple="false"
              :disabled="isUploadingAvatar"
              :label="
                isUploadingAvatar
                  ? t('pages.profile.uploadingAvatar')
                  : t('pages.profile.uploadAvatar')
              "
              :hint="t('pages.profile.avatarHint')"
              class="py-3"
              @files-selected="handleAvatarSelected"
            />
            <Button
              v-if="user?.avatarUrl"
              variant="ghost"
              size="sm"
              class="h-8 w-full gap-1.5 text-xs text-muted-foreground hover:text-destructive"
              :disabled="isUploadingAvatar"
              @click="handleRemoveAvatar"
            >
              <Trash2 class="size-3.5" aria-hidden="true" />
              <span>{{ t('pages.profile.removeAvatar') }}</span>
            </Button>
          </div>
        </div>

        <Separator class="my-4" />

        <div class="space-y-2.5 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 text-muted-foreground">
              <Mail class="size-3.5" aria-hidden="true" />
              <span>{{ t('auth.profile.email') }}</span>
            </span>
            <span class="truncate font-medium text-foreground">{{ user?.email || '—' }}</span>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 text-muted-foreground">
              <Building2 class="size-3.5" aria-hidden="true" />
              <span>{{ t('pages.profile.department') }}</span>
            </span>
            <span class="truncate font-medium text-foreground">
              {{ user?.departmentName || t('pages.profile.noDepartment') }}
            </span>
          </div>
        </div>

        <Separator class="my-4" />

        <div class="space-y-2">
          <div class="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <ShieldCheck class="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>{{ t('pages.profile.permissionsTitle') }}</span>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <Badge
              v-for="label in effectivePermissionLabels"
              :key="label"
              variant="outline"
              class="font-mono text-[11px]"
            >
              {{ label }}
            </Badge>
            <span v-if="!effectivePermissionLabels.length" class="text-xs text-muted-foreground">
              {{ t('pages.profile.noExtraPermissions') }}
            </span>
          </div>
        </div>
      </div>
    </aside>

    <!-- Right Tabbed Workspace -->
    <section
      class="flex min-w-0 flex-1 flex-col gap-4 rounded-xl border border-border/60 bg-card p-5"
    >
      <Tabs :model-value="activeTab" activation-mode="manual" @update:model-value="selectSection">
        <TabsList
          :aria-label="t('nav.pages.profile')"
          class="mb-4 flex flex-wrap items-center gap-1.5 border-b border-border/60 pb-3"
        >
          <TabsTrigger
            v-for="section in sections"
            :key="section.tab"
            :value="section.tab"
            :disabled="editor?.isSubmitting"
            class="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium hover:bg-accent focus-visible:ring-2 data-[state=active]:bg-secondary disabled:opacity-50"
          >
            <component :is="section.icon" class="size-4" aria-hidden="true" />
            {{ t('pages.profile.tabs.' + section.tab) }}
          </TabsTrigger>
        </TabsList>

        <!-- Tab 1: Basic Profile -->
        <TabsContent value="basic" class="max-w-lg space-y-4">
          <div>
            <h3 class="text-sm font-semibold text-foreground">{{ t('auth.profile.title') }}</h3>
            <p class="mt-1 text-xs text-muted-foreground">{{ t('auth.profile.description') }}</p>
          </div>
          <SchemaForm
            ref="editor"
            protect-navigation
            :key="`${user?.displayName ?? ''}-${user?.email ?? ''}`"
            :fields="profileFields"
            :initial-values="profileInitialValues"
            :submit="handleSubmitProfile"
          />
        </TabsContent>

        <!-- Tab 2: Change Password -->
        <TabsContent value="security" class="max-w-lg space-y-4">
          <div>
            <h3 class="text-sm font-semibold text-foreground">
              {{ t('auth.changePassword.title') }}
            </h3>
            <p class="mt-1 text-xs text-muted-foreground">
              {{ t('auth.changePassword.description') }}
            </p>
          </div>
          <SchemaForm
            ref="editor"
            protect-navigation
            :key="passwordFormKey"
            @saved="passwordFormKey++"
            :fields="passwordFields"
            :rules="passwordRules"
            :initial-values="passwordInitialValues"
            :submit="handleSubmitPassword"
          />
        </TabsContent>

        <!-- Tab 3: Online Devices -->
        <TabsContent value="devices" class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-semibold text-foreground">
                {{ t('pages.profile.tabs.devices') }}
              </h3>
              <p class="mt-1 text-xs text-muted-foreground">
                {{ t('pages.profile.devicesDescription') }}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              class="gap-1.5"
              :disabled="isMutating || !otherSessionsCount"
              @click="revokeDialog?.ask({ kind: 'others', count: otherSessionsCount })"
            >
              <LogOut class="size-3.5" aria-hidden="true" />
              <span>{{ t('pages.profile.revokeOtherDevices') }}</span>
            </Button>
          </div>

          <div v-if="sessionsQuery.isPending.value" class="space-y-2">
            <Skeleton v-for="idx in 3" :key="idx" class="h-16 w-full rounded-lg" />
          </div>

          <div
            v-else-if="sessionsQuery.isError.value"
            role="alert"
            class="flex items-center justify-center gap-2 p-4 text-sm"
          >
            {{ t('form.loadFailed') }}
            <Button
              size="sm"
              variant="outline"
              :disabled="sessionsQuery.isFetching.value"
              @click="sessionsQuery.refetch()"
              >{{ t('common.retry') }}</Button
            >
          </div>
          <ul v-else class="divide-y divide-border/60 rounded-lg border border-border/60">
            <li
              v-for="item in sessionsQuery.data.value?.records ?? []"
              :key="item.id"
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div class="min-w-0 space-y-1">
                <div class="flex items-center gap-2">
                  <span class="truncate text-sm font-medium text-foreground">
                    {{ item.ipAddress || '127.0.0.1' }}
                  </span>
                  <Badge v-if="item.current" variant="default" class="text-[11px]">
                    {{ t('pages.profile.currentDevice') }}
                  </Badge>
                  <Badge v-if="item.remember" variant="secondary" class="text-[11px]">
                    {{ t('pages.profile.remembered') }}
                  </Badge>
                </div>
                <p class="truncate text-xs text-muted-foreground">{{ item.userAgent }}</p>
                <p class="font-mono text-[11px] text-muted-foreground">
                  {{ t('pages.profile.lastActive', { time: formatDateTime(item.lastActiveAt) }) }}
                </p>
              </div>
              <Button
                v-if="!item.current"
                variant="outline"
                size="sm"
                :disabled="isMutating"
                @click="revokeDialog?.ask({ kind: 'single', id: item.id })"
              >
                {{ t('pages.profile.revokeDevice') }}
              </Button>
            </li>
          </ul>
        </TabsContent>

        <!-- Tab 4: Personal Security Activity -->
        <TabsContent value="activity" class="space-y-4">
          <div>
            <h3 class="text-sm font-semibold text-foreground">
              {{ t('pages.profile.tabs.activity') }}
            </h3>
            <p class="mt-1 text-xs text-muted-foreground">
              {{ t('pages.profile.activityDescription') }}
            </p>
          </div>

          <div v-if="activityQuery.isPending.value" class="space-y-2">
            <Skeleton v-for="idx in 4" :key="idx" class="h-14 w-full rounded-lg" />
          </div>

          <div
            v-else-if="activityQuery.isError.value"
            role="alert"
            class="flex items-center justify-center gap-2 p-4 text-sm"
          >
            {{ t('form.loadFailed') }}
            <Button
              size="sm"
              variant="outline"
              :disabled="activityQuery.isFetching.value"
              @click="activityQuery.refetch()"
              >{{ t('common.retry') }}</Button
            >
          </div>
          <p
            v-else-if="!(activityQuery.data.value?.records.length ?? 0)"
            class="rounded-lg border border-dashed border-border/60 py-10 text-center text-xs text-muted-foreground"
          >
            {{ t('pages.profile.emptyActivity') }}
          </p>

          <ul v-else class="divide-y divide-border/60 rounded-lg border border-border/60">
            <li
              v-for="record in activityQuery.data.value?.records ?? []"
              :key="record.id"
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-medium text-foreground">
                    {{ getActionLabel(record.action) }}
                  </span>
                  <Badge :variant="record.status === 'success' ? 'secondary' : 'destructive'">
                    {{
                      record.status === 'success'
                        ? t('pages.system.auditLogs.statusSuccess')
                        : t('pages.system.auditLogs.statusFailure')
                    }}
                  </Badge>
                </div>
                <p class="truncate text-xs text-muted-foreground">
                  IP: {{ record.ipAddress || '—' }} · {{ record.targetLabel || record.targetType }}
                </p>
              </div>
              <span class="shrink-0 font-mono text-xs text-muted-foreground">
                {{ formatDateTime(record.createdAt) }}
              </span>
            </li>
          </ul>
        </TabsContent>
      </Tabs>
    </section>
    <RevokeSessionsDialog ref="revokeDialog" />
  </div>
</template>
