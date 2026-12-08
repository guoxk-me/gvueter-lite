import { z } from 'zod';
import { isNavigationFailure, NavigationFailureType } from 'vue-router';
import { accentPresets, uiDensities } from '@/composables/use-display-preferences';
import { supportedLocales, t } from '@/locales';
import { menuAncestors, pageRoutes } from '@/router/page-meta';
import type { ToolContext } from './context';

export function registerShellTools({ expose, session, preferences, router }: ToolContext) {
  function currentRoute() {
    const route = router.currentRoute.value;
    // AI modified: expose the matched route without user-supplied query strings, fragments or catch-all parameters.
    const path = route.matched.at(-1)?.path ?? '/';
    return { name: String(route.name ?? ''), path, fullPath: path };
  }
  function displayPreferences() {
    return {
      locale: preferences.resolvedLocale.value,
      colorMode: preferences.colorMode.value,
      resolvedColorMode: preferences.resolvedColorMode.value,
      density: preferences.density.value,
      accent: preferences.accent.value,
      collapsed: preferences.collapsed.value,
      showTabs: preferences.showTabs.value,
    };
  }
  expose('public', {
    name: 'gvueter_get_app_context',
    description: 'Read the current page, language, appearance and signed-in user summary.',
    inputSchema: z.strictObject({}),
    annotations: { readOnlyHint: true },
    execute() {
      const user =
        session.identity.value &&
        !session.account.value?.mustChangePassword &&
        session.account.value?.user;
      return {
        authenticated: Boolean(session.identity.value),
        route: currentRoute(),
        ...displayPreferences(),
        ...(user
          ? {
              user: {
                id: user.id,
                username: user.username,
                displayName: user.displayName,
                roleCode: user.roleCode,
                roleName: user.roleName,
                isSuperAdmin: user.isSuperAdmin,
                permissions: user.permissions,
              },
            }
          : {}),
      };
    },
  });
  expose('home', {
    name: 'gvueter_list_accessible_pages',
    description:
      'List pages available to this account, optionally filtered by group or search text.',
    inputSchema: z.strictObject({
      group: z.string().trim().min(1).optional(),
      keyword: z.string().trim().optional(),
    }),
    annotations: { readOnlyHint: true },
    execute({ group, keyword }) {
      const search = keyword?.toLowerCase();
      return {
        pages: pageRoutes
          .filter(
            ({ meta, path }) =>
              !path.includes(':') &&
              session.can(meta.permission) &&
              (!group || menuAncestors(meta.group).some((parent) => parent === group)),
          )
          .map(({ name, path, meta }) => ({
            name,
            path,
            group: meta.group ?? null,
            title: t(meta.titleKey),
          }))
          .filter(
            ({ name, path, title }) =>
              !search || [name, path, title].some((field) => field.toLowerCase().includes(search)),
          ),
      };
    },
  });
  expose('home', {
    name: 'gvueter_navigate_to_page',
    description:
      'Open an accessible application page by its exact name or path. Supply one of the two.',
    inputSchema: z
      .strictObject({ name: z.string().min(1).optional(), path: z.string().min(1).optional() })
      .refine(({ name, path }) => Boolean(name) !== Boolean(path), 'Supply either name or path.'),
    annotations: { readOnlyHint: false, idempotentHint: true },
    async execute({ name, path }) {
      const page = pageRoutes.find((entry) => entry.name === name || entry.path === path);
      if (!page || page.path.includes(':') || !session.can(page.meta.permission))
        throw Object.assign(new Error('Page is unavailable.'), { code: 'FORBIDDEN' });
      const failure = await router.push({ name: page.name });
      if (failure && !isNavigationFailure(failure, NavigationFailureType.duplicated))
        throw new Error('Navigation did not complete.');
      return currentRoute();
    },
  });
  expose('public', {
    name: 'gvueter_set_display_preferences',
    description:
      'Update local display preferences. Omitted preferences keep their current settings.',
    inputSchema: z.strictObject({
      colorMode: z.enum(['light', 'dark', 'system']).optional(),
      locale: z.enum(['auto', ...supportedLocales]).optional(),
      density: z.enum(uiDensities).optional(),
      accent: z.enum(accentPresets).optional(),
      collapsed: z.boolean().optional(),
      showTabs: z.boolean().optional(),
    }),
    annotations: { readOnlyHint: false, idempotentHint: true },
    async execute({ colorMode, locale, density, accent, collapsed, showTabs }) {
      if (colorMode) preferences.setColorMode(colorMode);
      if (locale) preferences.setLocale(locale);
      if (density) preferences.density.value = density;
      if (accent) preferences.accent.value = accent;
      if (collapsed !== undefined) preferences.collapsed.value = collapsed;
      if (showTabs !== undefined) preferences.showTabs.value = showTabs;
      await preferences.waitForLocale();
      return displayPreferences();
    },
  });
}
