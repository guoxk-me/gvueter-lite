<script setup lang="ts">
import { useOverlayFocus } from './use-overlay-focus';
import { X } from '@lucide/vue';
const open = defineModel<boolean>('open', { required: true });
const restoreFocus = useOverlayFocus(open, 'button[aria-label="显示偏好"]');
const collapsed = defineModel<boolean>('collapsed', { required: true });
const showTabs = defineModel<boolean>('showTabs', { required: true });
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
          ><Button variant="ghost" size="icon" aria-label="关闭显示偏好"
            ><X aria-hidden="true" /></Button></DialogClose
      ></DialogHeader>
      <DialogDescription class="sr-only">调整侧栏和多标签栏的显示方式。</DialogDescription>
      <div class="overflow-y-auto px-5 py-3">
        <div class="flex items-center justify-between py-4">
          <Label for="sidebar-collapsed" class="text-[13px] font-normal text-muted-foreground"
            >折叠侧边菜单</Label
          ><Switch id="sidebar-collapsed" v-model="collapsed" />
        </div>
        <div class="flex items-center justify-between py-4">
          <Label for="show-page-tabs" class="text-[13px] font-normal text-muted-foreground"
            >显示多标签栏</Label
          ><Switch id="show-page-tabs" v-model="showTabs" />
        </div>
        <p class="mt-4 text-xs leading-relaxed text-stone-500">
          设置在当前窗口即时生效，刷新后恢复默认。
        </p>
      </div>
    </DialogContent></Dialog
  >
</template>
