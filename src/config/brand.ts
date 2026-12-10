import brandDefaults from './brand-defaults.json';
// AI modified: Lite uses the brand supplied by the project initializer.
export const appBrand = {
  ...brandDefaults,
  logoUrl: import.meta.env.BASE_URL + 'logo.svg',
  footer: '',
  description: '',
};
