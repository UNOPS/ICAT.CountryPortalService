import { HttpService } from '@nestjs/axios';
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { AxiosRequestConfig } from 'axios';
import { firstValueFrom } from 'rxjs';

import { describeError, logStructured } from '../shared/structured-log';
import {
  MacCalculationRequestDto,
  MacCalculationResultDto,
} from './dto/mac-calculation.dto';

const METHODOLOGY_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,127}$/;

export function isMethodologyFileName(name: unknown): name is string {
  return (
    typeof name === 'string' &&
    METHODOLOGY_FILE_NAME.test(name) &&
    !name.includes('..')
  );
}

const REQUEST_TIMEOUT_MS = 30_000;

@Injectable()
export class CalculationEngineClient {
  constructor(private readonly http: HttpService) {}

  getMethodologyFile(name: string): Promise<unknown> {
    if (!isMethodologyFileName(name)) {
      throw new BadRequestException('Invalid file name');
    }
    return this.request<unknown>({
      method: 'GET',
      url: `/filename/${encodeURIComponent(name)}`,
    });
  }

  calculateMac(
    body: MacCalculationRequestDto,
  ): Promise<MacCalculationResultDto> {
    return this.request<MacCalculationResultDto>({
      method: 'POST',
      url: '/mac',
      data: body,
    });
  }

  private async request<T>(config: AxiosRequestConfig): Promise<T> {
    const baseURL = process.env.CAL_ENGINE_BASE_URL;
    const apiKey = process.env.API_KEY_1;
    if (!baseURL || !apiKey) {
      logStructured('ERROR', 'Calculation Engine client is not configured', {
        component: 'calculation-engine-client',
        missing: [!baseURL && 'CAL_ENGINE_BASE_URL', !apiKey && 'API_KEY_1']
          .filter(Boolean),
      });
      throw new InternalServerErrorException();
    }

    try {
      const response = await firstValueFrom(
        this.http.request<T>({
          ...config,
          baseURL,
          timeout: REQUEST_TIMEOUT_MS,
          headers: { 'api-key': apiKey },
        }),
      );
      return response.data;
    } catch (error) {
      const status: number | undefined = error?.response?.status;
      if (status === 404) {
        throw new NotFoundException();
      }
      if (status === 400) {
        throw new BadRequestException();
      }
      logStructured('ERROR', 'Calculation Engine request failed', {
        component: 'calculation-engine-client',
        method: config.method,
        path: config.url,
        upstreamStatus: status,
        error: describeError(error),
      });
      throw new BadGatewayException();
    }
  }
}
