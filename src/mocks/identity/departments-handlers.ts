import { mockAccess } from './settings';
import { http, HttpResponse } from 'msw/http';
import type { DepartmentRecord } from '@/api/departments/contracts';
import {
  nowIso,
  departmentsStore,
  getMockDepartmentSubtreeIds,
  resolveMockLeader,
  buildMockDepartmentTree,
  usersStore,
  fail,
  saveDirectory,
  scopeForSession,
  scopeDenied,
} from './state';

export const departmentsHandlers = [
  http.get('/api/departments/tree', async ({ request }) => {
    const denial = await mockAccess(request);
    if (denial) return denial;
    const scope = await scopeForSession();
    const url = new URL(request.url);
    const includeDisabled =
      url.searchParams.get('includeDisabled') === '1' ||
      url.searchParams.get('includeDisabled') === 'true';
    return HttpResponse.json({ data: buildMockDepartmentTree(includeDisabled, scope) });
  }),

  http.get('/api/departments/:id/users', async ({ params, request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'read');
    if (denial) return denial;
    const url = new URL(request.url);
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20);
    const deptId = String(params.id);
    const includeChildrenParam = url.searchParams.get('includeChildren');
    const includeChildren = includeChildrenParam !== '0' && includeChildrenParam !== 'false';
    const isAll = deptId === 'all';
    const isUnassigned = deptId === 'unassigned';
    const allowedDeptIds =
      isAll || isUnassigned
        ? null
        : includeChildren
          ? getMockDepartmentSubtreeIds([deptId])
          : new Set([deptId]);

    if (!isAll && !isUnassigned && !scope.inDept(deptId)) return scopeDenied();
    const filtered = usersStore.filter((user) => {
      if (!scope.owns(user.id)) return false;
      if (isUnassigned && user.departmentId !== null) return false;
      if (allowedDeptIds && (!user.departmentId || !allowedDeptIds.has(user.departmentId))) {
        return false;
      }
      if (keyword) {
        const hay = `${user.username} ${user.displayName} ${user.email ?? ''}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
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

  http.post('/api/departments/members/transfer', async ({ request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'manage');
    if (denial) return denial;
    const body = (await request.json()) as Record<string, unknown>;
    const userIds = Array.isArray(body.userIds)
      ? Array.from(new Set(body.userIds.filter((item): item is string => typeof item === 'string')))
      : [];
    if (!userIds.length) {
      return fail(400, 'VALIDATION_FAILED', '请选择至少一名成员');
    }
    const targetDepartmentId =
      typeof body.targetDepartmentId === 'string' && body.targetDepartmentId.trim()
        ? body.targetDepartmentId.trim()
        : null;
    if (scope.self || !scope.inDept(targetDepartmentId) || userIds.some((id) => !scope.owns(id)))
      return scopeDenied();
    const targetDept = targetDepartmentId
      ? departmentsStore.find((d) => d.id === targetDepartmentId)
      : null;
    if (targetDepartmentId && !targetDept) {
      return fail(400, 'DEPARTMENT_NOT_FOUND', '目标部门不存在');
    }
    let updatedCount = 0;
    for (let i = 0; i < usersStore.length; i += 1) {
      const current = usersStore[i];
      if (current && userIds.includes(current.id)) {
        usersStore[i] = {
          ...current,
          departmentId: targetDept?.id ?? null,
          departmentName: targetDept?.name ?? null,
          updatedAt: nowIso(),
        };
        updatedCount += 1;
      }
    }
    await saveDirectory();
    return HttpResponse.json(
      {
        data: {
          updatedCount,
          targetDepartmentId: targetDept?.id ?? null,
          targetDepartmentName: targetDept?.name ?? null,
        },
      },
      { status: 201 },
    );
  }),

  http.post('/api/departments', async ({ request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'manage');
    if (denial) return denial;
    const body = (await request.json()) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!code || !name) {
      return fail(400, 'VALIDATION_FAILED', '部门编码和名称不能为空');
    }
    const parentId =
      typeof body.parentId === 'string' && body.parentId.trim() ? body.parentId.trim() : null;
    const leaderUserId =
      typeof body.leaderUserId === 'string' && body.leaderUserId.trim()
        ? body.leaderUserId.trim()
        : null;
    if (scope.self || !scope.inDept(parentId) || (leaderUserId && !scope.owns(leaderUserId)))
      return scopeDenied();
    const leader = resolveMockLeader(leaderUserId);
    const leaderName = leader
      ? leader.displayName
      : typeof body.leaderName === 'string'
        ? body.leaderName.trim()
        : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const sortOrder = Number.isFinite(Number(body.sortOrder))
      ? Math.trunc(Number(body.sortOrder))
      : 0;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;

    if (departmentsStore.some((d) => d.code === code)) {
      return fail(409, 'DEPARTMENT_CODE_EXISTS', '部门编码已存在', { code: '部门编码已存在' });
    }
    const created: DepartmentRecord = {
      id: `dept-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      parentId,
      code,
      name,
      leaderUserId,
      leaderName,
      leader,
      sortOrder,
      enabled,
      description,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    departmentsStore.push(created);
    await saveDirectory();
    return HttpResponse.json({ data: created }, { status: 201 });
  }),

  http.patch('/api/departments/:id/reorder', async ({ params, request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'manage');
    if (denial) return denial;
    const target = departmentsStore.find((d) => d.id === params.id);
    if (!target) return fail(404, 'DEPARTMENT_NOT_FOUND', '部门不存在');
    const body = (await request.json()) as Record<string, unknown>;
    const direction = body.direction;
    if (direction !== 'up' && direction !== 'down') {
      return fail(400, 'VALIDATION_FAILED', '排序方向仅支持 up 或 down');
    }
    const siblings = departmentsStore
      .filter((d) => d.parentId === target.parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
    if (scope.self || !scope.inDept(target.id) || siblings.some((d) => !scope.inDept(d.id)))
      return scopeDenied();
    const idx = siblings.findIndex((d) => d.id === target.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx !== -1 && swapIdx >= 0 && swapIdx < siblings.length) {
      const reordered = [...siblings];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(swapIdx, 0, moved!);
      reordered.forEach((dept, orderIndex) => {
        const storeIdx = departmentsStore.findIndex((item) => item.id === dept.id);
        if (storeIdx !== -1) {
          departmentsStore[storeIdx] = {
            ...departmentsStore[storeIdx]!,
            sortOrder: (orderIndex + 1) * 10,
            updatedAt: nowIso(),
          };
        }
      });
    }
    await saveDirectory();
    const refreshed = departmentsStore.find((d) => d.id === target.id)!;
    return HttpResponse.json({
      data: { ...refreshed, leader: resolveMockLeader(refreshed.leaderUserId) },
    });
  }),

  http.patch('/api/departments/:id', async ({ params, request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'manage');
    if (denial) return denial;
    const index = departmentsStore.findIndex((d) => d.id === params.id);
    if (index === -1) return fail(404, 'DEPARTMENT_NOT_FOUND', '部门不存在');
    const current = departmentsStore[index]!;
    const body = (await request.json()) as Record<string, unknown>;
    const parentId =
      body.parentId === undefined
        ? current.parentId
        : typeof body.parentId === 'string' && body.parentId.trim()
          ? body.parentId.trim()
          : null;
    if (parentId) {
      const subtree = getMockDepartmentSubtreeIds([current.id]);
      if (subtree.has(parentId)) {
        return fail(400, 'DEPARTMENT_CYCLE_FORBIDDEN', '不能将上级部门设置为自身或子部门');
      }
    }
    const hasLeaderUserId = 'leaderUserId' in body;
    const leaderUserId = hasLeaderUserId
      ? typeof body.leaderUserId === 'string' && body.leaderUserId.trim()
        ? body.leaderUserId.trim()
        : null
      : (current.leaderUserId ?? null);
    if (
      scope.self ||
      !scope.inDept(current.id) ||
      (leaderUserId && !scope.owns(leaderUserId)) ||
      (parentId !== current.parentId &&
        (!scope.inDept(parentId) ||
          [...getMockDepartmentSubtreeIds([current.id])].some((id) => !scope.inDept(id))))
    )
      return scopeDenied();
    const leader = resolveMockLeader(leaderUserId);
    const leaderName = hasLeaderUserId
      ? (leader?.displayName ?? '')
      : typeof body.leaderName === 'string'
        ? body.leaderName.trim()
        : current.leaderName;

    const nextName = typeof body.name === 'string' ? body.name.trim() : current.name;
    if (!nextName) {
      return fail(400, 'VALIDATION_FAILED', '部门名称不能为空', { name: '部门名称不能为空' });
    }
    const updated: DepartmentRecord = {
      ...current,
      parentId,
      name: nextName,
      leaderUserId,
      leaderName,
      leader,
      description:
        typeof body.description === 'string' ? body.description.trim() : current.description,
      sortOrder: Number.isFinite(Number(body.sortOrder))
        ? Math.trunc(Number(body.sortOrder))
        : current.sortOrder,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      updatedAt: nowIso(),
    };
    departmentsStore[index] = updated;
    for (let i = 0; i < usersStore.length; i += 1) {
      if (usersStore[i]?.departmentId === updated.id) {
        usersStore[i] = { ...usersStore[i]!, departmentName: updated.name };
      }
    }
    await saveDirectory();
    return HttpResponse.json({ data: updated });
  }),

  http.delete('/api/departments/:id', async ({ params, request }) => {
    const scope = await scopeForSession();
    const denial = await mockAccess(request, 'Department', 'manage');
    if (denial) return denial;
    const index = departmentsStore.findIndex((d) => d.id === params.id);
    if (index === -1) return fail(404, 'DEPARTMENT_NOT_FOUND', '部门不存在');
    const target = departmentsStore[index]!;
    if (scope.self || !scope.inDept(target.id)) return scopeDenied();
    if (departmentsStore.some((d) => d.parentId === target.id)) {
      return fail(409, 'DEPARTMENT_HAS_CHILDREN', '该部门下仍有子部门，请先移除子部门后再删除');
    }
    if (usersStore.some((u) => u.departmentId === target.id)) {
      return fail(409, 'DEPARTMENT_IN_USE', '该部门仍有关联用户，请先调整用户部门后再删除');
    }
    departmentsStore.splice(index, 1);
    await saveDirectory();
    return HttpResponse.json({ data: { deleted: true } });
  }),
];
