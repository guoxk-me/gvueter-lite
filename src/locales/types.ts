export const supportedLocales = ['zh-CN', 'en-US'] as const;
export type AppLocale = (typeof supportedLocales)[number];
export type LocalePreference = AppLocale | 'auto';

export type LocaleMessages<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : LocaleMessages<T[K]>;
};
