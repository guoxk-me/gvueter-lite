// AI modified: explicit imports expose dependencies to type and boundary checks.
import {
  computed,
  onScopeDispose,
  provide,
  ref,
  shallowRef,
  watch,
  type InjectionKey,
  type Ref,
} from 'vue';
import { sha256 } from 'js-sha256';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import { useRoute, useRouter, isNavigationFailure } from 'vue-router';
import { useSession } from '../auth/session';
import { appBrand } from '../config/brand';
import { menuGroups, pageRoutes, type PageTitleKey, type ShellPage } from '../router/routes';
import { useAppI18n } from '../locales';

export interface PageTab {
  name: string;
  titleKey: PageTitleKey;
  title: string;
  fullPath: string;
  pinned?: boolean;
}

interface TabEntry {
  name: string;
  titleKey: PageTitleKey;
  fullPath: string;
  pinned?: boolean;
}

export const requestWorkspaceLogoutKey: InjectionKey<() => Promise<void>> =
  Symbol('workspace logout');
export const requestScreenLockKey: InjectionKey<() => void> = Symbol('screen lock');
const maxOpenTabs = 20;
const storedTabsSchema = z.object({
  owner: z.string(),
  paths: z.array(z.unknown()),
  pinned: z.array(z.string()).optional().catch(undefined),
});
export function useShellNavigation(
  dirtyTabs: Readonly<Ref<ReadonlySet<string>>>,
  modalTabs: Readonly<Ref<ReadonlySet<string>>>,
  confirmDiscard: (names: string[]) => Promise<boolean>,
) {
  const { t, locale } = useAppI18n();
  const session = useSession();
  const route = useRoute();
  const router = useRouter();
  const currentPage = computed<ShellPage | undefined>(() =>
    pageRoutes.find((page) => page.name === route.name),
  );
  const pageTitle = computed(() =>
    currentPage.value
      ? t(currentPage.value.meta.titleKey)
      : route.name === 'forbidden'
        ? t('nav.forbiddenRegion')
        : route.matched.length
          ? t('nav.notFound')
          : t('workspaceTools.loading'),
  );
  const parentTitle = computed(() => {
    const group = menuGroups.find((item) => item.id === currentPage.value?.meta.group);
    return group ? t(group.titleKey) : t('nav.workspace');
  });
  // AI modified: restore only account-owned addresses that still resolve to an authorized page.
  const accountId = session.account.value?.user.id;
  // AI modified: Mock account IDs can equal login names, so store only an opaque owner key.
  const owner = accountId ? sha256(accountId) : '';
  const storageKey = `gvueter.tabs.v1:${owner}`;
  function restoreTabs(): TabEntry[] {
    const entries: TabEntry[] = [
      { name: 'home', titleKey: 'nav.pages.home', fullPath: '/', pinned: true },
    ];
    try {
      const saved = storedTabsSchema.safeParse(
        JSON.parse(sessionStorage.getItem(storageKey) ?? 'null'),
      );
      if (!owner || !saved.success || saved.data.owner !== owner) return entries;
      const names = new Set<string>(['home']);
      for (const path of saved.data.paths) {
        if (entries.length >= maxOpenTabs) break;
        if (typeof path !== 'string' || !/^\/(?![/\\])/.test(path)) continue;
        const resolved = router.resolve(path);
        const page = pageRoutes.find((entry) => entry.name === resolved.name);
        if (!page || !session.can(page.meta.permission)) continue;
        if (page.name === 'home') entries[0]!.fullPath = resolved.fullPath;
        if (names.has(page.name)) continue;
        names.add(page.name);
        entries.push({
          name: page.name,
          titleKey: page.meta.titleKey,
          fullPath: resolved.fullPath,
          pinned: saved.data.pinned?.includes(page.name),
        });
      }
    } catch {
      /* Storage is optional. */
    }
    return entries.sort((first, second) => Number(!!second.pinned) - Number(!!first.pinned));
  }
  const tabEntries = ref(restoreTabs());
  watch(
    () => ({
      owner,
      paths: tabEntries.value.map((tab) => tab.fullPath),
      pinned: tabEntries.value
        .filter((tab) => tab.pinned && tab.name !== 'home')
        .map((tab) => tab.name),
    }),
    (workspace) => {
      if (!accountId || session.account.value?.user.id !== accountId) return;
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(workspace));
      } catch {
        /* Keep using the in-memory workspace. */
      }
    },
    { immediate: true, flush: 'post' },
  );
  // AI modified: explicit logout discards this workspace only after its editors agree to leave.
  provide(requestWorkspaceLogoutKey, async () => {
    const context = session.identity.value?.context;
    if (!context || (dirtyTabs.value.size && !(await confirmDiscard([...dirtyTabs.value])))) return;
    if (session.identity.value?.context !== context) return;
    await session.logout();
  });
  // AI modified: both the account menu and the lock screen discard this tab's workspace on explicit exit.
  watch(
    session.status,
    (status) => {
      if (status !== 'signing-out') return;
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        /* Storage is optional. */
      }
    },
    { flush: 'sync' },
  );
  // AI modified: revoked pages must disappear from the tab history even if access returns later.
  watch(
    session.account,
    () => {
      const allowed = tabEntries.value.filter((tab) =>
        session.can(pageRoutes.find((page) => page.name === tab.name)?.meta.permission),
      );
      if (allowed.length !== tabEntries.value.length) tabEntries.value = allowed;
    },
    { flush: 'sync' },
  );
  const tabs = computed<PageTab[]>(() =>
    tabEntries.value.map((entry) => ({
      ...entry,
      title: t(entry.titleKey),
    })),
  );
  const isClosing = shallowRef(false);

  // AI modified: navigation must succeed before a tab is opened or removed.
  function atCapacity(name: unknown) {
    return (
      tabEntries.value.length >= maxOpenTabs && !tabEntries.value.some((tab) => tab.name === name)
    );
  }
  let closingNavigation: { from: string; to: string } | undefined;
  onScopeDispose(
    router.beforeResolve(async (to, from) => {
      if (
        !session.identity.value ||
        session.account.value?.mustChangePassword ||
        !session.can(currentPage.value?.meta.permission)
      )
        return true;
      if (pageRoutes.some((page) => page.name === to.name) && atCapacity(to.name)) {
        toast.warning(t('nav.tabs.limit'));
        return false;
      }
      if (to.meta.layout === 'standalone' && dirtyTabs.value.size)
        return confirmDiscard([...dirtyTabs.value]);
      const page = currentPage.value;
      if (
        !page ||
        from.name === to.name ||
        (page.meta.keepAlive && !modalTabs.value.has(page.name)) ||
        !dirtyTabs.value.has(page.name)
      )
        return true;
      if (closingNavigation?.from === from.fullPath && closingNavigation.to === to.fullPath)
        return true;
      return confirmDiscard([page.name]);
    }),
  );

  // AI modified: keep document.title synchronized with both route changes and runtime locale switches.
  watch(
    [() => route.fullPath, locale, () => appBrand.name, () => appBrand.edition],
    () => {
      document.title = `${pageTitle.value} · ${appBrand.name} ${appBrand.edition}`;
    },
    { immediate: true },
  );

  // AI modified: only successful route state opens tabs; query changes update the existing page identity.
  watch(
    () => route.fullPath,
    () => {
      const page = currentPage.value;
      if (!page || !session.can(page.meta.permission)) return;
      if (atCapacity(page.name)) {
        toast.warning(t('nav.tabs.limit'));
        void router.replace('/');
        return;
      }
      const existing = tabEntries.value.find((tab) => tab.name === page.name);
      if (existing) existing.fullPath = route.fullPath;
      else
        tabEntries.value.push({
          name: page.name,
          titleKey: page.meta.titleKey,
          fullPath: route.fullPath,
        });
    },
    { immediate: true },
  );

  // AI modified: pinned pages stay by Home and survive single and bulk close operations.
  function togglePinTab(name: string) {
    if (isClosing.value || name === 'home') return;
    const tab = tabEntries.value.find((entry) => entry.name === name);
    if (!tab) return;
    tab.pinned = !tab.pinned;
    tabEntries.value.sort((first, second) => Number(!!second.pinned) - Number(!!first.pinned));
  }
  async function closeTabs(names: string[]) {
    if (isClosing.value) return;
    const targets = new Set(
      tabEntries.value
        .filter((tab) => !tab.pinned && names.includes(tab.name))
        .map((tab) => tab.name),
    );
    if (!targets.size) return;
    isClosing.value = true;
    try {
      const dirty = [...targets].filter((name) => dirtyTabs.value.has(name));
      if (dirty.length && !(await confirmDiscard(dirty))) return;
      if (
        !session.identity.value ||
        [...targets].some((name) => dirtyTabs.value.has(name) && !dirty.includes(name))
      )
        return;
      if (currentPage.value && targets.has(currentPage.value.name)) {
        const index = tabEntries.value.findIndex((tab) => tab.name === route.name);
        const neighbor =
          tabEntries.value
            .slice(0, index)
            .reverse()
            .find((tab) => !targets.has(tab.name)) ??
          tabEntries.value.slice(index + 1).find((tab) => !targets.has(tab.name));
        const to = neighbor?.fullPath ?? '/';
        closingNavigation = { from: route.fullPath, to };
        const failure = await router.push(to);
        if (isNavigationFailure(failure)) return;
      }
      tabEntries.value = tabEntries.value.filter((tab) => !targets.has(tab.name));
    } finally {
      closingNavigation = undefined;
      isClosing.value = false;
    }
  }
  return { currentPage, pageTitle, parentTitle, tabs, isClosing, closeTabs, togglePinTab, owner };
}
