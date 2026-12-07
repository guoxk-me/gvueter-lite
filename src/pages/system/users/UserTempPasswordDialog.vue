<script setup lang="ts">
import { shallowRef } from 'vue';
import { toast } from 'vue-sonner';
import { Check, Copy } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAppI18n } from '@/locales';
import { watch } from 'vue';

const props = defineProps<{
  tempPasswordInfo: { username: string; password: string; mode: 'reset' | 'create' } | null;
}>();
const tempPasswordDialogOpen = defineModel<boolean>('open', { required: true });
const copied = shallowRef(false);
watch(
  () => props.tempPasswordInfo,
  () => {
    copied.value = false;
  },
);
const { t } = useAppI18n();
async function copyTemporaryPassword() {
  if (!props.tempPasswordInfo) return;
  try {
    await navigator.clipboard.writeText(props.tempPasswordInfo.password);
    copied.value = true;
    toast.success(t('pages.system.users.tempPassword.copied'));
  } catch {
    toast.error(t('pages.system.users.tempPassword.copyFailed'));
  }
}
</script>
<template>
  <Dialog v-model:open="tempPasswordDialogOpen">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>
          {{
            tempPasswordInfo?.mode === 'reset'
              ? t('pages.system.users.tempPassword.resetTitle')
              : t('pages.system.users.tempPassword.createTitle')
          }}
        </DialogTitle>
        <DialogDescription>
          {{
            t('pages.system.users.tempPassword.description', {
              username: tempPasswordInfo?.username ?? '',
            })
          }}
        </DialogDescription>
      </DialogHeader>
      <div
        class="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3.5 py-2.5"
      >
        <code class="select-all font-mono text-sm font-semibold tracking-wide text-foreground">{{
          tempPasswordInfo?.password
        }}</code>
        <Button variant="outline" size="sm" @click="copyTemporaryPassword">
          <Check v-if="copied" :size="14" aria-hidden="true" />
          <Copy v-else :size="14" aria-hidden="true" />
          {{
            copied
              ? t('pages.system.users.tempPassword.copiedShort')
              : t('pages.system.users.tempPassword.copy')
          }}
        </Button>
      </div>
      <DialogFooter>
        <Button @click="tempPasswordDialogOpen = false">{{ t('common.done') }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
