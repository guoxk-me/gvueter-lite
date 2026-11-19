// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter, isNavigationFailure } from 'vue-router';
import { appBrand } from '../config/brand';
import { menuGroups, pageRoutes, type ShellPage } from '../router/routes';
export interface PageTab {
  name: string;
  title: string;
  fullPath: string;
}

export function useShellNavigation() {
  const route = useRoute();
  const router = useRouter();
  const currentPage = computed<ShellPage | undefined>(() =>
    pageRoutes.find((page) => page.name === route.name),
  );
  const pageTitle = computed(() => currentPage.value?.meta.title ?? '页面不存在');
  const parentTitle = computed(
    () =>
      menuGroups.find((group) => group.id === currentPage.value?.meta.group)?.title ?? '工作空间',
  );
  const tabs = ref<PageTab[]>([{ name: 'home', title: '首页', fullPath: '/' }]);
  const isClosing = shallowRef(false);
  // AI modified: only successful route state opens tabs; query changes update the existing page identity.
  watch(
    () => route.fullPath,
    () => {
      document.title = `${pageTitle.value} · ${appBrand.name} ${appBrand.edition}`;
      const page = currentPage.value;
      if (!page) return;
      const existing = tabs.value.find((tab) => tab.name === page.name);
      if (existing) existing.fullPath = route.fullPath;
      else tabs.value.push({ name: page.name, title: page.meta.title, fullPath: route.fullPath });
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
        const index = tabs.value.findIndex((tab) => tab.name === route.name);
        const neighbor =
          tabs.value
            .slice(0, index)
            .reverse()
            .find((tab) => !targets.has(tab.name)) ??
          tabs.value.slice(index + 1).find((tab) => !targets.has(tab.name));
        const failure = await router.push(neighbor?.fullPath ?? '/');
        if (isNavigationFailure(failure)) return;
      }
      tabs.value = tabs.value.filter((tab) => !targets.has(tab.name));
    } finally {
      isClosing.value = false;
    }
  }
  return { currentPage, pageTitle, parentTitle, tabs, isClosing, closeTabs };
}
