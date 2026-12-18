import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { CalculationEngineClient } from './calculation-engine.client';
import {
  MacCalculationRequestDto,
  MacCalculationResultDto,
} from './dto/mac-calculation.dto';

@ApiTags('calculation-engine')
@ApiBearerAuth()
@Controller('calculation-engine')
export class CalculationEngineController {
  constructor(private readonly client: CalculationEngineClient) {}

  @Get('methodology-file/:name')
  getMethodologyFile(@Param('name') name: string): Promise<unknown> {
    return this.client.getMethodologyFile(name);
  }

  @Post('mac')
  @HttpCode(200)
  @ApiOkResponse({ type: MacCalculationResultDto })
  calculateMac(
    @Body() body: MacCalculationRequestDto,
  ): Promise<MacCalculationResultDto> {
    return this.client.calculateMac(body);
  }
}
