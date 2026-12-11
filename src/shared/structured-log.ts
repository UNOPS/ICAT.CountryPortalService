/**
 * Single-line JSON logging for Cloud Run.
 *
 * Cloud Logging turns each JSON line written to stdout/stderr into one entry,
 * with the object as its jsonPayload and `severity` promoted to the entry's severity.
 * Writing one line per event keeps a stack trace in a single entry, instead of one
 * entry per line, and lets Error Reporting group it.
 */

export type LogSeverity = 'DEBUG' | 'INFO' | 'NOTICE' | 'WARNING' | 'ERROR' | 'CRITICAL';

/** Makes Error Reporting pick up an entry even when it has no stack trace. */
export const REPORTED_ERROR_EVENT_TYPE =
  'type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent';

const MAX_TEXT_LENGTH = 2000;
const MAX_CAUSE_DEPTH = 3;

export function logStructured(
  severity: LogSeverity,
  message: string,
  fields: Record<string, unknown> = {},
): void {
  const entry = { ...fields, severity, message, timestamp: new Date().toISOString() };
  let line: string;
  try {
    line = JSON.stringify(entry);
  } catch {
    // A circular or BigInt field must never turn a log call into a crash.
    line = JSON.stringify({ severity, message, timestamp: entry.timestamp, logError: 'fields not serializable' });
  }
  const toStdout = severity === 'DEBUG' || severity === 'INFO' || severity === 'NOTICE';
  (toStdout ? process.stdout : process.stderr).write(line + '\n');
}

/**
 * A log-safe summary of an error.
 *
 * Keeps only an allow-list of fields. It deliberately leaves out what can carry
 * secrets or user data: Axios request config and headers (which hold the service
 * `api-key`), request and response bodies, and TypeORM's bound query parameters
 * (`parameters`, and the driver's `sql` with values inlined).
 */
export function describeError(error: unknown, depth = 0): Record<string, unknown> {
  if (error === null || typeof error !== 'object') {
    return { message: truncate(String(error)) };
  }
  const e = error as Record<string, any>;
  const summary: Record<string, unknown> = {
    name: typeof e.name === 'string' ? e.name : e.constructor?.name,
  };
  if (typeof e.message === 'string') {
    summary.message = truncate(e.message);
  }
  for (const key of ['code', 'errno', 'sqlState', 'statusCode']) {
    const value = e[key];
    if (typeof value === 'string' || typeof value === 'number') {
      summary[key] = value;
    }
  }
  if (typeof e.getStatus === 'function') {
    summary.status = e.getStatus();
  }
  // TypeORM QueryFailedError: the SQL text with placeholders, never the parameters.
  if (typeof e.query === 'string') {
    summary.query = truncate(e.query);
  }
  if (e.isAxiosError) {
    summary.request = {
      method: typeof e.config?.method === 'string' ? e.config.method.toUpperCase() : undefined,
      url: requestUrl(e.config),
    };
    if (e.response) {
      summary.responseStatus = e.response.status;
    }
  }
  const cause = wrappedError(e);
  if (cause !== undefined && depth < MAX_CAUSE_DEPTH) {
    summary.cause = describeError(cause, depth + 1);
  }
  return summary;
}

/** The stack of the error it wraps (where the failure happened), else its own. */
export function stackOf(error: unknown): string | undefined {
  if (error === null || typeof error !== 'object') {
    return undefined;
  }
  const e = error as Record<string, any>;
  const cause = wrappedError(e) as { stack?: unknown } | undefined;
  if (cause && typeof cause.stack === 'string') {
    return cause.stack;
  }
  return typeof e.stack === 'string' ? e.stack : undefined;
}

/**
 * The error this one wraps: its `cause`, or, for `new HttpException(error)` (which
 * makes `error` the response body rather than the cause), the Error passed as the response.
 */
function wrappedError(e: Record<string, any>): unknown {
  if (e.cause !== undefined) {
    return e.cause;
  }
  if (typeof e.getResponse === 'function') {
    const response = e.getResponse();
    if (response instanceof Error) {
      return response;
    }
  }
  return undefined;
}

function requestUrl(config: Record<string, any> | undefined): string | undefined {
  const url = config?.url;
  if (typeof url !== 'string') {
    return undefined;
  }
  const base = typeof config.baseURL === 'string' ? config.baseURL : '';
  const full = base && !/^[a-z][a-z0-9+.-]*:\/\//i.test(url)
    ? base.replace(/\/+$/, '') + '/' + url.replace(/^\/+/, '')
    : url;
  // Drop the query string and any user:password@ part: either can hold a credential.
  return full.split(/[?#]/)[0].replace(/\/\/[^/@]*@/, '//');
}

function truncate(text: string): string {
  return text.length > MAX_TEXT_LENGTH ? text.slice(0, MAX_TEXT_LENGTH) + '…' : text;
}
