import { reactive } from 'vue';
import type { PublicSiteSettings } from '../types/system-settings';
const defaultLogo = import.meta.env.BASE_URL + 'logo.svg';
export const appBrand = reactive({
  name: 'Gvueter',
  edition: 'Lite',
  logoUrl: defaultLogo,
  description: '',
  footer: '',
});
export function applySiteBrand(site: PublicSiteSettings) {
  Object.assign(appBrand, {
    name: site.siteName,
    edition: site.siteEdition,
    logoUrl: site.logoUrl || defaultLogo,
    description: site.siteDescription,
    footer: site.footerText,
  });
}
