import { deleteResultSchema } from '../shared/results';
import { apiClient } from '../client';
import {
  readAllResultSchema,
  recipientPageSchema,
  announcementItemSchema,
  announcementListSchema,
  notificationItemSchema,
  notificationListSchema,
  unreadCountSchema,
  type AnnouncementItem,
  type AnnouncementListQuery,
  type AnnouncementListResponse,
  type AnnouncementRecipientPage,
  type NotificationItem,
  type NotificationListQuery,
  type NotificationListResponse,
  type PublishAnnouncementPayload,
} from './contracts';

export * from './contracts';

export const notificationQueryKeys = {
  recipients: (context: string | undefined) => [context ?? '', 'announcement-recipients'] as const,
  popovers: (context: string | undefined) => [context ?? '', 'notifications', 'popover'] as const,
  all: (context: string | undefined) => [context ?? '', 'notifications'] as const,
  unreadCount: (context: string | undefined) =>
    [context ?? '', 'notifications', 'unread-count'] as const,
  popover: (context: string | undefined, status: 'all' | 'unread') =>
    [context ?? '', 'notifications', 'popover', status] as const,
  list: (context: string | undefined) => [context ?? '', 'notifications', 'list'] as const,
  announcements: (context: string | undefined) =>
    [context ?? '', 'admin', 'announcements'] as const,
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

export function listAnnouncementRecipients(
  scope: 'roles' | 'users',
  keyword: string,
  page: number,
  signal?: AbortSignal,
): Promise<AnnouncementRecipientPage> {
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
