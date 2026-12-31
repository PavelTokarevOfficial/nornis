import {
  BadRequestException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { ApiExceptionFilter } from './api-error.filter.js';

function createHost() {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method: 'GET', url: '/api/test' }),
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

describe('ApiExceptionFilter', () => {
  let filter: ApiExceptionFilter;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    filter = new ApiExceptionFilter();
    errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('normalizes validation failures without leaking internals', () => {
    const { host, status, json } = createHost();
    filter.catch(
      new BadRequestException({
        message: 'Validation failed',
        errorCode: 'validation_failed',
        details: { fields: [{ field: 'email', messages: ['bad'] }] },
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      statusCode: 400,
      errorCode: 'validation_failed',
      message: 'Validation failed',
      details: { fields: [{ field: 'email', messages: ['bad'] }] },
    });
  });

  it('keeps an HttpException message and derives a stable error code', () => {
    const { host, status, json } = createHost();
    filter.catch(new NotFoundException('Project not found'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      statusCode: 404,
      errorCode: 'not_found',
      message: 'Project not found',
    });
  });

  it('hides unexpected errors behind a generic 500 response', () => {
    const { host, status, json } = createHost();
    filter.catch(
      new Error('postgresql://user:secret@database connection refused'),
      host,
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      errorCode: 'internal_error',
      message: 'Internal server error',
    });
    expect(JSON.stringify(json.mock.calls)).not.toContain('secret');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('does not expose arbitrary exception response fields', () => {
    const { host, status, json } = createHost();
    filter.catch(
      new ServiceUnavailableException({
        status: 'error',
        database: 'down',
        internalHost: 'postgres:5432',
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith({
      statusCode: 503,
      errorCode: 'service_unavailable',
      message: 'Service unavailable',
    });
  });
});
