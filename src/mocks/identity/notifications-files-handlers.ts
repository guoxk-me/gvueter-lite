import samplePdf from './fixtures/architecture.pdf?url';
import sampleImage from './fixtures/brand-banner.png?url';
import { checkMockSession, mockAccess, readMockSettings } from './settings';
import { http, HttpResponse } from 'msw/http';
import type { StoredFile } from '@/api/files/contracts';
import type { AnnouncementItem, AnnouncementTargetScope } from '@/api/notifications/contracts';
import {
  writeReceipts,
  receiptKey,
  nowIso,
  nextMockId,
  getMockDepartmentSubtreeIds,
  fileBlobsStore,
  filesStore,
  announcementsStore,
  mailboxes,
  mailbox,
  rolesStore,
  usersStore,
  fail,
  scopeForSession,
  scopeDenied,
} from './state';

export const notificationsFilesHandlers = [
  http.get('/api/notifications/unread-count', async ({ request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const notificationsStore = mailbox(user.id);
    const unreadCount = notificationsStore.filter((item) => !item.isRead).length;
    return HttpResponse.json({ data: { unreadCount } });
  }),

  http.get('/api/notifications', async ({ request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const notificationsStore = mailbox(user.id);
    const url = new URL(request.url);
    const status = url.searchParams.get('status') ?? 'all';
    const category = url.searchParams.get('category')?.trim() ?? '';
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20);

    const filtered = notificationsStore
      .filter((item) => {
        if (status === 'unread' && item.isRead) return false;
        if (status === 'read' && !item.isRead) return false;
        if (category && item.category !== category) return false;
        if (
          keyword &&
          !item.title.toLowerCase().includes(keyword) &&
          !item.content.toLowerCase().includes(keyword)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    const start = (page - 1) * pageSize;
    const unreadCount = notificationsStore.filter((item) => !item.isRead).length;
    return HttpResponse.json({
      data: {
        records: filtered.slice(start, start + pageSize),
        total: filtered.length,
        unreadCount,
      },
    });
  }),

  http.post('/api/notifications/read-all', async ({ request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const notificationsStore = mailbox(user.id);
    let updated = 0;
    const timestamp = nowIso();
    for (const item of notificationsStore) {
      if (!item.isRead) {
        item.isRead = true;
        item.readAt = timestamp;
        updated += 1;
      }
    }
    return HttpResponse.json({ data: { updated } });
  }),

  http.post('/api/notifications/:id/read', async ({ params, request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const notificationsStore = mailbox(user.id);
    const target = notificationsStore.find((item) => item.id === params.id);
    if (!target) return fail(404, 'NOTIFICATION_NOT_FOUND', '通知不存在');
    if (!target.isRead) {
      target.isRead = true;
      target.readAt = nowIso();
    }
    return HttpResponse.json({ data: target });
  }),

  http.delete('/api/notifications/:id', async ({ params, request }) => {
    const user = await checkMockSession(request);
    if (user instanceof Response) return user;
    const notificationsStore = mailbox(user.id);
    const index = notificationsStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'NOTIFICATION_NOT_FOUND', '通知不存在');
    notificationsStore.splice(index, 1);
    return HttpResponse.json({ data: { deleted: true } });
  }),

  http.get('/api/admin/announcements/recipients/:scope', async ({ request, params }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Announcement', 'manage');
    if (denial) return denial;
    const search = new URL(request.url).searchParams;
    const keyword = search.get('keyword')?.trim().toLowerCase() ?? '';
    const pageSize = Math.min(100, Math.max(1, Number(search.get('pageSize')) || 20));
    const offset = (Math.max(1, Number(search.get('page')) || 1) - 1) * pageSize;
    const options =
      params.scope === 'roles'
        ? rolesStore.map((role) => ({ value: role.id, label: role.name }))
        : usersStore
            .filter((user) => user.enabled && scope.owns(user.id))
            .map((user) => ({ value: user.id, label: `${user.displayName} (${user.username})` }));
    const matches = options.filter((option) => option.label.toLowerCase().includes(keyword));
    return HttpResponse.json({
      data: { records: matches.slice(offset, offset + pageSize), total: matches.length },
    });
  }),

  http.get('/api/admin/announcements', async ({ request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Announcement', 'manage');
    if (denial) return denial;
    const url = new URL(request.url);
    const category = url.searchParams.get('category')?.trim() ?? '';
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20);

    const filtered = announcementsStore
      .filter((item) => {
        if (!scope.owns(item.senderId)) return false;
        if (category && item.category !== category) return false;
        if (
          keyword &&
          !item.title.toLowerCase().includes(keyword) &&
          !item.content.toLowerCase().includes(keyword)
        ) {
          return false;
        }
        return true;
      })
      .map((item) => ({
        ...item,
        readCount: [...mailboxes.values()]
          .flat()
          .filter((n) => n.announcementId === item.id && n.isRead).length,
      }));

    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: {
        records: filtered.slice(start, start + pageSize),
        total: filtered.length,
      },
    });
  }),

  http.post('/api/admin/announcements', async ({ request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Announcement', 'manage');
    if (denial) return denial;
    const body = (await request.json()) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const category =
      typeof body.category === 'string' && body.category.trim()
        ? body.category.trim()
        : 'announcement';
    const rawScope = typeof body.targetScope === 'string' ? body.targetScope.trim() : 'all';
    const targetScope: AnnouncementTargetScope =
      rawScope === 'roles' || rawScope === 'departments' || rawScope === 'users' ? rawScope : 'all';
    const targetIds = Array.isArray(body.targetIds)
      ? body.targetIds.filter((item): item is string => typeof item === 'string')
      : [];
    const linkUrl =
      typeof body.linkUrl === 'string' && body.linkUrl.trim() ? body.linkUrl.trim() : null;

    if (!title || !content) {
      return fail(400, 'VALIDATION_FAILED', '公告标题与内容不能为空');
    }

    const key = receiptKey(request, 'publish-announcement');
    const fingerprint = JSON.stringify([
      title,
      content,
      category,
      targetScope,
      [...new Set(targetIds)].sort(),
      linkUrl,
    ]);
    const receipt = writeReceipts.get(key);
    if (receipt) {
      if (receipt.fingerprint !== fingerprint)
        return fail(409, 'OPERATION_CONTENT_CHANGED', '操作内容已变化');
      const original = announcementsStore.find(
        (announcement) => announcement.id === receipt.resourceId,
      );
      return original
        ? HttpResponse.json({ data: original }, { status: 201 })
        : fail(410, 'OPERATION_RESOURCE_REMOVED', '对应记录已删除');
    }
    const deptSubtree =
      targetScope === 'departments' ? getMockDepartmentSubtreeIds(targetIds) : null;
    if (targetScope === 'users' && targetIds.some((id) => !scope.owns(id))) return scopeDenied();
    if (targetScope === 'departments' && targetIds.some((id) => !scope.inDept(id)))
      return scopeDenied();
    const recipients = (
      targetScope === 'all'
        ? usersStore.filter((u) => u.enabled)
        : targetScope === 'roles'
          ? usersStore.filter((u) => u.enabled && targetIds.includes(u.roleId))
          : targetScope === 'departments'
            ? usersStore.filter(
                (u) => u.enabled && u.departmentId && deptSubtree!.has(u.departmentId),
              )
            : usersStore.filter((u) => u.enabled && targetIds.includes(u.id))
    ).filter((u) => scope.owns(u.id));

    if (!recipients.length) {
      return fail(400, 'ANNOUNCEMENT_NO_RECIPIENTS', '未匹配到可接收该公告的活跃用户');
    }

    const createdAt = nowIso();
    const id = nextMockId('announcement');
    const created: AnnouncementItem = {
      id,
      title,
      content,
      category,
      targetScope,
      targetIds,
      linkUrl,
      senderId: scope.user?.id ?? null,
      senderName: scope.user?.displayName ?? '',
      recipientCount: recipients.length,
      readCount: 0,
      createdAt,
    };
    if (key) writeReceipts.set(key, { fingerprint, resourceId: id });
    announcementsStore.unshift(created);
    for (const recipient of recipients)
      mailbox(recipient.id).unshift({
        id: nextMockId('notif'),
        announcementId: id,
        category,
        title,
        content,
        linkUrl,
        senderName: created.senderName,
        isRead: false,
        readAt: null,
        createdAt,
      });
    return HttpResponse.json({ data: created }, { status: 201 });
  }),

  http.delete('/api/admin/announcements/:id', async ({ params, request }) => {
    const denial = await mockAccess(request, 'Announcement', 'manage');
    if (denial) return denial;
    const scope = await scopeForSession();
    const index = announcementsStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'ANNOUNCEMENT_NOT_FOUND', '公告不存在');
    if (!scope.owns(announcementsStore[index]!.senderId)) return scopeDenied();
    const [removed] = announcementsStore.splice(index, 1);
    for (const notificationsStore of mailboxes.values())
      for (let i = notificationsStore.length - 1; i >= 0; i -= 1) {
        if (notificationsStore[i]?.announcementId === removed!.id) {
          notificationsStore.splice(i, 1);
        }
      }
    return HttpResponse.json({ data: { deleted: true } });
  }),

  // --- Files Storage ---

  http.get('/api/files', async ({ request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'File', 'manage');
    if (denial) return denial;
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const category = url.searchParams.get('category')?.trim() ?? '';
    const mimePrefix = url.searchParams.get('mimePrefix')?.trim().toLowerCase() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20);

    const filtered = filesStore.filter((item) => {
      if (!scope.owns(item.uploaderId)) return false;
      if (category && item.category !== category) return false;
      if (mimePrefix && !item.mimeType.toLowerCase().startsWith(mimePrefix)) return false;
      if (
        keyword &&
        !item.originalName.toLowerCase().includes(keyword) &&
        !item.uploaderName.toLowerCase().includes(keyword) &&
        !item.mimeType.toLowerCase().includes(keyword)
      ) {
        return false;
      }
      return true;
    });

    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      data: {
        records: filtered.slice(start, start + pageSize),
        total: filtered.length,
      },
    });
  }),

  http.post('/api/files/upload', async ({ request }) => {
    const caller = await checkMockSession(request);
    if (caller instanceof Response) return caller;
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return fail(400, 'FILE_REQUIRED', '请选择需要上传的文件');
    }
    const mimeType = (file.type || 'application/octet-stream').toLowerCase();
    const policy = readMockSettings().upload;
    if (file.size > policy.maxFileSizeMb * 1024 * 1024)
      return fail(413, 'FILE_TOO_LARGE', '文件超过上传上限');
    if (!policy.allowedMimeTypes.includes(mimeType)) {
      return fail(400, 'FILE_TYPE_NOT_ALLOWED', `不支持的文件类型：${mimeType}`);
    }
    const rawCategory = formData.get('category');
    const category =
      typeof rawCategory === 'string' && rawCategory.trim()
        ? rawCategory.trim()
        : mimeType.startsWith('image/')
          ? 'image'
          : 'document';
    const key = receiptKey(request, 'upload-file');
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    const sha256 = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    const fingerprint = JSON.stringify([file.name, mimeType, category, sha256]);
    const receipt = writeReceipts.get(key);
    if (receipt) {
      if (receipt.fingerprint !== fingerprint)
        return fail(409, 'OPERATION_CONTENT_CHANGED', '操作内容已变化');
      const original = filesStore.find((stored) => stored.id === receipt.resourceId);
      return original
        ? HttpResponse.json({ data: original }, { status: 201 })
        : fail(410, 'OPERATION_RESOURCE_REMOVED', '对应记录已删除');
    }
    const id = `file-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    const record: StoredFile = {
      id,
      storageDriver: 'local',
      originalName: file.name || 'untitled',
      mimeType,
      sizeBytes: file.size,
      sha256,
      category,
      uploaderId: caller.id,
      uploaderName: caller.displayName,
      url: `/api/files/${id}/content`,
      downloadUrl: `/api/files/${id}/content?download=1`,
      createdAt: nowIso(),
    };
    if (key) writeReceipts.set(key, { fingerprint, resourceId: id });
    fileBlobsStore.set(id, file);
    filesStore.unshift(record);
    return HttpResponse.json({ data: record }, { status: 201 });
  }),

  http.get('/api/files/:id/content', async ({ params, request }) => {
    const scope = await scopeForSession();
    if (!scope.session || scope.session.expiresAt <= Date.now())
      return fail(401, 'UNAUTHORIZED', '登录状态已失效');
    // AI modified: browser navigation can omit the context, while a fetched preview belongs to its requesting tab.
    const supplied = request.headers.get('X-Auth-Context');
    if (supplied !== null && supplied.trim() !== scope.session.authContext)
      return fail(409, 'AUTH_CONTEXT_MISMATCH', '登录状态已变化');
    const record = filesStore.find((item) => item.id === params.id);
    if (!record) return fail(404, 'FILE_NOT_FOUND', '文件不存在');
    if (!scope.owns(record.uploaderId)) return scopeDenied();
    // AI modified: starter records serve real contents so desktop and mobile previews can open them.
    const fixture = record.id === 'file-starter-image' ? sampleImage : samplePdf;
    const blob = fileBlobsStore.get(record.id) ?? (await (await fetch(fixture)).blob());
    return new HttpResponse(blob, {
      status: 200,
      headers: {
        'Content-Type': record.mimeType,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }),

  http.delete('/api/files/:id', async ({ params, request }) => {
    const denial = await mockAccess(request, 'File', 'manage');
    if (denial) return denial;
    const scope = await scopeForSession();
    const index = filesStore.findIndex((item) => item.id === params.id);
    if (index === -1) return fail(404, 'FILE_NOT_FOUND', '文件不存在');
    if (!scope.owns(filesStore[index]!.uploaderId)) return scopeDenied();
    filesStore.splice(index, 1);
    fileBlobsStore.delete(String(params.id));
    return HttpResponse.json({ data: { deleted: true } });
  }),

  // --- Departments ---
];
