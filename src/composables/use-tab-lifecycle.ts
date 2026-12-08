import {
  computed,
  inject,
  onActivated,
  onDeactivated,
  onScopeDispose,
  provide,
  shallowReactive,
  shallowRef,
  watch,
  type InjectionKey,
  type Ref,
} from 'vue';

type RefreshPage = () => unknown;
const titleRegistryKey: InjectionKey<Map<string, string>> = Symbol('tab titles');
const pageNameKey: InjectionKey<string> = Symbol('page tab');

const tabActiveKey: InjectionKey<Readonly<Ref<boolean>>> = Symbol('tab activity');
const standaloneActive = shallowRef(true);
export function providePageTab(name: string) {
  provide(pageNameKey, name);
  const isActive = shallowRef(true);
  const workspaceActive = useTabActive();
  provide(
    tabActiveKey,
    computed(() => workspaceActive.value && isActive.value),
  );
  onActivated(() => {
    isActive.value = true;
  });
  onDeactivated(() => {
    isActive.value = false;
  });
}

// AI modified: registrations belong to the page instance that created them, even while another tab is active.
export function provideTabLifecycle(workspaceActive: Readonly<Ref<boolean>> = standaloneActive) {
  // AI modified: pause workspace queries and portals while leaving the sibling unlock dialog interactive.
  provide(tabActiveKey, workspaceActive);
  const editors = shallowReactive(new Map<Readonly<Ref<boolean>>, TabEditor>());
  const modals = shallowReactive(new Map<Ref<boolean>, string>());
  const modalTabs = computed(
    () => new Set([...modals].filter(([open]) => open.value).map(([, name]) => name)),
  );
  const refreshers = shallowReactive(new Map<RefreshPage, string>());
  const dirtyTabs = computed(
    () => new Set([...editors].filter(([dirty]) => dirty.value).map(([, editor]) => editor.name)),
  );
  const refreshableTabs = computed(() => new Set(refreshers.values()));
  function beforeUnload(event: BeforeUnloadEvent) {
    event.preventDefault();
    event.returnValue = '';
  }
  watch(
    () => dirtyTabs.value.size > 0,
    (dirty, _, onCleanup) => {
      if (!dirty) return;
      window.addEventListener('beforeunload', beforeUnload);
      onCleanup(() => window.removeEventListener('beforeunload', beforeUnload));
    },
    { flush: 'sync' },
  );
  const titles = shallowReactive(new Map<string, string>());
  provide(titleRegistryKey, titles);
  const registry = { editors, refreshers, modals };
  provide(registryKey, registry);
  return {
    titles,
    dirtyTabs,
    // AI modified: some one-time results must be acknowledged in their owning page before disposal.
    discardBlockReason(names: string[]) {
      for (const [dirty, editor] of editors) {
        if (dirty.value && names.includes(editor.name) && editor.blockReason) {
          const reason = editor.blockReason();
          if (reason) return reason;
        }
      }
    },
    modalTabs,
    refreshableTabs,
    reloadWorkspace() {
      // AI modified: the workspace has already confirmed discarding every open editor.
      window.removeEventListener('beforeunload', beforeUnload);
      window.location.reload();
    },
    async refreshPage(name: string) {
      await Promise.all(
        [...refreshers].filter(([, owner]) => owner === name).map(([refresh]) => refresh()),
      );
    },
  };
}
interface TabEditor {
  name: string;
  blockReason?: () => string | undefined;
}
interface TabRegistry {
  modals: Map<Ref<boolean>, string>;
  editors: Map<Readonly<Ref<boolean>>, TabEditor>;
  refreshers: Map<RefreshPage, string>;
}
const registryKey: InjectionKey<TabRegistry> = Symbol('tab lifecycle');

export function useUnsavedGuard(
  isDirty: Readonly<Ref<boolean>>,
  blockReason?: TabEditor['blockReason'],
) {
  const registry = inject(registryKey, null);
  const name = inject(pageNameKey, '');
  if (!registry || !name) return;
  registry.editors.set(isDirty, { name, blockReason });
  onScopeDispose(() => registry.editors.delete(isDirty));
}

// AI modified: a modal editor owns a body portal and focus trap. Dispose it on confirmed navigation.
export function useTabModal(isOpen: Readonly<Ref<boolean>>) {
  const registry = inject(registryKey, null);
  const name = inject(pageNameKey, '');
  if (!registry || !name) return;
  registry.modals.set(isOpen, name);
  onScopeDispose(() => registry.modals.delete(isOpen));
}

// AI modified: resolve a record label in the tab that owns the request, even if the user navigated away.
export function usePageTabTitle(title: Readonly<Ref<string | undefined>>) {
  const registry = inject(titleRegistryKey, null);
  const name = inject(pageNameKey, '');
  if (!registry || !name) return;
  watch(title, (label) => (label ? registry.set(name, label) : registry.delete(name)), {
    immediate: true,
  });
  onScopeDispose(() => registry.delete(name));
}
export function usePageRefresh(refresh: RefreshPage) {
  const registry = inject(registryKey, null);
  const name = inject(pageNameKey, '');
  if (!registry || !name) return;
  registry.refreshers.set(refresh, name);
  onScopeDispose(() => registry.refreshers.delete(refresh));
}

export function useTabActive() {
  return inject(tabActiveKey, standaloneActive);
}
