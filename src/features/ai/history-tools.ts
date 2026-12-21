import { z } from 'zod';
import { getRun, searchRuns } from '@/api/ai';
import type { ToolRegistry } from '@/composables/agent-tools/registry';

// AI modified: a historical run is reference material. Never pass receipt IDs or prior approvals to the model.
export function registerHistoryTools(registry: ToolRegistry) {
  registry.register({
    name: 'ai_search_history',
    description:
      'Search your own previous tasks by keyword, tool or age. Excludes the current run.',
    risk: 'read',
    inputSchema: z.strictObject({
      query: z.string().max(200).optional(),
      toolName: z.string().optional(),
      days: z.int().min(1).max(3650).optional(),
      limit: z.int().min(1).max(20).default(8),
    }),
    async execute({ query, toolName, days, limit }, { signal, runId }) {
      const { records } = await searchRuns(
        { q: query || undefined, toolName, days, pageSize: limit + 1 },
        signal,
      );
      return records
        .filter((run) => run.id !== runId)
        .slice(0, limit)
        .map(({ id, title, goal, summary, startedAt, tools, status }) => ({
          id,
          title,
          goal,
          summary,
          startedAt,
          tools,
          status,
        }));
    },
  });
  registry.register({
    name: 'ai_get_run',
    description:
      'Inspect a past task and its tool inputs. Verify current records before proposing changes.',
    risk: 'read',
    inputSchema: z.strictObject({ runId: z.string().min(1) }),
    async execute({ runId }, { signal }) {
      const run = await getRun(runId, signal);
      return {
        goal: run.goal,
        summary: run.summary,
        steps: run.steps.map((step) => ({
          tool: step.toolName,
          status: step.status,
          arguments: step.arguments,
        })),
      };
    },
  });
}
