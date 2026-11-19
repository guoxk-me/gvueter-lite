// AI modified: explicit imports expose dependencies to type and boundary checks.
import { shallowRef, watch } from 'vue';
export const displayPreferencesKey = 'gvueter.display-preferences.v1';

// AI modified: browser-local display preferences stay independent of account and navigation state.
export function useDisplayPreferences() {
  const collapsed = shallowRef(false);
  const showTabs = shallowRef(true);
  const canRememberPreferences = shallowRef(true);
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(displayPreferencesKey);
  } catch {
    canRememberPreferences.value = false;
  }
  if (saved) {
    try {
      const preferences: unknown = JSON.parse(saved);
      if (typeof preferences === 'object' && preferences !== null) {
        if ('collapsed' in preferences && typeof preferences.collapsed === 'boolean')
          collapsed.value = preferences.collapsed;
        if ('showTabs' in preferences && typeof preferences.showTabs === 'boolean')
          showTabs.value = preferences.showTabs;
      }
    } catch {
      // Corrupt preferences use defaults; the next change replaces only this preference record.
    }
  }
  function savePreferences() {
    try {
      localStorage.setItem(
        displayPreferencesKey,
        JSON.stringify({ collapsed: collapsed.value, showTabs: showTabs.value }),
      );
      canRememberPreferences.value = true;
    } catch {
      canRememberPreferences.value = false;
    }
  }
  watch([collapsed, showTabs], savePreferences);
  function resetPreferences() {
    collapsed.value = false;
    showTabs.value = true;
    // Save even when invalid stored values already fell back to the defaults in memory.
    savePreferences();
  }
  return { collapsed, showTabs, canRememberPreferences, resetPreferences };
}
