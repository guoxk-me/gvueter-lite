import type { LocaleMessages } from './types.ts';

import core from './zh-CN/core.ts';
import auth from './zh-CN/auth.ts';
import components from './zh-CN/components.ts';
import demoPages from './zh-CN/pages-demo.ts';
import systemPages from './zh-CN/pages-system.ts';

// AI modified: the lazy locale entry keeps the public translation keys together.
export const zhCN = {
  ...core,
  ...auth,
  ...components,
  pages: { ...demoPages, ...systemPages },
} as const;

export type MessageSchema = LocaleMessages<typeof zhCN>;
