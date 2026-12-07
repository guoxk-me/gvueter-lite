import { z } from 'zod';
import type { WebMcpToolResult } from '@/types/webmcp';

export function webMcpInputSchema(schema: z.ZodObject) {
  const jsonSchema = z.toJSONSchema(schema, { io: 'input' });
  delete jsonSchema.$schema;
  return jsonSchema;
}

export function toolSuccess(payload: unknown): WebMcpToolResult {
  const text = JSON.stringify(payload ?? null);
  // AI modified: detach reactive objects before handing them to a browser or extension.
  const snapshot: unknown = JSON.parse(text);
  return {
    content: [{ type: 'text', text }],
    ...(snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)
      ? { structuredContent: snapshot as Record<string, unknown> }
      : {}),
  };
}

export function toolError(code: string, message: string): WebMcpToolResult {
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify({ error: { code, message } }) }],
  };
}
