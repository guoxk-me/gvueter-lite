import type { TableQuery, TableRequest } from '@/components/table';

export interface ExampleProject {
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
export type PreviewState = 'normal' | 'empty' | 'error' | 'slow';
const projects: ExampleProject[] = Array.from({ length: 36 }, (_, index) => ({
  id: `PRJ-${String(index + 1).padStart(3, '0')}`,
  name: `${['客户服务平台', '运营数据看板', '知识库建设', '审批流程优化', '移动工作台', '资源管理中心'][index % 6]}${index < 6 ? '' : ` · 第 ${Math.floor(index / 6) + 1} 期`}`,
  owner: ['林安', '陈晨', '周宁', '许言'][index % 4]!,
  department: ['产品团队', '运营团队', '技术团队'][index % 3]!,
  isActive: index % 4 !== 3,
  updatedAt: `2026-11-${String(17 - (index % 14)).padStart(2, '0')}`,
}));

// AI modified: local example queries exercise the shared table contract without contacting business APIs.
export function projectQuery(
  identity: string,
  request: TableRequest<ProjectSearch, PreviewState>,
): TableQuery<ExampleProject> {
  return {
    queryKey: [identity, 'table-example', request],
    queryFn: async ({ signal }) => {
      await new Promise<void>((resolve, reject) => {
        if (signal.aborted) {
          reject(signal.reason);
          return;
        }
        const abort = () => {
          clearTimeout(timer);
          reject(signal.reason);
        };
        const timer = setTimeout(
          () => {
            signal.removeEventListener('abort', abort);
            resolve();
          },
          request.context === 'slow' ? 1600 : 250,
        );
        signal.addEventListener('abort', abort, { once: true });
      });
      if (request.context === 'error') throw new Error('示例加载失败，请切回正常数据后重试。');
      if (request.context === 'empty') return { records: [], total: 0 };
      const keyword = request.search.keyword.trim().toLocaleLowerCase();
      const matches = projects.filter(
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
