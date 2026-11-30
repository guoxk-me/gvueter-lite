<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue';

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
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
  InputGroupButton,
} from '@/components/ui/input-group';

import { useOverlayFocus } from './use-overlay-focus';
import { X, Search } from '@lucide/vue';
import { useRouter } from 'vue-router';
import { menuGroups, pageRoutes } from '../router/routes';
import { useAppI18n } from '../locales';
import { useSession } from '../auth/session';
import ShellIcon from './ShellIcon.vue';
const open = defineModel<boolean>('open', { required: true });
const restoreFocus = useOverlayFocus(open, 'button[data-shell-trigger="menu-search"]');
const { t } = useAppI18n();
const session = useSession();
function focusQuery() {
  document.getElementById('menu-query')?.focus();
}
const query = shallowRef('');
// AI modified: clearing a search returns typing focus after either reset button disappears.
function clearQuery() {
  query.value = '';
  focusQuery();
}
const activeIndex = shallowRef(0);
const results = useTemplateRef<HTMLElement>('results');
const router = useRouter();
// AI modified: group labels visible in search results also lead to their child pages in the current locale.
const matches = computed(() => {
  const keyword = query.value.trim().toLowerCase();
  return pageRoutes
    .filter((page) => session.can(page.meta.permission))
    .map((page) => {
      const group = menuGroups.find((item) => item.id === page.meta.group);
      return {
        page,
        title: t(page.meta.titleKey),
        groupTitle: group ? t(group.titleKey) : t('nav.workspace'),
      };
    })
    .filter(
      ({ title, groupTitle }) =>
        title.toLowerCase().includes(keyword) || groupTitle.toLowerCase().includes(keyword),
    );
});
const activePage = computed(() => matches.value[activeIndex.value]?.page);
watch(open, (isOpen) => {
  if (isOpen) {
    query.value = '';
    activeIndex.value = 0;
  }
});
watch(matches, () => {
  activeIndex.value = 0;
});
watch(activePage, async () => {
  await nextTick();
  results.value
    ?.querySelector<HTMLElement>('[aria-selected="true"]')
    ?.scrollIntoView({ block: 'nearest' });
});
// AI modified: keep focus in the combobox while arrows select a visible result; IME Enter must only confirm composition.
function chooseResult(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!matches.value.length) return;
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    activeIndex.value =
      (activeIndex.value + direction + matches.value.length) % matches.value.length;
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (activePage.value) void navigate(activePage.value.name);
  }
}
async function navigate(name: string) {
  await router.push({ name });
  open.value = false;
}
// AI modified: menu search uses only the registered route titles in the active locale, with dialog focus restoration.
</script>
<template>
  <Dialog v-model:open="open"
    ><DialogContent
      @open-auto-focus.prevent="focusQuery"
      @close-auto-focus.prevent="restoreFocus"
      :show-close-button="false"
      overlay-class="shell-overlay"
      class="shell-theme shell-popover shell-search-dialog top-[min(12vh,96px)] flex max-h-[84dvh] translate-y-0 flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[520px]"
    >
      <DialogHeader
        class="shell-search-header shrink-0 flex-row items-center justify-between px-5 py-3"
        ><DialogTitle class="text-base font-semibold">{{ t('nav.search.title') }}</DialogTitle
        ><DialogClose as-child
          ><Button
            variant="ghost"
            size="icon"
            class="size-10 md:size-8"
            :aria-label="t('nav.search.closeLabel')"
            ><X aria-hidden="true" /></Button></DialogClose
      ></DialogHeader>
      <DialogDescription class="sr-only">{{ t('nav.search.description') }}</DialogDescription>
      <div class="flex min-h-0 flex-col px-5 pb-3">
        <Label for="menu-query" class="sr-only">{{ t('nav.search.inputLabel') }}</Label>
        <!-- AI modified: addons share the input height and keep the clear action reachable without absolute offsets. -->
        <InputGroup class="h-[42px] shrink-0">
          <InputGroupInput
            id="menu-query"
            role="combobox"
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-controls="menu-results"
            :aria-expanded="open"
            :aria-activedescendant="activePage ? `menu-result-${activePage.name}` : undefined"
            aria-describedby="menu-search-help"
            :model-value="query"
            @update:model-value="query = String($event)"
            autofocus
            :placeholder="t('nav.search.inputPlaceholder')"
            class="h-full"
            @keydown="chooseResult"
          />
          <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
          <InputGroupAddon align="inline-end" class="py-0">
            <InputGroupButton
              v-if="query.length"
              size="icon-sm"
              :aria-label="t('nav.search.clearKeywordLabel')"
              class="size-10 md:size-8"
              @click="clearQuery"
              ><X aria-hidden="true"
            /></InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <!-- AI modified: results and empty-state recovery share the same bounded scroll area. -->
        <div class="shell-search-results mt-3 min-h-0 overflow-y-auto [scrollbar-width:thin]">
          <div
            id="menu-results"
            ref="results"
            role="listbox"
            class="flex flex-col gap-1"
            :aria-label="t('nav.search.resultsLabel')"
          >
            <Button
              variant="ghost"
              v-for="(item, index) in matches"
              :key="item.page.name"
              :id="`menu-result-${item.page.name}`"
              type="button"
              role="option"
              :aria-selected="index === activeIndex"
              :tabindex="-1"
              class="flex h-auto justify-start shrink-0 items-center gap-3 rounded-lg p-[11px] text-left text-[13px]"
              :class="
                index === activeIndex ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
              "
              @pointermove="activeIndex = index"
              @mousedown.prevent
              @click="navigate(item.page.name)"
            >
              <ShellIcon :name="item.page.meta.icon" class="size-4" /><span>{{ item.title }}</span
              ><small class="ml-auto text-xs text-muted-foreground">{{ item.groupTitle }}</small>
            </Button>
          </div>
          <div
            v-if="!matches.length"
            class="shell-search-empty py-5 text-center text-sm text-muted-foreground"
          >
            <p role="status">{{ t('nav.search.empty') }}</p>
            <Button variant="ghost" class="mt-2 h-10 text-[13px] md:h-8" @click="clearQuery">{{
              t('nav.search.clearKeyword')
            }}</Button>
          </div>
        </div>
      </div>
      <p
        id="menu-search-help"
        class="shell-search-help shrink-0 border-t border-border/70 px-5 py-3 text-xs text-muted-foreground"
      >
        <!-- AI modified: hints describe available actions and fit the current viewport. -->
        <template v-if="matches.length">
          <span class="md:hidden">{{ t('nav.search.helpMobile') }}</span>
          <span class="hidden md:inline">{{ t('nav.search.helpDesktop') }}</span>
        </template>
        <span v-else>{{ t('nav.search.helpEmpty') }}</span>
      </p>
    </DialogContent></Dialog
  >
</template>

<style scoped>
/* AI modified: use available height on short screens without reducing input or touch-control sizes. */
@media (max-height: 320px) {
  /* The dialog root is teleported by the shared wrapper, outside this component's scoped root. */
  :global(.shell-search-dialog) {
    top: 8px;
    max-height: calc(100dvh - 16px);
  }
  .shell-search-header,
  .shell-search-empty {
    padding-block: 4px;
  }
  .shell-search-results {
    margin-top: 8px;
  }
  .shell-search-help {
    padding-block: 6px;
  }
}
</style>
