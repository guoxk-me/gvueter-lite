import { reactive } from 'vue';
import brandDefaults from './brand-defaults.json';
import type { PublicSiteSettings } from '../types/system-settings';
const defaultLogo = import.meta.env.BASE_URL + 'logo.svg';
export const siteSettingsEventKey = 'gvueter.site-settings-changed.v1';
export const appBrand = reactive({
  // AI modified: the workspace and demo share the brand selected during initialization.
  ...brandDefaults,
  logoUrl: defaultLogo,
  description: '',
  footer: '',
  watermarkEnabled: false,
  watermarkText: '',
});
export function applySiteBrand(site: PublicSiteSettings) {
  Object.assign(appBrand, {
    name: site.siteName,
    edition: site.siteEdition,
    logoUrl: site.logoUrl || defaultLogo,
    description: site.siteDescription,
    footer: site.footerText,
    watermarkEnabled: site.watermarkEnabled ?? false,
    watermarkText: site.watermarkText ?? '',
  });
}
