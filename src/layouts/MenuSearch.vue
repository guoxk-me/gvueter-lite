<script setup lang="ts">
import { useOverlayFocus } from './use-overlay-focus';
import { X, Search } from '@lucide/vue';
import { useRouter } from 'vue-router';
import { menuGroups, pageRoutes } from '../router/routes';
import ShellIcon from './ShellIcon.vue';
const open = defineModel<boolean>('open', { required: true });
const restoreFocus = useOverlayFocus(open, 'button[aria-label="搜索菜单"]');
function focusQuery() {
  document.getElementById('menu-query')?.focus();
}
const query = shallowRef('');
const activeIndex = shallowRef(0);
const results = useTemplateRef<HTMLElement>('results');
const router = useRouter();
const matches = computed(() =>
  pageRoutes.filter((page) => page.meta.title.includes(query.value.trim())),
);
const activePage = computed(() => matches.value[activeIndex.value]);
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
// AI modified: menu search uses only the registered placeholder route titles, with dialog focus restoration.
</script>
<template>
  <Dialog v-model:open="open"
    ><DialogContent
      @open-auto-focus.prevent="focusQuery"
      @close-auto-focus.prevent="restoreFocus"
      :show-close-button="false"
      overlay-class="shell-overlay"
      class="shell-theme shell-popover top-[min(12vh,96px)] flex max-h-[84dvh] translate-y-0 flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[520px]"
    >
      <DialogHeader class="shrink-0 flex-row items-center justify-between px-5 py-3"
        ><DialogTitle class="text-base font-semibold">搜索菜单</DialogTitle
        ><DialogClose as-child
          ><Button variant="ghost" size="icon" aria-label="关闭搜索"
            ><X aria-hidden="true" /></Button></DialogClose
      ></DialogHeader>
      <DialogDescription class="sr-only">输入菜单名称，选择要打开的页面。</DialogDescription>
      <div class="flex min-h-0 flex-col px-5 pb-3">
        <label for="menu-query" class="sr-only">菜单名称</label>
        <div class="relative shrink-0">
          <Search
            :size="16"
            aria-hidden="true"
            class="absolute top-3.5 left-3 text-stone-500"
          /><Input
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
            placeholder="输入菜单名称"
            class="h-[42px] rounded-lg pl-9 text-[13px]"
            @keydown="chooseResult"
          />
        </div>
        <div
          id="menu-results"
          ref="results"
          role="listbox"
          class="mt-3 flex min-h-0 flex-col gap-1 overflow-y-auto [scrollbar-width:thin]"
          aria-label="搜索结果"
        >
          <button
            v-for="(page, index) in matches"
            :key="page.name"
            :id="`menu-result-${page.name}`"
            type="button"
            role="option"
            :aria-selected="index === activeIndex"
            :tabindex="-1"
            class="flex shrink-0 items-center gap-3 rounded-lg p-[11px] text-left text-[13px]"
            :class="
              index === activeIndex ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
            "
            @pointermove="activeIndex = index"
            @mousedown.prevent
            @click="navigate(page.name)"
          >
            <ShellIcon :name="page.meta.icon" class="size-4" /><span>{{ page.meta.title }}</span
            ><small class="ml-auto text-[11px] text-stone-500">{{
              menuGroups.find((group) => group.id === page.meta.group)?.title ?? '工作空间'
            }}</small>
          </button>
        </div>
        <p
          v-if="!matches.length"
          role="status"
          class="py-5 text-center text-sm text-muted-foreground"
        >
          没有匹配的菜单
        </p>
      </div>
      <p
        id="menu-search-help"
        class="shrink-0 border-t border-border/70 px-5 py-3 text-[11px] text-stone-500"
      >
        ↑ ↓ 选择 · Enter 打开 · Esc 关闭
      </p>
    </DialogContent></Dialog
  >
</template>
