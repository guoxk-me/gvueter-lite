<script setup lang="ts">
import { PageContainer } from '@/components/layout';

import { computed, ref, watch } from 'vue';
import { LoaderCircle } from '@lucide/vue';
import { Skeleton } from '@/components/ui/skeleton';
import { useQuery } from '@tanstack/vue-query';
import { toast } from 'vue-sonner';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { FileUploadTrigger } from '@/components/ui/file-upload';
import { Input } from '@/components/ui/input';
import { NumberField, NumberFieldInput } from '@/components/ui/number-field';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import {
  FieldSet,
  FieldLegend,
  FieldTitle,
  FieldDescription,
  FieldLabel,
} from '@/components/ui/field';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { useAppI18n } from '@/locales';
import { usePageRefresh, useTabActive, useUnsavedGuard } from '@/composables/use-tab-lifecycle';
import {
  settingsQueryKeys,
  getSystemSettings,
  settingsSchema,
  editSystemSettings,
  type SystemSettings,
} from '@/api/settings';
import { useQueryRuntime } from '@/query/runtime';
import { siteSettingsEventKey } from '@/config/brand';
const { t } = useAppI18n();
const label = (key: string) => t('pages.system.settings.' + key);
const runtime = useQueryRuntime();
const active = useTabActive();
const queryKey = computed(() => settingsQueryKeys.settings(runtime.identity.value?.context));
const query = useQuery({
  queryKey,
  queryFn: ({ signal }) => getSystemSettings(signal),
  enabled: computed(() => active.value && !!runtime.identity.value),
});
const draft = ref<SystemSettings>();
const saved = ref('');
const dirty = computed(() => !!draft.value && JSON.stringify(draft.value) !== saved.value);
useUnsavedGuard(dirty);
function accept(settings: SystemSettings) {
  saved.value = JSON.stringify(settings);
  draft.value = JSON.parse(saved.value);
}
watch(
  query.data,
  (response) => {
    if (response && !dirty.value) accept(response.settings);
  },
  { immediate: true },
);
usePageRefresh(() => query.refetch());
const saving = ref(false);
const resetting = ref(false);
const tab = ref('site');
const errors = ref<string[]>([]);
function clearFieldError(key: string) {
  if (errors.value.includes(key)) errors.value = errors.value.filter((field) => field !== key);
}
const siteFields = ['siteName', 'siteEdition', 'siteDescription', 'logoUrl', 'footerText'] as const;
const securityBounds = {
  sessionIdleTimeoutMinutes: [5, 1440],
  rememberMeDays: [1, 90],
  passwordMinLength: [8, 64],
  maxLoginFailures: [1, 50],
} as const;
async function save() {
  if (saving.value || readingLogo.value || !dirty.value) return;
  const checked = settingsSchema.safeParse(draft.value);
  errors.value = checked.success
    ? []
    : checked.error.issues.map((issue) => String(issue.path.at(-1)));
  if (!checked.success) {
    tab.value = String(checked.error.issues[0]?.path[0]);
    toast.error(label('invalid'));
    return;
  }
  const context = runtime.identity.value?.context;
  saving.value = true;
  try {
    // AI modified: preserve concurrent edits to fields this editor never changed.
    const original: SystemSettings = JSON.parse(saved.value);
    const changes = Object.fromEntries(
      (['site', 'security', 'upload'] as const).flatMap((group) => {
        const before: Readonly<Record<string, unknown>> = original[group];
        const fields = Object.entries(checked.data[group]).filter(
          ([key, field]) => JSON.stringify(field) !== JSON.stringify(before[key]),
        );
        return fields.length ? [[group, Object.fromEntries(fields)]] : [];
      }),
    );
    if (!Object.keys(changes).length) {
      accept(original);
      return;
    }
    const response = await editSystemSettings(changes);
    // AI modified: a read started before this save must not overwrite the new site policy.
    const publicKey = settingsQueryKeys.publicSite(context);
    await runtime.client.cancelQueries({ queryKey: publicKey, exact: true });
    if (context !== runtime.identity.value?.context) return;
    accept(response.settings);
    runtime.client.setQueryData(queryKey.value, response);
    runtime.client.setQueryData(publicKey, {
      ...response.settings.site,
      upload: response.settings.upload,
    });
    try {
      localStorage.setItem(siteSettingsEventKey, crypto.randomUUID());
    } catch {
      /* Other windows also refresh the policy when they return to the foreground. */
    }
    toast.success(label('saved'));
  } catch (error) {
    toast.error(error instanceof Error ? error.message : label('invalid'));
  } finally {
    saving.value = false;
  }
}
// AI modified: stale file reads must never overwrite the latest logo selection or reset.
let logoReadVersion = 0;
function reset() {
  logoReadVersion++;
  readingLogo.value = false;
  if (query.data.value) draft.value = JSON.parse(JSON.stringify(query.data.value.defaults));
  errors.value = [];
}
const readingLogo = ref(false);
async function chooseLogo(files: File[]) {
  const file = files[0];
  if (!file || !draft.value) return;
  const version = ++logoReadVersion;
  readingLogo.value = true;
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 32768)
      throw new Error(label('logoHint'));
    const image = await createImageBitmap(file);
    image.close();
    const reader = new FileReader();
    const source = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    if (version === logoReadVersion) {
      draft.value.site.logoUrl = source;
      clearFieldError('logoUrl');
    }
  } catch {
    if (version === logoReadVersion) toast.error(label('logoHint'));
  } finally {
    if (version === logoReadVersion) readingLogo.value = false;
  }
}
function toggleMime(mime: string, enabled: boolean | string) {
  if (!draft.value) return;
  const types = new Set(draft.value.upload.allowedMimeTypes);
  if (enabled === true) types.add(mime);
  else types.delete(mime);
  draft.value.upload.allowedMimeTypes = [...types];
  clearFieldError('allowedMimeTypes');
}
</script>
<template>
  <PageContainer
    layout="content"
    class="block max-w-none rounded-xl border bg-card p-4 text-card-foreground md:p-6"
  >
    <Skeleton
      v-if="query.isPending.value && !query.isFetched.value && !draft"
      class="h-56 w-full"
    />
    <div
      v-else-if="query.isError.value || (query.isPending.value && query.isFetched.value)"
      role="alert"
      class="flex items-center gap-3"
    >
      {{ t('form.loadFailed') }}
      <Button variant="outline" :disabled="query.isFetching.value" @click="query.refetch()">{{
        label('retry')
      }}</Button>
    </div>
    <Tabs v-if="draft" v-model="tab">
      <TabsList class="gap-1 pb-2"
        ><TabsTrigger
          v-for="name in ['site', 'security', 'upload']"
          :key="name"
          :value="name"
          class="py-2 data-[state=active]:font-semibold"
          >{{ label(name) }}</TabsTrigger
        ></TabsList
      >
      <fieldset :disabled="saving || readingLogo" class="my-5 max-w-xl">
        <TabsContent value="site" class="space-y-4">
          <div v-for="key in siteFields" :key="key" class="space-y-1">
            <FieldLabel :for="key">{{ label(key) }}</FieldLabel
            ><Input
              :id="key"
              :model-value="
                key === 'logoUrl' && draft.site.logoUrl.startsWith('data:') ? '' : draft.site[key]
              "
              @update:model-value="
                draft.site[key] = String($event);
                clearFieldError(key);
              "
              :aria-invalid="errors.includes(key)"
            />
          </div>
          <div v-if="draft.site.watermarkEnabled !== undefined" class="flex items-center gap-3">
            <Switch id="watermarkEnabled" v-model="draft.site.watermarkEnabled" />
            <FieldLabel for="watermarkEnabled">{{ t('shell.screenLock.watermark') }}</FieldLabel>
          </div>
          <div v-if="draft.site.watermarkEnabled" class="space-y-1">
            <FieldLabel for="watermarkText">{{ t('shell.screenLock.watermarkText') }}</FieldLabel>
            <Input
              id="watermarkText"
              :model-value="draft.site.watermarkText"
              @update:model-value="draft.site.watermarkText = String($event)"
              :maxlength="64"
            />
          </div>
          <FileUploadTrigger
            :disabled="saving || readingLogo"
            accept="image/png,image/jpeg,image/webp"
            :multiple="false"
            :label="label('chooseLogo')"
            :hint="label('logoHint')"
            @files-selected="chooseLogo"
          />
          <div v-if="draft.site.logoUrl" class="flex items-center gap-3">
            <img :src="draft.site.logoUrl" alt="" class="size-10 object-contain" /><Button
              variant="ghost"
              size="sm"
              @click="
                draft.site.logoUrl = '';
                clearFieldError('logoUrl');
              "
              >{{ label('clearLogo') }}</Button
            >
          </div>
        </TabsContent>
        <TabsContent value="security" class="space-y-4">
          <div v-for="(bounds, key) in securityBounds" :key="key">
            <FieldLabel :for="key">{{ label(key) }}</FieldLabel
            ><NumberField
              :model-value="draft.security[key]"
              @update:model-value="
                draft.security[key] = $event ?? NaN;
                clearFieldError(key);
              "
              :min="bounds[0]"
              :max="bounds[1]"
              ><NumberFieldInput
                :id="key"
                :aria-invalid="errors.includes(key)"
                :aria-describedby="errors.includes(key) ? key + '-error' : undefined"
            /></NumberField>
            <p
              v-if="errors.includes(key)"
              :id="key + '-error'"
              role="alert"
              class="text-xs text-destructive"
            >
              {{ t('common.managementFeedback.numberBounds', { min: bounds[0], max: bounds[1] }) }}
            </p>
          </div>
          <FieldSet class="border-t pt-4"
            ><FieldLegend>{{ label('security') }}</FieldLegend
            ><FieldTitle>{{ label('temporaryPassword') }}</FieldTitle
            ><FieldDescription>{{ label('temporaryPasswordRule') }}</FieldDescription></FieldSet
          >
        </TabsContent>
        <TabsContent value="upload" class="space-y-4"
          ><FieldLabel for="maxFileSizeMb">{{ label('maxFileSizeMb') }}</FieldLabel
          ><NumberField
            :model-value="draft.upload.maxFileSizeMb"
            @update:model-value="
              draft.upload.maxFileSizeMb = $event ?? NaN;
              clearFieldError('maxFileSizeMb');
            "
            :min="1"
            :max="query.data.value?.defaults.upload.maxFileSizeMb"
            ><NumberFieldInput
              id="maxFileSizeMb"
              :aria-invalid="errors.includes('maxFileSizeMb')"
              :aria-describedby="errors.includes('maxFileSizeMb') ? 'size-error' : undefined"
          /></NumberField>
          <p
            v-if="errors.includes('maxFileSizeMb')"
            id="size-error"
            role="alert"
            class="text-xs text-destructive"
          >
            {{
              t('common.managementFeedback.numberBounds', {
                min: 1,
                max: query.data.value?.defaults.upload.maxFileSizeMb,
              })
            }}
          </p>
          <FieldSet
            :aria-invalid="errors.includes('allowedMimeTypes')"
            :aria-describedby="errors.includes('allowedMimeTypes') ? 'mime-error' : undefined"
            ><FieldLegend>{{ label('allowedMimeTypes') }}</FieldLegend
            ><FieldLabel
              v-for="mime in query.data.value?.defaults.upload.allowedMimeTypes"
              :key="mime"
              class="break-all"
              ><Checkbox
                :model-value="draft.upload.allowedMimeTypes.includes(mime)"
                @update:model-value="toggleMime(mime, $event)"
              />{{ mime }}</FieldLabel
            >
            <p
              v-if="errors.includes('allowedMimeTypes')"
              id="mime-error"
              role="alert"
              class="text-xs text-destructive"
            >
              {{ t('common.managementFeedback.chooseMime') }}
            </p></FieldSet
          >
        </TabsContent>
      </fieldset>
      <div class="flex gap-2 border-t pt-4">
        <Button :disabled="saving || readingLogo || !dirty" @click="save"
          ><LoaderCircle v-if="saving" class="size-4 animate-spin" aria-hidden="true" />{{
            saving ? t('common.saving') : label('save')
          }}</Button
        ><Button variant="outline" :disabled="saving || readingLogo" @click="resetting = true">{{
          label('reset')
        }}</Button>
      </div>
    </Tabs>
    <AlertDialog v-model:open="resetting"
      ><AlertDialogContent
        ><AlertDialogTitle>{{ label('reset') }}</AlertDialogTitle
        ><AlertDialogDescription>{{ label('confirmReset') }}</AlertDialogDescription
        ><AlertDialogFooter
          ><AlertDialogCancel>{{ label('cancel') }}</AlertDialogCancel
          ><AlertDialogAction @click="reset">{{
            label('reset')
          }}</AlertDialogAction></AlertDialogFooter
        ></AlertDialogContent
      ></AlertDialog
    >
  </PageContainer>
</template>
