import { z } from 'zod';
import { apiClient } from '../auth';
import {
  announcementItemSchema,
  announcementListSchema,
  notificationItemSchema,
  notificationListSchema,
  unreadCountSchema,
  type AnnouncementItem,
  type AnnouncementListQuery,
  type AnnouncementListResponse,
  type NotificationItem,
  type NotificationListQuery,
  type NotificationListResponse,
  type PublishAnnouncementPayload,
} from './contracts';

export * from './contracts';

const readAllResultSchema = z.object({ updated: z.number().int().nonnegative() });
const deleteResultSchema = z.object({ deleted: z.boolean() });

export const notificationQueryKeys = {
  recipients: (context: string) => [context, 'announcement-recipients'] as const,
  popovers: ['notifications', 'popover'] as const,
  all: ['notifications'] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
  popover: (status: 'all' | 'unread') => ['notifications', 'popover', status] as const,
  list: ['notifications', 'list'] as const,
  announcements: ['admin', 'announcements'] as const,
};

export async function listMyNotifications(
  query: NotificationListQuery = {},
  signal?: AbortSignal,
): Promise<NotificationListResponse> {
  return apiClient.get('/notifications', {
    schema: notificationListSchema,
    params: {
      status: query.status && query.status !== 'all' ? query.status : undefined,
      category: query.category || undefined,
      keyword: query.keyword?.trim() || undefined,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    },
    signal,
  });
}

export async function getUnreadNotificationCount(signal?: AbortSignal): Promise<number> {
  const result = await apiClient.get('/notifications/unread-count', {
    schema: unreadCountSchema,
    signal,
  });
  return result.unreadCount;
}

export async function markNotificationAsRead(id: string): Promise<NotificationItem> {
  return apiClient.post(`/notifications/${encodeURIComponent(id)}/read`, undefined, {
    schema: notificationItemSchema,
  });
}

export async function markAllNotificationsAsRead(): Promise<number> {
  const result = await apiClient.post('/notifications/read-all', undefined, {
    schema: readAllResultSchema,
  });
  return result.updated;
}

export async function deleteMyNotification(id: string): Promise<{ deleted: boolean }> {
  return apiClient.delete(`/notifications/${encodeURIComponent(id)}`, {
    schema: deleteResultSchema,
  });
}

const recipientPageSchema = z.object({
  records: z.array(z.object({ value: z.string(), label: z.string() })),
  total: z.number().int().nonnegative(),
});

export function listAnnouncementRecipients(
  scope: 'roles' | 'users',
  keyword: string,
  page: number,
  signal?: AbortSignal,
) {
  return apiClient.get(`/admin/announcements/recipients/${scope}`, {
    schema: recipientPageSchema,
    params: { keyword, page, pageSize: 20 },
    signal,
  });
}

export async function listAnnouncements(
  query: AnnouncementListQuery = {},
  signal?: AbortSignal,
): Promise<AnnouncementListResponse> {
  return apiClient.get('/admin/announcements', {
    schema: announcementListSchema,
    params: {
      category: query.category || undefined,
      keyword: query.keyword?.trim() || undefined,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    },
    signal,
  });
}

export async function publishAnnouncement(
  payload: PublishAnnouncementPayload,
  operationId: string,
  context: string,
): Promise<AnnouncementItem> {
  return apiClient.post('/admin/announcements', payload, {
    headers: { 'X-Operation-Id': operationId, 'X-Auth-Context': context },
    schema: announcementItemSchema,
  });
}

export async function deleteAnnouncement(id: string): Promise<{ deleted: boolean }> {
  return apiClient.delete(`/admin/announcements/${encodeURIComponent(id)}`, {
    schema: deleteResultSchema,
  });
}
