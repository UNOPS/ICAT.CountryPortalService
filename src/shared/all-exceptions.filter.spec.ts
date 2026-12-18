import {
  BadRequestException,
  Controller,
  Get,
  INestApplication,
  InternalServerErrorException,
  Module,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { APP_FILTER, NestFactory } from '@nestjs/core';
import * as request from 'supertest';
import { AllExceptionsFilter } from './all-exceptions.filter';

/** Shaped like TypeORM's QueryFailedError, which carries the SQL and the bound values. */
function queryFailedError(): Error {
  const error: any = new Error("Data too long for column 'justification' at row 1");
  error.name = 'QueryFailedError';
  error.code = 'ER_DATA_TOO_LONG';
  error.errno = 1406;
  error.query = 'INSERT INTO `cm_assessment_question`(`justification`) VALUES (?)';
  error.parameters = ['user-typed secret text'];
  error.sql = "INSERT INTO `cm_assessment_question`(`justification`) VALUES ('user-typed secret text')";
  error.driverError = { sqlMessage: 'Data too long', sql: error.sql };
  return error;
}

/** Shaped like an AxiosError, whose config carries the service api-key header. */
function axiosError(): Error {
  const error: any = new Error('Request failed with status code 500');
  error.name = 'AxiosError';
  error.isAxiosError = true;
  error.code = 'ERR_BAD_RESPONSE';
  error.config = {
    method: 'post',
    url: 'https://audit.example/audit/log?token=abc',
    headers: { 'api-key': 'service-key-value' },
    data: '{"userName":"someone"}',
  };
  error.response = { status: 500, data: 'upstream body' };
  return error;
}

@Controller()
class ThrowingController {
  @Get('bad-request')
  badRequest() {
    throw new BadRequestException('Name is required');
  }

  @Get('not-found')
  notFound() {
    throw new NotFoundException('User not found');
  }

  @Get('wrapped-db-error')
  wrappedDbError() {
    throw new InternalServerErrorException(queryFailedError());
  }

  @Get('raw-db-error')
  async rawDbError() {
    throw queryFailedError();
  }

  @Get('axios-error')
  async axios() {
    throw axiosError();
  }

  @Get('unavailable')
  unavailable() {
    throw new ServiceUnavailableException('internal error');
  }
}

@Module({
  controllers: [ThrowingController],
  providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
class TestModule {}

describe('AllExceptionsFilter', () => {
  let app: INestApplication;
  let stderr: string[];
  let writeSpy: jest.SpyInstance;

  beforeAll(async () => {
    app = await NestFactory.create(TestModule, { logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    stderr = [];
    writeSpy = jest.spyOn(process.stderr, 'write').mockImplementation((chunk: any) => {
      stderr.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    writeSpy.mockRestore();
  });

  function loggedEntries(): any[] {
    return stderr
      .join('')
      .split('\n')
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line));
  }

  it('passes 4xx responses through unchanged and does not log them as errors', async () => {
    const res = await request(app.getHttpServer()).get('/bad-request').expect(400);
    expect(res.body).toEqual({ statusCode: 400, message: 'Name is required', error: 'Bad Request' });

    const notFound = await request(app.getHttpServer()).get('/not-found').expect(404);
    expect(notFound.body.message).toBe('User not found');
    expect(loggedEntries()).toEqual([]);
  });

  it('answers a wrapped DB error with a generic 500 and logs the cause without parameters', async () => {
    const res = await request(app.getHttpServer()).get('/wrapped-db-error?token=abc').expect(500);

    expect(res.body).toEqual({ statusCode: 500, message: 'Internal Server Error' });
    expect(res.text).not.toContain('INSERT');
    expect(res.text).not.toContain('user-typed secret text');

    const [entry] = loggedEntries();
    expect(entry.severity).toBe('ERROR');
    expect(entry['@type']).toContain('ReportedErrorEvent');
    expect(entry.context.httpRequest).toEqual({ method: 'GET', url: '/wrapped-db-error', responseStatusCode: 500 });
    expect(entry.error.cause).toMatchObject({
      name: 'QueryFailedError',
      code: 'ER_DATA_TOO_LONG',
      query: 'INSERT INTO `cm_assessment_question`(`justification`) VALUES (?)',
    });
    expect(entry.stack_trace).toContain('queryFailedError');
    expect(stderr.join('')).not.toContain('user-typed secret text');
    expect(stderr.join('')).not.toContain('token=abc');
  });

  it('answers an unhandled non-HTTP error with a generic 500 and logs it', async () => {
    const res = await request(app.getHttpServer()).get('/raw-db-error').expect(500);

    expect(res.body).toEqual({ statusCode: 500, message: 'Internal Server Error' });
    const [entry] = loggedEntries();
    expect(entry.error).toMatchObject({ name: 'QueryFailedError', errno: 1406 });
    expect(stderr.join('')).not.toContain('user-typed secret text');
  });

  it('never logs Axios config, headers or bodies', async () => {
    await request(app.getHttpServer()).get('/axios-error').expect(500);

    const [entry] = loggedEntries();
    expect(entry.error).toMatchObject({
      name: 'AxiosError',
      request: { method: 'POST', url: 'https://audit.example/audit/log' },
      responseStatus: 500,
    });
    const logged = stderr.join('');
    expect(logged).not.toContain('service-key-value');
    expect(logged).not.toContain('token=abc');
    expect(logged).not.toContain('upstream body');
    expect(logged).not.toContain('someone');
  });

  it('replaces hand-written 5xx messages with the standard status text', async () => {
    const res = await request(app.getHttpServer()).get('/unavailable').expect(503);

    expect(res.body).toEqual({ statusCode: 503, message: 'Service Unavailable' });
    expect(loggedEntries()).toHaveLength(1);
  });
});
