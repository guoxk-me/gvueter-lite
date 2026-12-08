<script setup lang="ts">
import { useChangePasswordForm } from '@/features/auth/use-change-password-form';
import AvatarCropDialog from './AvatarCropDialog.vue';
import { useTabModal } from '@/composables/use-tab-lifecycle';
import ProfileActivityTab from './ProfileActivityTab.vue';
import AccountFactorsPanel from './AccountFactorsPanel.vue';
import ProfileDevicesTab from './ProfileDevicesTab.vue';
import { PageContainer } from '@/components/layout';
import { computed, shallowRef, useTemplateRef } from 'vue';
import { z } from 'zod';
import { onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import {
  Activity,
  Building2,
  KeyRound,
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import DiscardDialog from '@/components/modal/DiscardDialog.vue';
import { SchemaForm, type FormHandle, type FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { useQueryRuntime } from '@/query/runtime';
import { uploadStoredFile } from '@/api/files';

interface ProfileFormValues {
  displayName: string;
  email: string;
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
const factorPanel = useTemplateRef('factorPanel');
const discardSection = useTemplateRef('discardSection');
// AI modified: route shortcuts and keyboard tabs share the same protection for in-flight and unsaved edits.
onBeforeRouteUpdate(async (to) => {
  const next = sections.find((section) => section.tab === to.query.tab)?.tab ?? 'basic';
  if (next === activeTab.value) return true;
  if (factorPanel.value?.leaveBlockReason) {
    toast.info(factorPanel.value.leaveBlockReason);
    return false;
  }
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
const isCroppingAvatar = shallowRef(false);
const avatarOwner = shallowRef('');
const chosenAvatar = shallowRef<File>();
useTabModal(isCroppingAvatar);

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

const { passwordFields, passwordRules, loadPassword, submitPassword } = useChangePasswordForm();
const passwordInitialValues = loadPassword();

const effectivePermissionLabels = computed(() => {
  if (!user.value) return [];
  if (user.value.isSuperAdmin || session.ability.value.can('manage', 'all')) {
    return [t('pages.profile.allPermissions')];
  }
  return user.value.permissions.map((grant) => `${grant.action}:${grant.subject}`);
});

const avatarMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function handleAvatarSelected(files: File[]) {
  const file = files[0];
  if (!file || !user.value || isUploadingAvatar.value) return;
  // Drag-and-drop bypasses the file input's accept filter.
  if (!avatarMimeTypes.includes(file.type)) {
    toast.error(t('pages.profile.avatarHint'));
    return;
  }
  avatarOwner.value = authContextKey.value;
  chosenAvatar.value = file;
  isCroppingAvatar.value = true;
}
async function uploadCroppedAvatar(file: File) {
  const uploadContext = avatarOwner.value;
  if (!uploadContext || uploadContext !== authContextKey.value || !user.value)
    throw Error(t('pages.profile.avatarUploadFailed'));
  isUploadingAvatar.value = true;
  try {
    const uploaded = await uploadStoredFile(file, {
      category: 'avatar',
      authContext: uploadContext,
    });
    if (!uploadContext || authContextKey.value !== uploadContext || !user.value) return;
    await session.updateProfile({
      displayName: user.value.displayName,
      email: user.value.email,
      avatarUrl: uploaded.url,
    });
    toast.success(t('pages.profile.avatarUploadSuccess'));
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
</script>

<template>
  <PageContainer layout="content" as="div" class="min-h-0 max-w-[1280px] flex-1 gap-6 lg:flex-row">
    <DiscardDialog ref="discardSection" />
    <AvatarCropDialog
      :open="isCroppingAvatar"
      :file="chosenAvatar"
      :upload="uploadCroppedAvatar"
      @close="isCroppingAvatar = false"
      @closed="!isCroppingAvatar && (chosenAvatar = undefined)"
    />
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
            ><Badge variant="outline">{{
              t('pages.system.scope.' + (user?.dataScope ?? 'all'))
            }}</Badge>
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
        <TabsList :aria-label="t('nav.pages.profile')" class="mb-4 gap-1.5 border-border/60 pb-3">
          <TabsTrigger
            v-for="section in sections"
            :key="section.tab"
            :value="section.tab"
            :disabled="editor?.isSubmitting || !!factorPanel?.leaveBlockReason"
            class="h-8 gap-1.5 font-medium hover:bg-accent"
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
            :submit="submitPassword"
          />
          <Separator />
          <AccountFactorsPanel ref="factorPanel" :key="authContextKey" />
        </TabsContent>

        <!-- Tab 3: Online Devices -->
        <TabsContent value="devices" class="space-y-4">
          <ProfileDevicesTab />
        </TabsContent>

        <!-- Tab 4: Personal Security Activity -->
        <TabsContent value="activity" class="space-y-4">
          <ProfileActivityTab />
        </TabsContent>
      </Tabs>
    </section>
  </PageContainer>
</template>
