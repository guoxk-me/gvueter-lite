<script setup lang="ts">
import { onErrorCaptured, ref, shallowRef, watch } from 'vue';
import { TriangleAlert } from '@lucide/vue';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { copyText } from '@/composables/clipboard';
import { reportClientError, type ClientErrorReport } from '@/composables/use-error-reporter';
import { useAppI18n } from '@/locales';
const props = defineProps<{ resetKey?: string; pageTitle?: string; compact?: boolean }>();
const { t } = useAppI18n();
const failure = shallowRef<ClientErrorReport>();
const attempt = ref(0);
const details = ref(import.meta.env.DEV);
const copied = ref(false);
function retry() {
  attempt.value++;
  failure.value = undefined;
  copied.value = false;
}
watch(
  () => props.resetKey,
  () => {
    if (failure.value) retry();
  },
);
// AI modified: stop only this subtree, leaving sibling tabs and the shell mounted.
onErrorCaptured((error, child, source) => {
  failure.value = reportClientError(error, source, child?.$options.name);
  return false;
});
async function copy() {
  if (await copyText(JSON.stringify(failure.value, null, 2))) {
    copied.value = true;
  } else {
    details.value = true;
  }
}
function goHome() {
  window.location.assign(import.meta.env.BASE_URL);
}
</script>
<template>
  <Alert
    v-if="failure"
    variant="destructive"
    :class="compact ? 'p-3' : 'mx-auto my-6 max-w-2xl p-5'"
  >
    <TriangleAlert aria-hidden="true" /><AlertTitle>{{
      pageTitle || t('clientError.title')
    }}</AlertTitle>
    <AlertDescription class="space-y-3">
      <p>{{ t('clientError.hint') }}</p>
      <Badge variant="outline">{{ failure.errorId }}</Badge>
      <div class="flex flex-wrap gap-2">
        <Button type="button" @click="retry">{{ t('clientError.retry') }}</Button>
        <Button type="button" variant="outline" @click="goHome">{{ t('clientError.home') }}</Button>
        <Button type="button" variant="ghost" @click="copy">{{
          t(copied ? 'clientError.copied' : 'clientError.copy')
        }}</Button>
      </div>
      <Collapsible v-model:open="details"
        ><CollapsibleTrigger as-child
          ><Button type="button" variant="link">{{
            t('clientError.details')
          }}</Button></CollapsibleTrigger
        >
        <CollapsibleContent>
          <pre class="max-h-56 overflow-auto whitespace-pre-wrap break-all">{{
            failure.stack || failure.message
          }}</pre>
        </CollapsibleContent></Collapsible
      >
    </AlertDescription>
  </Alert>
  <slot v-else :key="attempt" />
</template>
