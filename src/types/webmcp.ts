// AI modified: describe only the browser capabilities used by this app, including older hosts.
export interface WebMcpToolResult {
  content: { type: 'text'; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface WebMcpClient {
  signal?: AbortSignal;
  requestUserInteraction?: <T>(callback: () => Promise<T> | T) => Promise<T>;
}

export interface WebMcpRegisteredTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint: boolean; idempotentHint?: boolean; untrustedContentHint?: boolean };
  execute(input: unknown, client?: WebMcpClient): Promise<WebMcpToolResult>;
}

export interface WebMcpRegistrationHandle {
  unregister(): void;
}

export interface WebMcpModelContext {
  registerTool(
    tool: WebMcpRegisteredTool,
    options?: { signal: AbortSignal },
  ): void | WebMcpRegistrationHandle | Promise<void | WebMcpRegistrationHandle>;
  unregisterTool?(name: string): void;
}

declare global {
  interface Document {
    readonly modelContext?: WebMcpModelContext;
  }
  interface Navigator {
    readonly modelContext?: WebMcpModelContext;
  }
}
