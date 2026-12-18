import { HttpService } from '@nestjs/axios';
import {
  BadGatewayException,
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { of, throwError } from 'rxjs';

import {
  CalculationEngineClient,
  isMethodologyFileName,
} from './calculation-engine.client';
import { MacCalculationRequestDto } from './dto/mac-calculation.dto';

describe('CalculationEngineClient', () => {
  const env = process.env;
  let request: jest.Mock;
  let client: CalculationEngineClient;
  let stderr: jest.SpyInstance;

  const upstreamError = (status?: number) =>
    Object.assign(new Error('Request failed'), {
      isAxiosError: true,
      config: { headers: { 'api-key': 'service-key' } },
      response: status ? { status, data: { secret: 'body' } } : undefined,
    });

  beforeEach(() => {
    process.env = {
      ...env,
      CAL_ENGINE_BASE_URL: 'https://engine.internal',
      API_KEY_1: 'service-key',
    };
    request = jest.fn();
    client = new CalculationEngineClient({ request } as unknown as HttpService);
    stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    stderr.mockRestore();
    process.env = env;
  });

  it('fetches a methodology file with the service key', async () => {
    request.mockReturnValue(of({ data: { methodology: { code: 'x' } } }));

    await expect(client.getMethodologyFile('JICA_TCM_MS_P_V - trafic')).resolves.toEqual({
      methodology: { code: 'x' },
    });
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        baseURL: 'https://engine.internal',
        url: '/filename/JICA_TCM_MS_P_V%20-%20trafic',
        headers: { 'api-key': 'service-key' },
        timeout: expect.any(Number),
      }),
    );
  });

  it.each(['../package', 'a/b', '..', '', '.env'])(
    'rejects the file name %p without calling the engine',
    async (name) => {
      expect(() => client.getMethodologyFile(name)).toThrow(BadRequestException);
      expect(request).not.toHaveBeenCalled();
    },
  );

  it('posts the MAC body unchanged and returns the result', async () => {
    const body = { year: 2024, DiscountRate: 5 } as MacCalculationRequestDto;
    request.mockReturnValue(of({ data: { mac: 12 } }));

    await expect(client.calculateMac(body)).resolves.toEqual({ mac: 12 });
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'POST', url: '/mac', data: body }),
    );
  });

  it.each([
    [404, NotFoundException],
    [400, BadRequestException],
  ])('passes on an engine %i', async (status, type) => {
    request.mockReturnValue(throwError(() => upstreamError(status)));
    await expect(client.getMethodologyFile('AMS-iii-C')).rejects.toBeInstanceOf(type);
  });

  it.each([401, 500, undefined])(
    'turns engine status %p into 502 and logs it without the key',
    async (status) => {
      request.mockReturnValue(throwError(() => upstreamError(status)));

      await expect(client.calculateMac({} as MacCalculationRequestDto)).rejects.toBeInstanceOf(
        BadGatewayException,
      );
      const logged = stderr.mock.calls.map((c) => String(c[0])).join('');
      expect(logged).toContain('calculation-engine-client');
      expect(logged).not.toContain('service-key');
      expect(logged).not.toContain('secret');
    },
  );

  it('fails closed when the key is not configured', async () => {
    delete process.env.API_KEY_1;
    await expect(client.calculateMac({} as MacCalculationRequestDto)).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
    expect(request).not.toHaveBeenCalled();
  });
});

describe('isMethodologyFileName', () => {
  it('accepts the engine file names', () => {
    expect(isMethodologyFileName('AMS-iii-C')).toBe(true);
    expect(isMethodologyFileName('AM0110_V_2')).toBe(true);
  });

  it('rejects non-strings', () => {
    expect(isMethodologyFileName(['AMS-iii-C'])).toBe(false);
  });
});
