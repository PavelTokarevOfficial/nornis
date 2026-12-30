import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

export interface ApiErrorBody {
  statusCode: number;
  errorCode: string;
  message: string;
  details?: unknown;
}

const DEFAULT_CODES: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  409: 'conflict',
  413: 'payload_too_large',
  429: 'too_many_requests',
  500: 'internal_error',
  503: 'service_unavailable',
};

const DEFAULT_MESSAGES: Record<number, string> = {
  400: 'Bad request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not found',
  409: 'Conflict',
  500: 'Internal server error',
  503: 'Service unavailable',
};

function defaultCode(status: number): string {
  return DEFAULT_CODES[status] ?? 'http_error';
}

function defaultMessage(status: number): string {
  return DEFAULT_MESSAGES[status] ?? 'Request failed';
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function toApiError(exception: unknown): {
  status: number;
  body: ApiErrorBody;
} {
  if (!(exception instanceof HttpException)) {
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        errorCode: 'internal_error',
        message: defaultMessage(HttpStatus.INTERNAL_SERVER_ERROR),
      },
    };
  }

  const status = exception.getStatus();
  const response = exception.getResponse();
  let errorCode: string | undefined;
  let message: string | undefined;
  let details: unknown;

  if (typeof response === 'string') {
    message = readString(response);
  } else if (response && typeof response === 'object') {
    const record = response as Record<string, unknown>;
    errorCode = readString(record.errorCode);

    if (Array.isArray(record.message)) {
      errorCode ??= 'validation_failed';
      message =
        record.message.every((entry) => typeof entry === 'string') &&
        record.message.length > 0
          ? 'Validation failed'
          : undefined;
      details = { fields: record.message };
    } else {
      message = readString(record.message);
      if (record.message !== undefined && message === undefined) {
        details = record.message;
      }
    }

    if (record.details !== undefined) {
      details = record.details;
    }
  }

  const body: ApiErrorBody = {
    statusCode: status,
    errorCode: errorCode ?? defaultCode(status),
    message: message ?? defaultMessage(status),
  };

  if (details !== undefined) {
    body.details = details;
  }

  return { status, body };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const { status, body } = toApiError(exception);

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const detail =
        exception instanceof Error
          ? (exception.stack ?? exception.message)
          : String(exception);
      this.logger.error(`${request.method} ${request.url} failed`, detail);
    }

    response.status(status).json(body);
  }
}
