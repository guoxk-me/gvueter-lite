// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, ref, shallowRef, watch } from 'vue';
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
}

interface TabEntry {
  name: string;
  titleKey: PageTitleKey;
  fullPath: string;
}

export function useShellNavigation() {
  const { t, locale } = useAppI18n();
  const session = useSession();
  const route = useRoute();
  const router = useRouter();
  const currentPage = computed<ShellPage | undefined>(() =>
    pageRoutes.find((page) => page.name === route.name),
  );
  const pageTitle = computed(() =>
    currentPage.value ? t(currentPage.value.meta.titleKey) : t('nav.notFound'),
  );
  const parentTitle = computed(() => {
    const group = menuGroups.find((item) => item.id === currentPage.value?.meta.group);
    return group ? t(group.titleKey) : t('nav.workspace');
  });
  const tabEntries = ref<TabEntry[]>([{ name: 'home', titleKey: 'nav.pages.home', fullPath: '/' }]);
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

  // AI modified: keep document.title synchronized with both route changes and runtime locale switches.
  watch(
    [() => route.fullPath, locale],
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

  async function closeTabs(names: string[]) {
    if (isClosing.value) return;
    const targets = new Set(names.filter((name) => name !== 'home'));
    if (!targets.size) return;
    isClosing.value = true;
    try {
      if (currentPage.value && targets.has(currentPage.value.name)) {
        const index = tabEntries.value.findIndex((tab) => tab.name === route.name);
        const neighbor =
          tabEntries.value
            .slice(0, index)
            .reverse()
            .find((tab) => !targets.has(tab.name)) ??
          tabEntries.value.slice(index + 1).find((tab) => !targets.has(tab.name));
        const failure = await router.push(neighbor?.fullPath ?? '/');
        if (isNavigationFailure(failure)) return;
      }
      tabEntries.value = tabEntries.value.filter((tab) => !targets.has(tab.name));
    } finally {
      isClosing.value = false;
    }
  }
  return { currentPage, pageTitle, parentTitle, tabs, isClosing, closeTabs };
}
