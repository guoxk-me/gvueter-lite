import type { TableQuery, TableRequest } from '@/components/table';
import { t } from '@/locales';

export interface ProjectRecord {
  id: string;
  name: string;
  owner: string;
  department: string;
  isActive: boolean;
  updatedAt: string;
}
export interface ProjectSearch {
  keyword: string;
  activeOnly: boolean;
}
const projects: ProjectRecord[] = Array.from({ length: 36 }, (_, index) => ({
  id: `PRJ-${String(index + 1).padStart(3, '0')}`,
  name: `${['客户服务平台', '运营数据看板', '知识库建设', '审批流程优化', '移动工作台', '资源管理中心'][index % 6]}${index < 6 ? '' : ` · 第 ${Math.floor(index / 6) + 1} 期`}`,
  owner: ['林安', '陈晨', '周宁', '许言'][index % 4]!,
  department: ['产品团队', '运营团队', '技术团队'][index % 3]!,
  isActive: index % 4 !== 3,
  updatedAt: `2026-11-${String(17 - (index % 14)).padStart(2, '0')}`,
}));

// AI modified: imported demo records follow the same account isolation as row status edits.
function importedProjects(accountId: string): ProjectRecord[] {
  return JSON.parse(sessionStorage.getItem('gvueter-lite:project-imports:' + accountId) ?? '[]');
}
export function importProjects(
  accountId: string,
  rows: (Omit<ProjectRecord, 'updatedAt'> & { rowNumber: number })[],
) {
  const imported = importedProjects(accountId);
  // AI modified: a newly imported project can reuse the identifier of a deleted demo record.
  const removed = new Set(removedProjectIds(accountId));
  const ids = new Set(
    [...projects.filter((project) => !removed.has(project.id)), ...imported].map(
      (project) => project.id,
    ),
  );
  const errors: { rowNumber: number; field: string; message: string }[] = [];
  for (const { rowNumber, ...project } of rows) {
    if (ids.has(project.id)) {
      errors.push({ rowNumber, field: 'id', message: t('imports.duplicate') });
      continue;
    }
    ids.add(project.id);
    imported.unshift({ ...project, updatedAt: new Date().toISOString().slice(0, 10) });
  }
  sessionStorage.setItem('gvueter-lite:project-imports:' + accountId, JSON.stringify(imported));
  return {
    total: rows.length,
    created: rows.length - errors.length,
    failed: errors.length,
    errors,
  };
}
function projectStatuses(accountId: string): Record<string, boolean> {
  const saved: unknown = JSON.parse(
    sessionStorage.getItem(`gvueter-lite:project-statuses:${accountId}`) ?? '{}',
  );
  if (!saved || typeof saved !== 'object' || Array.isArray(saved))
    throw new Error(t('pages.tables.basic.loadStatusFailed'));
  return Object.fromEntries(
    Object.entries(saved).filter(
      (entry): entry is [string, boolean] => typeof entry[1] === 'boolean',
    ),
  );
}

export function setProjectActivity(
  accountId: string,
  ids: readonly (string | number)[],
  isActive: boolean,
) {
  const statuses = projectStatuses(accountId);
  const available = [...projects, ...importedProjects(accountId)];
  for (const id of ids) {
    if (typeof id !== 'string' || !available.some((project) => project.id === id))
      throw new Error(t('pages.tables.basic.listChangedReselect'));
    statuses[id] = isActive;
  }
  try {
    sessionStorage.setItem(`gvueter-lite:project-statuses:${accountId}`, JSON.stringify(statuses));
  } catch {
    throw new Error(t('pages.tables.basic.saveStatusFailed'));
  }
}

// AI modified: demo deletions belong to the signed-in account just like imports and status edits.
function removedProjectIds(accountId: string): string[] {
  const saved: unknown = JSON.parse(
    sessionStorage.getItem('gvueter-lite:removed-projects:' + accountId) ?? '[]',
  );
  return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
}
export function removeProject(accountId: string, id: string) {
  const removed = new Set(removedProjectIds(accountId));
  const imported = importedProjects(accountId).filter((project) => project.id !== id);
  const statuses = projectStatuses(accountId);
  delete statuses[id];
  sessionStorage.setItem('gvueter-lite:project-imports:' + accountId, JSON.stringify(imported));
  sessionStorage.setItem('gvueter-lite:project-statuses:' + accountId, JSON.stringify(statuses));
  removed.add(id);
  sessionStorage.setItem(
    'gvueter-lite:removed-projects:' + accountId,
    JSON.stringify([...removed]),
  );
}
export function projectQuery(
  identity: string,
  request: TableRequest<ProjectSearch, undefined>,
  accountId = identity,
): TableQuery<ProjectRecord> {
  return {
    queryKey: [identity, 'project-table', request],
    queryFn: async ({ signal }) => {
      signal.throwIfAborted();
      const keyword = request.search.keyword.trim().toLocaleLowerCase();
      const statuses = projectStatuses(accountId);
      const removed = new Set(removedProjectIds(accountId));
      const matches = [
        ...importedProjects(accountId),
        ...projects.filter((project) => !removed.has(project.id)),
      ]
        .map((project) => ({ ...project, isActive: statuses[project.id] ?? project.isActive }))
        .filter(
          (project) =>
            (!request.search.activeOnly || project.isActive) &&
            `${project.id} ${project.name} ${project.owner}`.toLocaleLowerCase().includes(keyword),
        );
      const field = request.sort?.field;
      if (field === 'name' || field === 'updatedAt')
        matches.sort(
          (left, right) =>
            left[field].localeCompare(right[field], 'zh-CN') *
            (request.sort?.direction === 'desc' ? -1 : 1),
        );
      return {
        records: matches.slice(
          (request.page - 1) * request.pageSize,
          request.page * request.pageSize,
        ),
        total: matches.length,
      };
    },
  };
}
