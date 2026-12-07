import type {
  WebMcpModelContext,
  WebMcpRegisteredTool,
  WebMcpRegistrationHandle,
} from '@/types/webmcp';
import { reportClientError } from '../use-error-reporter';

export function resolveModelContext({
  doc = globalThis.document,
  nav = globalThis.navigator,
}: {
  doc?: Pick<Document, 'modelContext'> | null;
  nav?: Pick<Navigator, 'modelContext'> | null;
} = {}) {
  for (const host of [doc, nav]) {
    try {
      const context = host?.modelContext;
      if (typeof context?.registerTool === 'function') return context;
    } catch {
      // AI modified: a browser policy may deny access to an otherwise present API.
    }
  }
  return null;
}

export function registerNativeTool(
  context: WebMcpModelContext,
  tool: WebMcpRegisteredTool,
  signal: AbortSignal,
  onFailure: () => void,
) {
  let handle: WebMcpRegistrationHandle | void;
  let hasFailed = false;
  let isPending = false;

  function failed(error: unknown) {
    hasFailed = true;
    isPending = false;
    if (signal.aborted) return;
    reportClientError(error, 'webmcp.register', tool.name);
    onFailure();
  }
  function unregisterHandle(registration: WebMcpRegistrationHandle) {
    try {
      registration.unregister();
    } catch (error) {
      reportClientError(error, 'webmcp.unregister', tool.name);
    }
  }
  function unregisterByName() {
    if (!context.unregisterTool) return;
    try {
      context.unregisterTool(tool.name);
    } catch {
      // A host with both APIs may already have removed the tool on abort.
    }
  }
  signal.addEventListener(
    'abort',
    () => {
      if (isPending) return;
      if (handle) unregisterHandle(handle);
      else if (!hasFailed) unregisterByName();
    },
    { once: true },
  );

  try {
    const registration = context.registerTool(tool, { signal });
    if (registration && 'then' in registration) {
      isPending = true;
      void registration.then((resolved) => {
        isPending = false;
        handle = resolved;
        if (!signal.aborted) return;
        if (resolved) unregisterHandle(resolved);
        else unregisterByName();
      }, failed);
    } else {
      handle = registration;
    }
  } catch (error) {
    failed(error);
  }
}
