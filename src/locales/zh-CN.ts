import type { LocaleMessages } from './types.ts';

import core from './zh-CN/core.ts';
import auth from './zh-CN/auth.ts';
import components from './zh-CN/components.ts';
import systemPages from './zh-CN/pages-system.ts';

// AI modified: the lazy locale entry keeps the public translation keys together.
export const zhCN = {
  ...core,
  ...auth,
  ...components,
  pages: systemPages,
} as const;

export type MessageSchema = LocaleMessages<typeof zhCN>;
