<script setup lang="ts">
import { formatDateTime } from '@/utils';
import { Badge } from '@/components/ui/badge';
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
import { type AnnouncementItem } from '@/api/notifications';

// AI modified: The page retains the selected announcement while the dialog closes.
const detailOpen = defineModel<boolean>('open', { required: true });
defineProps<{
  activeDetail: AnnouncementItem;
  categoryLabel: string;
  categoryVariant: 'default' | 'secondary' | 'outline' | 'destructive';
  categoryClass: string;
  scopeLabel: string;
}>();
const { t } = useAppI18n();
</script>

<template>
  <Dialog v-model:open="detailOpen">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <div class="mb-1 flex flex-wrap items-center gap-2">
          <Badge :variant="categoryVariant" :class="categoryClass">
            {{ categoryLabel }}
          </Badge>
          <Badge variant="outline">{{ scopeLabel }}</Badge>
          <span class="text-xs text-muted-foreground">
            {{
              t('pages.system.announcements.detailReadStats', {
                read: activeDetail.readCount,
                total: activeDetail.recipientCount,
              })
            }}
          </span>
        </div>
        <DialogTitle>{{ activeDetail.title }}</DialogTitle>
        <DialogDescription>
          {{ activeDetail.senderName }} · {{ formatDateTime(activeDetail.createdAt) }}
        </DialogDescription>
      </DialogHeader>
      <div
        class="max-h-[60dvh] overflow-y-auto break-words whitespace-pre-wrap rounded-lg bg-muted/40 p-4 text-sm leading-relaxed text-foreground"
      >
        {{ activeDetail.content }}
      </div>
      <DialogFooter>
        <Button @click="detailOpen = false">{{ t('common.close') }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
