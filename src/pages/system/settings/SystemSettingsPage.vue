<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { toast } from 'vue-sonner';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { FileUploadTrigger } from '@/components/ui/file-upload';
import { Input } from '@/components/ui/input';
import { NumberField, NumberFieldInput } from '@/components/ui/number-field';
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
  getSystemSettings,
  settingsSchema,
  updateSystemSettings,
  type SystemSettings,
} from '@/api/settings';
import { useQueryRuntime } from '@/query/runtime';
import { applySiteBrand } from '@/config/brand';
const { t } = useAppI18n();
const label = (key: string) => t('pages.system.settings.' + key);
const runtime = useQueryRuntime();
const active = useTabActive();
const queryKey = computed(() => [runtime.identity.value?.context, 'settings']);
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
const siteFields = ['siteName', 'siteEdition', 'siteDescription', 'logoUrl', 'footerText'] as const;
const securityBounds = {
  sessionIdleTimeoutMinutes: [5, 1440],
  rememberMeDays: [1, 90],
  passwordMinLength: [8, 64],
  maxLoginFailures: [1, 50],
} as const;
async function save() {
  if (saving.value || !dirty.value) return;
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
    const response = await updateSystemSettings(checked.data);
    if (context !== runtime.identity.value?.context) return;
    accept(response.settings);
    runtime.client.setQueryData(queryKey.value, response);
    runtime.client.setQueryData([context, 'public-settings'], {
      ...response.settings.site,
      upload: response.settings.upload,
    });
    applySiteBrand(response.settings.site);
    toast.success(label('saved'));
  } catch (error) {
    toast.error(error instanceof Error ? error.message : label('invalid'));
  } finally {
    saving.value = false;
  }
}
function reset() {
  if (query.data.value) draft.value = JSON.parse(JSON.stringify(query.data.value.defaults));
  errors.value = [];
}
const readingLogo = ref(false);
async function chooseLogo(files: File[]) {
  const file = files[0];
  if (!file || !draft.value) return;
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
    draft.value.site.logoUrl = source;
  } catch {
    toast.error(label('logoHint'));
  } finally {
    readingLogo.value = false;
  }
}
function toggleMime(mime: string, enabled: boolean | string) {
  if (!draft.value) return;
  const types = new Set(draft.value.upload.allowedMimeTypes);
  if (enabled === true) types.add(mime);
  else types.delete(mime);
  draft.value.upload.allowedMimeTypes = [...types];
}
</script>
<template>
  <section class="w-full rounded-xl border bg-card p-4 text-card-foreground md:p-6">
    <Button v-if="query.isError.value && !draft" variant="outline" @click="query.refetch()">{{
      label('retry')
    }}</Button>
    <Tabs v-if="draft" v-model="tab">
      <TabsList class="flex flex-wrap gap-1 border-b pb-2"
        ><TabsTrigger
          v-for="name in ['site', 'security', 'upload']"
          :key="name"
          :value="name"
          class="rounded-md px-3 py-2 text-sm data-[state=active]:bg-secondary data-[state=active]:font-semibold"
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
              @update:model-value="draft.site[key] = String($event)"
              :aria-invalid="errors.includes(key)"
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
              @click="draft.site.logoUrl = ''"
              >{{ label('clearLogo') }}</Button
            >
          </div>
        </TabsContent>
        <TabsContent value="security" class="space-y-4">
          <div v-for="(bounds, key) in securityBounds" :key="key">
            <FieldLabel :for="key">{{ label(key) }}</FieldLabel
            ><NumberField
              :model-value="draft.security[key]"
              @update:model-value="draft.security[key] = $event ?? NaN"
              :min="bounds[0]"
              :max="bounds[1]"
              ><NumberFieldInput :id="key"
            /></NumberField>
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
            @update:model-value="draft.upload.maxFileSizeMb = $event ?? NaN"
            :min="1"
            :max="query.data.value?.defaults.upload.maxFileSizeMb"
            ><NumberFieldInput id="maxFileSizeMb"
          /></NumberField>
          <FieldSet
            ><FieldLegend>{{ label('allowedMimeTypes') }}</FieldLegend
            ><FieldLabel
              v-for="mime in query.data.value?.defaults.upload.allowedMimeTypes"
              :key="mime"
              class="break-all"
              ><Checkbox
                :model-value="draft.upload.allowedMimeTypes.includes(mime)"
                @update:model-value="toggleMime(mime, $event)"
              />{{ mime }}</FieldLabel
            ></FieldSet
          >
        </TabsContent>
      </fieldset>
      <div class="flex gap-2 border-t pt-4">
        <Button :disabled="saving || readingLogo || !dirty" @click="save">{{
          label('save')
        }}</Button
        ><Button variant="outline" :disabled="saving" @click="resetting = true">{{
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
  </section>
</template>
