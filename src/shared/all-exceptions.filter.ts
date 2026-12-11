import { ArgumentsHost, Catch, HttpException, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { STATUS_CODES } from 'http';
import { describeError, logStructured, REPORTED_ERROR_EVENT_TYPE, stackOf } from './structured-log';

/**
 * Global exception filter, registered with APP_FILTER in AppModule.
 *
 * - 4xx: unchanged. Nest's default handling, so messages such as "User not found"
 *   still reach the client.
 * - 5xx, and anything that is not an HttpException: logged as one structured ERROR
 *   entry with the cause, and answered with a generic body.
 *
 * Without this filter, `new InternalServerErrorException(error)` sends `error` itself
 * as the response body. For a TypeORM QueryFailedError that is the SQL text, the bound
 * parameters and the driver error, and Nest logs nothing for an HttpException.
 */
@Catch()
export class AllExceptionsFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const status = statusOf(exception);
    if (host.getType() !== 'http' || status < HttpStatus.INTERNAL_SERVER_ERROR) {
      return super.catch(exception, host);
    }

    const http = host.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();
    logServerError(exception, status, request);

    if (response?.headersSent) {
      // e.g. a file download that failed part-way: the status line is gone, just close.
      response.end?.();
      return;
    }
    const adapter = this.applicationRef ?? this.httpAdapterHost?.httpAdapter;
    adapter.reply(response, { statusCode: status, message: STATUS_CODES[status] ?? 'Internal Server Error' }, status);
  }
}

function statusOf(exception: unknown): number {
  if (exception instanceof HttpException) {
    return exception.getStatus();
  }
  // http-errors style errors (e.g. from body-parser) carry their own 4xx status,
  // which Nest's default handling already passes through.
  const statusCode = (exception as { statusCode?: unknown } | null)?.statusCode;
  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 600) {
    return statusCode;
  }
  return HttpStatus.INTERNAL_SERVER_ERROR;
}

function logServerError(exception: unknown, status: number, request: any): void {
  const method: string = request?.method ?? '';
  // Path only: a query string can hold tokens (e.g. password-reset links).
  const path: string = String(request?.originalUrl ?? request?.url ?? '').split('?')[0];
  const error = describeError(exception);
  logStructured('ERROR', `${method} ${path} failed with ${status}: ${error.name}: ${error.message ?? ''}`, {
    '@type': REPORTED_ERROR_EVENT_TYPE,
    component: 'http-exception-filter',
    stack_trace: stackOf(exception),
    context: {
      httpRequest: { method, url: path, responseStatusCode: status },
      reportLocation: { functionName: `${method} ${path}` },
    },
    error,
  });
}
