<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, inject, nextTick, shallowRef, useTemplateRef, watch } from 'vue';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
  DialogDescription,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
  InputGroupButton,
} from '@/components/ui/input-group';

import { useDisplayPreferences } from '@/composables/use-display-preferences';
import { requestWorkspaceLogoutKey } from './use-shell-navigation';
import { useOverlayFocus } from './use-overlay-focus';
import { Command, X, Search } from '@lucide/vue';
import { useRouter } from 'vue-router';
import {
  menuAncestors,
  menuDestinations,
  pageRoutes,
  trustedMenuUrl,
  type MenuBadge,
  type MenuGroup,
} from '../router/page-meta';
import { useAppI18n } from '../locales';
import { useSession } from '../auth/session';
import ShellIcon from './ShellIcon.vue';
const props = defineProps<{
  owner: string;
  group?: MenuGroup;
  badges: Readonly<Record<MenuBadge, number>>;
  fullscreen: boolean;
  canFullscreen: boolean;
}>();
const emit = defineEmits<{ lock: []; settings: []; fullscreen: [] }>();
const open = defineModel<boolean>('open', { required: true });
const restoreFocus = useOverlayFocus(open, 'button[data-shell-trigger="menu-search"]');
const { t } = useAppI18n();
const session = useSession();
const requestLogout = inject(requestWorkspaceLogoutKey, session.logout);
const preferences = useDisplayPreferences();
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
const historyKey = 'gvueter.recent-pages.v1:' + props.owner;
function readRecentPages(): string[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(historyKey) ?? '[]');
    return Array.isArray(saved)
      ? [...new Set(saved.filter((name): name is string => typeof name === 'string'))].slice(0, 5)
      : [];
  } catch {
    return [];
  }
}
const recent = shallowRef(readRecentPages());
// AI modified: explicit sign-out discards recent visits for this account in this browser tab.
watch(
  session.status,
  (status) => {
    if (status !== 'signing-out') return;
    recent.value = [];
    try {
      sessionStorage.removeItem(historyKey);
    } catch {
      /* Storage is optional. */
    }
  },
  { flush: 'sync' },
);
watch(
  [() => router.currentRoute.value.name, () => session.account.value],
  ([name]) => {
    if (!session.account.value) return;
    // AI modified: remember only permitted page names, never record parameters or search strings.
    const pages = pageRoutes.filter(
      (page) => !page.path.includes(':') && session.can(page.meta.permission),
    );
    const names = recent.value.filter(
      (recentName) => recentName !== name && pages.some((page) => page.name === recentName),
    );
    if (typeof name === 'string' && pages.some((page) => page.name === name)) names.unshift(name);
    recent.value = names.slice(0, 5);
    try {
      if (props.owner) sessionStorage.setItem(historyKey, JSON.stringify(recent.value));
    } catch {
      /* The current tab still remembers its visits. */
    }
  },
  { immediate: true },
);

