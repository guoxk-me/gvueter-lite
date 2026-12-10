<script setup lang="ts">
import { useTabActive } from '@/composables/use-tab-lifecycle';
import type { DialogContentEmits, DialogContentProps } from 'reka-ui';
import type { HTMLAttributes } from 'vue';
import { XIcon } from '@lucide/vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { DialogClose, DialogContent, DialogPortal, useForwardPropsEmits } from 'reka-ui';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
import SheetOverlay from './SheetOverlay.vue';

export type SheetSide = 'top' | 'right' | 'bottom' | 'left';

defineOptions({
  inheritAttrs: false,
});

const { t } = useAppI18n();

// AI modified: hidden cached pages must release portaled content and its focus trap.
const isTabActive = useTabActive();
const props = withDefaults(
  defineProps<
    DialogContentProps & {
      class?: HTMLAttributes['class'];
      overlayClass?: HTMLAttributes['class'];
      side?: SheetSide;
      showCloseButton?: boolean;
    }
  >(),
  {
    side: 'right',
    showCloseButton: true,
  },
);
const emits = defineEmits<DialogContentEmits>();

const delegatedProps = reactiveOmit(props, 'class', 'overlayClass', 'side', 'showCloseButton');
const forwarded = useForwardPropsEmits(delegatedProps, emits);

const sideClasses: Record<SheetSide, string> = {
  right:
    'inset-y-0 right-0 h-full w-full max-w-full border-l sm:max-w-lg data-open:slide-in-from-right data-closed:slide-out-to-right',
  left: 'inset-y-0 left-0 h-full w-full max-w-full border-r sm:max-w-lg data-open:slide-in-from-left data-closed:slide-out-to-left',
  top: 'inset-x-0 top-0 border-b data-open:slide-in-from-top data-closed:slide-out-to-top',
  bottom:
    'inset-x-0 bottom-0 border-t data-open:slide-in-from-bottom data-closed:slide-out-to-bottom',
};
</script>

<template>
  <DialogPortal v-if="isTabActive">
    <SheetOverlay :class="props.overlayClass" />
    <DialogContent
      data-slot="sheet-content"
      :data-side="props.side"
      v-bind="{ ...$attrs, ...forwarded }"
      :class="
        cn(
          'bg-popover text-popover-foreground data-open:animate-in data-closed:animate-out fixed z-50 flex flex-col gap-4 p-5 text-sm shadow-lg outline-none transition ease-in-out data-open:duration-200 data-closed:duration-150',
          sideClasses[props.side],
          props.class,
        )
      "
    >
      <slot />

      <DialogClose v-if="showCloseButton" data-slot="sheet-close" as-child>
        <Button variant="ghost" class="absolute top-3 right-3 size-10 md:size-7" size="icon-sm">
          <XIcon aria-hidden="true" />
          <span class="sr-only">{{ t('common.close') }}</span>
        </Button>
      </DialogClose>
    </DialogContent>
  </DialogPortal>
</template>
