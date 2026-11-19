<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

import { useOverlayFocus } from './use-overlay-focus';
import { X } from '@lucide/vue';
const open = defineModel<boolean>('open', { required: true });
const restoreFocus = useOverlayFocus(open, 'button[aria-label="显示偏好"]');
const collapsed = defineModel<boolean>('collapsed', { required: true });
const showTabs = defineModel<boolean>('showTabs', { required: true });
defineProps<{ isMobile: boolean; canRememberPreferences: boolean }>();
const emit = defineEmits<{ reset: [] }>();
// AI modified: show only actionable preferences; a single fixed layout does not need a selection card.
</script>
<template>
  <Dialog v-model:open="open"
    ><DialogContent
      @close-auto-focus.prevent="restoreFocus"
      :show-close-button="false"
      overlay-class="shell-overlay"
      class="shell-theme shell-drawer inset-y-0 right-0 left-auto flex h-dvh max-h-dvh w-[340px] max-w-full translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-[340px]"
    >
      <DialogHeader
        class="shrink-0 flex-row items-center justify-between border-b border-border/70 px-5 py-3"
        ><DialogTitle class="text-base font-semibold">显示偏好</DialogTitle
        ><DialogClose as-child
          ><Button variant="ghost" size="icon" class="size-10 md:size-8" aria-label="关闭显示偏好"
            ><X aria-hidden="true" /></Button></DialogClose
      ></DialogHeader>
      <DialogDescription class="sr-only">调整侧栏和多标签栏的显示方式。</DialogDescription>
      <div class="overflow-y-auto px-5 py-3">
        <!-- AI modified: full-width labels make the preference rows tappable without duplicate toggle handlers. -->
        <Label
          for="sidebar-collapsed"
          class="min-h-14 justify-between gap-4 py-4 text-[13px] leading-5 font-normal text-muted-foreground"
          :class="isMobile ? 'cursor-default' : 'cursor-pointer'"
        >
          <span
            >折叠侧边菜单<span v-if="isMobile" class="mt-1 block text-xs text-muted-foreground"
              >宽屏下生效</span
            ></span
          >
          <Switch
            id="sidebar-collapsed"
            class="shell-preference-switch"
            v-model="collapsed"
            :disabled="isMobile"
          />
        </Label>
        <Label
          for="show-page-tabs"
          class="min-h-14 cursor-pointer justify-between gap-4 py-4 text-[13px] leading-5 font-normal text-muted-foreground"
        >
          <span>显示多标签栏</span>
          <Switch id="show-page-tabs" class="shell-preference-switch" v-model="showTabs" />
        </Label>
        <p class="mt-4 text-xs leading-relaxed text-muted-foreground">
          {{
            canRememberPreferences
              ? '偏好保存在此浏览器，刷新后仍会保留。'
              : '当前浏览器无法保存偏好，本次调整仍会生效。'
          }}
        </p>
        <!-- AI modified: reset the same saved preferences while keeping focus in the drawer. -->
        <Button
          variant="outline"
          class="mt-4 h-10 w-full text-[13px] active:bg-accent md:h-9"
          @click="emit('reset')"
          >恢复默认</Button
        >
      </div>
    </DialogContent></Dialog
  >
</template>
