import { z } from 'zod';

export const ANNOUNCEMENT_TARGET_SCOPES = ['all', 'roles', 'departments', 'users'] as const;
export type AnnouncementTargetScope = (typeof ANNOUNCEMENT_TARGET_SCOPES)[number];
export type NotificationReadStatusFilter = 'all' | 'unread' | 'read';

export const notificationItemSchema = z.object({
  id: z.string().min(1),
  announcementId: z.string().nullable(),
  category: z.string(),
  title: z.string(),
  content: z.string(),
  linkUrl: z.string().nullable(),
  senderName: z.string(),
  isRead: z.boolean(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});

export type NotificationItem = z.infer<typeof notificationItemSchema>;

export const notificationListSchema = z.object({
  records: z.array(notificationItemSchema),
  total: z.number().int().nonnegative(),
  unreadCount: z.number().int().nonnegative(),
});

export type NotificationListResponse = z.infer<typeof notificationListSchema>;

export const unreadCountSchema = z.object({
  unreadCount: z.number().int().nonnegative(),
});

export const unreadUpdateSchema = unreadCountSchema.extend({
  type: z.literal('unread_updated'),
  latest: z.object({ id: z.string(), title: z.string(), category: z.string() }).optional(),
});

export const announcementItemSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  content: z.string(),
  category: z.string(),
  targetScope: z.enum(ANNOUNCEMENT_TARGET_SCOPES),
  targetIds: z.array(z.string()),
  linkUrl: z.string().nullable(),
  senderId: z.string().nullable(),
  senderName: z.string(),
  recipientCount: z.number().int().nonnegative(),
  readCount: z.number().int().nonnegative(),
  createdAt: z.string(),
});

export type AnnouncementItem = z.infer<typeof announcementItemSchema>;

export const announcementListSchema = z.object({
  records: z.array(announcementItemSchema),
  total: z.number().int().nonnegative(),
});

export type AnnouncementListResponse = z.infer<typeof announcementListSchema>;

export interface NotificationListQuery {
  status?: NotificationReadStatusFilter;
  category?: string;
  keyword?: string;
  page?: number;
  pageSize?: number;
}

export interface AnnouncementListQuery {
  category?: string;
  keyword?: string;
  page?: number;
  pageSize?: number;
}

export interface PublishAnnouncementPayload {
  title: string;
  content: string;
  category: string;
  targetScope: AnnouncementTargetScope;
  targetIds: string[];
  linkUrl?: string | null;
}

export const readAllResultSchema = z.object({ updated: z.number().int().nonnegative() });

export const recipientPageSchema = z.object({
  records: z.array(z.object({ value: z.string(), label: z.string() })),
  total: z.number().int().nonnegative(),
});

export type AnnouncementRecipientPage = z.infer<typeof recipientPageSchema>;
