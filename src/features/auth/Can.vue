<script setup lang="ts">
import { computed } from 'vue';
import { useSession } from '@/auth/session';
import type { RoutePermission } from '@/auth/permissions';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useAppI18n } from '@/locales';
const props = defineProps<{
  permission: RoutePermission;
  mode?: 'hide' | 'disable';
  hint?: string;
}>();
const { t } = useAppI18n();
const session = useSession();
const allowed = computed(() => session.can(props.permission));
// AI modified: denied controls have a keyboard-accessible reason and no interactive descendants.
</script>
<template>
  <slot v-if="allowed" :disabled="false" />
  <TooltipProvider v-else-if="mode === 'disable'"
    ><Tooltip
      ><TooltipTrigger as-child>
        <span
          class="inline-flex"
          tabindex="0"
          :aria-label="hint ?? t('common.permissionDenied')"
          aria-disabled="true"
          ><span inert><slot :disabled="true" /></span
        ></span> </TooltipTrigger
      ><TooltipContent>{{ hint ?? t('common.permissionDenied') }}</TooltipContent></Tooltip
    ></TooltipProvider
  >
</template>
