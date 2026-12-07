import type { LocaleMessages } from './types.ts';
import type { MessageSchema } from './zh-CN.ts';

import core from './en-US/core.ts';
import auth from './en-US/auth.ts';
import components from './en-US/components.ts';
import demoPages from './en-US/pages-demo.ts';
import systemPages from './en-US/pages-system.ts';

// AI modified: the lazy locale entry keeps the public translation keys together.
export const enUS: LocaleMessages<MessageSchema> = {
  ...core,
  ...auth,
  ...components,
  pages: { ...demoPages, ...systemPages },
};