const actions = computed(() => [
  {
    name: 'theme',
    title: t('shell.tools.toggleTheme'),
    perform: () =>
      preferences.setColorMode(preferences.resolvedColorMode.value === 'dark' ? 'light' : 'dark'),
  },
  {
    name: 'language',
    title: t('shell.tools.toggleLocale'),
    perform: () =>
      preferences.setLocale(preferences.resolvedLocale.value === 'zh-CN' ? 'en-US' : 'zh-CN'),
  },
  ...(props.canFullscreen
    ? [
        {
          name: 'fullscreen',
          title: t(props.fullscreen ? 'nav.fullscreenExit' : 'nav.fullscreenEnter'),
          perform: () => emit('fullscreen'),
        },
      ]
    : []),
  { name: 'preferences', title: t('preferences.title'), perform: () => emit('settings') },
  { name: 'lock', title: t('shell.tools.lock'), perform: () => emit('lock') },
  { name: 'logout', title: t('nav.logout'), perform: () => void requestLogout() },
]);
type MenuEntry = {
  name: string;
  title: string;
  groupTitle: string;
  badge?: MenuBadge;
  section: string;
  icon?: (typeof pageRoutes)[number]['meta']['icon'];
  perform?: () => void;
};
const matches = computed<MenuEntry[]>(() => {
  const keyword = query.value.trim().toLowerCase();
  const pages = menuDestinations
    .filter(
      (page) => (page.external || !page.path.includes(':')) && session.can(page.meta.permission),
    )
    .flatMap((page) => {
      const title = t(page.meta.titleKey);
      const parents = menuAncestors(page.meta.group);
      if (props.group && (page.meta.hiddenInSidebar || !parents.includes(props.group))) return [];
      const groupTitle = parents.length
        ? parents.map((id) => t('nav.groups.' + id)).join(' / ')
        : t('nav.workspace');
      if (
        ![title, groupTitle, page.path, page.name].some((term) =>
          term.toLowerCase().includes(keyword),
        )
      )
        return [];
      return [
        {
          name: page.name,
          title,
          groupTitle,
          badge: page.meta.badge,
          icon: page.meta.icon,
          section: 'pages',
          ...(page.external
            ? {
                perform: () =>
                  window.open(trustedMenuUrl(page.path), '_blank', 'noopener,noreferrer'),
              }
            : {}),
        },
      ];
    });
  // AI modified: a breadcrumb scopes both keyboard search and click results to this branch.
  if (props.group) return pages;
  const commands = actions.value
    .filter((action) =>
      [action.name, action.title].some((term) => term.toLowerCase().includes(keyword)),
    )
    .map((action) => ({
      ...action,
      name: 'action-' + action.name,
      section: 'commands',
      groupTitle: '',
    }));
  if (keyword) return [...pages, ...commands];
  const recentPages = recent.value.flatMap((name) => {
    const page = pages.find((item) => item.name === name);
    return page ? [{ ...page, section: 'recent' }] : [];
  });
  return [
    ...recentPages,
    ...commands,
    ...pages.filter((page) => !recent.value.includes(page.name)),
  ];
});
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
    if (activePage.value) void choose(activePage.value);
  }
}
let nextOverlay: (() => void) | undefined;
let isChoosing = false;
function finishClose() {
  if (nextOverlay) {
    const enter = nextOverlay;
    nextOverlay = undefined;
    enter();
  } else restoreFocus();
}
function choose(entry: MenuEntry) {
  if (isChoosing) return;
  if (!entry.perform) {
    isChoosing = true;
    // AI modified: release the search dialog focus trap before navigating so DiscardDialog never stacks over it.
    nextOverlay = () => {
      restoreFocus();
      void router.push({ name: entry.name }).finally(() => {
        isChoosing = false;
      });
    };
  } else if (['action-preferences', 'action-logout', 'action-lock'].includes(entry.name)) {
    // AI modified: hand focus to the next overlay only after the search dialog has released its trap.
    nextOverlay = entry.perform;
  } else entry.perform();
  open.value = false;
}
// AI modified: menu search uses only the registered route titles in the active locale, with dialog focus restoration.
</script>
<template>
  <Dialog v-model:open="open"
    ><DialogContent
      @open-auto-focus.prevent="focusQuery"
      @close-auto-focus.prevent="finishClose"
      :show-close-button="false"
      overlay-class="shell-overlay"
      class="shell-theme shell-popover shell-search-dialog top-[min(12vh,96px)] flex max-h-[84dvh] translate-y-0 flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[520px]"
    >
      <DialogHeader
        class="shell-search-header shrink-0 flex-row items-center justify-between px-5 py-3"
        ><DialogTitle class="text-base font-semibold">{{
          props.group ? t('nav.groups.' + props.group) : t('nav.search.title')
        }}</DialogTitle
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
        <!-- AI modified: leave one scrollable pixel for fractional-height keyboard results. -->
        <div
          class="shell-search-results mt-3 min-h-0 scroll-pb-px overflow-y-auto [scrollbar-width:thin]"
        >
          <div
            id="menu-results"
            ref="results"
            role="listbox"
            class="flex flex-col gap-1 pb-px"
            :aria-label="t('nav.search.resultsLabel')"
          >
            <template v-for="(item, index) in matches" :key="item.name">
              <div
                v-if="!index || matches[index - 1]?.section !== item.section"
                role="presentation"
                class="px-3 pt-2 text-xs font-medium text-muted-foreground"
              >
                {{ t('shell.tools.' + item.section) }}
              </div>
              <Button
                variant="ghost"
                :id="`menu-result-${item.name}`"
                type="button"
                role="option"
                :aria-selected="index === activeIndex"
                :tabindex="-1"
                class="flex h-auto justify-start shrink-0 items-center gap-3 rounded-lg p-[11px] text-left text-[13px]"
                :class="
                  index === activeIndex
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground'
                "
                @pointermove="activeIndex = index"
                @mousedown.prevent
                @click="choose(item)"
              >
                <ShellIcon v-if="item.icon" :name="item.icon" class="size-4" /><Command
                  v-else
                  aria-hidden="true"
                  class="size-4"
                /><span>{{ item.title }}</span>
                <Badge v-if="item.badge && badges[item.badge] > 0" variant="secondary">{{
                  badges[item.badge] > 99 ? '99+' : badges[item.badge]
                }}</Badge>
                <small class="ml-auto text-xs text-muted-foreground">{{ item.groupTitle }}</small>
              </Button></template
            >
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
