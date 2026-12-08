<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import {
  authQueryKeys,
  changeAuthenticator,
  getAccountFactors,
  issueRecoveryCode,
} from '@/api/auth';
import { useUnsavedGuard } from '@/composables/use-tab-lifecycle';
import { useQueryRuntime } from '@/query/runtime';
import { useAppI18n } from '@/locales';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { PinInput, PinInputGroup, PinInputSlot } from '@/components/ui/pin-input';
import { toast } from 'vue-sonner';

const { t } = useAppI18n();
const runtime = useQueryRuntime();
const context = computed(() => runtime.identity.value?.context ?? '');
const client = useQueryClient();
const factors = useQuery({
  queryKey: computed(() => authQueryKeys.factors(context.value)),
  queryFn: ({ signal }) => getAccountFactors(context.value, signal),
  enabled: computed(() => !!context.value),
});
type Action = 'enable' | 'disable' | 'recovery';
const action = ref<Action>();
const password = ref('');
const otp = ref<string[]>([]);
const secret = ref('');
const recovery = ref('');
const error = ref('');
const isSaving = ref(false);
const leaveBlockReason = computed(() =>
  isSaving.value
    ? t('auth.factors.wait')
    : recovery.value
      ? t('auth.factors.acknowledge')
      : undefined,
);
// AI modified: the server returns a new recovery code only once, including during enrollment.
useUnsavedGuard(
  computed(() => !!leaveBlockReason.value),
  () => leaveBlockReason.value,
);
defineExpose({ leaveBlockReason });
let isDisposed = false;
onScopeDispose(() => {
  isDisposed = true;
});
function selectAction(next?: Action) {
  action.value = next;
  password.value = '';
  otp.value = [];
  error.value = '';
  recovery.value = '';
  // AI modified: generate a fresh 160-bit setup key and keep it only in the active form.
  secret.value =
    next === 'enable'
      ? Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
          'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.charAt(n & 31),
        ).join('')
      : '';
}
const needsOtp = computed(() => action.value === 'enable' || factors.data.value?.enabled);
async function save() {
  if (isSaving.value || !action.value) return;
  const owner = context.value;
  isSaving.value = true;
  error.value = '';
  try {
    const digits = otp.value.join('');
    const change =
      action.value === 'recovery'
        ? await issueRecoveryCode(owner, password.value, digits)
        : await changeAuthenticator(
            owner,
            password.value,
            digits,
            action.value === 'enable'
              ? { action: 'enable', secret: secret.value }
              : { action: 'disable' },
          );
    if (owner !== context.value) return;
    void client.invalidateQueries({ queryKey: authQueryKeys.factors(owner) });
    void client.invalidateQueries({ queryKey: authQueryKeys.sessions(owner) });
    void client.invalidateQueries({ queryKey: authQueryKeys.activity(owner) });
    if (isDisposed) return;
    selectAction();
    recovery.value = change.recoveryCode ?? '';
    if (!recovery.value) toast.success(t('auth.factors.updated'));
  } catch (cause) {
    if (isDisposed || owner !== context.value) return;
    error.value = cause instanceof Error ? cause.message : t('form.loadFailed');
  } finally {
    isSaving.value = false;
  }
}
</script>
<template>
  <section class="grid gap-3" aria-labelledby="factors-heading">
    <h3 id="factors-heading" class="text-sm font-semibold">{{ t('auth.factors.title') }}</h3>
    <div v-if="recovery" class="grid gap-3 rounded-lg border p-3" role="status">
      <p>{{ t('auth.factors.save') }}</p>
      <code class="select-all break-all">{{ recovery }}</code>
      <Button variant="outline" @click="recovery = ''">{{ t('auth.factors.saved') }}</Button>
    </div>
    <Skeleton v-else-if="factors.isPending.value" class="h-16" />
    <div v-else-if="factors.isError.value" role="alert">
      {{ t('form.loadFailed') }}
      <Button
        size="sm"
        variant="outline"
        :disabled="factors.isFetching.value"
        @click="factors.refetch()"
        >{{ t('common.retry') }}</Button
      >
    </div>
    <template v-else-if="factors.data.value">
      <p class="text-sm">
        {{ t(factors.data.value.enabled ? 'auth.factors.enabled' : 'auth.factors.disabled') }} ·
        {{
          t(factors.data.value.hasRecoveryCode ? 'auth.factors.issued' : 'auth.factors.unissued')
        }}
      </p>
      <form v-if="action" class="grid gap-3" @submit.prevent="save">
        <div v-if="secret">
          <p>{{ t('auth.factors.setup') }}</p>
          <code class="select-all break-all">{{ secret }}</code>
        </div>
        <p v-if="action !== 'disable'" class="text-sm text-muted-foreground">
          {{ t('auth.factors.replace') }}
        </p>
        <Field
          ><Label for="factor-password">{{ t('auth.factors.password') }}</Label>
          <Input
            id="factor-password"
            :model-value="password"
            @update:model-value="password = String($event)"
            type="password"
            autocomplete="current-password"
            required
            :disabled="isSaving"
          />
        </Field>
        <Field v-if="needsOtp"
          ><Label for="factor-otp">{{ t('auth.factors.otp') }}</Label>
          <PinInput id="factor-otp" v-model="otp" otp type="number" :disabled="isSaving">
            <PinInputGroup
              ><PinInputSlot
                v-for="n in 6"
                :key="n"
                :index="n - 1"
                :aria-label="t('auth.factors.otp')"
            /></PinInputGroup>
          </PinInput>
        </Field>
        <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
        <div class="flex gap-2">
          <Button
            type="submit"
            :disabled="isSaving || !password || (needsOtp && otp.join('').length !== 6)"
            >{{ isSaving ? t('common.saving') : t('auth.factors.confirm') }}</Button
          >
          <Button type="button" variant="outline" :disabled="isSaving" @click="selectAction()">{{
            t('auth.factors.cancel')
          }}</Button>
        </div>
      </form>
      <template v-else>
        <div class="flex flex-wrap gap-2">
          <Button
            v-if="factors.data.value.enabled || factors.data.value.canEnroll"
            variant="outline"
            @click="selectAction(factors.data.value.enabled ? 'disable' : 'enable')"
            >{{
              t(factors.data.value.enabled ? 'auth.factors.disable' : 'auth.factors.enable')
            }}</Button
          >
          <Button variant="outline" @click="selectAction('recovery')">{{
            t('auth.factors.issue')
          }}</Button>
        </div>
        <p v-if="!factors.data.value.canEnroll" class="text-xs text-muted-foreground">
          {{ t('auth.factors.unavailable') }}
        </p>
      </template>
    </template>
  </section>
</template>
