<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { watch } from 'vue';

import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

import { X } from '@lucide/vue';
import { useRoute } from 'vue-router';
import AppSidebar from './AppSidebar.vue';
import { useOverlayFocus } from './use-overlay-focus';
import type { ExpandedMenuGroups, MenuBadge } from '../router/page-meta';
import { useAppI18n } from '../locales';

defineProps<{
  isMobile: boolean;
  isModalOpen?: boolean;
  badges: Readonly<Record<MenuBadge, number>>;
}>();
const open = defineModel<boolean>('open', { required: true });
// AI modified: share group choices with desktop navigation while the drawer content is unmounted.
const expandedGroups = defineModel<ExpandedMenuGroups>('expandedGroups', {
  required: true,
});
const { t } = useAppI18n();
const route = useRoute();
const restoreFocus = useOverlayFocus(
  open,
  'button[aria-controls="app-sidebar"], button[aria-controls="mobile-navigation"]',
);
// AI modified: reuse the same navigation in a focus-trapped drawer, including closing an already-active link.
watch(
  () => route.fullPath,
  () => {
    open.value = false;
  },
);
function choosePage(event: MouseEvent) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (event.target instanceof Element && event.target.closest('a[href]')) open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      id="mobile-navigation"
      :show-close-button="false"
      overlay-class="shell-overlay"
      class="shell-theme shell-drawer shell-navigation inset-y-0 left-0 flex h-dvh w-72 max-w-[calc(100%-3rem)] translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-72"
      @close-auto-focus.prevent="restoreFocus"
    >
      <DialogTitle class="sr-only">{{ t('nav.mobileNavTitle') }}</DialogTitle>
      <DialogDescription class="sr-only">{{ t('nav.mobileNavDescription') }}</DialogDescription>
      <div v-if="isMobile" class="min-h-0 flex-1" @click="choosePage">
        <AppSidebar
          :badges="badges"
          v-model:expanded-groups="expandedGroups"
          :collapsed="false"
          :is-modal-open="isModalOpen"
        />
      </div>
      <DialogClose as-child>
        <Button
          variant="ghost"
          size="icon"
          :aria-label="t('nav.closeMobileNav')"
          class="absolute top-2 right-2 size-10"
        >
          <X aria-hidden="true" />
        </Button>
      </DialogClose>
    </DialogContent>
  </Dialog>
</template>
