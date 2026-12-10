export interface ClientErrorReport {
  errorId: string;
  source: string;
  message: string;
  stack: string;
  routePath: string;
  componentName: string;
  timestamp: string;
}
type ClientErrorReporter = (report: Readonly<ClientErrorReport>) => void | Promise<void>;
const recentErrors: ClientErrorReport[] = [];
let reporter: ClientErrorReporter | undefined;
export function setClientErrorReporter(handler?: ClientErrorReporter) {
  reporter = handler;
}
export function getRecentClientErrors() {
  return recentErrors.map((report) => ({ ...report }));
}
export function reportClientError(error: unknown, source: string, componentName = '') {
  // AI modified: exclude query strings and application state from the diagnostics buffer.
  const report: ClientErrorReport = {
    errorId:
      globalThis.crypto?.randomUUID?.() ??
      Date.now().toString(36) + Math.random().toString(36).slice(2),
    source,
    componentName,
    timestamp: new Date().toISOString(),
    routePath: globalThis.location?.pathname ?? '',
    message:
      error instanceof Error
        ? error.message.slice(0, 1000)
        : typeof error === 'string'
          ? error.slice(0, 1000)
          : 'Unknown error',
    stack: error instanceof Error ? (error.stack ?? '').slice(0, 8000) : '',
  };
  recentErrors.push(report);
  if (recentErrors.length > 20) recentErrors.shift();
  const handler = reporter;
  if (handler) {
    void Promise.resolve()
      .then(() => handler({ ...report }))
      .catch(() => {});
  } else if (import.meta.env.DEV) {
    console.error(`[${source}]`, error);
  }
  return report;
}
