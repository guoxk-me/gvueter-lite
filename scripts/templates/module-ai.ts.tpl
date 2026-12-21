import { z } from 'zod';
import type { ToolRegistry } from '@/composables/agent-tools/registry';
import { listRecords } from '@/api/__NAME__';

// AI modified: keep the route permission and query scope. Review fields before sharing more with a model.
export default function install(registry: ToolRegistry, canOpen: (name: string) => boolean) {
  registry.register({
    name: '__TOOL_NAME__',
    description: __DESCRIPTION__,
    risk: 'read',
    canUse: () => canOpen('__NAME__'),
    inputSchema: z.strictObject({page:z.int().min(1).max(10000).default(1),pageSize:z.int().min(1).max(50).default(20),__FILTERS__}),
    async execute({page,pageSize__FILTER_ARGS__},{signal}) {
      const {records,total}=await listRecords(page,pageSize,signal__QUERY__);
      return {total,ids:records.map(record=>record.id)};
    },
  });
}
