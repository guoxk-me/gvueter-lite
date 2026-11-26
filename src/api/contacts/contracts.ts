import { z } from 'zod';
export const contactSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  enabled: z.boolean(),
});

export interface ContactValidationMessages {
  nameRequired: string;
  nameMax: string;
  emailInvalid: string;
  emailMax: string;
}

const defaultContactValidationMessages: ContactValidationMessages = {
  nameRequired: '请填写姓名',
  nameMax: '姓名最多 50 个字符',
  emailInvalid: '请输入有效邮箱',
  emailMax: '邮箱最多 254 个字符',
};

export function createContactFormSchema(
  messages: ContactValidationMessages = defaultContactValidationMessages,
) {
  return contactSchema.omit({ id: true }).extend({
    name: z.string().min(1, messages.nameRequired).max(50, messages.nameMax),
    email: z.email(messages.emailInvalid).max(254, messages.emailMax),
  });
}

export const contactFormSchema = createContactFormSchema();

export const contactPageSchema = z.object({
  records: z.array(contactSchema),
  total: z.number().int().nonnegative(),
});
export const verificationSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('success'), saved: contactSchema }),
  z.object({ status: z.enum(['pending', 'rejected', 'unknown']) }),
]);
export type Contact = z.infer<typeof contactSchema>;
export type ContactFormValues = z.infer<typeof contactFormSchema>;
export interface ContactSearch {
  keyword: string;
  enabledOnly: boolean;
}
export type ContactContext = { mode: 'create' } | { mode: 'edit'; id: string };
