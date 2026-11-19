// AI modified: explicit imports expose dependencies to type and boundary checks.
import { effectScope, nextTick } from 'vue';
import { afterEach, expect, test, vi } from 'vite-plus/test';
import { displayPreferencesKey, useDisplayPreferences } from './use-display-preferences';

const scopes: ReturnType<typeof effectScope>[] = [];
function openPreferences() {
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(useDisplayPreferences)!;
}
afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop());
  vi.restoreAllMocks();
  localStorage.removeItem(displayPreferencesKey);
});

test('restores valid preferences and saves only the two display choices', async () => {
  localStorage.setItem(
    displayPreferencesKey,
    JSON.stringify({ collapsed: true, showTabs: false, tabs: ['old-page'] }),
  );
  const preferences = openPreferences();
  expect(preferences.collapsed.value).toBe(true);
  expect(preferences.showTabs.value).toBe(false);
  preferences.collapsed.value = false;
  await nextTick();
  expect(JSON.parse(localStorage.getItem(displayPreferencesKey)!)).toEqual({
    collapsed: false,
    showTabs: false,
  });
  preferences.resetPreferences();
  expect(JSON.parse(localStorage.getItem(displayPreferencesKey)!)).toEqual({
    collapsed: false,
    showTabs: true,
  });
});

test.each(['{', '{"collapsed":"false","showTabs":0}'])(
  'invalid preference record %s safely falls back and can be reset',
  (saved) => {
    localStorage.setItem(displayPreferencesKey, saved);
    const preferences = openPreferences();
    expect(preferences.collapsed.value).toBe(false);
    expect(preferences.showTabs.value).toBe(true);
    preferences.resetPreferences();
    expect(JSON.parse(localStorage.getItem(displayPreferencesKey)!)).toEqual({
      collapsed: false,
      showTabs: true,
    });
  },
);

test('unavailable storage keeps display changes usable and reports that they cannot be remembered', async () => {
  vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new Error('quota');
  });
  const preferences = openPreferences();
  expect(preferences.canRememberPreferences.value).toBe(false);
  preferences.collapsed.value = true;
  preferences.showTabs.value = false;
  await nextTick();
  expect(preferences.collapsed.value).toBe(true);
  expect(preferences.showTabs.value).toBe(false);
  expect(preferences.canRememberPreferences.value).toBe(false);
  expect(() => preferences.resetPreferences()).not.toThrow();
  expect(preferences.showTabs.value).toBe(true);
});
